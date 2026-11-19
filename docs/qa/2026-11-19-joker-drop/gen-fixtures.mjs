// 조커 낙하 검증에 쓸 국면 셋을 게임의 규칙 · AI 로 만든다(호랑이 잭팟 — 차례 상한까지 가는 판이 많다).
//   node docs/qa/2026-11-19-joker-drop/gen-fixtures.mjs   → fixtures.json
//   drop : 47반수째(흑 차례). 흑이 무엇을 두든 잡을 것이 없고 가운데 빈 칸이 남는다 → 다음 수에 조커가 떨어진다
//   win  : 연장 중. 백 말이 조커 칸에서 한 번 버텼고 흑 차례인데, 흑은 그 칸을 잡을 수 없다 → 흑이 무엇을 두든 백의 조커 왕관
//   draw : 연장의 마지막 반수 직전(흑 차례). 흑이 무엇을 두든 무승부 → 판돈이 넘어간다
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { contractById } from '../../../src/rules/contractSets.js';
import { CONTRACT_PLY_LIMIT, HILL_OVERTIME, contractAiState, contractVerdict, hillState } from '../../../src/rules/contractGame.js';

const SET = 'j-q';
const set = contractById(SET);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const standard = (c) => ({ checkmate: c.isCheckmate(), stalemate: c.isStalemate(), threefold: c.isThreefoldRepetition(), fifty: c.isDrawByFiftyMoves(), kingsOnly: c.board().flat().filter(Boolean).length <= 2 });
const record = (moves, n) => moves.slice(0, n).map((m) => (m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to }));

/** `n` 반수까지 둔 자리에서 흑의 모든 합법 수에 대해 `ok(판정, 수)` 가 참인가. */
function everyReply(moves, n, ok) {
  const c = new Chess();
  for (const m of moves.slice(0, n)) c.move({ from: m.from, to: m.to, promotion: m.promotion });
  if (c.turn() !== 'b') return false;
  const replies = c.moves({ verbose: true });
  if (!replies.length) return false;
  for (const r of replies) {
    c.move(r);
    const v = contractVerdict(set, c.history({ verbose: true }), standard(c));
    const fine = ok(v, r, c);
    c.undo();
    if (!fine) return false;
  }
  return true;
}

const out = {};
for (let seed = 31000; seed < 31400 && !(out.drop && out.win && out.draw); seed++) {
  const chess = new Chess();
  const rand = mulberry32(seed);
  const keys = [];
  let verdict = null;
  for (;;) {
    const moves = chess.history({ verbose: true });
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, moves) });
    if (!pick) break;
    const m = chess.move(pick);
    keys.push(positionKey(m.after));
    verdict = contractVerdict(set, chess.history({ verbose: true }), standard(chess));
    if (verdict.over) break;
  }
  const moves = chess.history({ verbose: true });
  if (moves.length <= CONTRACT_PLY_LIMIT) continue;
  // drop: 47반수째에 흑이 무엇을 두든 연장으로 간다
  if (!out.drop && everyReply(moves, CONTRACT_PLY_LIMIT - 1, (v) => !v.over && Boolean(v.hill))) out.drop = { seed, set: SET, moves: record(moves, CONTRACT_PLY_LIMIT - 1) };
  // win: 백이 조커로 이긴 판 — 끝나기 한 수 전에 흑이 무엇을 두든 백이 조커로 이긴다
  if (!out.win && verdict?.reason === 'hill' && verdict.winner === 'w') {
    const n = moves.length - 1;
    const before = hillState(moves.slice(0, n));
    if (before?.held?.color === 'w' && everyReply(moves, n, (v) => v.over && v.reason === 'hill' && v.winner === 'w')) out.win = { seed, set: SET, sq: before.sq, moves: record(moves, n) };
  }
  // draw: 연장이 끝까지 간 판 — 마지막 반수에 흑이 무엇을 두든 무승부
  if (!out.draw && verdict?.reason === 'limit' && !verdict.winner && moves.length === CONTRACT_PLY_LIMIT + HILL_OVERTIME) {
    if (everyReply(moves, moves.length - 1, (v) => v.over && !v.winner)) out.draw = { seed, set: SET, moves: record(moves, moves.length - 1) };
  }
  console.log(seed, moves.length, verdict?.reason, verdict?.winner, Object.keys(out).join(','));
}
writeFileSync(new URL('./fixtures.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('found', Object.keys(out));
