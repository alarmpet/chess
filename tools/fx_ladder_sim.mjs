// 도파민 사다리(SK-1a) 측정: 계약을 아는 AI 끼리 계약전을 두고, 수마다 src/fx/fxLadder.js 가 고른 계단을 센다.
// 계획서 docs/plans/2026-11-22-skill-fx-plan.md §1 ② 의 봇 300판 빈도(보석 2.8 · 매치 포인트 1.8 · 연속 1.2 · 결정타 1)와 맞는지 본다.
//   node tools/fx_ladder_sim.mjs <판수=30> <시드=9900> [out.json]
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../src/rules/ai.js';
import { pickContract } from '../src/rules/contractSets.js';
import { RUNG_FULL, contractAiState, contractVerdict } from '../src/rules/contractGame.js';
import { LADDER, contractLadder } from '../src/fx/fxLadder.js';

const [N = '30', SEED = '9900', OUT] = process.argv.slice(2);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const games = [];
for (let g = 0; g < Number(N); g++) {
  const rand = mulberry32(Number(SEED) + g * 7919);
  const set = pickContract(rand(), 99);
  const chess = new Chess();
  const keys = [];
  const steps = [0, 0, 0, 0, 0];
  let finisher = null;
  for (let ply = 0; ply < 80; ply++) {
    const hist = chess.history({ verbose: true });
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, hist, undefined, RUNG_FULL, chess.turn(), null) });
    if (!pick) break;
    const m = chess.move(pick);
    keys.push(positionKey(m.after));
    const h = chess.history({ verbose: true });
    const step = contractLadder(set, h);
    if (step != null) steps[step] += 1;
    if (step === 4) finisher = m.piece;
    const v = contractVerdict(set, h, {});
    if (v.over || chess.isGameOver()) break;
  }
  games.push({ set: set.id, plies: chess.history().length, steps, finisher });
}
const per = LADDER.map((_, i) => +(games.reduce((s, x) => s + x.steps[i], 0) / games.length).toFixed(2));
const row = { games: games.length, perGame: Object.fromEntries(LADDER.map((k, i) => [k, per[i]])), midPeaks: +(per[1] + per[2] + per[3]).toFixed(2), maxFinisher: Math.max(...games.map((x) => x.steps[4])) };
console.log(JSON.stringify(row));
if (OUT) writeFileSync(OUT, JSON.stringify({ row, games }, null, 1));
