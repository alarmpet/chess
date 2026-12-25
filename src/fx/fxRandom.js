// 효과(불꽃 · 먼지 · 색종이)가 함께 쓰는 시드 난수 하나(2026-11-30 TS-9).
// Math.random 대신 이것을 쓰면 `seedFx(n)` 뒤 같은 사건은 같은 그림을 낸다 — 점수표 캡처 · 화면 회귀를 두 번 찍어 견줄 수 있다.
// 놀이 중에는 시작할 때 한 번 시간으로 시드를 잡아 판마다 달라 보인다. 규칙 · AI 의 난수가 아니다(그쪽은 src/rules 의 mulberry32).

let state = (Date.now() ^ 0x9e3779b9) >>> 0;

/** 0 이상 1 미만(mulberry32 — src/rules/dailyContract.js 와 같은 식). */
export function fxRand() {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 이 뒤의 효과 난수를 고정한다(검증 · `?seed=`). */
export function seedFx(seed) {
  state = (Number(seed) >>> 0) || 1;
}
