// 기념물 시뮬(2026-11-30): 계약을 아는 AI 끼리(보통 단계) 계약전을 두고, 한쪽(「나」)의 잡기를 섬의 같은 칸 기념물로 세운다.
// 잰 것: 기념물 칸이 판 수에 따라 몇 칸으로 느나 · 새로 서는 판 / 자라는 판 · 잡은 칸에 건물이 있어 옆 칸으로 밀린 비율 · 종류 · 기념물이 안 서는 판.
// 1판(오전 안: 한 판에 셋 · 섬에 16개 · 넘으면 지움)의 결과는 keepsake-sim-60-v1-three-per-game.json 에 남겼다.
// 섬에는 시작 집(g7) 과, 건물 8채가 다 선 섬을 흉내 낸 칸 여덟을 둔 판도 같이 잰다(빈 섬 / 다 지은 섬).
//   node docs/research/2026-11-30-keepsakes/keepsake-sim.mjs [판수=60] [시드=11300]
// 판정 · AI · 기념물 규칙은 게임과 같은 코드(src/rules · src/village/keepsakes.js).
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { CONTRACT_SETS } from '../../../src/rules/contractSets.js';
import { contractAiState, contractVerdict, CONTRACT_PLY_LIMIT, RUNG_FULL } from '../../../src/rules/contractGame.js';
import { addKeepsake, bestCapture, keepStage } from '../../../src/village/keepsakes.js';
import { newVillage, squareTaken } from '../../../src/village/economy.js';

const [games = '60', seed0 = '11300'] = process.argv.slice(2);
const N = Number(games);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };

function playGame(set, seed) {
  const chess = new Chess();
  const rand = mulberry32(seed);
  const keys = [];
  for (;;) {
    const moves = chess.history({ verbose: true });
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, moves, CONTRACT_PLY_LIMIT, RUNG_FULL, null, { w: false, b: false }) });
    if (!pick) break;
    const m = chess.move(pick);
    keys.push(positionKey(m.after));
    const v = contractVerdict(set, chess.history({ verbose: true }), { checkmate: chess.isCheckmate(), stalemate: chess.isStalemate(), threefold: chess.isThreefoldRepetition(),
      fifty: chess.isDrawByFiftyMoves ? chess.isDrawByFiftyMoves() : false, kingsOnly: chess.board().flat().filter(Boolean).length <= 2 }, CONTRACT_PLY_LIMIT, { w: false, b: false });
    if (v.over) break;
  }
  return chess.history({ verbose: true });
}

const BUILT = ['c3', 'f3', 'd5', 'e5', 'b6', 'g4', 'c7', 'f6'];   // 건물 8채를 흉내 낸 칸(가운데 쪽에 몰아 일부러 부딪치게)
const t0 = Date.now();
const log = [];
for (let i = 0; i < N; i++) {
  const set = CONTRACT_SETS[i % CONTRACT_SETS.length];
  const me = i % 2 ? 'b' : 'w';
  log.push({ set: set.id, me, moves: playGame(set, Number(seed0) + i * 7919) });
}
function island(built) {
  const v = newVillage();
  for (const [n, sq] of built.entries()) v.built.push({ id: n + 1, kind: 'field', sq, ready: true });
  const bare = () => ({ ...v, keep: [] });
  const kinds = {};
  let fresh = 0, grew = 0, moved = 0, none = 0;
  const squaresAfter = {};
  log.forEach((g, i) => {
    const r = addKeepsake(v, { key: `c${i}`, mode: 'contract', color: g.me, moves: g.moves, isTaken: (sq) => squareTaken(bare(), sq) });
    if (!r) none += 1;
    else { if (r.grew) grew += 1; else { fresh += 1; kinds[r.keep.kind] = (kinds[r.keep.kind] || 0) + 1; } if (r.moved) moved += 1; }
    if ([1, 3, 5, 10, 20, 30, 60].includes(i + 1)) squaresAfter[i + 1] = v.keep.length;
  });
  const stages = v.keep.reduce((o, k) => { const s = keepStage(k); o[s] = (o[s] || 0) + 1; return o; }, {});
  return { squaresAfter, fresh, grew, none, movedRate: fresh ? +(moved / fresh).toFixed(2) : 0, kinds, stages, bestKinds: log.reduce((o, g) => { const b = bestCapture(g.moves, g.me); const k = b ? b.kind : '-'; o[k] = (o[k] || 0) + 1; return o; }, {}) };
}
const out = { at: new Date().toISOString(), games: N, seed0: Number(seed0), pliesMedian: median(log.map((g) => g.moves.length)),
  empty: island([]), built8: island(BUILT), seconds: Math.round((Date.now() - t0) / 1000) };
writeFileSync(new URL(`./keepsake-sim-${N}.json`, import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
console.log(JSON.stringify(out, null, 1));
