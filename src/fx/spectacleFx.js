// 결정타 스펙터클(2026-11-23). 레퍼런스(삼국지 광고 22초, docs/research/agent-rounds/2026-11-22-skill-fx/ANALYSIS.md)의
// 「기 모으기 → 터짐 → 판 절반~전체를 덮는 원소 → 판에 남는 흔적」을 우리 동물 여섯에 옮긴다. 그림 · 문양 · 소리는 가져오지 않았다.
//
// 짜임(fable-showcase-playbook 기법 5 「시간의 순수 함수」): 화면은 render(t) 하나가 정한다 — 상태가 없어서 어느 시각이든
// 그대로 다시 그릴 수 있고(scrub), 검증 스크립트가 t 를 찍어 가며 캡처한다. 입자도 번호와 t 로만 자리를 낸다.
//
// 메시 다섯(쉴 때 전부 숨김 = 드로우콜 0, 터질 때 +5):
//   dim    화면 전체를 어둡게(원소가 크림색 판에 묻히지 않게 — 11-22 첫 판의 교훈). 더하기 합성인 나머지가 이 위에서 빛난다
//   floor  판보다 큰 바닥 원판: 기 모으기 고리 · 충격 고리 · 흔적(젖은 판 · 그을음 · 문양)
//   main   세로 판: 해일 벽 · 번개 · 발톱 초승달 · 빛기둥 · 별 회오리 · 갈기
//   spirit 공격한 동물의 초상이 빛으로 솟는다(수호령) — 슬롯 초상 그림을 채도로 오려 원소 색으로 태운다
//   parts  입자 160(InstancedMesh 하나)
// 색은 톤매핑 전 선형 1.5 를 넘겨 화면 보정의 빛 번짐을 탄다(postFx bloomThreshold 1.5).
import * as THREE from 'three';
import { fxRand } from './fxRandom.js';

/** 한 번의 길이(초)와 박자. charge 까지 기 모으기, burst 에서 터짐, 그 뒤 원소, tail 부터 흔적만. */
export const SPECTACLE = { total: 2.6, charge: 0.45, burst: 0.55, tail: 1.7 };
/** 멈춤 · 정점의 길이(초). hold 는 터지기 전, attack 은 정점까지, decay 는 정점이 식는 시간 상수. */
export const SPECTACLE_BEAT = { hold: 0.09, attack: 0.03, decay: 0.09 };
/** 손으로 맞추는 값(밝기 · 어둠). 1.5 를 넘는 선형 밝기만 빛 번짐을 탄다 — 밝은 쪽(hi)만 넘기게 둔다. */
export const SPECTACLE_LOOK = { dim: 0.78, floor: 0.95, floorGain: 0.85, main: 1.25, mainGain: 1.0, spirit: 1.3, spiritGain: 0.62, parts: 1.7, hi: 1.5 };
const KINDS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const MODE = Object.fromEntries(KINDS.map((k, i) => [k, i]));
/** 원소 색(선형, HDR 로 올려 쓴다): [깊은 색, 밝은 색] */
const TONE = {
  pawn: [0xffa000, 0xfff0b0],
  knight: [0xffc400, 0xffffff],
  bishop: [0x18c964, 0xeaffd0],
  rook: [0x0aa0ff, 0xd8f6ff],
  queen: [0xff2f6e, 0xffd0a8],
  king: [0xff8a00, 0xfff2b0]
};
const PORTRAIT = { pawn: 'meerkat', knight: 'kangaroo', bishop: 'panda', rook: 'rhino', queen: 'tiger' };
const N = 160;

const GLSL = `
  float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  float sat(float x) { return clamp(x, 0.0, 1.0); }
`;
const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// 세로 판: 해일(uK 3)은 위로 갈수록 진행 방향(+z)으로 휘어 물마루가 말리고, 가로로 출렁인다
const VERT_MAIN = `uniform float uK; uniform float uT; uniform float uB; varying vec2 vUv;
  void main() { vUv = uv; vec3 p = position;
    if (uK > 2.5 && uK < 3.5) { float y = uv.y; p.z += (y * y * 0.55 + sin(uv.x * 9.0 + uT * 30.0) * 0.05 * y) * (0.4 + 0.6 * smoothstep(0.0, 0.4, uB)); p.y -= y * y * 0.12; }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const VERT_SCREEN = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG_DIM = `
  uniform float uDim; uniform vec3 uTint; varying vec2 vUv;
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float edge = smoothstep(0.2, 1.3, length(q));
    gl_FragColor = vec4(uTint * 0.06, uDim * (0.72 + 0.28 * edge));
  }`;

// 바닥: uv 가운데가 원점, 반지름 1 = 원판 끝. uK 종류, uT 0~1(전체 진행), uC 기 모으기 0~1, uB 터진 뒤 0~1
const FRAG_FLOOR = `
  uniform float uK; uniform float uT; uniform float uC; uniform float uB; uniform float uGain; uniform vec3 uA; uniform vec3 uHi; uniform vec2 uDir; uniform sampler2D uVfx; uniform float uHasVfx;
  uniform float uI; uniform float uH;
  varying vec2 vUv;
  ${GLSL}
  // 타격 정점의 실루엣(TS-2, 11-30): 동물마다 다른 날카로운 꼴 — 빛 번짐 없이도 무엇인지 읽히게(threejs-aaa-vfx-builder 법칙 1 · 3).
  // 반지름 r 이 이 값 안이면 꼴의 안쪽. ang 는 진행 방향(uDir) 기준.
  float spikes(float ang, float n, float inner, float outer, float sharp) { return mix(inner, outer, pow(max(abs(cos(ang * n * 0.5)), 1e-4), sharp)); }
  float impactShape(vec2 q, float k, float grow) {
    vec2 d = normalize(uDir + vec2(1e-5));
    vec2 pr = vec2(dot(q, d), dot(q, vec2(-d.y, d.x))) / max(grow, 0.05);
    float r = length(pr), ang = atan(pr.y, pr.x);
    float edge;
    if (k < 0.5) edge = spikes(ang + 1.5708, 5.0, 0.07, 0.2, 3.0) - r;                          // 미어캣: 다섯 갈래 별
    else if (k < 1.5) edge = 0.036 * (1.0 - abs(pr.x) / 0.3) - abs(pr.y);                        // 캥거루: 진행 방향 창 한 자루(양 끝이 뾰족)
    else if (k < 2.5) edge = max(min(0.045 - abs(pr.y), 0.2 - abs(pr.x)), min(0.045 - abs(pr.x), 0.2 - abs(pr.y)));   // 판다: 굵은 십자
    else if (k < 3.5) edge = min(0.035 - abs(length(pr + vec2(0.12, 0.0)) - 0.2), pr.x + 0.04);   // 코뿔소: 진행 쪽으로 솟은 물마루 초승달
    else if (k < 4.5) { float c = 1.0; for (int i = 0; i < 3; i++) { float off = (float(i) - 1.0) * 0.08; c = min(c, abs(pr.y * 0.94 + pr.x * 0.34 - off)); } edge = min(0.022 - c, 0.22 - abs(pr.x)); }   // 호랑이: 비스듬한 발톱 세 줄
    else edge = spikes(ang, 12.0, 0.1, 0.22, 6.0) - r;                                          // 사자: 열두 갈래 갈기 해
    return edge;
  }
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float r = length(q), ang = atan(q.y, q.x);
    float a = 0.0; float hot = 0.0;
    // 기 모으기: 가운데로 조여드는 고리 둘 + 도는 살
    float c1 = smoothstep(0.035, 0.0, abs(r - (0.55 - 0.4 * uC)));
    float c2 = smoothstep(0.02, 0.0, abs(r - (0.34 - 0.26 * uC)));
    float spokes = smoothstep(0.75, 1.0, cos(ang * 8.0 - uT * 26.0)) * smoothstep(0.6, 0.1, r) * smoothstep(0.02, 0.12, r);
    a += (c1 + c2 * 0.8 + spokes * 0.5) * uC * (1.0 - smoothstep(0.0, 0.25, uB)) * (1.0 - 0.75 * uH);   // 터지기 직전 멈춤(uH): 고리가 숨을 죽인다
    // 타격 정점: 날카로운 꼴 + 밝은 테두리(uI 는 터지는 순간 1 로 솟았다 빨리 진다)
    if (uI > 0.001) {
      float e = impactShape(q, uK, 0.75 + 0.45 * (1.0 - uI));
      float fill = smoothstep(-0.006, 0.006, e);
      float rim = smoothstep(0.03, 0.0, abs(e)) ;
      a += (fill * 0.85 + rim * 0.6) * uI; hot += (fill * 0.9 + rim) * uI;
    }
    // 터짐: 충격 고리 셋이 원판 끝까지
    for (int i = 0; i < 3; i++) {
      float t = sat(uB * 1.9 - float(i) * 0.22);
      float w = 0.05 + 0.07 * (1.0 - t);
      float ring = smoothstep(w, 0.0, abs(r - t * 0.98)) * (1.0 - t) * step(0.001, t);
      a += ring; hot += ring * 0.6;
    }
    // 종류별 문양 · 흔적 (uB 가 오르며 나타나고 끝에서 옅어진다)
    float show = smoothstep(0.02, 0.2, uB) * (1.0 - smoothstep(0.78, 1.0, uT));
    float n = fbm(q * 5.0 + uT * 1.5);
    float maskSample = uHasVfx > 0.5 ? texture2D(uVfx, vUv).r : 0.0;
    if (uK < 0.5) {            // 미어캣: 별 발자국이 소용돌이로
      float arm = smoothstep(0.55, 1.0, cos(ang * 5.0 + r * 11.0 - uT * 9.0));
      a += arm * smoothstep(0.75, 0.15, r) * show * 0.9;
    } else if (uK < 1.5) {     // 캥거루: 그을린 균열 + 번개 텍스처 마스크
      float crack = smoothstep(0.86, 1.0, cos(ang * 7.0 + n * 3.0)) * smoothstep(0.9, 0.05, r);
      float scorch = smoothstep(0.5, 0.0, r) * (0.5 + 0.5 * n);
      a += (crack * 1.2 + scorch * 0.6 + maskSample * 0.85) * show; hot += (crack + maskSample * 0.65) * show;
    } else if (uK < 2.5) {     // 판다: 겹 고리 법진 + 성스러운 문양 마스크
      float rings = smoothstep(0.02, 0.0, abs(r - 0.82)) + smoothstep(0.014, 0.0, abs(r - 0.74)) + smoothstep(0.02, 0.0, abs(r - 0.46));
      float ticks = smoothstep(0.8, 1.0, cos(ang * 24.0 + uT * 3.0)) * step(0.74, r) * step(r, 0.82);
      float leaves = smoothstep(0.7, 1.0, cos(ang * 6.0 - uT * 2.0)) * smoothstep(0.72, 0.5, r) * smoothstep(0.44, 0.5, r);
      vec2 p = q; float pad = smoothstep(0.2, 0.17, length(p - vec2(0.0, -0.06)));
      for (int i = 0; i < 4; i++) { float f = float(i) - 1.5; pad += smoothstep(0.085, 0.065, length(p - vec2(f * 0.13, 0.17 - abs(f) * 0.035))); }
      a += (rings + ticks * 0.8 + leaves * 0.7 + pad * 0.9 + maskSample * 0.75) * show; hot += (pad * 0.5 + maskSample * 0.45) * show;
    } else if (uK < 3.5) {     // 코뿔소: 판 전체가 젖는다 — 방향을 따라 밀려 가는 물결 + 잔물결
      float along = dot(q, uDir);
      float front = smoothstep(0.05, 0.0, abs(along - (uB * 2.4 - 1.1)));
      float wet = smoothstep(uB * 2.4 - 1.1, uB * 2.4 - 1.6, along) * smoothstep(1.0, 0.7, r);
      float ripple = 0.5 + 0.5 * sin(r * 34.0 - uT * 22.0 + n * 4.0);
      a += (front * 0.9 + wet * (0.12 + 0.22 * ripple * n)) * show; hot += front * show * 0.7;
    } else if (uK < 4.5) {     // 호랑이: 발톱 세 줄 + 베기 마스크
      vec2 d = uDir; vec2 pr = vec2(dot(q, d), dot(q, vec2(-d.y, d.x)));
      float claws = 0.0;
      for (int i = 0; i < 3; i++) { float off = (float(i) - 1.0) * 0.16; float taper = smoothstep(0.85, 0.0, abs(pr.x)); claws += smoothstep(0.045 * taper + 0.004, 0.0, abs(pr.y - off - 0.05 * sin(pr.x * 3.0))) * taper; }
      float reveal = smoothstep(uB * 2.6 - 1.0, uB * 2.6 - 1.3, pr.x);
      a += (claws * reveal * 1.4 + maskSample * reveal * 0.85) * show; hot += (claws + maskSample * 0.65) * reveal * show;
    } else {                   // 사자: 갈기 살이 판 끝까지
      float rays = smoothstep(0.35, 1.0, cos(ang * 12.0 + n * 2.0));
      a += rays * smoothstep(0.95, 0.1, r) * smoothstep(0.05, 0.2, r) * show * 0.4;
    }
    a = sat(a) * smoothstep(1.0, 0.86, r) * uGain;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uA, uHi, sat(hot + a * 0.35)) * a, a);
  }`;

// 세로 판: uv x 가로 0~1, y 아래 0 ~ 위 1
const FRAG_MAIN = `
  uniform float uK; uniform float uT; uniform float uB; uniform float uGain; uniform vec3 uA; uniform vec3 uHi; uniform float uSeed; uniform float uFoot;
  varying vec2 vUv;
  ${GLSL}
  float bolt(vec2 uv, float seed, float width) {
    float y = uv.y * 7.0;
    float off = (vn(vec2(y, seed)) - 0.5) * 0.34 + (vn(vec2(y * 3.1, seed + 9.0)) - 0.5) * 0.1;
    float x = abs(uv.x - 0.5 - off * (0.25 + 0.75 * uv.y));
    return smoothstep(width, 0.0, x) + 0.5 * smoothstep(width * 9.0, 0.0, x);
  }
  void main() {
    vec2 uv = vUv; vec2 q = uv * 2.0 - 1.0;
    float a = 0.0; float hot = 0.0;
    if (uK < 0.5) {            // 미어캣: 별 회오리 기둥
      float tw = uv.y * 6.0 - uT * 14.0;
      float band = smoothstep(0.16, 0.0, abs(q.x - 0.55 * (1.0 - uv.y * 0.5) * sin(tw))) + smoothstep(0.16, 0.0, abs(q.x - 0.55 * (1.0 - uv.y * 0.5) * sin(tw + 3.14)));
      a = band * smoothstep(1.0, 0.25, uv.y) * smoothstep(0.0, 0.08, uv.y) * smoothstep(0.0, 0.25, uB) * (1.0 - smoothstep(0.6, 1.0, uB));
      hot = band * 0.4;
    } else if (uK < 1.5) {     // 캥거루: 하늘에서 내리꽂는 번개 세 발(0.0 · 0.3 · 0.6 에 켜진다)
      for (int i = 0; i < 3; i++) {
        float t0 = float(i) * 0.3; float e = uB - t0;
        float env = step(0.0, e) * (1.0 - smoothstep(0.0, 0.26, e)) * (0.65 + 0.35 * step(0.5, fract(e * 31.0)));
        float sd = uSeed + float(i) * 17.0;
        float b = bolt(uv, sd, 0.03 + 0.02 * float(i == 2));
        vec2 bu = vec2((uv.x - 0.5) * 1.6 + 0.5 + (float(i) - 1.0) * 0.16, uv.y);
        float br = bolt(bu, sd + 4.0, 0.008) * smoothstep(0.75, 0.3, uv.y) * 0.6;
        a += (b + br) * env; hot += b * env;
      }
      a *= smoothstep(0.0, 0.03, uv.y);
    } else if (uK < 2.5) {     // 판다: 빛기둥 + 올라가는 대나무 잎 줄
      float col = smoothstep(0.34, 0.0, abs(q.x)) ; float core = smoothstep(0.1, 0.0, abs(q.x));
      float streak = smoothstep(0.6, 1.0, vn(vec2(q.x * 9.0, uv.y * 3.0 - uT * 7.0)));
      float env = smoothstep(0.0, 0.18, uB) * (1.0 - smoothstep(0.55, 1.0, uB));
      a = (col * (0.45 + 0.55 * streak) + core * 0.8) * smoothstep(1.0, 0.55, uv.y) * env; hot = core * env;
    } else if (uK < 3.5) {     // 코뿔소: 해일 벽 — 물마루가 말리고 흰 거품, 몸은 반투명 청록
      float n = fbm(vec2(uv.x * 5.0 + uT * 1.2, uv.y * 3.0 - uT * 2.5));
      float crest = 0.62 + 0.2 * sin(uv.x * 9.0 + uT * 5.0) * 0.5 + 0.16 * n;
      float rise = smoothstep(0.0, 0.3, uB) * (1.0 - 0.55 * smoothstep(0.7, 1.0, uB));
      crest *= rise;
      float body = smoothstep(crest, crest - 0.06, uv.y);
      float foam = smoothstep(0.09, 0.0, abs(uv.y - crest)) + smoothstep(0.7, 1.0, n) * body * 0.5;
      float curl = smoothstep(0.05, 0.0, abs(uv.y - crest + 0.1 + 0.03 * sin(uv.x * 30.0 + uT * 9.0))) * 0.6;
      float side = smoothstep(0.0, 0.22, uv.x) * smoothstep(1.0, 0.78, uv.x) * (0.75 + 0.25 * n);   // 11-30: 0.07 은 화면에 세로 직선으로 끊겼다
      a = (body * (0.42 + 0.25 * n) + foam + curl) * side * (1.0 - smoothstep(0.85, 1.0, uB)); hot = foam + curl;
    } else if (uK < 4.5) {     // 호랑이: 불타는 초승달 셋이 쓸고 지나간다
      float r = length(q), ang = atan(q.y, q.x);
      float sweep = smoothstep(-0.1, 0.1, mix(-2.4, 2.9, sat(uB * 1.7)) - ang);
      float n = fbm(vec2(ang * 3.0, r * 6.0 - uT * 6.0));
      for (int i = 0; i < 3; i++) {
        float rr = 0.9 - float(i) * 0.21; float w = 0.13 - float(i) * 0.02;
        float arc = smoothstep(w, 0.0, abs(r - rr + 0.05 * n)) * smoothstep(-2.6, -1.9, ang) * smoothstep(2.9, 2.0, ang);
        a += arc; hot += arc * smoothstep(w * 0.4, 0.0, abs(r - rr + 0.05 * n));
      }
      a *= sweep * (1.0 - smoothstep(0.6, 0.98, uB)) * (0.75 + 0.6 * n);
    } else {                   // 사자: 타오르는 갈기 — 살이 불꽃처럼 흔들린다
      float r = length(q), ang = atan(q.y, q.x);
      float n = fbm(vec2(ang * 4.0, r * 4.0 - uT * 5.0));
      float spikes = 0.5 + 0.5 * cos(ang * 16.0 + n * 3.0);
      float edge = (0.5 + 0.42 * spikes) * smoothstep(0.0, 0.3, uB);
      float body = smoothstep(edge, edge - 0.2, r) * smoothstep(0.16, 0.36, r);
      a = body * (0.6 + 0.6 * n) * (1.0 - smoothstep(0.7, 1.0, uB)); hot = smoothstep(0.5, 0.2, r) * body;
    }
    // 판에 서는 판(uFoot 1)은 밑동을 흐린다 — 판 위에 가로 직선이 남지 않게(TS-3, 깊이 텍스처 대신 높이로)
    a *= mix(1.0, smoothstep(0.0, 0.16, uv.y), uFoot);
    a = sat(a) * uGain;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uA, uHi, sat(hot)) * a, a);
  }`;

// 수호령: 초상 그림을 채도로 오려(배경은 회색) 원소 빛으로. 아래에서 위로 타오르며 나타나고 불꽃 가장자리로 흩어진다
const FRAG_SPIRIT = `
  uniform sampler2D uMap; uniform float uT; uniform float uB; uniform float uGain; uniform vec3 uA; uniform vec3 uHi; uniform float uHas;
  varying vec2 vUv;
  ${GLSL}
  void main() {
    vec2 uv = vUv;
    float n = fbm(vec2(uv.x * 6.0, uv.y * 5.0 - uT * 4.0));
    uv.x += (n - 0.5) * 0.035 * (0.4 + uv.y);
    vec4 tx = texture2D(uMap, uv);
    float mx = max(tx.r, max(tx.g, tx.b)), mn = min(tx.r, min(tx.g, tx.b));
    float chroma = mx - mn;
    float lum = dot(tx.rgb, vec3(0.3, 0.59, 0.11));
    // 투명 PNG/WebP 초상은 알파를 직접 쓰고, 불투명 옛 그림은 채도/어둠으로 오려 낸다
    float fig = tx.a < 0.98
      ? smoothstep(0.08, 0.65, tx.a) * (0.4 + 0.6 * max(smoothstep(0.07, 0.2, chroma), lum))
      : max(smoothstep(0.07, 0.2, chroma), smoothstep(0.5, 0.28, lum));
    vec2 q = vUv * 2.0 - 1.0;
    float mask = smoothstep(1.0, 0.72, length(q * vec2(1.0, 0.92)));
    float appear = smoothstep(uB * 1.5 - 0.15, uB * 1.5 - 0.5, vUv.y - n * 0.2);      // 아래부터 차오른다
    float fade = 1.0 - smoothstep(0.62, 1.0, uB);
    float a = fig * mask * appear * fade * uHas;
    float aura = smoothstep(1.05, 0.2, length(q)) * (0.35 + 0.65 * n) * 0.35 * smoothstep(0.0, 0.3, uB) * fade;   // 뒤의 불빛
    vec3 col = mix(uA, uHi, sat(lum * 1.25)) * (0.55 + lum);
    float o = sat(a + aura) * uGain;
    if (o < 0.004) discard;
    gl_FragColor = vec4((col * a + uA * aura) * uGain, o);
  }`;

function mat(frag, uniforms, { vert = VERT, blending = THREE.AdditiveBlending } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, blending, side: THREE.DoubleSide, fog: false, toneMapped: false
  });
  m.userData = { outlineParameters: { visible: false } };
  return m;
}
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.85)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const hash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * scene · camera 에 얹는다. square = 칸 한 변, surfaceY = 판 윗면, artBase = 슬롯 초상 폴더.
 * play({ kind, at, from }) 로 시작하고 update(dt) 가 시간을 민다. scrub(t) 는 그 시각의 화면을 그대로 그린다(확인용).
 */
export function createSpectacleFx(scene, camera, { square = 0.34, surfaceY = 0, artBase = './packs/legend/slot/' } = {}) {
  const half = square * 4;
  const add = (m, order) => { m.visible = false; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const U = () => ({ uK: { value: 0 }, uT: { value: 0 }, uC: { value: 0 }, uB: { value: 0 }, uGain: { value: 1 }, uA: { value: new THREE.Color() }, uHi: { value: new THREE.Color() }, uDir: { value: new THREE.Vector2(1, 0) }, uSeed: { value: 0 }, uVfx: { value: null }, uHasVfx: { value: 0 }, uI: { value: 0 }, uH: { value: 0 }, uFoot: { value: 0 } });
  const dim = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(FRAG_DIM, { uDim: { value: 0 }, uTint: { value: new THREE.Color() } }, { vert: VERT_SCREEN, blending: THREE.NormalBlending })), 30);
  dim.name = 'spectacle-dim';
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(FRAG_FLOOR, U())), 31);
  floor.name = 'spectacle-floor';
  floor.rotation.x = -Math.PI / 2;
  const spirit = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(FRAG_SPIRIT, { ...U(), uMap: { value: null }, uHas: { value: 0 } })), 32);
  spirit.name = 'spectacle-spirit';
  const main = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 12), mat(FRAG_MAIN, U(), { vert: VERT_MAIN })), 33);
  main.name = 'spectacle-main';
  const pMat = new THREE.MeshBasicMaterial({ map: dotTexture(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  pMat.userData = { outlineParameters: { visible: false } };
  const parts = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), pMat, N), 34);
  parts.name = 'spectacle-parts';
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const meshes = [dim, floor, spirit, main, parts];

  const portraits = {};
  const vfxMasks = {};
  const VFX_MASK = { knight: 'vfx-bolt', bishop: 'vfx-seal', queen: 'vfx-slash' };
  const uiBase = artBase.replace(/\/slot\/?$/, '/ui/');
  const loader = new THREE.TextureLoader();
  function portrait(kind) {
    const name = PORTRAIT[kind];
    if (!name) return null;
    if (!portraits[kind]) { portraits[kind] = loader.load(`${artBase}${name}.webp`); portraits[kind].colorSpace = THREE.SRGBColorSpace; }
    return portraits[kind];
  }
  function vfxMask(kind) {
    const name = VFX_MASK[kind];
    if (!name) return null;
    if (!vfxMasks[kind]) { vfxMasks[kind] = loader.load(`${uiBase}${name}.webp`); }
    return vfxMasks[kind];
  }
  for (const k of KINDS) { portrait(k); vfxMask(k); }   // 미리 받아 둔다(슬롯이 이미 받은 그림이라 캐시에서 온다)

  let cur = null;      // { kind, at, from, dir, seed }
  let clock = 0;
  let plays = 0;
  let gain = 1;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  const cA = new THREE.Color();
  const cHi = new THREE.Color();
  const right = new THREE.Vector3();
  const yaw = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);

  function setTone(m, kind, boost) {
    cA.set(TONE[kind][0]).convertSRGBToLinear().multiplyScalar(boost);
    cHi.set(TONE[kind][1]).convertSRGBToLinear().multiplyScalar(boost * SPECTACLE_LOOK.hi);
    m.uniforms.uA.value.copy(cA);
    m.uniforms.uHi.value.copy(cHi);
  }

  /** 시각 t(초)의 화면. 상태를 읽지 않는다 — cur 와 t 만으로 정해진다. */
  function render(t) {
    if (!cur || t < 0 || t >= SPECTACLE.total) { for (const m of meshes) m.visible = false; parts.count = 0; return; }
    const { kind, at, from, dir, seed } = cur;
    const k = MODE[kind];
    const T = t / SPECTACLE.total;
    const C = ease(t / SPECTACLE.charge);                                   // 기 모으기
    const B = Math.min(1, Math.max(0, (t - SPECTACLE.burst) / (SPECTACLE.tail - SPECTACLE.burst)));   // 터진 뒤 원소
    const B2 = Math.min(1, Math.max(0, (t - SPECTACLE.burst) / (SPECTACLE.total - SPECTACLE.burst)));  // 흔적까지
    const out = 1 - ease((t - (SPECTACLE.total - 0.35)) / 0.35);
    // 5박자의 「멈춤 → 정점」(threejs-aaa-vfx-builder 법칙 2): 터지기 HOLD 초 전부터 숨을 죽이고, 터지는 순간 1~3프레임에 솟는다
    const hold = t < SPECTACLE.burst ? ease((t - (SPECTACLE.burst - SPECTACLE_BEAT.hold)) / SPECTACLE_BEAT.hold) : 0;
    const since = t - SPECTACLE.burst;
    const impact = since < 0 ? 0 : Math.min(1, since / SPECTACLE_BEAT.attack) * Math.exp(-Math.max(0, since - SPECTACLE_BEAT.attack) / SPECTACLE_BEAT.decay);
    // 어둠: 기 모으기 동안 내려앉고 끝에서 걷힌다. 터지는 순간 살짝 밝아졌다 다시(번쩍임 대신)
    dim.visible = true;
    const flash = Math.exp(-Math.max(0, t - SPECTACLE.burst) * 9) * (t >= SPECTACLE.burst ? 1 : 0);
    dim.material.uniforms.uDim.value = (SPECTACLE_LOOK.dim * ease(t / 0.3) + 0.1 * hold - 0.2 * flash) * out * gain;
    dim.material.uniforms.uTint.value.set(TONE[kind][0]);

    // 바닥: 기 모으기는 공격한 말 발밑, 터진 뒤는 맞은 칸에서 판보다 크게
    floor.visible = true;
    const fm = floor.material.uniforms;
    const maskTex = vfxMask(kind);
    fm.uVfx.value = maskTex; fm.uHasVfx.value = maskTex?.image ? 1 : 0;
    fm.uK.value = k; fm.uT.value = T; fm.uC.value = t < SPECTACLE.burst ? C : 0; fm.uB.value = B2; fm.uGain.value = SPECTACLE_LOOK.floorGain * out * gain;
    fm.uI.value = impact; fm.uH.value = hold;
    fm.uDir.value.set(dir.x, -dir.z);
    setTone(floor.material, kind, SPECTACLE_LOOK.floor);
    const charging = t < SPECTACLE.burst;
    const fc = charging ? from : at;
    floor.position.set(fc.x, surfaceY + 0.02, fc.z);
    floor.scale.setScalar(charging ? square * 3.2 : half * 2 * 1.5);

    // 세로 판
    const mm = main.material.uniforms;
    mm.uVfx.value = maskTex; mm.uHasVfx.value = maskTex?.image ? 1 : 0;
    mm.uK.value = k; mm.uT.value = T; mm.uB.value = B; mm.uSeed.value = seed; mm.uGain.value = SPECTACLE_LOOK.mainGain * out * gain;
    setTone(main.material, kind, SPECTACLE_LOOK.main);
    main.visible = t >= SPECTACLE.burst - 0.05 && B < 1;
    const standing = kind === 'rook' || kind === 'pawn' || kind === 'bishop' || kind === 'knight';
    mm.uFoot.value = standing ? 1 : 0;
    main.material.depthTest = standing;   // 11-30: 깊이 판정 없이 그리면 해일이 상대 말 위를 통째로 덮었다(블라인드 비평)
    yaw.setFromAxisAngle(UP, Math.atan2(camera.position.x - at.x, camera.position.z - at.z));   // 카메라 쪽으로 세로축만 돈다
    right.set(1, 0, 0).applyQuaternion(yaw);
    if (kind === 'rook') {
      // 해일 벽: 진행 방향에 수직으로 서서 from 쪽에서 at 너머로 밀려 간다
      const travel = -half * 1.0 + B * half * 2.3;
      main.position.set(at.x + dir.x * (travel - half * 0.4), surfaceY, at.z + dir.z * (travel - half * 0.4));
      main.quaternion.setFromAxisAngle(UP, Math.atan2(dir.x, dir.z));
      main.scale.set(half * 2.6, half * 1.25, 1);
      main.position.y = surfaceY + half * 0.625;
    } else if (kind === 'knight') {
      main.position.set(at.x, surfaceY + 1.55, at.z);
      main.quaternion.copy(yaw);
      main.scale.set(1.5, 3.1, 1);
    } else if (kind === 'bishop') {
      main.position.set(at.x, surfaceY + 1.4, at.z);
      main.quaternion.copy(yaw);
      main.scale.set(square * 3.4, 2.8, 1);
    } else if (kind === 'queen') {
      // 카메라를 보는 판은 높이 띄우면 원근 때문에 맞은 칸에서 멀어진다 — 칸 바로 위에 둔다(깊이 판정이 없어 판에 묻히지 않는다)
      main.position.set(at.x, surfaceY + square * 0.35, at.z);
      main.quaternion.copy(camera.quaternion);
      main.scale.setScalar(square * (5.2 + 2.4 * B));
    } else if (kind === 'pawn') {
      main.position.set(at.x, surfaceY + 0.9, at.z);
      main.quaternion.copy(yaw);
      main.scale.set(square * 3.2, 1.8, 1);
    } else {
      main.position.set(from.x, surfaceY + square * 1.6, from.z).addScaledVector(p.subVectors(from, camera.position).setY(0).normalize(), square * 0.8);
      main.quaternion.copy(camera.quaternion);
      main.scale.setScalar(square * (3.6 + 2.6 * ease(B * 2.2)));
    }

    // 수호령: 공격한 말 뒤 위로 솟는다(기 모으기 끝 무렵부터 원소가 한창일 때까지)
    const sp = spirit.material.uniforms;
    const tex = portrait(kind);
    const sB = Math.min(1, Math.max(0, (t - SPECTACLE.charge * 0.4) / (SPECTACLE.burst + 0.75 - SPECTACLE.charge * 0.4)));
    spirit.visible = Boolean(tex?.image) && sB > 0 && sB < 1;
    if (spirit.visible) {
      sp.uMap.value = tex; sp.uHas.value = 1; sp.uT.value = T; sp.uB.value = sB; sp.uGain.value = SPECTACLE_LOOK.spiritGain * out * gain;
      setTone(spirit.material, kind, SPECTACLE_LOOK.spirit);
      const size = square * (3.0 + 0.7 * ease(sB * 2));
      spirit.position.set(from.x, surfaceY + size * 0.5 + square * 1.1, from.z);
      spirit.quaternion.copy(camera.quaternion);
      spirit.scale.setScalar(size);
    }

    // 입자: 번호와 t 로만. 기 모으기 때는 말에게 빨려 들고, 터진 뒤에는 종류마다 다르게
    parts.visible = true;
    q.copy(camera.quaternion);
    cA.set(TONE[kind][0]).convertSRGBToLinear();
    cHi.set(TONE[kind][1]).convertSRGBToLinear();
    let n = 0;
    for (let i = 0; i < N; i++) {
      const a = hash(i, 1) * Math.PI * 2, r0 = hash(i, 2), h0 = hash(i, 3), ph = hash(i, 4);
      let x, y, z, size, bright;
      if (t < SPECTACLE.burst) {
        if (i >= 70) continue;
        const u = ((t / SPECTACLE.burst) * 1.4 + ph) % 1;        // 0 → 1: 밖에서 안으로
        const rad = square * (2.6 * (1 - u) + 0.15);
        x = from.x + Math.cos(a + u * 2.5) * rad; z = from.z + Math.sin(a + u * 2.5) * rad;
        y = surfaceY + square * (0.2 + 1.6 * h0 * u);
        size = square * 0.16 * (0.4 + u); bright = (0.5 + u) * C;
      } else {
        const e = t - SPECTACLE.burst; const life = 0.7 + 0.9 * ph;
        const u = e / life;
        if (u >= 1) continue;
        if (kind === 'rook') {          // 물보라: 벽을 따라 솟았다 떨어진다
          const travel = -half * 1.4 + B * half * 2.3 + (r0 - 0.5) * 0.3;
          const across = (hash(i, 5) - 0.5) * half * 2.4;
          x = at.x + dir.x * travel - dir.z * across; z = at.z + dir.z * travel + dir.x * across;
          y = surfaceY + half * (0.5 + 0.9 * h0) * Math.sin(Math.min(1, u * 1.2) * Math.PI) + 0.05;
        } else if (kind === 'queen' || kind === 'pawn') {   // 별똥별 · 별: 하늘에서 비스듬히 맞은 칸 둘레로
          const rr = Math.sqrt(r0) * half * (kind === 'queen' ? 1.25 : 0.8);
          const gx = at.x + Math.cos(a) * rr, gz = at.z + Math.sin(a) * rr;
          const fall = Math.min(1, (e - ph * 0.7) / 0.34);
          if (fall <= 0) continue;
          x = gx - (1 - fall) * 0.6; z = gz - (1 - fall) * 0.3; y = surfaceY + 0.05 + (1 - fall) * 2.2;
          if (fall >= 1) { const b = (e - ph * 0.7 - 0.34) / 0.35; if (b >= 1) continue; y = surfaceY + 0.05 + Math.sin(b * Math.PI) * square * 0.8; x = gx + Math.cos(a * 3) * b * square; z = gz + Math.sin(a * 3) * b * square; }
        } else if (kind === 'bishop') {  // 잎: 법진에서 나선으로 떠오른다
          const rad = half * (0.25 + 0.75 * r0);
          x = at.x + Math.cos(a + e * 2.2) * rad; z = at.z + Math.sin(a + e * 2.2) * rad;
          y = surfaceY + 0.05 + u * (0.6 + 1.6 * h0);
        } else {                          // 불똥(번개 · 갈기): 사방으로 튄다
          const c = kind === 'king' ? from : at;
          const sp2 = (0.5 + 1.5 * r0) * (kind === 'king' ? 1.5 : 1.1);
          x = c.x + Math.cos(a) * sp2 * e; z = c.z + Math.sin(a) * sp2 * e;
          y = surfaceY + 0.1 + (1.2 + 1.5 * h0) * e - 2.4 * e * e;
          if (y < surfaceY) continue;
        }
        size = square * (0.12 + 0.2 * hash(i, 6)) * (1 - 0.6 * u); bright = 1 - u * u;
      }
      m4.compose(p.set(x, y, z), q, s.set(size, size, size));
      parts.setMatrixAt(n, m4);
      parts.setColorAt(n, col.copy(i % 3 ? cA : cHi).multiplyScalar(SPECTACLE_LOOK.parts * bright * out * gain));
      n += 1;
    }
    parts.count = n;
    parts.instanceMatrix.needsUpdate = true;
    if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
  }

  return {
    /** kind = 엔진의 말 이름, at = 맞은 칸(판 위), from = 공격한 말이 출발한 칸. */
    play({ kind, at, from }) {
      if (!(kind in MODE)) return false;
      const dir = new THREE.Vector3().subVectors(at, from).setY(0);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
      dir.normalize();
      cur = { kind, at: at.clone(), from: from.clone(), dir, seed: fxRand() * 50 };
      clock = 0;
      plays += 1;
      render(0);
      return true;
    },
    update(dt) {
      if (!cur) return;
      clock += dt;
      if (clock >= SPECTACLE.total) { cur = null; render(-1); return; }
      render(clock);
    },
    /** 확인용: 지금 판의 그 시각 화면을 그린다(시계는 그 자리에 선다 — update 를 부르지 않는 동안). */
    scrub(t) { if (cur) { clock = t; render(t); } return Boolean(cur); },
    clear() { cur = null; render(-1); },
    setGain(k) { gain = k; },
    busy: () => Boolean(cur),
    state: () => ({ plays, kind: cur?.kind || null, t: cur ? +clock.toFixed(3) : null, visible: meshes.filter((m) => m.visible).map((m) => m.name), parts: parts.count })
  };
}
