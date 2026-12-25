// 소환전 0단계 시뮬(계획서 docs/plans/2026-11-20-slot-summon-plan.md §4 의 0a · 0b). 화면 없음, 게임 코드는 건드리지 않는다.
// 두 진영이 「점수 13 · 말 5개」의 서로 다른 군단으로 두고, 킹 밖의 말을 need 마리 먼저 잡으면 이긴다(왕관 보석 = 잡은 말).
// 레버: 잡을 때마다 게이지가 한 칸 차고, gauge 칸이 차면 증원 한 마리를 부를 수 있다.
//   lever=none  레버 없음
//   lever=free  게이지가 차면 그 차례에 저절로 당기고 이어서 수도 둔다(수를 쓰지 않는다)
//   lever=cost  당기면 그 차례를 쓴다(차례 상한에도 한 반수). AI 가 「가장 좋은 수」와 「당겼을 때의 기댓값」을 견줘 고른다
// 쓰기: node sim.mjs pair=q4p/rnb2p n=10 seed=9500 need=3 layout=near leverW=none leverB=none gauge=1 out=result.json
//   pair 는 「백/흑」 군단 쌍. 같은 쌍을 색을 바꿔 n 판씩 둔다(거울 쌍은 2n 판).
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey, scoreRoot } from './proto/ai.js';

const A = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=')));
const N = Number(A.n || 10);
const SEED = Number(A.seed || 9500);
const NEED = Number(A.need || 3);
const LAYOUT = A.layout || 'near';
const LEVER = { w: A.leverW || 'none', b: A.leverB || 'none' };
const GAUGE = Number(A.gauge || 1);
const LIMIT = Number(A.limit || 48);

// 점수(p1 n3 b3 r5 q9) 13 · 말 5개로 맞춘 여섯 군단. 킹은 늘 있다.
export const ARMIES = {
  q4p: ['q', 'p', 'p', 'p', 'p'],
  rnb2p: ['r', 'n', 'b', 'p', 'p'],
  nnbbp: ['n', 'n', 'b', 'b', 'p'],
  rr3p: ['r', 'r', 'p', 'p', 'p'],
  rnn2p: ['r', 'n', 'n', 'p', 'p'],
  rbb2p: ['r', 'b', 'b', 'p', 'p']
};
// 종류마다 서는 줄(백 기준). 비숍 둘은 서로 다른 색 칸(c · f), 기사는 b · g, 퀸은 d, 룩은 d · f(킹이 e1 이라 e 줄은 비운다).
const FILES = { q: ['d'], r: ['d', 'f'], b: ['c', 'f'], n: ['b', 'g'], p: ['d', 'e', 'c', 'f'] };
const RANKS = { near: { piece: 2, pawn: 3 }, far: { piece: 1, pawn: 2 } };
// 증원 릴: 그림 다섯 칸, ★ 는 두 마리(p · n · b · r 에서 둘을 따로 뽑는다)
const REEL = [['p', 40], ['n', 20], ['b', 20], ['r', 10], ['*', 10]];
const BASE = REEL.filter(([t]) => t !== '*');

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pickW = (list, r) => { const sum = list.reduce((s, [, w]) => s + w, 0); let x = r * sum; for (const [t, w] of list) { if ((x -= w) < 0) return t; } return list[list.length - 1][0]; };
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const p90 = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]; };

function setup(armyW, armyB) {
  const chess = new Chess();
  chess.clear();
  chess.put({ type: 'k', color: 'w' }, 'e1');
  chess.put({ type: 'k', color: 'b' }, 'e8');
  const rk = RANKS[LAYOUT];
  for (const [color, army] of [['w', armyW], ['b', armyB]]) {
    const used = {};
    for (const t of army) {
      const i = used[t] = (used[t] ?? -1) + 1;
      const file = FILES[t][i];
      const rank = t === 'p' ? rk.pawn : rk.piece;
      chess.put({ type: t, color }, file + (color === 'w' ? rank : 9 - rank));
    }
  }
  return new Chess(chess.fen().replace(/ [KQkq-]+ /, ' - '));
}

/** fen 의 둘 차례 · 앙파상을 바꾼다. */
const withTurn = (fen, turn) => { const f = fen.split(' '); f[1] = turn; f[3] = '-'; return f.join(' '); };

/** color 쪽 증원이 설 칸: 뒷줄(폰은 둘째 줄)의 빈 칸 중 가운데부터. 상대 킹에게 바로 체크가 되는 칸은 뺀다. 없으면 null. */
function dropSquare(chess, color, type) {
  const order = ['d', 'e', 'c', 'f', 'b', 'g', 'a', 'h'];
  const ranks = type === 'p' ? [color === 'w' ? 2 : 7] : color === 'w' ? [1, 2] : [8, 7];
  const other = color === 'w' ? 'b' : 'w';
  for (const r of ranks) for (const f of order) {
    const sq = f + r;
    if (chess.get(sq)) continue;
    const probe = new Chess(withTurn(chess.fen(), other));
    probe.put({ type, color }, sq);
    if (probe.isCheck()) continue;
    return sq;
  }
  return null;
}
/** 증원을 얹은 fen(둘 차례는 turn). 설 칸이 없으면 그 말은 빠진다. */
function dropped(fen, color, types, turn) {
  const chess = new Chess(withTurn(fen, color));
  const placed = [];
  for (const t of types) { const sq = dropSquare(chess, color, t); if (sq) { chess.put({ type: t, color }, sq); placed.push(t + sq); } }
  return { fen: withTurn(chess.fen(), turn), placed };
}

function playGame(nameW, nameB, seed) {
  const chess = setup(ARMIES[nameW], ARMIES[nameB]);
  const rand = mulberry32(seed);
  const goals = Array.from({ length: NEED }, () => ({ type: '*', count: 1 }));
  const gems = { w: 0, b: 0 };
  const gauge = { w: 0, b: 0 };
  const stat = { chances: { w: 0, b: 0 }, pulls: { w: 0, b: 0 }, drops: { w: 0, b: 0 }, firstCapture: null };
  const keys = [positionKey(chess.fen())];
  let fen = chess.fen();
  let plies = 0;
  const counts = () => ({ w: goals.map((_, i) => (i < gems.w ? 1 : 0)), b: goals.map((_, i) => (i < gems.b ? 1 : 0)) });
  const state = () => ({ goals, need: NEED, counts: counts(), left: Math.max(0, LIMIT - plies) });
  for (;;) {
    let c = new Chess(fen);
    const turn = c.turn();
    const other = turn === 'w' ? 'b' : 'w';
    // 레버
    if (LEVER[turn] !== 'none' && gauge[turn] >= GAUGE && !c.isCheck()) {
      stat.chances[turn] += 1;
      const spin = () => { const t = pickW(REEL, rand()); return t === '*' ? [pickW(BASE, rand()), pickW(BASE, rand())] : [t]; };
      let pull = LEVER[turn] === 'free';
      if (LEVER[turn] === 'cost') {
        // 당기면 차례를 쓴다: 상대가 둘 차례인 국면의 값을 릴 그림마다 재서 확률로 평균. 가장 좋은 수의 값과 견준다.
        const now = scoreRoot(fen, { contract: state() });
        plies += 1;
        let ev = 0; let tot = 0;
        for (const [t, w] of REEL) {
          const types = t === '*' ? ['n', 'p'] : [t];
          const d = dropped(fen, turn, types, other);
          ev += w * -scoreRoot(d.fen, { contract: state() });
          tot += w;
        }
        plies -= 1;
        pull = ev / tot > now;
      }
      if (pull) {
        const types = spin();
        const d = dropped(fen, turn, types, LEVER[turn] === 'cost' ? other : turn);
        stat.pulls[turn] += 1;
        stat.drops[turn] += d.placed.length;
        gauge[turn] = 0;
        fen = d.fen;
        if (LEVER[turn] === 'cost') {
          plies += 1;
          keys.push(positionKey(fen));
          if (plies >= LIMIT) return finish('limit');
          continue;
        }
        c = new Chess(fen);
      }
    }
    const pick = chooseMove(fen, { level: 'normal', history: keys, rand, contract: state() });
    if (!pick) return finish(c.isCheckmate() ? 'checkmate' : 'stalemate', c.isCheckmate() ? other : null);
    const m = c.move(pick);
    plies += 1;
    fen = c.fen();
    keys.push(positionKey(fen));
    if (m.captured) {
      gems[m.color] += 1;
      gauge[m.color] = Math.min(GAUGE, gauge[m.color] + 1);
      if (stat.firstCapture == null) stat.firstCapture = plies;
    }
    if (c.isCheckmate()) return finish('checkmate', m.color);
    if (gems[m.color] >= NEED) return finish('contract', m.color);
    if (c.isStalemate()) return finish('stalemate');
    if (c.isThreefoldRepetition()) return finish('threefold');
    if (c.board().flat().filter(Boolean).length <= 2) return finish('kings');
    if (plies >= LIMIT) return finish('limit');
  }
  function finish(reason, winner) {
    if (reason === 'limit') winner = gems.w > gems.b ? 'w' : gems.b > gems.w ? 'b' : null;
    return { winner: winner || null, reason, plies, gems: { ...gems }, ...stat };
  }
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
function main() {
const [pa, pb = pa] = (A.pair || 'rnb2p').split('/');
const t0 = Date.now();
const games = [];
const sides = pa === pb ? [[pa, pb]] : [[pa, pb], [pb, pa]];
const per = pa === pb ? 2 * N : N;
sides.forEach(([w, b], si) => {
  for (let i = 0; i < per; i++) games.push({ w, b, ...playGame(w, b, SEED + si * 104729 + i * 7919) });
});
const decided = games.filter((g) => g.winner);
const winsOf = (name) => games.filter((g) => g.winner && g[g.winner] === name).length;
const sum = (f) => games.reduce((s, g) => s + f(g), 0);
const row = {
  pair: `${pa}/${pb}`, games: games.length, need: NEED, layout: LAYOUT, lever: LEVER, gauge: GAUGE,
  white: games.filter((g) => g.winner === 'w').length, black: games.filter((g) => g.winner === 'b').length, draw: games.length - decided.length,
  whiteShare: decided.length ? +(games.filter((g) => g.winner === 'w').length / decided.length).toFixed(3) : null,
  drawShare: +((games.length - decided.length) / games.length).toFixed(3),
  // 군단 쌍의 승률: 색을 바꿔 둔 판을 합쳐, 결판난 판 가운데 앞 군단이 이긴 비율
  firstArmyShare: pa === pb ? null : decided.length ? +(winsOf(pa) / decided.length).toFixed(3) : null,
  reasons: games.reduce((o, g) => { o[g.reason] = (o[g.reason] || 0) + 1; return o; }, {}),
  plies: { median: median(games.map((g) => g.plies)), p90: p90(games.map((g) => g.plies)) },
  firstCapture: median(games.filter((g) => g.firstCapture != null).map((g) => g.firstCapture)),
  chances: { w: sum((g) => g.chances.w), b: sum((g) => g.chances.b) },
  pulls: { w: sum((g) => g.pulls.w), b: sum((g) => g.pulls.b) },
  pullsPerGame: +(sum((g) => g.pulls.w + g.pulls.b) / games.length).toFixed(2),
  sec: Math.round((Date.now() - t0) / 1000)
};
console.log(JSON.stringify(row));
if (A.out) writeFileSync(A.out, JSON.stringify({ args: A, row, games }, null, 1));
}
