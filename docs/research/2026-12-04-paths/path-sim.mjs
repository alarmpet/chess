// 발자국 길 시뮬(2026-12-04, 재해석 계획 2단계): 계약전만 두는 사람의 섬에 길이 어떻게 생기나.
// 판 두기는 worker-sim 과 같다(계약을 아는 보통 AI 끼리, 「나」는 백 · 흑 번갈아). 정산은 게임 코드 settleContractWork(12-04 D4 로 발자국 포함).
// 배달 길: 고정 저장(tools/fixtures/village-full.json)의 건물 배치를 쓰고, 그 길이 · 밟은 칸 비율 · 처음 판(배치만 같고 발자국 0)과 다른 칸 수를 잰다.
// 잰다: 길 칸 수(단계 2) · 꽃밭 칸 수(단계 3) · 가장 큰 이어진 길 덩어리(상하좌우) · 걸음이 하나라도 있는 칸 수.
//   node docs/research/2026-12-04-paths/path-sim.mjs [판수=200] [시드=12040]
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { CONTRACT_SETS } from '../../../src/rules/contractSets.js';
import { contractAiState, contractVerdict, CONTRACT_PLY_LIMIT, RUNG_FULL } from '../../../src/rules/contractGame.js';
import { newVillage, settleContractWork } from '../../../src/village/economy.js';
import { villageTiles } from '../../../src/village/roster.js';
import { deliveryRoute } from '../../../src/village/routes.js';
import { readFileSync } from 'node:fs';

const [games = '200', seed0 = '12040'] = process.argv.slice(2);
const N = Number(games);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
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
const FILES = 'abcdefgh';
function biggest(set) {
  const seen = new Set();
  let best = 0;
  for (const s of set) {
    if (seen.has(s)) continue;
    let n = 0;
    const stack = [s];
    seen.add(s);
    while (stack.length) {
      const q = stack.pop();
      n += 1;
      const f = FILES.indexOf(q[0]), r = Number(q[1]);
      for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nq = `${FILES[f + df] ?? ''}${r + dr}`;
        if (set.has(nq) && !seen.has(nq)) { seen.add(nq); stack.push(nq); }
      }
    }
    best = Math.max(best, n);
  }
  return best;
}
const v = newVillage();
const fixture = JSON.parse(readFileSync(new URL('../../../tools/fixtures/village-full.json', import.meta.url), 'utf8'))['wildcrown.village.v1'];
const layout = { built: fixture.built, decor: fixture.decor, keep: [], workshop: null };
const blank = deliveryRoute({ ...layout, map: { steps: {} } });
const rows = [];
const sets = CONTRACT_SETS;
for (let g = 1; g <= N; g++) {
  const color = g % 2 ? 'w' : 'b';
  const moves = playGame(sets[g % sets.length], Number(seed0) + g);
  settleContractWork(v, { gameId: g, color, moves });
  if ([1, 2, 3, 5, 10, 20, 30, 50, 100, 150, 200].includes(g)) {
    const t = villageTiles(v.map);
    const lv = (k) => new Set(Object.entries(t).filter(([, x]) => x === k).map(([s]) => s));
    const path = lv(2), meadow = lv(3);
    const walked = new Set([...path, ...meadow]);
    const r = deliveryRoute({ ...layout, map: v.map });
    const walkedRoute = r ? r.squares.filter((sq) => (v.map.steps[sq] || 0) > 0).length : 0;
    const moved = r ? r.squares.filter((sq) => !blank.squares.includes(sq)).length : 0;
    rows.push({ game: g, route: r ? r.squares.length : 0, routeWalked: walkedRoute, routeMoved: moved, plies: moves.length, stepped: Object.keys(t).length, worn: lv(1).size, path: path.size, meadow: meadow.size, biggestPath: biggest(path), biggestWalked: biggest(walked) });
  }
}
console.table(rows);
writeFileSync(new URL('./path-sim-200.json', import.meta.url), JSON.stringify({ games: N, seed: Number(seed0), blankRoute: blank?.squares, rows }, null, 1));
console.log('발자국 0 일 때 길', blank?.squares.join(' '));
