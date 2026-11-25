// 3대 3 소환전(사용자 안, 2026-11-24): 빈 판에 슬롯이 뽑은 말 셋이 양쪽에 **같은 종류**로 선다. 증원 없음.
// 같은 AI(5단계)끼리 둬서 킹 유무 · 이기는 법 · 무승부를 끝내는 조커 칸을 견준다. 화면 없음.
//   node docs/research/2026-11-24-three-modes/trio.mjs [판 수=300] [이름에 들어간 글자]
// AI 는 src/rules/ai.js 의 사본(proto/ai.js — 킹 없는 판을 읽게 FEN 검증만 껐다).
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { chooseMove, positionKey } from './proto/ai.js';

const N = Number(process.argv[2] || 300);
const BASE = { level: 'normal', slip: 0.08, blind: 0.1 };
const CENTER = ['d4', 'e4', 'd5', 'e5'];
const POOLS = { pawns: [['p', 40], ['n', 20], ['b', 20], ['r', 10], ['q', 10]], nopawn: [['n', 30], ['b', 30], ['r', 25], ['q', 15]] };
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const q = (xs, f) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : null; };
const pick = (pool, r) => { const sum = pool.reduce((s, [, w]) => s + w, 0); let x = r * sum; for (const [t, w] of pool) if ((x -= w) < 0) return t; return pool.at(-1)[0]; };
const rot = (sq) => String.fromCharCode(201 - sq.charCodeAt(0)) + (9 - Number(sq[1]));   // 판을 반 바퀴 돌린 칸
const open = (fen) => new Chess(fen, { skipValidation: true });
function fenOf(cells, turn) {
  const rows = [];
  for (let r = 8; r >= 1; r--) {
    let row = ''; let gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = cells[String.fromCharCode(97 + f) + r];
      if (!p) { gap++; continue; }
      if (gap) { row += gap; gap = 0; }
      row += p.color === 'w' ? p.type.toUpperCase() : p.type;
    }
    rows.push(row + (gap || ''));
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}
/** 슬롯: 말 셋(양쪽 같다)과 백의 칸(둘째 · 셋째 줄). 흑은 반 바퀴 돌린 자리. 첫 수에 바로 잡히는 배치는 다시 뽑는다. */
function deal(rand, { king, pool }) {
  for (let tries = 0; tries < 300; tries++) {
    const types = [0, 1, 2].map(() => pick(POOLS[pool], rand()));
    const cells = {};
    if (king) { cells.e1 = { type: 'k', color: 'w' }; cells[rot('e1')] = { type: 'k', color: 'b' }; }
    let ok = true;
    for (const t of types) {
      let sq = null;
      for (let k = 0; k < 30 && !sq; k++) {
        const s = String.fromCharCode(97 + Math.floor(rand() * 8)) + (t === 'p' ? 2 : 2 + Math.floor(rand() * 2));
        if (!cells[s] && !cells[rot(s)]) sq = s;
      }
      if (!sq) { ok = false; break; }
      cells[sq] = { type: t, color: 'w' }; cells[rot(sq)] = { type: t, color: 'b' };
    }
    if (!ok) continue;
    const quiet = ['w', 'b'].every((turn) => { const c = open(fenOf(cells, turn)); return !c.inCheck() && !c.moves({ verbose: true }).some((m) => m.captured); });
    if (quiet) return { types, fen: fenOf(cells, 'w') };
  }
  throw new Error('조용한 배치를 못 찾았다');
}
/**
 * 한 판. need = 이기는 데 필요한 잡기 수(null 이면 체크메이트만), limit = 조커가 떨어지는 반수,
 * hold = 조커 칸에서 버틸 상대 차례 수(0 이면 조커 없이 상한에서 끝), overtime = 조커 뒤의 반수 상한.
 */
function play(seed, { king, pool, need, limit, hold, overtime = 20, sudden = false }) {
  const rand = mulberry32(seed * 7919);
  const start = deal(rand, { king, pool });
  const g = open(start.fen);
  const keys = []; const cap = { w: 0, b: 0 };
  let plies = 0; let first = null; let hill = null; let on = null; let held = null;
  // sudden(끝내기): 조커가 떨어진 뒤에는 「다음에 잡는 쪽이 이긴다」 — 색마다 필요한 수를 지금 잡은 수 + 1 로 낮춘다
  let needNow = need ? { w: need, b: need } : null;
  const goals = need ? Array.from({ length: need }, () => ({ type: '*', count: 1 })) : null;
  const fill = (n) => goals.map((_, i) => (i < n ? 1 : 0));
  const done = (winner, end) => ({ plies, first, winner, end, types: start.types.join('') });
  for (;;) {
    if (!hill && plies >= limit) {
      if (!hold) return done(cap.w > cap.b ? 'w' : cap.b > cap.w ? 'b' : null, 'limit');
      const empty = CENTER.filter((s) => !g.get(s));
      if (!empty.length) return done(null, 'limit');
      hill = { sq: empty[Math.floor(rand() * empty.length)], at: plies };
      if (sudden && needNow) needNow = { w: Math.min(need, cap.w + 1), b: Math.min(need, cap.b + 1) };
    }
    if (hill && plies >= hill.at + overtime) return done(null, 'overtime');
    if (!g.moves().length) return done(g.inCheck() ? (g.turn() === 'w' ? 'b' : 'w') : null, g.inCheck() ? 'mate' : 'stuck');
    const total = hill ? hill.at + overtime : limit;
    const contract = goals || hill ? {
      goals: goals || [{ type: '*', count: 99 }], need: needNow || 1,
      counts: goals ? { w: fill(cap.w), b: fill(cap.b) } : { w: [0], b: [0] },
      left: Math.max(0, total - plies),
      ...(hill ? { hill: { sq: hill.sq, need: hold, held } } : {})
    } : undefined;
    // 조커가 없는 판에서는 상한을 AI 에게 알리지 않는다(상한에서 많이 잡은 쪽이 이기는 규칙은 AI 의 limitValue 가 「채운 목표」로만 센다)
    if (contract && !hold) delete contract.left;
    const m = g.move(chooseMove(g.fen(), { ...BASE, history: keys.slice(-10), seed: seed * 1000 + plies, contract }));
    plies++; keys.push(positionKey(m.after));
    if (m.captured) { first ??= plies; cap[m.color]++; if (needNow && cap[m.color] >= needNow[m.color]) return done(m.color, hill && sudden ? 'sudden' : 'captures'); }
    if (hill) {   // src/rules/contractGame.js 의 hillState 와 같은 셈
      if (m.from === hill.sq) on = null;
      if (m.to === hill.sq) on = { color: m.color, type: m.promotion || m.piece };
      const stands = on && on.type !== 'k' ? on.color : null;
      if (stands && stands !== m.color) {
        held = { color: stands, count: (held && held.color === stands ? held.count : 0) + 1 };
        if (held.count >= hold) return done(stands, 'hill');
      } else held = !stands ? null : held && held.color === stands ? held : { color: stands, count: 0 };
    }
  }
}
const V2 = {
  'K+3 둘 먼저 · 25에 조커(연장은 흑부터)': { king: true, pool: 'pawns', need: 2, limit: 25, hold: 2 },
  '킹 없음 둘 먼저 · 25에 조커(연장은 흑부터)': { king: false, pool: 'pawns', need: 2, limit: 25, hold: 2 },
  'K+3 둘 먼저 · 24에 조커 + 끝내기': { king: true, pool: 'pawns', need: 2, limit: 24, hold: 2, sudden: true },
  '킹 없음 둘 먼저 · 24에 조커 + 끝내기': { king: false, pool: 'pawns', need: 2, limit: 24, hold: 2, sudden: true },
  'K+3 둘 먼저 · 16에 조커 + 끝내기': { king: true, pool: 'pawns', need: 2, limit: 16, hold: 2, sudden: true },
  '킹 없음 둘 먼저 · 16에 조커 + 끝내기': { king: false, pool: 'pawns', need: 2, limit: 16, hold: 2, sudden: true },
  'K+3 둘 먼저 · 17에 조커 + 끝내기(흑부터)': { king: true, pool: 'pawns', need: 2, limit: 17, hold: 2, sudden: true },
  '킹 없음 둘 먼저 · 17에 조커 + 끝내기(흑부터)': { king: false, pool: 'pawns', need: 2, limit: 17, hold: 2, sudden: true },
  'K+3 둘 먼저 · 16에 조커 + 끝내기 · 한 차례 버티기': { king: true, pool: 'pawns', need: 2, limit: 16, hold: 1, sudden: true },
  '킹 없음 둘 먼저 · 16에 조커 + 끝내기 · 한 차례 버티기': { king: false, pool: 'pawns', need: 2, limit: 16, hold: 1, sudden: true }
};
const V1 = {
  'K+3 메이트만 · 상한 60': { king: true, pool: 'pawns', need: null, limit: 60, hold: 0 },
  'K+3 메이트만 · 24에 조커': { king: true, pool: 'pawns', need: null, limit: 24, hold: 2 },
  'K+3 셋 다 잡기 · 24에 조커': { king: true, pool: 'pawns', need: 3, limit: 24, hold: 2 },
  'K+3 둘 먼저 · 24에 조커': { king: true, pool: 'pawns', need: 2, limit: 24, hold: 2 },
  'K+3 둘 먼저 · 조커 없음(상한 24)': { king: true, pool: 'pawns', need: 2, limit: 24, hold: 0 },
  '킹 없음 셋 다 잡기 · 24에 조커': { king: false, pool: 'pawns', need: 3, limit: 24, hold: 2 },
  '킹 없음 둘 먼저 · 24에 조커': { king: false, pool: 'pawns', need: 2, limit: 24, hold: 2 },
  '킹 없음 둘 먼저 · 조커 없음(상한 24)': { king: false, pool: 'pawns', need: 2, limit: 24, hold: 0 },
  'K+3 둘 먼저 · 12에 조커': { king: true, pool: 'pawns', need: 2, limit: 12, hold: 2 },
  '킹 없음 둘 먼저 · 12에 조커': { king: false, pool: 'pawns', need: 2, limit: 12, hold: 2 },
  'K+3 둘 먼저 · 24에 조커 · 폰 없는 릴': { king: true, pool: 'nopawn', need: 2, limit: 24, hold: 2 },
  '킹 없음 둘 먼저 · 24에 조커 · 폰 없는 릴': { king: false, pool: 'nopawn', need: 2, limit: 24, hold: 2 }
};
const V = process.argv[4] === '2' ? V2 : V1;
const FILE = process.argv[4] === '2' ? './trio2.json' : './trio.json';
const only = process.argv[3];
const out = {};
for (const [name, cfg] of Object.entries(V)) {
  if (only && only !== '-' && !name.includes(only)) continue;
  const t0 = performance.now(); const rows = [];
  for (let i = 1; i <= N; i++) rows.push(play(i, cfg));
  const decided = rows.filter((r) => r.winner);
  const ends = {}; for (const r of rows) ends[r.end] = (ends[r.end] || 0) + 1;
  const pl = rows.map((r) => r.plies);
  out[name] = {
    games: N, plies: { p10: q(pl, 0.1), median: q(pl, 0.5), p90: q(pl, 0.9) }, myTurns: Math.ceil(q(pl, 0.5) / 2), firstCapture: q(rows.map((r) => r.first ?? 999), 0.5),
    whiteBy: Object.fromEntries(Object.keys(ends).map((e) => { const d = rows.filter((r) => r.end === e && r.winner); return [e, d.length ? +(d.filter((r) => r.winner === 'w').length / d.length).toFixed(2) : null]; })),
    draw: +(1 - decided.length / N).toFixed(3), white: decided.length ? +(decided.filter((r) => r.winner === 'w').length / decided.length).toFixed(3) : null, ends, seconds: +((performance.now() - t0) / 1000).toFixed(1)
  };
  console.log(name, JSON.stringify(out[name]));
}
if (!only || only === '-') writeFileSync(new URL(FILE, import.meta.url), `${JSON.stringify({ at: new Date().toISOString().slice(0, 10), ai: BASE, out }, null, 1)}\n`);
