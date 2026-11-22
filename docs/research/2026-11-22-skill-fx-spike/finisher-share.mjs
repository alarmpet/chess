// 결정타를 「어느 말」이 내는가 — 필살기를 어느 동물부터 만들지 정하려는 측정(2026-11-22).
// 계약을 아는 AI 끼리(보통 단계) 계약전을 두고, 판을 끝낸 수(왕관 완성 · 메이트)의 공격 말 종류를 센다.
// 함께 한 판의 「보석 채움」 · 「연속 잡기(잡기만 두 번 이상 이어짐)」 · 「매치 포인트 진입」 횟수도 센다 — 도파민 사다리의 빈도.
//   node docs/research/2026-11-22-skill-fx-spike/finisher-share.mjs <판수> <시드> [out.json]
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { pickContract } from '../../../src/rules/contractSets.js';
import { RUNG_FULL, contractAiState, contractVerdict } from '../../../src/rules/contractGame.js';

const [N = '20', SEED = '9900', OUT] = process.argv.slice(2);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const games = [];
for (let g = 0; g < Number(N); g++) {
  const rand = mulberry32(Number(SEED) + g * 7919);
  const set = pickContract(rand(), 99);
  const chess = new Chess();
  const keys = [];
  let verdict = null;
  let done = { w: 0, b: 0 };
  let gemFills = 0;
  let matchPoints = 0;
  let streaks = 0;
  const run = { w: 0, b: 0 };
  for (let ply = 0; ply < 80; ply++) {
    const hist = chess.history({ verbose: true });
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, hist, undefined, RUNG_FULL, chess.turn(), null) });
    if (!pick) break;
    const m = chess.move(pick);
    keys.push(positionKey(m.after));
    // 연속 잡기: 같은 편이 잡기만으로 이어간 횟수(체크는 세지 않는다)
    if (m.captured) { run[m.color] += 1; if (run[m.color] === 2) streaks += 1; } else run[m.color] = 0;
    verdict = contractVerdict(set, chess.history({ verbose: true }), {});
    const p = verdict.progress || {};
    const now = { w: p.w?.done || 0, b: p.b?.done || 0 };
    for (const c of ['w', 'b']) {
      if (now[c] > done[c]) { gemFills += now[c] - done[c]; if (now[c] === 1 && !verdict.over) matchPoints += 1; }
    }
    done = now;
    if (verdict.over || chess.isGameOver()) break;
  }
  const all = chess.history({ verbose: true });
  const last = all[all.length - 1];
  const mate = chess.isCheckmate();
  const reason = mate ? 'checkmate' : verdict?.over ? verdict.reason : 'other';
  games.push({ set: set.id, plies: all.length, reason, finisher: (reason === 'contract' || mate) && last ? last.piece : null, captures: all.filter((x) => x.captured).length, gemFills, matchPoints, streaks });
}
const by = {};
for (const g of games) if (g.finisher) by[g.finisher] = (by[g.finisher] || 0) + 1;
const avg = (k) => +(games.reduce((s, g) => s + g[k], 0) / games.length).toFixed(2);
const row = { games: games.length, finishers: by, reasons: games.reduce((o, g) => { o[g.reason] = (o[g.reason] || 0) + 1; return o; }, {}), perGame: { captures: avg('captures'), gemFills: avg('gemFills'), matchPoints: avg('matchPoints'), streaks: avg('streaks'), plies: avg('plies') } };
console.log(JSON.stringify(row));
if (OUT) writeFileSync(OUT, JSON.stringify({ row, games }, null, 1));
