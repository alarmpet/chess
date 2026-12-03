// 왕관 러시 (냉정 평가 2026-11-19 1단계): 「한 수로 왕관 완성」 문제를 60초 동안 연달아 푼다.
// 체스를 몰라도 되는 가장 짧은 재미 단위 — 표적을 잡으면 왕관, 다음 문제. 시계는 생각하는 동안에만 간다(판을 바꾸는 동안은 선다).
// 순수 함수(DOM · three 없음). 엔진이 문제를 열고, src/fx/rushBar.js 가 시계와 점수를 그린다.

export const RUSH_SEC = 60;
/** 틀린 수 한 번에 깎이는 시간(초). 찍기를 막되 한 번의 실수로 판이 끝나지 않게. */
export const RUSH_PENALTY = 3;
/** 풀고 나서 다음 문제로 넘어가기까지(초) — 보석이 박히는 것을 볼 만큼만. */
export const RUSH_NEXT_DELAY = 0.3;
export const RUSH_KEY = 'wildcrown.rush.v1';

/** 0 ~ n-1 을 섞는다. `rand` 는 0 이상 1 미만. 같은 문제가 연달아 나오지 않게 한 바퀴를 다 돈 뒤에 다시 섞는다(엔진 몫). */
export function rushOrder(n, rand = Math.random) {
  const out = Array.from({ length: Math.max(0, n) }, (_, i) => i);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const newRush = (order) => ({ left: RUSH_SEC, score: 0, wrong: 0, order: order.slice(), i: 0, over: false, nextIn: null });

/** 생각하는 시간이 dt 만큼 흘렀다. 0 에 닿으면 끝난다. */
export function rushTick(rush, dt) {
  if (rush.over) return rush;
  const left = Math.max(0, rush.left - Math.max(0, dt));
  return { ...rush, left, over: left <= 0 };
}

/** 틀린 수: 시간을 깎는다. */
export function rushWrong(rush) {
  if (rush.over) return rush;
  const left = Math.max(0, rush.left - RUSH_PENALTY);
  return { ...rush, wrong: rush.wrong + 1, left, over: left <= 0 };
}

/** 풀었다: 한 점, 잠깐 뒤 다음 문제. */
export function rushSolved(rush) {
  if (rush.over) return rush;
  return { ...rush, score: rush.score + 1, nextIn: RUSH_NEXT_DELAY };
}

/** 다음 문제 번호(한 바퀴를 돌면 처음으로). */
export const rushPuzzleAt = (rush) => rush.order[rush.i % Math.max(1, rush.order.length)];

export const emptyRushStore = () => ({ v: 1, best: 0, plays: 0, last: 0 });
export function sanitizeRushStore(raw) {
  const base = emptyRushStore();
  if (!raw || raw.v !== 1) return base;
  const n = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  return { v: 1, best: n(raw.best), plays: n(raw.plays), last: n(raw.last) };
}
/** 한 번 끝난 기록을 넣는다. `fresh` 는 최고 기록을 새로 썼는가. */
export function addRushResult(store, score) {
  const s = sanitizeRushStore(store);
  const fresh = score > s.best;
  return { store: { v: 1, best: Math.max(s.best, score), plays: s.plays + 1, last: score }, fresh };
}
