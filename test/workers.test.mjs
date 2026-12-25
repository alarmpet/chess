// 일꾼 섬 W1(docs/plans/2026-12-03-worker-island-plan.md): 직업 · 등급 · 「방금 한 일」 · 섬 단계 · 계약전 판도 일꾼이 일한다(K-3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newVillage, settleContract, settleContractWork, startBuild, moveIn } from '../src/village/economy.js';
import { JOBS, GRADES, deedsOf, islandStage, workersOf } from '../src/village/workers.js';

const col = (cards) => ({ cards });
function villageWith(list) {
  const v = newVillage();
  v.coins = 10000;
  const cards = {};
  for (const [kind, sq, card] of list) {
    assert.equal(startBuild(v, kind, sq, { dust: 999 }), true, `${kind} 짓기`);
    v.built[v.built.length - 1].ready = true;
    if (card) {
      cards[card] = (cards[card] || 0) + 1;
      assert.equal(moveIn(v, col(cards), v.built[v.built.length - 1].id, card), true, `${card} 입주`);
    }
  }
  return v;
}

test('동물 여섯이 모두 직업을 갖고, 등급은 넷이다', () => {
  assert.deepEqual(Object.keys(JOBS).sort(), ['kangaroo', 'lion', 'meerkat', 'panda', 'rhino', 'tiger']);
  assert.equal(new Set(Object.values(JOBS).map((j) => j.id)).size, 6);
  assert.deepEqual(GRADES.map((g) => g.rarity), [0, 1, 2, 3]);
});

test('일꾼 = 입주한 카드: 직업 · 등급 · 영향 칸 · 다음 등급', () => {
  const v = villageWith([['field', 'b2', 'meerkat_0'], ['bakery', 'd4', 'rhino_2'], ['mill', 'f6', null]]);
  const ws = workersOf(v);
  assert.equal(ws.length, 2);
  const farmer = ws.find((w) => w.animal === 'meerkat');
  assert.equal(farmer.job, 'farmer');
  assert.equal(farmer.grade, '일손');
  assert.deepEqual(farmer.reach, ['b3']);
  assert.equal(farmer.next.grade, '숙련공');
  const builder = ws.find((w) => w.animal === 'rhino');
  assert.equal(builder.grade, '반장');
  assert.equal(builder.reach.includes('d5') && builder.reach.includes('a4'), true);
});

test('계약전 판도 일꾼이 일한다: 판 수 · 건물 열기 · 수확, 같은 판은 한 번, 기권은 쉰다', () => {
  const v = villageWith([['field', 'b2', 'meerkat_0']]);
  startBuild(v, 'market', 'g5');
  assert.equal(v.built.find((b) => b.kind === 'market').ready, false);
  const games = v.games;
  const grain = v.grain;
  settleContract(v, { gameId: 5, coins: 18, reason: 'contract' });
  const r = settleContractWork(v, { gameId: 5, color: 'b', reason: 'contract' });
  assert.equal(v.games, games + 1);
  assert.deepEqual(r.opened, ['market']);
  assert.equal(v.built.every((b) => b.ready), true);
  assert.equal(r.harvest.grain > 0, true);
  assert.equal(v.grain > grain || r.harvest.sold > 0, true);
  assert.equal(settleContractWork(v, { gameId: 5, color: 'b' }), null, '같은 판 두 번');
  const resigned = settleContractWork(v, { gameId: 6, reason: 'resign' });
  assert.equal(resigned.harvest, null);
  assert.equal(v.games, games + 1, '기권한 판은 판 수가 오르지 않는다');
});

test('방금 한 일: 밭의 일꾼이 거둔 곡물이 그 일꾼 몫으로 적힌다', () => {
  const v = villageWith([['field', 'b2', 'meerkat_1'], ['mill', 'f6', 'rhino_0']]);
  const r = settleContractWork(v, { gameId: 9 });
  const deeds = deedsOf(v, r.harvest);
  const farm = deeds.find((d) => d.kind === 'field');
  assert.equal(farm.animal, 'meerkat');
  assert.equal(farm.amount, r.harvest.grain);
  assert.match(farm.what, /^곡물 \+\d+$/);
  assert.match(deeds.find((d) => d.kind === 'mill').what, /돌봤다/);
  assert.deepEqual(deedsOf(v, null), []);
});

test('섬 단계: 오두막 → 마을 → 읍 → 왕국, 모자란 것을 센다', () => {
  assert.equal(islandStage(newVillage()).id, 'hut');
  const four = [['field', 'a1', 'meerkat_1'], ['shelter', 'b1', 'panda_0'], ['mill', 'c1', 'rhino_0'], ['market', 'd1', 'kangaroo_0']];
  const village = islandStage(villageWith(four));
  assert.equal(village.id, 'village');
  assert.equal(village.next.id, 'town');
  assert.deepEqual(village.next.need, { built: 2, uncommon: 0, rare: 2, hero: 0 });
  const six = [...four.slice(0, 2), ['mill', 'c1', 'rhino_2'], ['market', 'd1', 'kangaroo_2'], ['bakery', 'e1', 'tiger_1'], ['power', 'f1', null]];
  assert.equal(islandStage(villageWith(six)).id, 'town');
  const eight = [...six, ['spring', 'g1', 'lion_3'], ['stage', 'h1', 'panda_2']];
  const top = islandStage(villageWith(eight));
  assert.equal(top.id, 'kingdom');
  assert.equal(top.next, null);
  // 건물이 다 있어도 일꾼 등급이 모자라면 오르지 않는다
  const plain = islandStage(villageWith(four.map(([k, s]) => [k, s, 'meerkat_0'])));
  assert.equal(plain.id, 'hut');
  assert.equal(plain.next.need.uncommon, 1);
});
