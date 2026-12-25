// 3대 3 소환전(시험 스위치 ?lab=trio, 계획서 docs/plans/2026-11-24-three-modes-triagent-plan.md §7 — 사용자 안 2026-11-24).
// 빈 판에 슬롯이 뽑은 말 셋이 두 진영에 **같은 종류**로 선다. 킹 없음 · 증원 없음. 상대 말을 **둘 먼저 잡으면** 이긴다.
// 25반수까지 안 끝나면 가운데 칸에 조커 ★ 가 떨어지고(계약전의 조커 낙하 그대로), 그 칸에서 상대 차례를 두 번 버티면 이긴다.
// 봇 300판(docs/research/2026-11-24-three-modes/trio.mjs): 가운데 19반수 · 무승부 5% · 백 0.49.
//   조커를 24반수에 떨어뜨리면(연장을 백이 먼저 둔다) 백 0.61 — 그래서 25다(연장은 흑부터).
// 순수 함수만 둔다(DOM · three.js 없음).
import { Chess } from 'chess.js';
import { HILL_HOLD, HILL_OVERTIME, hillState } from './contractGame.js';

export const TRIO_NEED = 2;        // 이기는 데 필요한 잡기 수
export const TRIO_PIECES = 3;      // 진영마다 말 수
export const TRIO_HILL_AT = 25;    // 조커가 떨어지는 반수(홀수 — 연장의 첫 수는 흑)
export const TRIO_PLY_LIMIT = TRIO_HILL_AT + HILL_OVERTIME;   // 여기까지 안 나면 무승부

// 릴: 그림 다섯. 확률은 이 표 그대로 보인다(거짓 아슬아슬 없음).
export const TRIO_REEL = [['p', 40], ['n', 20], ['b', 20], ['r', 10], ['q', 10]];

const pickWeighted = (list, r) => {
  const sum = list.reduce((s, [, w]) => s + w, 0);
  let x = Math.min(0.999999, Math.max(0, r)) * sum;
  for (const [t, w] of list) { if ((x -= w) < 0) return t; }
  return list[list.length - 1][0];
};
/** 판을 반 바퀴 돌린 칸(백의 자리 → 흑의 자리). */
export const trioMirror = (sq) => String.fromCharCode(201 - sq.charCodeAt(0)) + (9 - Number(sq[1]));

function fenOfCells(cells, turn) {
  const rows = [];
  for (let rank = 8; rank >= 1; rank--) {
    let row = '';
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = cells.find((x) => x.sq === String.fromCharCode(97 + f) + rank);
      if (!p) { gap++; continue; }
      if (gap) { row += gap; gap = 0; }
      row += p.color === 'w' ? p.type.toUpperCase() : p.type;
    }
    rows.push(row + (gap || ''));
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}
/** 킹 없는 판도 여는 chess.js(검증을 건너뛴다). */
export const openTrio = (fen) => new Chess(fen, { skipValidation: true });

/** 첫 수에 바로 잡을 수 있는 말이 없는 배치인가(어느 쪽이 먼저 두든). */
export function trioQuiet(cells) {
  return ['w', 'b'].every((turn) => !openTrio(fenOfCells(cells, turn)).moves({ verbose: true }).some((m) => m.captured));
}

/**
 * 판을 차린다. rand 는 0..1 을 내는 함수.
 * 돌려주는 것: { types: 말 셋(양쪽 같다), cells: [{ type, color, sq }], fen }.
 * 백은 둘째 · 셋째 줄(폰은 둘째 줄)의 무작위 칸, 흑은 반 바퀴 돌린 자리. 바로 잡히는 배치는 다시 뽑는다.
 */
export function dealTrio(rand) {
  for (let tries = 0; tries < 300; tries++) {
    const types = Array.from({ length: TRIO_PIECES }, () => pickWeighted(TRIO_REEL, rand()));
    const cells = [];
    const taken = new Set();
    let ok = true;
    for (const type of types) {
      let sq = null;
      for (let k = 0; k < 30 && !sq; k++) {
        const s = String.fromCharCode(97 + Math.floor(rand() * 8)) + (type === 'p' ? 2 : 2 + Math.floor(rand() * 2));
        if (!taken.has(s) && !taken.has(trioMirror(s))) sq = s;
      }
      if (!sq) { ok = false; break; }
      taken.add(sq); taken.add(trioMirror(sq));
      cells.push({ type, color: 'w', sq }, { type, color: 'b', sq: trioMirror(sq) });
    }
    if (ok && trioQuiet(cells)) return { types, cells, fen: fenOfCells(cells, 'w') };
  }
  // 여기까지 오는 일은 없어야 한다(300번 모두 실패). 안전한 고정 배치로 물러난다.
  const types = ['n', 'b', 'p'];
  const cells = [['n', 'b3'], ['b', 'f3'], ['p', 'd2']].flatMap(([type, sq]) => [{ type, color: 'w', sq }, { type, color: 'b', sq: trioMirror(sq) }]);
  return { types, cells, fen: fenOfCells(cells, 'w') };
}

/**
 * 방금 수까지의 판정. captures = { w, b }(잡은 수), moves = chess.js verbose 기보(조커 칸을 기보에서 다시 센다), stuck = 둘 차례인 쪽이 둘 수가 없다.
 *   { over, winner: 'w' | 'b' | null, reason: 'trio'(둘 먼저) | 'hill'(조커 칸) | 'stuck' | 'limit' | null, hill, pliesLeft }
 */
export function trioVerdict(captures, moves, stuck = false) {
  if (captures.w >= TRIO_NEED) return { over: true, winner: 'w', reason: 'trio', hill: null, pliesLeft: 0 };
  if (captures.b >= TRIO_NEED) return { over: true, winner: 'b', reason: 'trio', hill: null, pliesLeft: 0 };
  const hill = hillState(moves, TRIO_HILL_AT);
  if (hill?.winner) return { over: true, winner: hill.winner, reason: 'hill', hill, pliesLeft: 0 };
  if (stuck) return { over: true, winner: null, reason: 'stuck', hill, pliesLeft: 0 };
  // 조커가 떨어질 빈 가운데 칸이 없으면(hill 이 null 인 채 상한에 닿음) 그 자리에서 무승부
  if (moves.length >= TRIO_HILL_AT && !hill) return { over: true, winner: null, reason: 'limit', hill: null, pliesLeft: 0 };
  if (moves.length >= TRIO_PLY_LIMIT) return { over: true, winner: null, reason: 'limit', hill, pliesLeft: 0 };
  return { over: false, winner: null, reason: null, hill, pliesLeft: (hill ? TRIO_PLY_LIMIT : TRIO_HILL_AT) - moves.length };
}

/** AI 에게 넘기는 계약 문맥(src/rules/ai.js): 아무 말 둘, 조커가 떨어졌으면 그 칸과 버틴 횟수. */
export function trioAiContract(captures, moves) {
  const goals = Array.from({ length: TRIO_NEED }, () => ({ type: '*', count: 1 }));
  const fill = (n) => goals.map((_, i) => (i < n ? 1 : 0));
  const hill = hillState(moves, TRIO_HILL_AT);
  return {
    goals, need: TRIO_NEED, counts: { w: fill(captures.w), b: fill(captures.b) },
    left: Math.max(0, (hill ? TRIO_PLY_LIMIT : TRIO_HILL_AT) - moves.length),
    ...(hill && !hill.winner ? { hill: { sq: hill.sq, need: HILL_HOLD, held: hill.held } } : {})
  };
}

// ── 시험 기록(localStorage `wildcrown.trio.v1`): 사람 시험에서 「한 판 더」를 스스로 누르는지 본다.
export const TRIO_KEY = 'wildcrown.trio.v1';
export const emptyTrioStore = () => ({ v: 1, started: 0, finished: 0, win: 0, loss: 0, draw: 0, again: 0, quitMid: 0, byReason: {}, last: null });
export function sanitizeTrioStore(raw) {
  const base = emptyTrioStore();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return base;
  const n = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const out = { ...base };
  for (const k of ['started', 'finished', 'win', 'loss', 'draw', 'again', 'quitMid']) out[k] = n(raw[k]);
  if (raw.byReason && typeof raw.byReason === 'object') for (const r of ['trio', 'hill', 'stuck', 'limit']) if (raw.byReason[r]) out.byReason[r] = n(raw.byReason[r]);
  out.last = raw.last && typeof raw.last === 'object' ? { result: String(raw.last.result || ''), reason: String(raw.last.reason || ''), plies: n(raw.last.plies), types: String(raw.last.types || '').slice(0, 3) } : null;
  return out;
}
/** 새 판을 열었다. prev = 직전 판의 상태('playing' = 두다 버림, 'finished' = 끝난 뒤 한 판 더, null = 첫 판). */
export function trioStarted(store, prev) {
  const s = sanitizeTrioStore(store);
  s.started += 1;
  if (prev === 'finished') s.again += 1;
  if (prev === 'playing') s.quitMid += 1;
  return s;
}
export function trioFinished(store, { result, reason, plies, types }) {
  const s = sanitizeTrioStore(store);
  s.finished += 1;
  if (result === 'win' || result === 'loss' || result === 'draw') s[result] += 1;
  if (reason) s.byReason[reason] = (s.byReason[reason] || 0) + 1;
  s.last = { result, reason: reason || '', plies: plies || 0, types: (types || []).join('') };
  return s;
}
