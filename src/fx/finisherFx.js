// 필살기 연출(계획서 docs/plans/2026-11-22-skill-fx-plan.md SK-1b · SK-1c). 늦게 받는 묶음.
// 메시 넷을 돌려 쓴다 — 쉴 때는 전부 숨겨 드로우콜 0, 터질 때 많아야 +4:
//   ① 입자 InstancedMesh 하나(별 · 반짝 · 별똥별, 최대 128)
//   ② 서는 판(카메라를 본다): 호랑이 초승달 · 사자 갈기
//   ③ 눕는 판(바닥): 고리 파동 · 보석 착지 고리
//   ④ 빛줄기 원통: 잡은 칸 → 왕관 · 캥거루 번개(하늘 → 착지 칸)
// PR 2: 연속 공세(streak) · 매치 포인트 무대(stage: 판 전체 고리 + 판 테두리) · 보석이 HUD 로 날아감(flyToHud, DOM) · 캥거루 번개 세 발.
// 시제품 실측(docs/research/2026-11-22-skill-fx-spike): 큰 판 둘 + 입자 128 이 GPU +0.5ms · 드로우콜 +3.
// 모양은 전부 조각 셰이더가 그린다(텍스처 없음). 더하기 합성 이득은 빛 번짐 문턱(postFx 1.5)을 넘지 않게 묶는다.
import * as THREE from 'three';

const CAP = 128;
const GRAVITY = 2.6;
/** 원소 색(말 종류별): [바탕, 밝은 쪽] */
export const ELEMENT = {
  queen: [0xff3d9a, 0xffe3f1],    // 호랑이 — 분홍 발톱 · 별빛
  knight: [0xffc800, 0xfff7c2],   // 캥거루 — 번개
  bishop: [0x2fcf73, 0xf3fff0],   // 판다 — 대나무 빛
  rook: [0x22b8ff, 0xe8fbff],     // 코뿔소 — 물
  pawn: [0xffae00, 0xfff1c4],     // 미어캣 — 별
  king: [0xffa400, 0xfff1b8]      // 사자 — 금빛
};
/** 결정타 한 번의 시간표(초). 결과 창은 hold 동안 가린다. */
export const FINISHER_TIMING = { crescent: 0.7, rainFrom: 0.15, rainFor: 0.55, roarAt: 0.85, roar: 0.75, mark: 1.5, hold: 1.9 };
export const GEM_TIMING = { beam: 0.38, ring: 0.5, mark: 1.1 };

const VERT_BILLBOARD = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG_STAND = `
  uniform float uMode; uniform float uT; uniform float uGain; uniform vec3 uA; uniform vec3 uB;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q), ang = atan(q.y, q.x);
    float a = 0.0; vec3 col = uA;
    if (uMode < 0.5) {
      // 초승달: 큰 원에서 옆으로 비킨 원을 뺀다. 각도를 따라 쓸고 지나가며 그려진다.
      float outer = smoothstep(0.9, 0.84, r);
      float inner = smoothstep(0.74, 0.8, length(q - vec2(0.24, 0.1)));
      float sweep = smoothstep(-0.05, 0.05, mix(-3.3, 3.3, min(1.0, uT * 1.6)) - ang);
      float fade = 1.0 - smoothstep(0.65, 1.0, uT);
      a = outer * inner * sweep * fade;
      col = mix(uA, uB, smoothstep(0.78, 0.88, r));
      a = min(1.0, a * 1.4);
    } else {
      // 사자 갈기: 뾰족한 털이 둘레로 퍼지는 해. 가운데는 비운다(사자가 보이게).
      float spikes = 0.5 + 0.5 * cos(ang * 14.0 + uT * 4.0);
      float edge = 0.58 + 0.32 * spikes * smoothstep(0.0, 0.35, uT);
      float body = smoothstep(edge, edge - 0.12, r) * smoothstep(0.2, 0.42, r);
      float fade = 1.0 - smoothstep(0.7, 1.0, uT);
      a = body * fade;
      col = mix(uB, uA, smoothstep(0.32, 0.6, r));
      a = min(1.0, a * 1.3);
    }
    a *= uGain;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col * a, a);
  }`;
const FRAG_GROUND = `
  uniform float uT; uniform float uGain; uniform vec3 uA; uniform vec3 uB; uniform float uRings; uniform float uMark; uniform float uMode;
  varying vec2 vUv;
  float star(vec2 p, float s) { p /= s; float a = atan(p.y, p.x), r = length(p); float k = 0.55 + 0.45 * cos(a * 5.0); return smoothstep(0.55 * k + 0.12, 0.5 * k + 0.08, r); }
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q);
    float a = 0.0;
    if (uMode > 1.5) {
      // 매치 포인트 무대: 판 테두리가 두 번 맥박 치고, 가운데서 원소 고리 둘이 판 끝까지 퍼진다
      float d = max(abs(q.x), abs(q.y));
      float pulse = 0.55 + 0.45 * sin(uT * 12.566);
      float frame = smoothstep(0.09, 0.0, abs(d - 0.93)) * pulse * (1.0 - smoothstep(0.75, 1.0, uT));
      float rr = 0.0;
      for (int i = 0; i < 2; i++) {
        float t = clamp(uT * 1.4 - float(i) * 0.25, 0.0, 1.0);
        rr += smoothstep(0.12, 0.0, abs(r - t * 1.35)) * (1.0 - 0.6 * t) * step(0.001, t);
      }
      a = min(1.0, max(frame, rr) * 1.3);
    } else if (uMark < 0.5) {
      // 고리 파동: uRings 겹이 차례로 바깥으로 퍼진다
      for (int i = 0; i < 3; i++) {
        if (float(i) >= uRings) break;
        float t = clamp(uT * 1.25 - float(i) * 0.16, 0.0, 1.0);
        float rad = t * 0.96;
        float w = 0.035 + 0.05 * (1.0 - t);
        a += smoothstep(w, 0.0, abs(r - rad)) * (1.0 - t) * step(0.001, t);
      }
      a += smoothstep(0.35, 0.0, r) * (1.0 - smoothstep(0.0, 0.25, uT)) * 0.6;   // 가운데 첫 번쩍
    } else {
      // 흔적: 별 자국 다섯이 옅어진다
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        vec2 c = vec2(cos(fi * 2.4 + 0.6), sin(fi * 2.4 + 0.6)) * (0.18 + 0.12 * fract(fi * 0.37));
        a += star(q - c, 0.18 + 0.05 * fract(fi * 0.61));
      }
      a = min(a, 1.0) * (1.0 - uT) * 0.8;
    }
    a *= uGain;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uA, uB, a) * a, a);
  }`;
const FRAG_BEAM = `
  uniform float uT; uniform float uGain; uniform vec3 uA; uniform vec3 uB; uniform float uMode; uniform float uSeed;
  varying vec2 vUv;
  float h1(float x) { return fract(sin(x * 91.7 + uSeed * 13.1) * 43758.5453); }
  void main() {
    if (uMode > 0.5) {
      // 번개: 원통의 둘레(u)를 띠로 보고, 세로(v)를 따라 지그재그로 흔들린 밝은 줄. 순식간에 켜지고 깜빡이며 꺼진다
      float seg = floor(vUv.y * 9.0);
      float f = fract(vUv.y * 9.0);
      float off = mix(h1(seg), h1(seg + 1.0), f) - 0.5;
      float x = abs(fract(vUv.x * 2.0) * 2.0 - 1.0 - off * 0.9);
      float core = smoothstep(0.28, 0.0, x);
      float flick = step(0.5, fract(uT * 7.0 + uSeed)) * 0.4 + 0.6;
      float a = core * flick * (1.0 - smoothstep(0.55, 1.0, uT)) * uGain;
      if (a < 0.004) discard;
      gl_FragColor = vec4(mix(uA, uB, core * core) * a, min(1.0, a * 1.4));
      return;
    }
    float head = uT * 1.25;
    float body = smoothstep(head, head - 0.06, vUv.y) * smoothstep(head - 0.65, head - 0.1, vUv.y);
    float core = 1.0 - abs(vUv.x * 2.0 - 1.0);
    float a = body * core * core * (1.0 - smoothstep(0.8, 1.0, uT)) * uGain;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uA, uB, core * core * 0.55) * a, min(1.0, a * 1.3));
  }`;

function shaderMat(frag, extra = {}, additive = false) {
  extra = { uSeed: { value: 0 }, ...extra };
  const mat = new THREE.ShaderMaterial({
    premultipliedAlpha: !additive,
    uniforms: { uMode: { value: 0 }, uT: { value: 0 }, uGain: { value: 0.6 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uRings: { value: 3 }, uMark: { value: 0 }, ...extra },
    vertexShader: VERT_BILLBOARD, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, fog: false
  });
  mat.userData = { outlineParameters: { visible: false } };
  return mat;
}
const HUD_CSS = `
.fx-gem-fly { position: fixed; z-index: 47; left: 0; top: 0; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle at 35% 30%, #fff 0 18%, var(--c) 45%, rgba(255,255,255,0) 72%); box-shadow: 0 0 22px 10px var(--c), 0 0 0 3px #fff; }
.fx-plus { position: fixed; z-index: 47; left: 0; top: 0; transform: translate(-50%, -50%); pointer-events: none; font: 900 28px/1 system-ui, 'Malgun Gothic', sans-serif; color: #fff;
  text-shadow: 0 2px 0 var(--c), 0 0 10px var(--c); white-space: nowrap; }
.fx-hud-pulse { animation: fx-hud-pulse 0.55s ease-out; }
@keyframes fx-hud-pulse { 0% { transform: scale(1); filter: brightness(1); } 35% { transform: scale(1.45); filter: brightness(1.6); } 100% { transform: scale(1); filter: brightness(1); } }
`;
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.7)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? 12 : 30; g.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); }
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * scene · camera 에 얹는다. square = 칸 한 변, surfaceY = 판 윗면 높이. gainScale 은 빛 세기 배율(화면 보정이 꺼졌으면 낮춘다).
 * 모든 시간은 실제 초 — 엔진의 멈춤(히트스톱) 동안에도 흐른다.
 */
export function createFinisherFx(scene, camera, { square = 0.34, surfaceY = 0 } = {}) {
  const add = (m, order) => { m.visible = false; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  // ① 입자
  const pMat = new THREE.MeshBasicMaterial({ map: starTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending, fog: false });
  pMat.userData = { outlineParameters: { visible: false } };
  const parts = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), pMat, CAP), 19);
  parts.name = 'finisher-parts';
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parts.count = 0;
  // ② 서는 판 · ③ 눕는 판 · ④ 빛줄기
  const stand = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shaderMat(FRAG_STAND)), 17);
  stand.name = 'finisher-stand';
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shaderMat(FRAG_GROUND)), 16);
  ground.name = 'finisher-ground';
  ground.rotation.x = -Math.PI / 2;
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  beamGeo.translate(0, 0.5, 0);
  const beam = add(new THREE.Mesh(beamGeo, shaderMat(FRAG_BEAM)), 18);
  beam.name = 'finisher-beam';

  const live = [];          // 입자
  const timeline = [];      // { at, run } — 정해진 때에 부른다
  const tracks = [];        // { mesh, t, dur, update(u) } — 진행 중인 판
  let clock = 0;
  let plays = { gem: 0, finisher: 0, roar: 0, stage: 0, streak: 0, hud: 0 };
  let landed = 0;
  let last = null;
  let gainScale = 1;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);

  const later = (at, run) => timeline.push({ at: clock + at, run });
  function track(mesh, dur, update) {
    for (let i = tracks.length - 1; i >= 0; i--) if (tracks[i].mesh === mesh) tracks.splice(i, 1);   // 같은 판은 새 것이 이긴다
    tracks.push({ mesh, t: 0, dur, update });
    mesh.visible = true;
    update(0);
  }
  function spark(o) { if (live.length >= CAP) live.shift(); live.push(o); }
  function setColors(mat, kind) { const [a, b] = ELEMENT[kind] || ELEMENT.king; mat.uniforms.uA.value.set(a); mat.uniforms.uB.value.set(b); }

  function ring(at, radius, kind, { rings = 3, dur = 0.7, gain = 0.55 } = {}) {
    setColors(ground.material, kind);
    ground.material.uniforms.uRings.value = rings;
    ground.material.uniforms.uMark.value = 0;
    ground.material.uniforms.uMode.value = 0;
    ground.position.set(at.x, surfaceY + 0.012, at.z);
    ground.scale.setScalar(radius * 2);
    track(ground, dur, (u) => { ground.material.uniforms.uT.value = u; ground.material.uniforms.uGain.value = gain * gainScale; });
  }
  /** 흔적: 맞은 칸 둘레에 별 자국이 남아 옅어진다(입자로 — 눕는 판은 고리가 쓴다). */
  function mark(at, kind, dur) {
    const [a, b] = ELEMENT[kind] || ELEMENT.king;
    for (let i = 0; i < 6; i++) {
      const ang = i * 1.05 + Math.random() * 0.4, rr = square * (0.15 + 0.35 * Math.random());
      spark({ x: at.x + Math.cos(ang) * rr, y: surfaceY + 0.025, z: at.z + Math.sin(ang) * rr, vx: 0, vy: 0, vz: 0, size: square * (0.22 + 0.12 * Math.random()), life: dur, total: dur, color: i % 2 ? a : b, fall: false, still: true });
    }
  }
  function burst(at, kind, n, { speed = 1, up: lift = 1, size = 1, life = 0.6 } = {}) {
    const [a, b] = ELEMENT[kind] || ELEMENT.king;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 0.9) * square * 2.4 * speed;
      const l = life * (0.7 + Math.random() * 0.5);
      spark({ x: at.x, y: at.y, z: at.z, vx: Math.cos(ang) * sp, vy: (0.6 + Math.random()) * square * 3 * lift, vz: Math.sin(ang) * sp, size: square * (0.18 + Math.random() * 0.16) * size, life: l, total: l, color: i % 3 ? a : b, fall: true });
    }
  }

  /** 보석 착지(1 계단): 잡은 칸 → 왕관으로 빛줄기, 왕 둘레 고리 + 반짝, 잡은 칸에 별 자국. */
  function gem(from, crown, kind) {
    plays.gem += 1;
    last = { kind: 'gem', element: kind, at: clock };
    const [a, b] = ELEMENT[kind] || ELEMENT.king;
    beam.material.uniforms.uA.value.set(a);
    beam.material.uniforms.uB.value.set(b);
    const dir = p.copy(crown).sub(from);
    const len = dir.length();
    beam.position.copy(from);
    beam.quaternion.setFromUnitVectors(up, dir.normalize());
    beam.scale.set(square * 0.24, len, square * 0.24);
    track(beam, GEM_TIMING.beam + 0.15, (u) => { beam.material.uniforms.uT.value = u; beam.material.uniforms.uGain.value = 1.0 * gainScale; });
    // 빛줄기 머리를 따라 별 꼬리: 보석이 왕관으로 날아가는 것이 보이게
    const fromC = from.clone();
    const toC = crown.clone();
    for (let i = 0; i < 14; i++) {
      const k = i / 13;
      later(k * GEM_TIMING.beam, () => {
        const at = fromC.clone().lerp(toC, k);
        const l = 0.32 + Math.random() * 0.12;
        spark({ x: at.x, y: at.y + square * 0.1, z: at.z, vx: (Math.random() - 0.5) * square, vy: square * 0.8, vz: (Math.random() - 0.5) * square, size: square * (0.42 - 0.12 * k), life: l, total: l, color: i % 2 ? a : b, fall: true });
      });
    }
    later(GEM_TIMING.beam, () => {
      ring({ x: crown.x, z: crown.z }, square * 2.2, kind, { rings: 2, dur: GEM_TIMING.ring, gain: 0.85 });
      burst(crown, kind, 28, { speed: 0.7, up: 0.8, size: 1.1, life: 0.6 });
      mark({ x: from.x, z: from.z }, kind, GEM_TIMING.mark);
    });
  }

  /** 매치 포인트 무대(3 계단): 판 가운데 원소 고리 둘이 판 끝까지 퍼지고 판 테두리가 두 번 맥박. center = 판 가운데, half = 판 반 너비. */
  function stage(center, half, kind) {
    plays.stage += 1;
    last = { kind: 'stage', element: kind, at: clock };
    setColors(ground.material, kind);
    ground.material.uniforms.uMode.value = 2;
    ground.material.uniforms.uMark.value = 0;
    ground.position.set(center.x, surfaceY + 0.014, center.z);
    ground.scale.setScalar(half * 2 * 1.09);
    track(ground, 1.1, (u) => { ground.material.uniforms.uT.value = u; ground.material.uniforms.uGain.value = 1.0 * gainScale; if (u >= 1) ground.material.uniforms.uMode.value = 0; });
  }
  /** 연속 공세(2 계단): n 번째로 이어간 잡기. 원소 별이 n 에 따라 늘고 작은 고리 둘. */
  function streak(at, kind, n) {
    plays.streak += 1;
    last = { kind: 'streak', element: kind, n, at: clock };
    burst({ x: at.x, y: at.y + square * 0.3, z: at.z }, kind, Math.min(70, 24 + 14 * (n - 1)), { speed: 1 + 0.15 * (n - 2), up: 1.1, size: 1, life: 0.6 });
    ring({ x: at.x, z: at.z }, square * (1.6 + 0.4 * (n - 2)), kind, { rings: 2, dur: 0.5, gain: 0.8 });
  }
  /**
   * 보석이 HUD 의 왕관 칸으로 날아간다(DOM — 카메라가 다가가 있어 3D 왕관이 화면 밖이어도 보인다).
   * from = 화면 좌표 { x, y }, target = 받을 요소. 도착하면 그 요소가 한 번 튀고 「+1」이 떠오른다.
   */
  function flyToHud(from, target, kind, text = '+1') {
    if (!target || typeof document === 'undefined') return false;
    plays.hud += 1;
    if (!document.getElementById('fx-hud-css')) { const st = document.createElement('style'); st.id = 'fx-hud-css'; st.textContent = HUD_CSS; document.head.appendChild(st); }
    const c = css((ELEMENT[kind] || ELEMENT.king)[0]);
    const r = target.getBoundingClientRect();
    const to = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const gemEl = document.createElement('div');
    gemEl.className = 'fx-gem-fly';
    gemEl.style.setProperty('--c', c);
    document.body.appendChild(gemEl);
    const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 80 };
    const anim = gemEl.animate([
      { transform: `translate(${from.x}px, ${from.y}px) scale(0.4)`, opacity: 0.2 },
      { transform: `translate(${from.x}px, ${from.y - 30}px) scale(1.7)`, opacity: 1, offset: 0.18 },
      { transform: `translate(${mid.x}px, ${mid.y}px) scale(1.3)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${to.x}px, ${to.y}px) scale(0.7)`, opacity: 1 }
    ], { duration: 620, easing: 'cubic-bezier(.45,0,.55,1)' });
    anim.onfinish = () => {
      gemEl.remove();
      target.classList.remove('fx-hud-pulse');
      void target.offsetWidth;
      target.classList.add('fx-hud-pulse');
      const plus = document.createElement('div');
      plus.className = 'fx-plus';
      plus.textContent = text;
      plus.style.setProperty('--c', c);
      document.body.appendChild(plus);
      plus.animate([{ left: `${to.x}px`, top: `${to.y}px`, opacity: 0, offset: 0 }, { left: `${to.x}px`, top: `${to.y + 22}px`, opacity: 1, offset: 0.2 }, { left: `${to.x}px`, top: `${to.y + 40}px`, opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = () => plus.remove();
      landed += 1;
    };
    return true;
  }
  /** 캥거루 번개 세 발: 하늘에서 착지 칸으로 0.25초 간격. word(i) 는 박자마다 부르는 낱말(엔진이 낸다). */
  function lightning(at, word) {
    const [a, b] = ELEMENT.knight;
    for (let i = 0; i < 3; i++) {
      later(i * 0.25, () => {
        beam.material.uniforms.uA.value.set(a);
        beam.material.uniforms.uB.value.set(b);
        beam.material.uniforms.uMode.value = 1;
        beam.material.uniforms.uSeed.value = Math.random() * 10;
        const ox = (Math.random() - 0.5) * square * 0.6, oz = (Math.random() - 0.5) * square * 0.6;
        beam.position.set(at.x + ox, surfaceY, at.z + oz);
        beam.quaternion.identity();
        beam.scale.set(square * (i === 2 ? 0.55 : 0.4), 2.4, square * (i === 2 ? 0.55 : 0.4));
        track(beam, 0.22, (u) => { beam.material.uniforms.uT.value = u; beam.material.uniforms.uGain.value = 1.0 * gainScale; if (u >= 1) beam.material.uniforms.uMode.value = 0; });
        burst({ x: at.x, y: surfaceY + square * 0.2, z: at.z }, 'knight', i === 2 ? 34 : 18, { speed: i === 2 ? 1.4 : 1, up: 1, size: 1, life: 0.5 });
        ring({ x: at.x, z: at.z }, square * (i === 2 ? 2.6 : 1.5), 'knight', { rings: 1 + (i === 2 ? 1 : 0), dur: 0.35, gain: 0.85 });
        word?.(i);
      });
    }
  }

  /** 사자 황금 갈기 포효: 사자 뒤 금빛 갈기 + 바닥 파동 세 겹(center 가 다르면 파동은 그 칸에서 — 메이트면 진 왕). */
  function roar(kingPos, center = null) {
    plays.roar += 1;
    setColors(stand.material, 'king');
    stand.material.uniforms.uMode.value = 1;
    const back = new THREE.Vector3().subVectors(kingPos, camera.position).setY(0).normalize().multiplyScalar(square * 0.6);
    stand.position.set(kingPos.x + back.x, kingPos.y + square * 1.05, kingPos.z + back.z);
    const big = square * 5.2;
    track(stand, FINISHER_TIMING.roar, (u) => {
      const pop = u < 0.25 ? 0.6 + 1.8 * u : 1.05 - 0.05 * Math.min(1, (u - 0.25) / 0.75);
      stand.scale.setScalar(big * pop);
      stand.material.uniforms.uT.value = u;
      stand.material.uniforms.uGain.value = 0.95 * gainScale;
    });
    const c = center || kingPos;
    ring({ x: c.x, z: c.z }, square * 5.2, 'king', { rings: 3, dur: FINISHER_TIMING.roar + 0.25, gain: 0.9 });
    burst({ x: kingPos.x, y: kingPos.y + square * 0.9, z: kingPos.z }, 'king', 40, { speed: 1.4, up: 1.2, size: 1.3, life: 0.9 });
  }

  /**
   * 결정타(4 계단). at = 맞은 칸(판 위), attacker = 결정타를 낸 말 종류, king = 이긴 쪽 사자 자리, center = 파동 중심(메이트면 진 왕).
   * 호랑이(퀸)는 초승달 + 별똥별 비. 다른 동물의 필살기는 다음 PR — 지금은 원소 색 고리와 별만 내고 사자 포효로 닫는다.
   */
  function finisher(at, attacker, king, center = null, { word = null } = {}) {
    plays.finisher += 1;
    last = { kind: 'finisher', element: attacker, at: clock };
    const T = FINISHER_TIMING;
    if (attacker === 'queen') {
      setColors(stand.material, 'queen');
      stand.material.uniforms.uMode.value = 0;
      stand.position.set(at.x, at.y + square * 0.7, at.z);
      track(stand, T.crescent, (u) => {
        stand.scale.setScalar(square * (4.2 + 2.0 * u));
        stand.material.uniforms.uT.value = u;
        stand.material.uniforms.uGain.value = 0.95 * gainScale;
      });
      // 별똥별 비: 맞은 칸 둘레 반지름 1.2(월드)에서 비스듬히 떨어진다
      const [a, b] = ELEMENT.queen;
      for (let i = 0; i < 36; i++) {
        later(T.rainFrom + (i / 36) * T.rainFor, () => {
          const ang = Math.random() * Math.PI * 2;
          const rr = Math.sqrt(Math.random()) * 1.2;
          const gx = at.x + Math.cos(ang) * rr, gz = at.z + Math.sin(ang) * rr;
          const fall = 0.45;
          spark({ x: gx - 0.35, y: surfaceY + 1.5, z: gz - 0.2, vx: 0.35 / fall, vy: -1.5 / fall, vz: 0.2 / fall, size: square * 0.75, life: fall, total: fall, color: i % 2 ? a : b, fall: false,
            land: { x: gx, y: surfaceY + 0.03, z: gz } });
        });
      }
      ring({ x: at.x, z: at.z }, 1.25, 'queen', { rings: 2, dur: 0.75, gain: 0.85 });
      mark({ x: at.x, z: at.z }, 'queen', T.mark);
    } else if (attacker === 'knight') {
      lightning(at, word);
    } else {
      ring({ x: at.x, z: at.z }, 1.0, attacker, { rings: 3, dur: 0.7, gain: 0.85 });
      burst({ x: at.x, y: at.y + square * 0.4, z: at.z }, attacker, 40, { speed: 1.3, up: 1.2, life: 0.75 });
    }
    if (king) later(T.roarAt, () => roar(king, center));
  }

  function update(dt) {
    clock += dt;
    for (let i = timeline.length - 1; i >= 0; i--) if (timeline[i].at <= clock) { const e = timeline.splice(i, 1)[0]; e.run(); }
    for (let i = tracks.length - 1; i >= 0; i--) {
      const tr = tracks[i];
      tr.t += dt;
      const u = Math.min(1, tr.t / tr.dur);
      tr.update(u);
      if (u >= 1) { tr.mesh.visible = false; tracks.splice(i, 1); }
    }
    if (!live.length) { if (parts.visible) { parts.visible = false; parts.count = 0; } return; }
    parts.visible = true;
    q.copy(camera.quaternion);
    let n = 0;
    for (let i = live.length - 1; i >= 0; i--) {
      const o = live[i];
      o.life -= dt;
      if (o.life <= 0) {
        live.splice(i, 1);
        if (o.land) burst({ ...o.land }, 'queen', 5, { speed: 0.6, up: 0.6, size: 0.9, life: 0.4 });   // 별똥별이 닿으면 작게 튄다
        continue;
      }
      if (o.fall) o.vy -= GRAVITY * dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    }
    for (const o of live) {
      const u = 1 - o.life / o.total;
      const k = o.size * (u < 0.15 ? u / 0.15 : 1 - 0.6 * (u - 0.15));
      m4.compose(p.set(o.x, o.y, o.z), q, s.set(k, k, k));
      parts.setMatrixAt(n, m4);
      parts.setColorAt(n, col.set(o.color).multiplyScalar(gainScale));
      n += 1;
    }
    parts.count = n;
    parts.instanceMatrix.needsUpdate = true;
    if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
  }

  return {
    gem, finisher, roar, stage, streak, flyToHud, lightning, update,
    setGain: (k) => { gainScale = k; },
    busy: () => tracks.length > 0 || timeline.length > 0 || live.length > 0,
    state: () => ({ plays: { ...plays }, landed, last, live: live.length, tracks: tracks.map((t) => t.mesh.name), queued: timeline.length, visible: [parts, stand, ground, beam].filter((m) => m.visible).map((m) => m.name) })
  };
}
