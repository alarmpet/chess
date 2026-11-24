// 실제 잡기 타점과 수의 결과에 붙는 문양. 바닥과 공중을 같은 인스턴스 메시에서 그린다.
import * as THREE from 'three';

export const SIGNATURE_WORD = { pawn: '뽁!', knight: '퍽!', bishop: '쿵!', rook: '쾅!', queen: '샤악!', king: '어흥!' };
export const SIGNATURE_SECONDS = { pawn: 0.42, knight: 0.51, bishop: 0.64, rook: 0.57, queen: 0.42, king: 0.62 };

const CONTACT = {
  pawn: { id: 0, color: 0xd38a2d, scale: 1.50 },
  knight: { id: 1, color: 0x31cbbc, scale: 1.70 },
  bishop: { id: 2, color: 0x34ba70, scale: 1.62 },
  rook: { id: 3, color: 0xe37b45, scale: 1.72 },
  queen: { id: 4, color: 0xf46caa, scale: 1.44 },
  king: { id: 5, color: 0xf8ad3f, scale: 1.82 }
};
const OUTCOME = {
  check: { id: 6, color: 0xff9037, scale: 1.46, life: 0.65 },
  mate: { id: 7, color: 0xfe525b, scale: 1.88, life: 1.16 },
  promote: { id: 8, color: 0xffc250, scale: 1.55, life: 0.82 }
};
const CAP = 12;

const VERTEX = `
  attribute vec3 aCenter;
  attribute vec4 aShape;
  attribute vec4 aPaint;
  varying vec2 vPoint;
  varying vec3 vColor;
  varying float vKind;
  varying float vAge;
  varying float vStill;

  void main() {
    vPoint = uv * 2.0 - 1.0;
    vColor = aPaint.rgb;
    vStill = aPaint.a;
    vAge = aShape.z;
    vKind = aShape.w;
    float s = sin(aShape.x), c = cos(aShape.x);
    vec2 offset = position.xy * aShape.y;
    if (vKind > 8.5) {
      vec4 view = modelViewMatrix * vec4(aCenter, 1.0);
      float flip = cos(aShape.x) * viewMatrix[0].x + sin(aShape.x) * viewMatrix[2].x;
      view.xy += vec2(offset.x * (vKind < 9.5 && flip < 0.0 ? -1.0 : 1.0), offset.y);
      gl_Position = projectionMatrix * view;
    } else {
      vec3 at = aCenter + vec3(offset.x * c - offset.y * s, 0.0, offset.x * s + offset.y * c);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
    }
  }`;

const FRAGMENT = `
  varying vec2 vPoint;
  varying vec3 vColor;
  varying float vKind;
  varying float vAge;
  varying float vStill;

  float stroke(float distance, float width) {
    return 1.0 - smoothstep(width * 0.52, width, distance);
  }
  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
  }
  float line(vec2 p, vec2 a, vec2 b, float width) {
    return stroke(segment(p, a, b), width);
  }
  vec2 turn(vec2 p, float a) {
    float c = cos(a), s = sin(a);
    return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  float leaf(vec2 p) {
    return 1.0 - smoothstep(0.78, 1.0, length(vec2(p.x * 3.7, p.y * 10.0)));
  }

  void main() {
    vec2 p = vPoint;
    float t = mix(vAge, 0.3, vStill);
    float r = length(p);
    float angle = atan(p.y, p.x);
    float ink = 0.0;
    float shine = 0.0;
    if (vKind < 0.5) {                         // 미어캣 · 비스듬히 찍힌 두 흙 자국
      vec2 a = p - vec2(-0.36, 0.38);
      vec2 b = p - vec2(0.47, -0.31);
      ink = max(stroke(length(a * vec2(0.72, 1.1)), 0.27), stroke(length(b * vec2(0.68, 1.2)), 0.24));
      for (int i = 0; i < 5; i++) {
        float k = float(i);
        vec2 pos = vec2(0.23 + k * 0.15, 0.59 - mod(k * 0.37, 1.0)) * (0.76 + t * 0.3);
        shine = max(shine, stroke(length(p - pos), 0.095 - k * 0.01));
      }
    } else if (vKind < 1.5) {                  // 캥거루 · 두 발이 스친 꺾인 잔상
      vec2 q = vec2(p.x, abs(p.y));
      ink = line(q, vec2(-0.79, 0.66), vec2(0.29, 0.51), 0.135);
      ink = max(ink, line(q, vec2(0.29, 0.51), vec2(0.81, 0.17), 0.135));
      shine = line(q, vec2(-0.12, 0.60), vec2(0.78, 0.24), 0.042);
    } else if (vKind < 2.5) {                  // 판다 · 옥색 대나무 잎 인장
      for (int i = 0; i < 6; i++) {
        vec2 q = turn(p, float(i) * 1.0472 + 0.40 + t * 0.55) - vec2(0.69, 0.0);
        ink = max(ink, leaf(turn(q, 0.46)));
      }
      shine = stroke(abs(r - 0.54), 0.065) * 0.8;
    } else if (vKind < 3.5) {                  // 코뿔소 · 돌진 축을 따라 갈라진 판
      vec2 a = vec2(-0.91, -0.04), b = vec2(-0.25, 0.16), c = vec2(0.18, -0.15), d = vec2(0.88, 0.05);
      float seam = min(segment(p, a, b), min(segment(p, b, c), segment(p, c, d)));
      ink = max(stroke(seam, 0.14), max(line(p, b, vec2(-0.10, 0.78), 0.11), line(p, c, vec2(0.63, -0.68), 0.11)));
      shine = stroke(seam, 0.041) * (1.0 - smoothstep(0.12, 0.82, t));
    } else if (vKind < 4.5 || (vKind > 8.5 && vKind < 9.5)) {  // 호랑이 · 진행 방향 세 줄
      for (int i = 0; i < 3; i++) {
        float j = float(i - 1);
        vec2 q = vec2(p.x, p.y - j * 0.37 - p.x * 0.26 + p.x * p.x * 0.18);
        float cutoff = 1.0 - smoothstep(0.37, 0.94 - abs(j) * 0.11, abs(q.x));
        ink = max(ink, stroke(abs(q.y), 0.14) * cutoff);
        shine = max(shine, stroke(abs(q.y), 0.045) * cutoff);
      }
    } else if (vKind < 5.5) {                  // 사자 · 갈기 달린 포효 파장
      float ridge = 0.71 + 0.10 * cos(angle * 10.0);
      ink = stroke(abs(r - ridge), 0.13);
      shine = stroke(abs(r - 0.54), 0.065) * (0.65 + 0.35 * cos(angle * 4.0));
    } else if (vKind < 6.5) {                  // 체크 · 킹 칸 안을 향한 모서리 네 개
      vec2 q = abs(p);
      float inset = 0.76 - t * 0.11;
      vec2 corner = vec2(inset);
      float mark = min(segment(q, vec2(0.37, inset), corner), segment(q, corner, vec2(inset, 0.37)));
      ink = stroke(mark, 0.092);
      shine = stroke(mark, 0.038);
    } else if (vKind < 7.5) {                  // 메이트 · 갈라지고 닫히는 왕관 인장
      float gap = smoothstep(0.04, 0.21, abs(cos(angle * 3.0)));
      ink = stroke(abs(r - (0.93 - t * 0.18)), 0.16) * gap;
      vec2 q = vec2(abs(p.x), p.y);
      shine = max(line(q, vec2(0.0, 0.38), vec2(0.34, 0.12), 0.092), line(q, vec2(0.34, 0.12), vec2(0.57, 0.37), 0.083));
      shine = max(shine, line(q, vec2(0.57, 0.37), vec2(0.42, -0.29), 0.083));
      shine = max(shine, line(q, vec2(0.0, -0.29), vec2(0.42, -0.29), 0.075));
    } else if (vKind < 8.5) {                  // 승급 · 새 기물 아래 왕국 인장
      vec2 q = abs(turn(p, 0.19 + t * 0.32));
      ink = stroke(abs(q.x + q.y - 0.96), 0.10);
      shine = stroke(abs(r - 0.58), 0.055) * (0.7 + 0.3 * cos(angle * 4.0));
    } else {                                  // 승급 · 새 기물의 좌우를 타고 오르는 빛
      float spread = 0.54 - p.y * 0.16;
      ink = stroke(abs(abs(p.x) - spread), 0.153) * (1.0 - smoothstep(0.11, 0.92, abs(p.y)));
      float peak = -0.63 + t * 1.53;
      vec2 q = vec2(abs(p.x) - (0.54 - peak * 0.16), (p.y - peak) * 0.70);
      shine = stroke(length(q), 0.16);
    }
    float fade = 1.0 - smoothstep(0.36, 1.0, vAge);
    float alpha = max(ink * 0.87, shine) * fade;
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(mix(vColor * 0.52, mix(vColor, vec3(1.0), 0.58), shine), alpha);
    #include <colorspace_fragment>
  }`;

export function createSignatureFx(scene, { surfaceY, square }) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry().copy(plane);
  plane.dispose();
  const attribute = (size) => new THREE.InstancedBufferAttribute(new Float32Array(CAP * size), size).setUsage(THREE.DynamicDrawUsage);
  const center = attribute(3), shape = attribute(4), paint = attribute(4);
  geo.setAttribute('aCenter', center);
  geo.setAttribute('aShape', shape);
  geo.setAttribute('aPaint', paint);
  geo.instanceCount = 0;
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  material.userData.outlineParameters = { visible: false };
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'signature-marks';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 14;
  scene.add(mesh);

  const live = [];
  let enabled = true;
  let lastCapture = null, lastOutcome = null;

  function draw() {
    for (const [i, mark] of live.entries()) {
      const t = mark.age / mark.life;
      const expand = mark.still ? 1 : 0.81 + 0.19 * (1 - (1 - t) ** 3);
      center.setXYZ(i, mark.x, mark.y, mark.z);
      shape.setXYZW(i, mark.yaw, square * mark.scale * expand, t, mark.id);
      paint.setXYZW(i, mark.color.r, mark.color.g, mark.color.b, Number(mark.still));
    }
    geo.instanceCount = live.length;
    mesh.visible = live.length > 0;
    center.needsUpdate = shape.needsUpdate = paint.needsUpdate = true;
  }

  function add(profile, details, { id = profile.id, scale = profile.scale, y = surfaceY + 0.024 } = {}) {
    if (live.length >= CAP) live.shift();
    live.push({ ...details, id, y, scale, age: 0, color: new THREE.Color(profile.color) });
  }

  function play(pos, role, from, { still = false } = {}) {
    if (!enabled || !Object.hasOwn(CONTACT, role)) return false;
    const profile = CONTACT[role];
    const yaw = from ? Math.atan2(pos.z - from.z, pos.x - from.x) : 0;
    lastCapture = { kind: 'capture', role, x: pos.x, z: pos.z, yaw, still, life: still ? 0.23 : SIGNATURE_SECONDS[role] };
    add(profile, lastCapture);
    if (role === 'queen' && !still) add(profile, lastCapture, { id: 9, scale: 1.8, y: surfaceY + square * 0.95 });
    draw();
    return true;
  }

  function outcome(kind, pos, { role, still = false, color } = {}) {
    if (!Object.hasOwn(OUTCOME, kind)) return false;
    const profile = OUTCOME[kind];
    const tint = kind === 'promote' && Object.hasOwn(CONTACT, role) ? CONTACT[role].color : (color ?? profile.color);
    lastOutcome = { kind, role, x: pos.x, z: pos.z, yaw: 0, still, life: still ? 0.38 : profile.life };
    add({ ...profile, color: tint }, lastOutcome);
    if (kind === 'promote' && !still) add({ ...profile, color: tint }, lastOutcome, { id: 10, scale: 2.1, y: surfaceY + square * 0.90 });
    draw();
    return true;
  }

  function update(dt) {
    if (!live.length) return;
    for (let i = live.length - 1; i >= 0; i--) {
      live[i].age += dt;
      if (live[i].age >= live[i].life) live.splice(i, 1);
    }
    draw();
  }

  function clear() {
    live.length = 0;
    lastCapture = lastOutcome = null;
    draw();
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    if (!enabled) {
      for (let i = live.length - 1; i >= 0; i--) if (live[i].kind === 'capture') live.splice(i, 1);
      draw();
    }
  }

  return { play, outcome, update, clear, setEnabled, isEnabled: () => enabled,
    state: () => ({ lastCapture, lastOutcome, active: live.map(({ kind, role, age, still }) => ({ kind, role, age, still })) }) };
}
