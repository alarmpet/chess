// 과수원(시장 경제 ME-2, docs/plans/2026-12-07-market-economy-plan.md §3). 순수 함수 — DOM · three · 저장 없음.
// 판 끝이 시계다: 나무는 「심은 판 수」만 적고, 섬을 열 때(tendOrchard) 그동안 끝난 판 수만큼 자란다 — 이긴 판이 아니라 끝낸 판.
// 그래서 판 정산(economy.js settleGame · 첫 화면 번들)은 바꾸지 않는다. 나무는 죽지 않고, 바구니가 차면 열매는 나무에 매달려 기다린다.
// 저장: `wildcrown.village.v1` 의 `orchard`(없으면 처음 상태). 정리는 읽을 때 이 파일이 한다(rooms.js 와 같은 방식).
import { influenceSquares, tenantAnimal, tenantRarity } from './economy.js';

/** 나무 넷. `first` = 심고 몇 판 끝나면 첫 열매, `price` = 장터가 사는 값(도토리), `star` = 묘목에 드는 별가루(ME-1 관문). 모두 시작값 추정. */
export const TREES = {
  apple: { ko: '사과나무', fruit: '사과', icon: '🍎', cost: 20, star: 0, first: 3, price: 4 },
  orange: { ko: '귤나무', fruit: '귤', icon: '🍊', cost: 35, star: 0, first: 4, price: 5 },
  grape: { ko: '포도 덩굴', fruit: '포도', icon: '🍇', cost: 40, star: 2, first: 5, price: 5 },
  peach: { ko: '복숭아나무', fruit: '복숭아', icon: '🍑', cost: 60, star: 4, first: 6, price: 8 }
};
export const TREE_KINDS = Object.keys(TREES);
export const PLOTS_MAX = 6;          // v1 의 열두 칸은 시장 수입이 체스를 덮었다(설계 시뮬) — 여섯
export const HANG = 3;               // 한 나무에 매달려 기다리는 열매의 최대
export const FRUIT_MAX = 12;         // 바구니에 과일 종류마다
export const STAGES = ['묘목', '새싹', '꽃', '열매'];
/** 과수원이 열리는 때: 밭이 문을 연 뒤(농사 다음 단계). */
export const orchardOpen = (v) => (v.built || []).some((b) => b.kind === 'field' && b.ready);

/** n 번째 칸(1부터)의 값. 첫 칸은 무료, 셋째 칸부터 별가루도 든다. */
export const plotCost = (n) => ({ coins: n <= 1 ? 0 : 40 * (n - 1), star: n >= 3 ? 2 : 0 });

const blank = () => ({ plots: 1, trees: [], fruit: {}, groves: [], island: 0, seen: 0, sold: 0 });

/** 저장에서 읽은 과수원을 바로잡는다. 다른 섬으로 옮겨 왔으면 지난 섬의 나무는 「끝낸 섬의 과수원」(groves)이 된다. */
export function readOrchard(v) {
  const raw = v.orchard && typeof v.orchard === 'object' ? v.orchard : null;
  const o = blank();
  if (raw) {
    o.plots = Math.max(1, Math.min(PLOTS_MAX, Math.floor(Number(raw.plots)) || 1));
    o.trees = (Array.isArray(raw.trees) ? raw.trees : []).filter((t) => t && TREES[t.kind] && /^[a-h][1-8]$/.test(t.sq)).slice(0, PLOTS_MAX).map((t) => ({
      kind: t.kind, sq: t.sq, at: Math.max(0, Math.floor(Number(t.at)) || 0), hang: Math.max(0, Math.min(HANG, Math.floor(Number(t.hang)) || 0)), got: Math.max(0, Math.floor(Number(t.got)) || 0)
    }));
    for (const k of TREE_KINDS) { const n = Math.floor(Number(raw.fruit?.[k])); if (n > 0) o.fruit[k] = Math.min(FRUIT_MAX, n); }
    o.groves = (Array.isArray(raw.groves) ? raw.groves : []).filter((g) => g && TREES[g.kind] && g.n > 0).map((g) => ({ kind: g.kind, n: Math.floor(g.n) }));
    o.island = Math.max(0, Math.floor(Number(raw.island)) || 0);
    o.seen = Math.max(0, Math.floor(Number(raw.seen)) || 0);
    o.sold = Math.max(0, Math.floor(Number(raw.sold)) || 0);
  } else {
    o.island = v.island || 0;
    o.seen = v.games || 0;
  }
  // 새 섬(startNewIsland): 열매를 맺은 나무는 끝낸 섬에 남아 판마다 과일을 보낸다(군도 방식). 아직 어린 나무도 그 섬에 남는다 — 칸은 따라온다.
  if (o.island !== (v.island || 0)) {
    for (const t of o.trees) if (stageOf(t, v.games || 0, 0) === 3) {
      const g = o.groves.find((x) => x.kind === t.kind);
      if (g) g.n += 1; else o.groves.push({ kind: t.kind, n: 1 });
    }
    o.trees = [];
    o.island = v.island || 0;
  }
  return o;
}

/** 이 나무에 닿는 일꾼(입주한 건물의 영향 칸이 나무 칸을 덮는다). 미어캣 숙련공 이상 → 열매 +1, 판다 → 첫 열매 한 판 빨리. */
export function treeHelpers(v, sq) {
  let farmer = false;
  let gardener = false;
  for (const b of v.built || []) {
    if (!b.ready || !b.tenant) continue;
    const animal = tenantAnimal(b.tenant);
    if (animal !== 'meerkat' && animal !== 'panda') continue;
    if (!influenceSquares(animal, b.sq).includes(sq)) continue;
    if (animal === 'meerkat' && tenantRarity(b.tenant) >= 1) farmer = true;
    if (animal === 'panda') gardener = true;
  }
  return { farmer, gardener };
}

/** 자라는 단계 0~3(묘목 → 새싹 → 꽃 → 열매). `early` = 판다가 줄여 준 판 수. */
export function stageOf(t, games, early = 0) {
  const first = Math.max(1, TREES[t.kind].first - early);
  const age = games - t.at;
  if (age >= first) return 3;
  return Math.min(2, Math.floor((age / first) * 3));
}

/** 첫 열매까지 남은 판 수(열매가 달렸으면 0). */
export function gamesToFruit(v, t) {
  const { gardener } = treeHelpers(v, t.sq);
  const first = Math.max(1, TREES[t.kind].first - (gardener ? 1 : 0));
  return Math.max(0, first - ((v.games || 0) - t.at));
}

/**
 * 섬을 열 때 한 번: 마지막으로 본 뒤 끝난 판마다 열매가 열리고(한 그루 1, 미어캣 농부 +1, 나무에 HANG 까지),
 * 바구니로 옮긴다(종류마다 FRUIT_MAX 까지 — 넘치면 나무에 남는다). 끝낸 섬의 과수원도 판마다 그 수만큼 보낸다.
 * 돌려주는 것: { picked: {종류: 수}, groves: {종류: 수}, games: 지난 판 수 }.
 */
export function tendOrchard(v) {
  const o = readOrchard(v);
  const now = v.games || 0;
  const passed = Math.max(0, now - o.seen);
  const picked = {};
  const fromGroves = {};
  for (const t of o.trees) {
    const { farmer, gardener } = treeHelpers(v, t.sq);
    const first = Math.max(1, TREES[t.kind].first - (gardener ? 1 : 0));
    // 열매를 맺기 시작한 판부터 지난번에 본 판 사이만 센다
    const ripeFrom = t.at + first;
    const games = Math.max(0, now - Math.max(o.seen, ripeFrom - 1));
    t.hang = Math.min(HANG, t.hang + games * (1 + (farmer ? 1 : 0)));
    const room = FRUIT_MAX - (o.fruit[t.kind] || 0);
    const take = Math.min(room, t.hang);
    if (take > 0) {
      o.fruit[t.kind] = (o.fruit[t.kind] || 0) + take;
      t.hang -= take;
      t.got += take;
      picked[t.kind] = (picked[t.kind] || 0) + take;
    }
  }
  for (const g of o.groves) {
    const take = Math.min(FRUIT_MAX - (o.fruit[g.kind] || 0), g.n * passed);
    if (take > 0) { o.fruit[g.kind] = (o.fruit[g.kind] || 0) + take; fromGroves[g.kind] = (fromGroves[g.kind] || 0) + take; }
  }
  o.seen = now;
  v.orchard = o;
  return { picked, groves: fromGroves, games: passed };
}

/** 칸을 하나 더 산다. 못 사면 까닭('max' · 'coins' · 'star'). `col` 은 별가루 지갑. */
export function buyPlot(v, col = /** @type {{ dust: number } | null} */ (null)) {
  const o = readOrchard(v);
  if (o.plots >= PLOTS_MAX) return 'max';
  const c = plotCost(o.plots + 1);
  if ((v.coins || 0) < c.coins) return 'coins';
  if (c.star && (col?.dust || 0) < c.star) return 'star';
  v.coins -= c.coins;
  if (c.star && col) col.dust -= c.star;
  o.plots += 1;
  v.orchard = o;
  return null;
}

/** 이 나무를 심을 수 없는 까닭(없으면 null): 'closed' · 'unknown' · 'plots' · 'coins' · 'star' · 'taken'. */
export function plantBlocked(v, kind, sq, col = /** @type {{ dust: number } | null} */ (null), isTaken = (/** @type {string} */ _s) => false) {
  if (!orchardOpen(v)) return 'closed';
  const t = TREES[kind];
  if (!t) return 'unknown';
  const o = readOrchard(v);
  if (o.trees.length >= o.plots) return 'plots';
  if ((v.coins || 0) < t.cost) return 'coins';
  if (t.star && (col?.dust || 0) < t.star) return 'star';
  if (sq && (isTaken(sq) || o.trees.some((x) => x.sq === sq))) return 'taken';
  return null;
}

export function plantTree(v, kind, sq, col = /** @type {{ dust: number } | null} */ (null), isTaken = (/** @type {string} */ _s) => false) {
  if (!sq || !/^[a-h][1-8]$/.test(sq) || plantBlocked(v, kind, sq, col, isTaken)) return false;
  const o = readOrchard(v);
  v.coins -= TREES[kind].cost;
  if (TREES[kind].star && col) col.dust -= TREES[kind].star;
  o.trees.push({ kind, sq, at: v.games || 0, hang: 0, got: 0 });
  v.orchard = o;
  return true;
}

/** 장터(문 연 건물)가 과일을 산다 — 기준값 그대로(시세 · 섬 수요는 ME-3). 장터가 없으면 'market'. 돌려주는 것: 받은 도토리. */
export function sellFruit(v, kind, n = Infinity) {
  if (!(v.built || []).some((b) => b.kind === 'market' && b.ready)) return 'market';
  const o = readOrchard(v);
  const have = o.fruit[kind] || 0;
  const k = Math.max(0, Math.min(have, n));
  if (!TREES[kind] || !k) return 0;
  o.fruit[kind] = have - k;
  if (!o.fruit[kind]) delete o.fruit[kind];
  const coins = k * TREES[kind].price;
  v.coins += coins;
  o.sold += k;
  v.orchard = o;
  return coins;
}

export const fruitCount = (v) => Object.values(readOrchard(v).fruit).reduce((a, n) => a + n, 0);
