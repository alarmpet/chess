// 과수원(시장 경제 ME-2, docs/plans/2026-12-07-market-economy-plan.md §3): 끝낸 판 수로 자라고, 나무는 죽지 않고, 일꾼이 돕고,
// 끝낸 섬의 과수원은 판마다 과일을 보낸다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newVillage, squareFree } from '../src/village/economy.js';
import { FRUIT_MAX, HANG, PLOTS_MAX, TREES, buyPlot, gamesToFruit, orchardOpen, plantBlocked, plantTree, plotCost, readOrchard, sellFruit, stageOf, tendOrchard } from '../src/village/orchard.js';

function farm() {
  const v = newVillage();
  v.coins = 1000;
  v.built.push({ id: v.nextId++, kind: 'field', sq: 'a1', tenant: null, level: 0, ready: true });
  return v;
}

test('밭이 문을 연 뒤에 열리고, 칸 수만큼 심는다(첫 칸 무료, 셋째 칸부터 별가루)', () => {
  const v = newVillage();
  assert.equal(orchardOpen(v), false);
  assert.equal(plantBlocked(v, 'apple', 'c3'), 'closed');
  const f = farm();
  assert.equal(plantTree(f, 'apple', 'c3'), true);
  assert.equal(f.coins, 1000 - TREES.apple.cost);
  assert.equal(plantBlocked(f, 'apple', 'c4'), 'plots');
  assert.equal(squareFree(f, 'c3'), false, '나무 칸에는 건물을 놓지 못한다');
  assert.deepEqual(plotCost(1), { coins: 0, star: 0 });
  assert.equal(buyPlot(f), null);
  assert.equal(f.coins, 1000 - TREES.apple.cost - plotCost(2).coins);
  assert.equal(buyPlot(f, { dust: 0 }), 'star');
  const w = { dust: 5 };
  assert.equal(buyPlot(w && f, w), null);
  assert.equal(w.dust, 5 - plotCost(3).star);
  while (!buyPlot(f, { dust: 99 })) { /* 끝까지 */ }
  assert.equal(readOrchard(f).plots, PLOTS_MAX);
  assert.equal(buyPlot(f, { dust: 99 }), 'max');
});

test('포도 · 복숭아는 별가루도 든다', () => {
  const v = farm();
  assert.equal(plantBlocked(v, 'grape', 'c3', { dust: 1 }), 'star');
  const w = { dust: TREES.peach.star };
  assert.equal(plantTree(v, 'peach', 'c3', w), true);
  assert.equal(w.dust, 0);
});

test('이긴 판이 아니라 끝낸 판 수로 자라고, 첫 열매 뒤로는 판마다 한 그루에 1', () => {
  const v = farm();
  plantTree(v, 'apple', 'c3');
  const t = () => readOrchard(v).trees[0];
  assert.equal(stageOf(t(), v.games), 0);
  v.games += TREES.apple.first - 1;
  assert.deepEqual(tendOrchard(v).picked, {});
  assert.equal(stageOf(t(), v.games), 2);
  assert.equal(gamesToFruit(v, t()), 1);
  v.games += 1;
  assert.deepEqual(tendOrchard(v).picked, { apple: 1 });
  v.games += 2;
  assert.deepEqual(tendOrchard(v).picked, { apple: 2 });
  assert.equal(readOrchard(v).fruit.apple, 3);
});

test('바구니가 차면 버리지 않고 나무에 매달려 기다린다(나무에도 상한)', () => {
  const v = farm();
  plantTree(v, 'apple', 'c3');
  v.orchard.fruit = { apple: FRUIT_MAX };
  v.games += 50;
  tendOrchard(v);
  assert.equal(readOrchard(v).trees[0].hang, HANG);
  assert.equal(readOrchard(v).fruit.apple, FRUIT_MAX);
  v.built.push({ id: v.nextId++, kind: 'market', sq: 'b1', tenant: null, level: 0, ready: true });
  assert.equal(sellFruit(v, 'apple', 5), 5 * TREES.apple.price);
  tendOrchard(v);
  assert.equal(readOrchard(v).fruit.apple, FRUIT_MAX - 5 + HANG, '기다리던 열매가 바구니로');
});

test('장터가 있어야 팔고, 기준값 그대로 산다', () => {
  const v = farm();
  v.orchard = { ...readOrchard(v), fruit: { peach: 4 } };
  assert.equal(sellFruit(v, 'peach'), 'market');
  v.built.push({ id: v.nextId++, kind: 'market', sq: 'b1', tenant: null, level: 0, ready: true });
  const before = v.coins;
  assert.equal(sellFruit(v, 'peach'), 4 * TREES.peach.price);
  assert.equal(v.coins, before + 4 * TREES.peach.price);
  assert.equal(sellFruit(v, 'peach'), 0);
});

test('미어캣 농부(숙련공 이상)가 닿으면 +1, 판다 정원사가 닿으면 첫 열매가 한 판 빠르다', () => {
  const v = farm();
  // 미어캣은 바로 앞 한 칸(c2 → c3)
  v.built.push({ id: v.nextId++, kind: 'shelter', sq: 'c2', tenant: 'meerkat_1', level: 0, ready: true });
  plantTree(v, 'apple', 'c3');
  v.games += TREES.apple.first;
  assert.deepEqual(tendOrchard(v).picked, { apple: 2 });
  const p = farm();
  // 판다는 대각선 줄(a1 → c3)
  p.built[0].tenant = 'panda_0';
  plantTree(p, 'orange', 'c3');
  assert.equal(gamesToFruit(p, readOrchard(p).trees[0]), TREES.orange.first - 1);
});

test('새 섬으로 가면 열매를 맺은 나무는 끝낸 섬의 과수원이 되어 판마다 과일을 보낸다 · 칸은 따라온다', () => {
  const v = farm();
  buyPlot(v);
  plantTree(v, 'apple', 'c3');
  plantTree(v, 'orange', 'c4');
  v.games += TREES.apple.first;   // 사과만 열매
  tendOrchard(v);
  v.island += 1;
  tendOrchard(v);                 // 섬을 옮긴 바로 그때 읽는다(섬 화면이 startNewIsland 뒤에 부른다)
  v.games += 2;
  const got = tendOrchard(v);
  const o = readOrchard(v);
  assert.equal(o.trees.length, 0);
  assert.equal(o.plots, 2);
  assert.deepEqual(o.groves, [{ kind: 'apple', n: 1 }]);
  assert.deepEqual(got.groves, { apple: 2 });
  assert.equal(squareFree(v, 'c3'), true, '지난 섬의 나무 칸은 새 섬에서 비어 있다');
});
