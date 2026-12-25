// 시장 경제 설계 시뮬(2026-12-07, docs/plans/2026-12-07-market-economy-plan.md). 게임 코드를 바꾸기 전에 **설계안의 숫자**를 재는 장난감 모형.
// 실제 chess.js 판(봇) → 판의 일(이김 · 잡기 · 메이트) → 도토리 · 진주 → 과수원 · 시장 · 꾸미기 하수구.
// 봇은 사람이 아니다 — 경제의 모양(쌓이나, 막히나, 값이 바닥에 붙나)만 잰다. 숫자는 모두 시작값 추정.
//   node tools/market_sim.mjs [회 수=30] [판 수=120] [--json out.json]
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const args = process.argv.slice(2);
const nums = args.filter((a) => /^\d+$/.test(a)).map(Number);
const RUNS = nums[0] || 30;
const GAMES = nums[1] || 120;
const jsonAt = args.indexOf('--json');
// --gas deeds(기본: 체스의 한 일) | games(codex 안: 판마다 고르게 — 승패와 무관, 판당 1.5)
const GAS = args.includes('games') ? 'games' : 'deeds';

// ── 설계값(시작값 추정) ───────────────────────────────────────────────
export const P = {
  acorn: { win: 30, draw: 20, loss: 15 },
  // 진주(가스): 체스의 「한 일」에서만. 판당 최대 PEARL_CAP. 진 판도 잡기 · 의뢰로 받는다.
  pearl: { win: 1, bigCapture: 1, mate: 1, quest: 1, cap: 3, pityEvery: 2 },   // 2판 연속 0 이면 다음 판 1
  questChance: 0.45,           // 의뢰(다음 판에 X 잡기)를 해내는 비율 — 봇 근사
  trees: {
    apple: { acorn: 20, pearl: 0, grow: 3, yield: 2, fruit: 'apple' },
    orange: { acorn: 35, pearl: 0, grow: 4, yield: 2, fruit: 'orange' },
    grape: { acorn: 40, pearl: 1, grow: 5, yield: 3, fruit: 'grape' },
    peach: { acorn: 60, pearl: 2, grow: 6, yield: 3, fruit: 'peach' }
  },
  plotsStart: 2, plotMax: 12, plotCost: (n) => ({ acorn: 25 * n, pearl: n >= 4 ? 1 : 0 }),   // n = 지금 칸 수
  goods: { apple: 4, orange: 5, grape: 5, peach: 8, pie: 14, juice: 16, jam: 22 },
  // 가공(변환기): 재료 2 → 상품 1, 판마다 가게 하나가 MAKE 개까지
  recipes: { pie: { from: 'apple', n: 2, shop: 'bakery' }, juice: { from: 'grape', n: 2, shop: 'press' }, jam: { from: 'peach', n: 2, shop: 'press' } },
  shops: { press: { acorn: 120, pearl: 3 } },
  make: 2,
  // 시장: 값 = 기준값 × max(바닥, 1 - 기울기 × 최근 판 수량). 최근 판 수량은 판마다 RECOVER 만큼 줄어든다.
  // 시세(판 끝 시드): 보통 ×1.0 60% · 인기 ×1.3 30% · 특가 ×1.6 10%. 섬 수요 ×1.3(한 물건). 포화: 최근 판 수량마다 -5%, 바닥 0.7, 판마다 절반 회복.
  market: { trend: [[1.0, 0.6], [1.3, 0.3], [1.6, 0.1]], island: 1.3, slope: 0.05, floor: 0.7, recover: 0.5 },
  // 하수구: 끝없는 꾸미기 목록. 등급 1~4, 진주가 드는 것은 3 · 4 등급.
  decor: [{ acorn: 15, pearl: 0 }, { acorn: 30, pearl: 0 }, { acorn: 60, pearl: 1 }, { acorn: 120, pearl: 2 }],
  buildings: [20, 30, 40, 60, 80, 120, 160, 240].map((c, i) => ({ acorn: c, pearl: i >= 5 ? i - 4 : 0 }))   // 위의 셋에 진주 1 · 2 · 3
};

// --v2: 1차 결과(과수원 · 시장 수입이 체스 수입을 덮음, 진주가 넘침)를 고친 값
if (args.includes('--v2') || args.includes('--v3')) {
  Object.assign(P.trees, {
    apple: { acorn: 20, pearl: 0, grow: 3, yield: 1, fruit: 'apple' },
    orange: { acorn: 35, pearl: 0, grow: 4, yield: 1, fruit: 'orange' },
    grape: { acorn: 40, pearl: 2, grow: 5, yield: 1, fruit: 'grape' },
    peach: { acorn: 60, pearl: 4, grow: 6, yield: 1, fruit: 'peach' }
  });
  P.plotsStart = 1; P.plotMax = 6; P.plotCost = (n) => ({ acorn: 40 * n, pearl: n >= 3 ? 2 : 0 });
  P.shops.press = { acorn: 120, pearl: 6 };
  P.decor = [{ acorn: 15, pearl: 0 }, { acorn: 30, pearl: 0 }, { acorn: 60, pearl: 2 }, { acorn: 120, pearl: 4 }];
  P.buildings = [20, 30, 40, 60, 80, 120, 160, 240].map((c, i) => ({ acorn: c, pearl: [0, 0, 0, 0, 0, 3, 5, 8][i] }));
}
// --v3: v2 + 가공품 값을 낮춤(체스 몫 50% 목표) + 봇이 다음 건물의 진주 · 도토리 몫을 남기고 쓴다
const V3 = args.includes('--v3');
if (V3) Object.assign(P.goods, { pie: 9, juice: 10, jam: 12 });
// ── 봇 대국 ───────────────────────────────────────────────────────
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function choose(chess, skill) {
  const moves = chess.moves({ verbose: true });
  if (Math.random() < skill) {
    let best = null, top = 0;
    for (const m of moves) {
      const s = (m.san.endsWith('#') ? 100 : 0) + (m.captured ? VALUE[m.captured] : 0);
      if (s > top) { top = s; best = m; }
    }
    if (best) return best;
  }
  return moves[Math.floor(Math.random() * moves.length)];
}
function playGame(mine, theirs) {
  const chess = new Chess();
  let big = 0, caps = 0, plies = 0;
  while (!chess.isGameOver() && plies < 160) {
    const white = chess.turn() === 'w';
    const m = chess.move(choose(chess, white ? mine : theirs));
    plies++;
    if (white && m.captured) { caps++; if (m.captured === 'r' || m.captured === 'q') big++; }
  }
  const won = chess.isCheckmate() && chess.turn() === 'b';
  const lost = chess.isCheckmate() && chess.turn() === 'w';
  return { result: won ? 'win' : lost ? 'loss' : 'draw', big, caps, mate: won };
}

// ── 한 사람의 섬 ─────────────────────────────────────────────────────
function run(mine, theirs) {
  const s = { acorn: 30, pearl: 0, dry: 0, plots: P.plotsStart, trees: [], goods: {}, sold: {}, built: 0, press: false, decor: 0, decorPearl: 0 };
  const log = { pearlGames: 0, pearls: 0, firstGrape: null, firstPress: null, allBuilt: null, acornAt: {}, decorAt: {}, floorHits: 0, priceSamples: 0, idle: 0, sales: 0 };
  const sat = (g) => Math.max(P.market.floor, 1 - P.market.slope * (s.sold[g] || 0));
  const price = (g) => P.goods[g] * sat(g);
  const local = Object.keys(P.goods)[Math.floor(Math.random() * Object.keys(P.goods).length)];   // 이 섬이 비싸게 사는 것
  for (let g = 1; g <= GAMES; g++) {
    const game = playGame(mine, theirs);
    // 판 끝: 도토리 · 진주
    s.acorn += P.acorn[game.result];
    log.chessAcorn = (log.chessAcorn || 0) + P.acorn[game.result];
    let pearl = (game.result === 'win' ? P.pearl.win : 0) + Math.min(1, game.big) * P.pearl.bigCapture + (game.mate ? P.pearl.mate : 0) + (Math.random() < P.questChance ? P.pearl.quest : 0);
    pearl = Math.min(P.pearl.cap, pearl);
    if (GAS === 'games') pearl = g % 2 ? 1 : 2;
    log.wins = (log.wins || 0) + (game.result === 'win' ? 1 : 0);
    if (!pearl && ++s.dry >= P.pearl.pityEvery) { pearl = 1; }
    if (pearl) s.dry = 0;
    s.pearl += pearl;
    log.pearls += pearl;
    if (pearl) log.pearlGames++;
    // 과수원: 자라고 거둔다
    for (const t of s.trees) {
      t.age++;
      const spec = P.trees[t.kind];
      if (t.age >= spec.grow) s.goods[spec.fruit] = (s.goods[spec.fruit] || 0) + spec.yield;
    }
    // 가공: 비싼 상품이 되면 만든다
    for (const [out, r] of Object.entries(P.recipes)) {
      if (r.shop === 'press' && !s.press) continue;
      const k = Math.min(P.make, Math.floor((s.goods[r.from] || 0) / r.n));
      if (k > 0 && P.goods[out] > r.n * price(r.from)) { s.goods[r.from] -= k * r.n; s.goods[out] = (s.goods[out] || 0) + k; }
    }
    // 시장: 판마다 물건마다 시세를 굴린다. 인기 · 특가면 다 팔고, 보통이면 창고가 10 을 넘는 만큼만 판다(창고는 썩지 않는다).
    for (const good of Object.keys(s.goods)) {
      let r = Math.random(), t = 1;
      for (const [m, w] of P.market.trend) { if ((r -= w) < 0) { t = m; break; } }
      const keep = t > 1 ? 0 : 10;
      while (s.goods[good] > keep) {
        const p = price(good) * t * (good === local ? P.market.island : 1);
        log.priceSamples++;
        if (sat(good) <= P.market.floor + 1e-9) log.floorHits++;
        s.acorn += Math.floor(p);
        log.marketAcorn = (log.marketAcorn || 0) + Math.floor(p);
        s.goods[good]--;
        s.sold[good] = (s.sold[good] || 0) + 1;
        log.sales++;
        log.maxMult = Math.max(log.maxMult || 0, t * (good === local ? P.market.island : 1) * sat(good));
      }
    }
    for (const good of Object.keys(s.sold)) s.sold[good] *= 1 - P.market.recover;
    // 쓰기 정책: 건물 → 과수원(칸이 비면 심을 수 있는 가장 비싼 나무) → 칸 넓히기 → 짜는 집 → 꾸미기(남는 것 모두)
    const payRaw = (c) => { if (s.acorn >= c.acorn && s.pearl >= (c.pearl || 0)) { s.acorn -= c.acorn; s.pearl -= c.pearl || 0; return true; } return false; };
    while (s.built < 8 && payRaw(P.buildings[s.built])) s.built++;
    const keep = V3 && s.built < 8 ? P.buildings[s.built] : { acorn: 0, pearl: 0 };
    const pay = (c) => (s.acorn - c.acorn >= keep.acorn && s.pearl - (c.pearl || 0) >= keep.pearl ? payRaw(c) : false);
    if (s.built >= 8 && !log.allBuilt) log.allBuilt = g;
    if (s.built >= 3) {
      while (s.trees.length < s.plots) {
        const kind = ['peach', 'grape', 'orange', 'apple'].find((k) => s.acorn >= P.trees[k].acorn && s.pearl >= P.trees[k].pearl);
        if (!kind || !pay(P.trees[kind])) break;
        s.trees.push({ kind, age: 0 });
        if (kind === 'grape' && !log.firstGrape) log.firstGrape = g;
      }
      if (s.trees.length >= s.plots && s.plots < P.plotMax && pay(P.plotCost(s.plots))) s.plots++;
      if (!s.press && s.trees.some((t) => t.kind === 'grape' || t.kind === 'peach') && pay(P.shops.press)) { s.press = true; log.firstPress = g; }
    }
    if (s.built >= 8) {
      let bought = false;
      for (let tier = 3; tier >= 0; tier--) while (pay(P.decor[tier])) { s.decor++; if (P.decor[tier].pearl) s.decorPearl++; bought = true; }
      if (!bought) log.idle++;
    }
    if ([20, 40, 60, 90, 120].includes(g)) { log.acornAt[g] = s.acorn; log.decorAt[g] = s.decor; }
  }
  return { ...log, maxMult: log.maxMult || 0, winRate: (log.wins || 0) / GAMES, chessShare: (log.chessAcorn || 0) / ((log.chessAcorn || 0) + (log.marketAcorn || 0)), pearlPerGame: log.pearls / GAMES, pearlGameShare: log.pearlGames / GAMES, floorShare: log.priceSamples ? log.floorHits / log.priceSamples : 0, decor: s.decor, decorPearl: s.decorPearl, trees: s.trees.length, plots: s.plots, acornEnd: s.acorn, pearlEnd: s.pearl };
}

const q = (xs, p) => { const a = xs.filter((x) => x !== null && x !== undefined).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : null; };
const PROFILES = [['강함', 0.8, 0.3], ['보통', 0.5, 0.5], ['약함(자주 짐)', 0.25, 0.7]];
// 판의 결과 · 잡기 · 메이트 비율도 함께 적는다(진주가 어디서 오는지)
const out = {};
for (const [name, mine, theirs] of PROFILES) {
  const rs = Array.from({ length: RUNS }, () => run(mine, theirs));
  const med = (k) => q(rs.map((r) => r[k]), 0.5);
  const row = {
    승률: +med('winRate').toFixed(2), 체스도토리몫: +med('chessShare').toFixed(2), 진주판당: +med('pearlPerGame').toFixed(2), 진주받은판비율: +med('pearlGameShare').toFixed(2),
    건물8채: med('allBuilt'), 건물8채p90: q(rs.map((r) => r.allBuilt ?? GAMES + 1), 0.9), 첫포도: med('firstGrape'), 짜는집: med('firstPress'),
    도토리잔고: Object.fromEntries([20, 40, 60, 90, 120].filter((g) => g <= GAMES).map((g) => [g, q(rs.map((r) => r.acornAt[g]), 0.5)])),
    꾸밈누적: Object.fromEntries([20, 40, 60, 90, 120].filter((g) => g <= GAMES).map((g) => [g, q(rs.map((r) => r.decorAt[g]), 0.5)])),
    진주꾸밈: med('decorPearl'), 나무: med('trees'), 칸: med('plots'), 값바닥비율: +med('floorShare').toFixed(2), 쓸곳없는판: med('idle'), 최고판매배율: +q(rs.map((r) => r.maxMult), 0.99).toFixed(2)
  };
  out[name] = row;
  console.log(`${name} (${mine} 대 ${theirs}, ${RUNS}회 × ${GAMES}판, 가스=${GAS}${V3 ? ' · v3' : args.includes('--v2') ? ' · v2' : ''})`, JSON.stringify(row));
}
if (jsonAt >= 0) writeFileSync(args[jsonAt + 1], JSON.stringify({ P: { ...P, plotCost: 'n=>25n,+1진주(n>=4)' }, out }, null, 1));
