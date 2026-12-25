// 슬롯 소환전 1단계(시험 스위치 ?lab=summon, 계획서 docs/plans/2026-11-20-slot-summon-plan.md).
// 0단계 시뮬(docs/research/2026-11-21-summon-sim)이 정한 규칙: 두 진영은 같은 군단(킹 + 말 다섯), 킹 밖의 말을
// 셋 먼저 잡으면 이긴다, 잡을 때마다 레버 게이지가 한 칸 차고 차면 공짜로 증원 한 마리(★ 면 두 마리).
// 순수 함수만 둔다(DOM · three.js 없음).
import { Chess } from 'chess.js';

export const SUMMON_NEED = 3;          // 이기는 데 필요한 잡기 수(보석)
export const SUMMON_GAUGE = 1;         // 레버가 차는 데 필요한 잡기 수
export const SUMMON_PLY_LIMIT = 48;    // 차례 상한(반수). 넘으면 많이 잡은 쪽, 같으면 무승부

// 점수(p1 n3 b3 r5 q9) 13 · 말 다섯. 0단계 시뮬에서 퀸 + 폰 넷(q4p) 거울 판은 흑이 세 번 다 이겨(백 0.30~0.39) 뺐다.
export const SUMMON_ARMIES = {
  rnb2p: ['r', 'n', 'b', 'p', 'p'],
  nnbbp: ['n', 'n', 'b', 'b', 'p'],
  rr3p: ['r', 'r', 'p', 'p', 'p'],
  rnn2p: ['r', 'n', 'n', 'p', 'p'],
  rbb2p: ['r', 'b', 'b', 'p', 'p']
};
export const SUMMON_ARMY_IDS = Object.keys(SUMMON_ARMIES);
// 종류마다 서는 줄(백 기준, 시뮬의 near 배치). 비숍 둘은 서로 다른 색 칸, 킹이 e1 이라 룩은 d · f.
const FILES = { q: ['d'], r: ['d', 'f'], b: ['c', 'f'], n: ['b', 'g'], p: ['d', 'e', 'c', 'f'] };
const RANK = { piece: 2, pawn: 3 };

// 증원 릴: 그림 다섯, ★ 는 두 마리(나머지 넷에서 따로 뽑는다). 확률은 이 표 그대로 보인다(거짓 아슬아슬 없음).
export const SUMMON_REEL = [['p', 40], ['n', 20], ['b', 20], ['r', 10], ['*', 10]];
const REEL_BASE = SUMMON_REEL.filter(([t]) => t !== '*');

const pickWeighted = (list, r) => {
  const sum = list.reduce((s, [, w]) => s + w, 0);
  let x = Math.min(0.999999, Math.max(0, r)) * sum;
  for (const [t, w] of list) { if ((x -= w) < 0) return t; }
  return list[list.length - 1][0];
};

/** 이번 판의 군단(roll 0..1). */
export const pickArmy = (roll) => SUMMON_ARMY_IDS[Math.min(SUMMON_ARMY_IDS.length - 1, Math.floor(Math.max(0, roll) * SUMMON_ARMY_IDS.length))];

/** 판의 말: [{ type, color, sq }]. 두 진영이 같은 군단, 흑은 줄만 뒤집는다. */
export function summonSetup(armyId) {
  const army = SUMMON_ARMIES[armyId] || SUMMON_ARMIES.rnb2p;
  const out = [{ type: 'k', color: 'w', sq: 'e1' }, { type: 'k', color: 'b', sq: 'e8' }];
  for (const color of ['w', 'b']) {
    const used = {};
    for (const t of army) {
      const i = used[t] = (used[t] ?? -1) + 1;
      const rank = t === 'p' ? RANK.pawn : RANK.piece;
      out.push({ type: t, color, sq: FILES[t][i] + (color === 'w' ? rank : 9 - rank) });
    }
  }
  return out;
}

/** 릴 한 번: 나온 말 종류들. rand 는 0..1 을 내는 함수. ★ 면 두 마리. */
export function spinSummonReel(rand) {
  const t = pickWeighted(SUMMON_REEL, rand());
  return t === '*' ? { star: true, types: [pickWeighted(REEL_BASE, rand()), pickWeighted(REEL_BASE, rand())] } : { star: false, types: [t] };
}

const withTurn = (fen, turn) => { const f = fen.split(' '); f[1] = turn; f[3] = '-'; return f.join(' '); };
/**
 * 증원이 설 칸: 내 뒷줄(폰은 둘째 줄)의 빈 칸 가운데부터, 그다음 둘째 줄. 바로 상대 킹에게 체크가 되는 칸은 뺀다.
 * 없으면 null(그 말은 오지 않는다).
 */
export function summonDropSquare(fen, color, type) {
  const order = ['d', 'e', 'c', 'f', 'b', 'g', 'a', 'h'];
  const ranks = type === 'p' ? [color === 'w' ? 2 : 7] : color === 'w' ? [1, 2] : [8, 7];
  const other = color === 'w' ? 'b' : 'w';
  const board = new Chess(withTurn(fen, color));
  for (const r of ranks) for (const f of order) {
    const sq = f + r;
    if (board.get(sq)) continue;
    const probe = new Chess(withTurn(fen, other));
    probe.put({ type, color }, sq);
    if (probe.isCheck()) continue;
    return sq;
  }
  return null;
}
/** 여러 마리를 차례로 놓을 칸. 앞 말을 놓은 판에서 다음 칸을 찾는다. [{ type, sq }] — 칸이 없으면 빠진다. */
export function summonDrops(fen, color, types) {
  const board = new Chess(withTurn(fen, color));
  const out = [];
  for (const type of types) {
    const sq = summonDropSquare(board.fen(), color, type);
    if (!sq) continue;
    board.put({ type, color }, sq);
    out.push({ type, sq });
  }
  return out;
}

/** 레버가 찼는가: 지난번 당긴 뒤로 잡은 수가 게이지 이상. */
export const summonLeverReady = (captures, atLastPull) => captures - atLastPull >= SUMMON_GAUGE;

/** 판정: 잡은 수가 need 에 닿은 쪽, 아니면 상한에서 많이 잡은 쪽. 아직이면 null. */
export function summonVerdict(captures, plies) {
  if (captures.w >= SUMMON_NEED) return { over: true, winner: 'w', reason: 'summon' };
  if (captures.b >= SUMMON_NEED) return { over: true, winner: 'b', reason: 'summon' };
  if (plies >= SUMMON_PLY_LIMIT) return { over: true, winner: captures.w > captures.b ? 'w' : captures.b > captures.w ? 'b' : null, reason: 'limit' };
  return null;
}

/** AI 에게 넘기는 계약 문맥(src/rules/ai.js): 킹 밖의 아무 말 셋. */
export function summonAiContract(captures, plies) {
  const goals = Array.from({ length: SUMMON_NEED }, () => ({ type: '*', count: 1 }));
  const fill = (n) => goals.map((_, i) => (i < n ? 1 : 0));
  return { goals, need: SUMMON_NEED, counts: { w: fill(captures.w), b: fill(captures.b) }, left: Math.max(0, SUMMON_PLY_LIMIT - plies) };
}

// ── 기록(시험의 측정 장치): 사람 시험에서 「한 판 더」를 스스로 눌렀는지를 센다 ──────────────────────────────
export const SUMMON_KEY = 'wildcrown.summon.v1';
export const emptySummonStore = () => ({ v: 1, started: 0, finished: 0, win: 0, loss: 0, draw: 0, again: 0, quitMid: 0, pulls: 0, aiPulls: 0, armies: {}, last: null });
export function sanitizeSummonStore(raw) {
  const base = emptySummonStore();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return base;
  const n = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const out = { ...base };
  for (const k of ['started', 'finished', 'win', 'loss', 'draw', 'again', 'quitMid', 'pulls', 'aiPulls']) out[k] = n(raw[k]);
  if (raw.armies && typeof raw.armies === 'object') for (const id of SUMMON_ARMY_IDS) if (raw.armies[id]) out.armies[id] = n(raw.armies[id]);
  out.last = raw.last && typeof raw.last === 'object' ? { result: String(raw.last.result || ''), plies: n(raw.last.plies), pulls: n(raw.last.pulls) } : null;
  return out;
}
/** 새 판을 열었다. prev 가 'finished' 면 끝난 판 뒤에 스스로 연 것(= 한 판 더), 'playing' 이면 두던 판을 버린 것. */
export function summonStarted(store, armyId, prev) {
  const s = sanitizeSummonStore(store);
  s.started += 1;
  s.armies[armyId] = (s.armies[armyId] || 0) + 1;
  if (prev === 'finished') s.again += 1;
  if (prev === 'playing') s.quitMid += 1;
  return s;
}
export function summonFinished(store, { result, plies, pulls, aiPulls }) {
  const s = sanitizeSummonStore(store);
  s.finished += 1;
  if (result === 'win' || result === 'loss' || result === 'draw') s[result] += 1;
  s.pulls += pulls || 0;
  s.aiPulls += aiPulls || 0;
  s.last = { result, plies: plies || 0, pulls: pulls || 0 };
  return s;
}
