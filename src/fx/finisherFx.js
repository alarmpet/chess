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
  queen: [0xad368f, 0xffbeb1],    // 호랑이 — 자주색 발톱 · 산호색 날
  knight: [0xffc800, 0xfff7c2],   // 캥거루 — 번개
  bishop: [0x2fcf73, 0xf3fff0],   // 판다 — 대나무 빛
  rook: [0x22b8ff, 0xe8fbff],     // 코뿔소 — 물
  pawn: [0xffae00, 0xfff1c4],     // 미어캣 — 별
  king: [0xffa400, 0xfff1b8]      // 사자 — 금빛
};
/** 결정타 한 번의 시간표(초). 결과 창은 hold 동안 가린다. */
export const FINISHER_TIMING = { crescent: 0.52, rainFrom: 0.13, rainFor: 0.38, gemAt: 0.28, gemFlight: 0.43, roarAt: 0.88, roar: 0.75, mark: 1.2, hold: 1.9 };
export const GEM_TIMING = { beam: 0.38, ring: 0.5, mark: 1.1 };
const FINISHER_MARK = {
  pawn: { mode: 4, scale: 2.05, duration: 0.64, count: 16, spread: 0.8, lift: 1.35 },
  bishop: { mode: 5, scale: 2.65, duration: 0.81, count: 17, spread: 2.6, lift: 0.88 },
  rook: { mode: 6, scale: 3.05, duration: 0.82, count: 21, spread: 1.4, lift: 0.9 },
  king: { mode: 7, scale: 2.85, duration: 0.77, count: 18, spread: 6.28, lift: 1.04 }
};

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
      // 부채꼴 안쪽을 비워 표적이 보이고, 얇은 날 두 줄이 주 발톱의 방향을 따른다.
      float sweep = smoothstep(q.y - 0.12, q.y + 0.08, mix(-0.85, 1.0, min(uT * 2.8, 1.0)));
      float fade = 1.0 - smoothstep(0.44, 1.0, uT);
      float outer = 1.0 - smoothstep(0.83, 0.91, r);
      float inner = smoothstep(0.66, 0.74, length(q + vec2(0.22, 0.03)));
      float echo = (1.0 - smoothstep(0.018, 0.055, abs(length(q + vec2(0.19, 0.045)) - 0.61)))
        * smoothstep(0.13, 0.28, q.x) * (1.0 - smoothstep(0.43, 0.67, abs(q.y)));
      a = max(outer * inner, 0.5 * echo) * sweep * fade;
      col = mix(uA, uB, smoothstep(0.72, 0.88, r));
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
  float stroke(float d, float w) { return 1.0 - smoothstep(w * 0.5, w, d); }
  float segment(vec2 p, vec2 a, vec2 b, float w) {
    vec2 delta = b - a;
    return stroke(length(p - a - delta * clamp(dot(p - a, delta) / dot(delta, delta), 0.0, 1.0)), w);
  }
  float animalMark(vec2 p, float r, float t) {
    if (uMode < 4.5) { // 미어캣: 발자국 둘에 이어 방향성 있는 작은 별이 터진다.
      float first = stroke(length((p - vec2(-0.58, -0.26)) * vec2(0.72, 1.0)), 0.22);
      float second = stroke(length((p - vec2(-0.21, 0.29)) * vec2(0.72, 1.0)), 0.23);
      float pop = star((p - vec2(0.43, 0.0)) * vec2(0.83, 1.0), 0.62 + t * 0.16);
      return max(max(first, second * smoothstep(0.0, 0.13, t)) * 0.83, pop * smoothstep(0.04, 0.2, t));
    }
    if (uMode < 5.5) { // 판다: 중앙을 비운 옥빛 잎 여섯 장과 마름모 인장.
      float leaves = 0.0;
      for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0472 + 0.3 + t * 0.55;
        vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p - vec2(0.65, 0.0);
        leaves = max(leaves, stroke(length(q * vec2(1.0, 2.35)), 0.24));
      }
      return max(leaves, stroke(abs(abs(p.x) + abs(p.y) - 0.66), 0.07) * 0.8);
    }
    if (uMode < 6.5) { // 코뿔소: 돌진 축을 따라 금이 뻗고 양쪽으로 가지가 난다.
      vec2 a = vec2(-0.89, 0.06), b = vec2(-0.26, -0.13), c = vec2(0.31, 0.13), d = vec2(0.92, -0.08);
      float crack = max(segment(p, a, b, 0.11), max(segment(p, b, c, 0.13), segment(p, c, d, 0.1)));
      float limbs = max(segment(p, b, vec2(0.08, 0.58), 0.075), segment(p, c, vec2(0.54, -0.63), 0.08));
      return max(crack, limbs * 0.72) * (1.0 - smoothstep(-0.85 + t * 3.8, -0.62 + t * 3.8, p.x));
    }
    // 사자: 갈기 둘레가 인접 칸 쪽으로 두 겹으로 울린다.
    float radius = 0.32 + t * 0.47;
    float wave = 0.075 * cos(atan(p.y, p.x + 0.0001) * 12.0);
    return max(stroke(abs(r - radius - wave), 0.115), stroke(abs(r - radius + 0.23), 0.06) * 0.69);
  }
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q);
    float a = 0.0;
    if (uMode > 3.5) {
      a = animalMark(q, r, uT) * (1.0 - smoothstep(0.42, 1.0, uT));
    } else if (uMode > 2.5) {
      for (int i = 0; i < 3; i++) {
        float offset = float(i - 1) * 0.24;
        float line = abs(q.y - offset - q.x * 0.1 + q.x * q.x * 0.09);
        float taper = 1.0 - smoothstep(0.26, 0.84 - abs(offset) * 0.45, abs(q.x));
        a += (1.0 - smoothstep(0.02, 0.065, line)) * taper;
      }
      a *= (1.0 - smoothstep(0.27, 1.0, uT));
    } else if (uMode > 1.5) {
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
.fx-gem-fly.final { width: 31px; height: 31px; margin: -15.5px 0 0 -15.5px; border-radius: 7px; border: 2px solid #fff5bb;
  background: linear-gradient(135deg, #fff6cc 12%, var(--c) 45%, #24183d 100%); box-shadow: 0 0 16px 4px var(--c); }
.fx-plus { position: fixed; z-index: 47; left: 0; top: 0; transform: translate(-50%, -50%); pointer-events: none; font: 900 28px/1 system-ui, 'Malgun Gothic', sans-serif; color: #fff;
  text-shadow: 0 2px 0 var(--c), 0 0 10px var(--c); white-space: nowrap; }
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
  const hudAnimations = new Map();
  let clock = 0;
  const plays = { gem: 0, finisher: 0, roar: 0, stage: 0, streak: 0, hud: 0, proof: 0 };
  let landed = 0;
  let last = null;
  let lastProof = null;
  let gainScale = 1;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const screenStart = new THREE.Vector3();
  const screenEnd = new THREE.Vector3();

  function later(delay, run) {
    const at = clock + delay;
    const next = timeline.findIndex((cue) => cue.at > at);
    if (next < 0) timeline.push({ at, run });
    else timeline.splice(next, 0, { at, run });
  }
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
    ground.rotation.set(-Math.PI / 2, 0, 0);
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
  function burst(at, kind, n, { speed = 1, up: lift = 1, size = 1, life = 0.6, heading = 0, spread = Math.PI * 2 } = {}) {
    const [a, b] = ELEMENT[kind] || ELEMENT.king;
    for (let i = 0; i < n; i++) {
      const ang = heading + (Math.random() - 0.5) * spread;
      const sp = (0.6 + Math.random() * 0.9) * square * 2.4 * speed;
      const l = life * (0.7 + Math.random() * 0.5);
      spark({ x: at.x, y: at.y, z: at.z, vx: Math.cos(ang) * sp, vy: (0.6 + Math.random()) * square * 3 * lift, vz: Math.sin(ang) * sp, size: square * (0.18 + Math.random() * 0.16) * size, life: l, total: l, color: i % 3 ? a : b, fall: true });
    }
  }

  /** 보석 착지(1 계단): 잡은 칸 → 왕관으로 빛줄기, 왕 둘레 고리 + 반짝, 잡은 칸에 별 자국. */
  function gem(from, crown, kind, onLand) {
    plays.gem += 1;
    last = { kind: 'gem', element: kind, at: clock };
    const [a, b] = ELEMENT[kind] || ELEMENT.king;
    beam.material.uniforms.uMode.value = 0;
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
      onLand?.();
    });
  }

  /** 매치 포인트 무대(3 계단): 판 가운데 원소 고리 둘이 판 끝까지 퍼지고 판 테두리가 두 번 맥박. center = 판 가운데, half = 판 반 너비. */
  function stage(center, half, kind) {
    plays.stage += 1;
    last = { kind: 'stage', element: kind, at: clock };
    setColors(ground.material, kind);
    ground.material.uniforms.uMode.value = 2;
    ground.rotation.set(-Math.PI / 2, 0, 0);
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
  function animateHud(element, keyframes, options, { remove = false, finish } = {}) {
    const animation = element.animate(keyframes, options);
    hudAnimations.set(animation, { element, remove });
    animation.onfinish = () => {
      hudAnimations.delete(animation);
      if (remove) element.remove();
      finish?.();
    };
  }
  function flyToHud(from, target, kind, text = '+1', { final = false, onLand } = {}) {
    if (!target?.isConnected || !target.animate || typeof document === 'undefined') return false;
    const r = target.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    plays.hud += 1;
    if (final) {
      plays.proof += 1;
      lastProof = { target: 'hud', launchedAt: clock, landedAt: null };
    }
    if (!document.getElementById('fx-hud-css')) { const st = document.createElement('style'); st.id = 'fx-hud-css'; st.textContent = HUD_CSS; document.head.appendChild(st); }
    const c = css((ELEMENT[kind] || ELEMENT.king)[0]);
    const to = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const gemEl = document.createElement('div');
    gemEl.className = final ? 'fx-gem-fly final' : 'fx-gem-fly';
    gemEl.style.setProperty('--c', c);
    document.body.appendChild(gemEl);
    const mid = { x: (from.x + to.x) / 2, y: Math.max(26, Math.min(from.y, to.y) - 68) };
    const pose = (x, y, k) => `translate(${x}px, ${y}px) rotate(${final ? 45 : 0}deg) scale(${k})`;
    animateHud(gemEl, [
      { transform: pose(from.x, from.y, 0.4), opacity: 0.2 },
      { transform: pose(from.x, from.y - 30, final ? 1.25 : 1.7), opacity: 1, offset: 0.18 },
      { transform: pose(mid.x, mid.y, 1.3), opacity: 1, offset: 0.55 },
      { transform: pose(to.x, to.y, 0.7), opacity: 1 }
    ], { duration: final ? FINISHER_TIMING.gemFlight * 1000 : 620, easing: 'cubic-bezier(.45,0,.55,1)' }, { remove: true, finish: () => {
      landed += 1;
      if (final && lastProof) lastProof.landedAt = clock;
      if (target.isConnected) {
        animateHud(target, [{ scale: '1' }, { scale: '1.42', offset: 0.35, filter: 'brightness(1.45)' }, { scale: '1' }], { duration: 500, easing: 'ease-out' });
        const plus = document.createElement('div');
        plus.className = 'fx-plus';
        plus.textContent = text;
        plus.style.setProperty('--c', c);
        document.body.appendChild(plus);
        animateHud(plus, [{ left: `${to.x}px`, top: `${to.y}px`, opacity: 0 }, { left: `${to.x}px`, top: `${to.y + 22}px`, opacity: 1, offset: 0.2 }, { left: `${to.x}px`, top: `${to.y + 40}px`, opacity: 0 }], { duration: 530, easing: 'ease-out' }, { remove: true });
      }
      onLand?.();
    } });
    return true;
  }

  // 막타의 번개나 균열을 덮지 않도록 기존 입자 풀의 보석 한 점을 왕관으로 띄운다.
  function carryToCrown(from, crown, kind, onLand) {
    const duration = FINISHER_TIMING.gemFlight;
    plays.proof += 1;
    lastProof = { target: 'crown', launchedAt: clock, landedAt: null };
    spark({ x: from.x, y: from.y, z: from.z, size: square * 0.63, color: (ELEMENT[kind] || ELEMENT.king)[1],
      life: duration, total: duration, travel: { from: from.clone(), to: crown.clone() } });
    later(duration, () => {
      landed += 1;
      lastProof.landedAt = clock;
      burst(crown, kind, 9, { speed: 0.7, up: 0.55, size: 0.77, life: 0.3 });
      onLand?.();
    });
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
      stand.quaternion.copy(camera.quaternion);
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
   * 출발 칸과 접촉 칸 사이가 작품의 방향이다. 보석 운반과 포효는 타격 뒤에 순서대로 낸다.
   */
  function finisher(at, attacker, king, center = null, { word, from, onProof, onRoar } = {}) {
    plays.finisher += 1;
    last = { kind: 'finisher', element: attacker, at: clock };
    lastProof = null;
    const T = FINISHER_TIMING;
    const direction = from ? new THREE.Vector3().subVectors(at, from).setY(0) : new THREE.Vector3();
    if (direction.lengthSq() < 1e-5) direction.set(1, 0, 0);
    direction.normalize();
    const heading = Math.atan2(direction.z, direction.x);
    if (attacker === 'queen') {
      setColors(stand.material, 'queen');
      stand.material.uniforms.uMode.value = 0;
      track(stand, T.crescent, (u) => {
        stand.position.set(at.x, at.y + square * 0.7, at.z).addScaledVector(direction, square * (u - 0.65));
        screenStart.copy(stand.position).project(camera);
        screenEnd.copy(stand.position).add(direction).project(camera);
        const angle = Math.atan2(screenEnd.y - screenStart.y, (screenEnd.x - screenStart.x) * camera.aspect);
        stand.quaternion.copy(camera.quaternion);
        stand.rotateZ(angle);
        stand.scale.setScalar(square * (2.9 + u * 0.85));
        stand.material.uniforms.uT.value = u;
        stand.material.uniforms.uGain.value = 0.86 * gainScale;
      });
      // 발톱 뒤를 따라 성기게 날리고 타격 칸에 세 줄 자국을 남긴다.
      const [a, b] = ELEMENT.queen;
      const fragments = 14;
      for (let i = 0; i < fragments; i++) {
        later(T.rainFrom + (i / fragments) * T.rainFor, () => {
          const side = (Math.random() - 0.5) * square;
          const drift = square * (1.2 + Math.random());
          const life = 0.34 + Math.random() * 0.16;
          spark({ x: at.x - direction.z * side, y: at.y + square * 0.3, z: at.z + direction.x * side,
            vx: direction.x * drift, vy: square * (1.5 + Math.random()), vz: direction.z * drift,
            size: square * 0.36, life, total: life, color: i % 2 ? a : b, fall: true });
        });
      }
      ring(at, square * 1.6, 'queen', { rings: 1, dur: 0.33, gain: 0.7 });
      later(0.21, () => {
        setColors(ground.material, 'queen');
        ground.material.uniforms.uMode.value = 3;
        ground.position.set(at.x, surfaceY + 0.013, at.z);
        ground.rotation.set(-Math.PI / 2, 0, 0);
        ground.rotateZ(-heading);
        ground.scale.setScalar(square * 0.91);
        track(ground, T.mark, (u) => {
          ground.material.uniforms.uT.value = u;
          ground.material.uniforms.uGain.value = 0.75 * gainScale;
        });
      });
    } else if (attacker === 'knight') {
      lightning(at, word);
    } else {
      const mark = FINISHER_MARK[attacker] || FINISHER_MARK.king;
      setColors(ground.material, attacker);
      ground.material.uniforms.uMode.value = mark.mode;
      ground.position.set(at.x, surfaceY + 0.029, at.z);
      ground.rotation.set(-Math.PI / 2, 0, 0);
      ground.rotateZ(-heading);
      track(ground, mark.duration, (u) => {
        ground.scale.setScalar(square * mark.scale * (0.83 + 0.17 * Math.min(1, u * 4)));
        ground.material.uniforms.uT.value = u;
        ground.material.uniforms.uGain.value = 0.94 * gainScale;
      });
      later(0.08, () => burst({ x: at.x, y: surfaceY + square * 0.43, z: at.z }, attacker, mark.count,
        { heading, spread: mark.spread, speed: 1.2, up: mark.lift, life: 0.52 }));
    }
    let proofFinished = !onProof;
    let roarDue = false;
    const roarAfterProof = () => {
      if (!king || !proofFinished || !roarDue) return;
      if (lastProof) lastProof.roaredAt = clock;
      roar(king, center);
      onRoar?.();
    };
    if (onProof) later(T.gemAt, () => onProof(() => { proofFinished = true; roarAfterProof(); }));
    if (king) later(T.roarAt, () => { roarDue = true; roarAfterProof(); });
  }

  function update(dt) {
    clock += dt;
    while (timeline[0]?.at <= clock) timeline.shift().run();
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
        continue;
      }
      if (o.travel) {
        const u = 1 - o.life / o.total;
        const { from, to } = o.travel;
        p.lerpVectors(from, to, u);
        o.x = p.x; o.y = p.y + Math.sin(u * Math.PI) * square * 1.35; o.z = p.z;
      } else {
        if (o.fall) o.vy -= GRAVITY * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      }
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

  function clear() {
    timeline.length = tracks.length = live.length = 0;
    for (const [animation, { element, remove }] of hudAnimations) {
      animation.onfinish = null;
      animation.cancel();
      if (remove) element.remove();
    }
    hudAnimations.clear();
    parts.count = 0;
    for (const mesh of [parts, stand, ground, beam]) mesh.visible = false;
  }

  return {
    gem, finisher, roar, stage, streak, flyToHud, carryToCrown, lightning, update, clear,
    setGain: (k) => { gainScale = k; },
    busy: () => tracks.length > 0 || timeline.length > 0 || live.length > 0 || hudAnimations.size > 0,
    state: () => ({ plays: { ...plays }, landed, last, lastProof, hudActive: hudAnimations.size, groundMode: ground.material.uniforms.uMode.value,
      live: live.length, tracks: tracks.map((t) => t.mesh.name), queued: timeline.length, visible: [parts, stand, ground, beam].filter((m) => m.visible).map((m) => m.name) })
  };
}
