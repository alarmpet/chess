// 일꾼 섬 W1 시뮬(2026-12-03, docs/plans/2026-12-03-worker-island-plan.md §6): 계약전만 두는 사람의 섬이 자라는가.
// 계약을 아는 AI 끼리(보통 단계) 계약전을 두고, 한쪽(「나」)이 잡은 말로 카드를 받아 섬에 일꾼으로 넣는다.
// 판정 · AI · 카드 · 마을 규칙은 게임과 같은 코드. 플레이어의 선택(무엇을 짓고 누구를 넣나)만 아래 「정책」으로 흉내 낸다:
//   - 판이 끝날 때마다: 합칠 수 있는 카드는 다 합친다 → 아직 없는 건물을 KIND_ORDER 순서로 하나 짓는다(돈 되면)
//     → 열린 건물마다 들어갈 수 있는 가장 높은 등급 카드를 넣는다(한 장 = 한 명).
//   - 카드: 내가 잡은 말마다 awardCard, 첫 체크에 사자 일반(checkCard), 메이트로 이기면 사자 카드, 하나도 못 받으면 위로 카드.
//     카드 주머니(판 중 보관 · 확정)는 흉내 내지 않고 바로 도감에 넣는다.
// 두 규칙을 같은 판으로 견준다: before = 12-03 전(계약전은 settleContract 만), after = W1(settleContractWork 도).
//   node docs/research/2026-12-03-workers/worker-sim.mjs [판수=200] [시드=12030]
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { CONTRACT_SETS } from '../../../src/rules/contractSets.js';
import { contractAiState, contractVerdict, contractCoins, CONTRACT_PLY_LIMIT, RUNG_FULL } from '../../../src/rules/contractGame.js';
import { awardCard, checkCard, consolationCard, mergeList, mergeCard, newCollection } from '../../../src/cards/economy.js';
import { BUILDINGS, KIND_ORDER, buildBlocked, moveIn, moveOut, newVillage, settleContract, settleContractWork, startBuild, tenantRarity } from '../../../src/village/economy.js';
import { islandStage, STAGES, workersOf } from '../../../src/village/workers.js';

const [games = '200', seed0 = '12030'] = process.argv.slice(2);
const N = Number(games);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function playGame(set, seed) {
  const chess = new Chess();
  const rand = mulberry32(seed);
  const keys = [];
  let verdict = { over: false };
  for (;;) {
    const moves = chess.history({ verbose: true });
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, moves, CONTRACT_PLY_LIMIT, RUNG_FULL, null, { w: false, b: false }) });
    if (!pick) break;
    const m = chess.move(pick);
    keys.push(positionKey(m.after));
    verdict = contractVerdict(set, chess.history({ verbose: true }), { checkmate: chess.isCheckmate(), stalemate: chess.isStalemate(), threefold: chess.isThreefoldRepetition(),
      fifty: chess.isDrawByFiftyMoves ? chess.isDrawByFiftyMoves() : false, kingsOnly: chess.board().flat().filter(Boolean).length <= 2 }, CONTRACT_PLY_LIMIT, { w: false, b: false });
    if (verdict.over) break;
  }
  return { moves: chess.history({ verbose: true }), verdict };
}

const TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const SQUARES = ['b2', 'd2', 'f2', 'h2', 'c4', 'e4', 'g4', 'b6', 'd6', 'f6', 'h6'];

const t0 = Date.now();
const log = [];
for (let i = 0; i < N; i++) {
  const set = CONTRACT_SETS[i % CONTRACT_SETS.length];
  const me = i % 2 ? 'b' : 'w';
  const g = playGame(set, Number(seed0) + i * 7919);
  log.push({ set: set.id, me, ...g });
}
const playSec = Math.round((Date.now() - t0) / 1000);

function run(withWork) {
  const v = newVillage();
  const col = newCollection();
  const roll = mulberry32(Number(seed0) + 99);
  const first = { cardUncommon: null, cardRare: null, cardHero: null, workerUncommon: null, workerRare: null, workerHero: null };
  const stageAt = {};
  const builtAt = {};
  const series = [];
  log.forEach((g, i) => {
    const n = i + 1;
    // 카드
    let got = 0;
    let checked = false;
    for (const m of g.moves) {
      if (m.color !== g.me) continue;
      if (m.captured && TYPE[m.captured]) { awardCard(col, TYPE[m.captured], roll()); got += 1; }
      if (!checked && /[+#]$/.test(m.san)) { checkCard(col); checked = true; got += 1; }
    }
    const result = g.verdict.winner === g.me ? 'win' : g.verdict.winner ? 'loss' : 'draw';
    if (result === 'win' && g.verdict.reason === 'checkmate') { awardCard(col, 'king', roll()); got += 1; }
    if (!got) consolationCard(col, roll());
    for (const [r, key] of [[1, 'cardUncommon'], [2, 'cardRare'], [3, 'cardHero']]) {
      if (first[key] === null && Object.entries(col.cards).some(([id, c]) => c > 0 && Number(id.split('_')[1]) >= r)) first[key] = n;
    }
    // 정산
    settleContract(v, { gameId: n, coins: contractCoins(result, g.verdict.reason, g.set), reason: g.verdict.reason });
    if (withWork) settleContractWork(v, { gameId: n, color: g.me, reason: g.verdict.reason });
    // 정책: 합치기 → 짓기 → 입주
    for (let k = 0; k < 20; k++) { const m = mergeList(col)[0]; if (!m) break; mergeCard(col, m.animal, m.rarity); }
    const kind = KIND_ORDER.find((k) => !v.built.some((b) => b.kind === k));
    const sq = SQUARES.find((s) => !v.built.some((b) => b.sq === s));
    if (kind && sq && !buildBlocked(v, kind, sq)) startBuild(v, kind, sq);
    for (const b of v.built) moveOut(v, b.id);
    const pool = Object.entries(col.cards).flatMap(([id, c]) => Array(c).fill(id)).sort((a, b) => tenantRarity(b) - tenantRarity(a));
    for (const b of v.built.filter((x) => x.ready)) {
      const i2 = pool.findIndex((id) => tenantRarity(id) >= BUILDINGS[b.kind].minRarity);
      if (i2 >= 0 && moveIn(v, col, b.id, pool[i2])) pool.splice(i2, 1);
    }
    const ws = workersOf(v).filter((w) => w.working);
    for (const [r, key] of [[1, 'workerUncommon'], [2, 'workerRare'], [3, 'workerHero']]) if (first[key] === null && ws.some((w) => w.rarity >= r)) first[key] = n;
    const st = islandStage(v);
    for (let s = 1; s <= st.index; s++) if (stageAt[STAGES[s].id] === undefined) stageAt[STAGES[s].id] = n;
    const ready = v.built.filter((b) => b.ready).length;
    for (let k = 1; k <= ready; k++) if (builtAt[k] === undefined) builtAt[k] = n;
    if ([1, 5, 10, 20, 30, 50, 100, 150, 200].includes(n)) series.push({ n, games: v.games, coins: v.coins, built: v.built.length, ready, workers: ws.length, stage: st.ko });
  });
  return { first, stageAt, builtAt, series, end: { games: v.games, coins: v.coins, ready: v.built.filter((b) => b.ready).length, stage: islandStage(v).ko } };
}

const results = { args: { games: N, seed: Number(seed0) }, playSec, results: { before: run(false), after: run(true) } };
const tally = log.reduce((o, g) => { const r = g.verdict.winner === g.me ? 'win' : g.verdict.winner ? 'loss' : 'draw'; o[r] = (o[r] || 0) + 1; return o; }, {});
results.results.games = tally;
const out = new URL(`./worker-sim-${N}.json`, import.meta.url);
writeFileSync(out, JSON.stringify(results, null, 1));
console.log(JSON.stringify(results.results, null, 1));
console.log(`판 두기 ${playSec}초`);
