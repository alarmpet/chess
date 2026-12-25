// 별가루 관문(시장 경제 ME-1, docs/plans/2026-12-07-market-economy-plan.md §2 · §5):
// 체스에서 한 일에서만 나오고, 판당 최대 3, 빈손 두 판 뒤 하나 보장, 넘치는 카드는 그 판의 몫 안에서만 바뀐다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  DUST_HERO, DUST_OLD_PER_STAR, DUST_RARE, HERO, RARE, RARE_KEEP, STAR_CAP, STAR_DRY,
  cardId, closePouch, newCollection, sanitizeCollection, settleStardust, stardustDeeds
} from '../src/cards/economy.js';
import { BUILDINGS, PROP_PRICE, PROP_STAR, buildBlocked, buyProp, newVillage, shelfReserve, startBuild } from '../src/village/economy.js';

const line = (sans) => { const c = new Chess(); for (const s of sans) c.move(s); return c.history({ verbose: true }); };
const FOOLS = ['f3', 'e5', 'g4', 'Qh4#'];

test('한 일: 이김 · 큰 말 잡기 · 메이트 · 의뢰를 따로 센다, 상대의 메이트는 내 일이 아니다', () => {
  assert.deepEqual(stardustDeeds({ result: 'win', moves: line(FOOLS), color: 'b' }), ['win', 'mate']);
  assert.deepEqual(stardustDeeds({ result: 'loss', moves: line(FOOLS), color: 'w' }), []);
  // 룩을 잡은 진 판도 별가루를 받는다
  const rook = line(['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bxa6', 'Rxa6', 'Nxa6']);
  assert.deepEqual(stardustDeeds({ result: 'loss', moves: rook, color: 'b' }), ['big']);
  assert.deepEqual(stardustDeeds({ result: 'draw', moves: [], color: 'w', task: true }), ['task']);
  assert.deepEqual(stardustDeeds(), []);
});

test('판당 최대 3, 빈손이 두 판 이어지면 다음 판에 하나', () => {
  const col = newCollection();
  assert.equal(settleStardust(col, ['win', 'big', 'mate', 'task']).gained, STAR_CAP);
  assert.equal(col.dust, STAR_CAP);
  for (let i = 0; i < STAR_DRY; i++) assert.equal(settleStardust(col, []).gained, 0);
  const pity = settleStardust(col, []);
  assert.equal(pity.gained, 1);
  assert.equal(pity.pity, true);
  assert.equal(settleStardust(col, []).gained, 0, '보장 뒤에는 다시 두 판을 센다');
});

test('넘치는 카드는 그 판의 남은 몫만큼만 바뀌고, 남은 카드는 버리지 않는다', () => {
  const col = newCollection();
  col.cards[cardId('lion', RARE)] = 1 + RARE_KEEP + 4;
  col.cards[cardId('tiger', HERO)] = 3;
  const first = settleStardust(col, ['win', 'big']);
  assert.equal(first.gained, STAR_CAP);
  assert.equal(first.overflow, STAR_CAP - 2);
  assert.equal(col.cards[cardId('lion', RARE)], 1 + RARE_KEEP + 4 - 1, '희귀 하나만 바뀌었다');
  // 다음 판들에서 나머지가 차례로 바뀐다(희귀 1 · 영웅 2)
  let total = 0;
  for (let i = 0; i < 6; i++) total += settleStardust(col, []).overflow;
  assert.equal(total, 3 * DUST_RARE + 2 * DUST_HERO);
  assert.equal(col.cards[cardId('lion', RARE)], 1 + RARE_KEEP);
  assert.equal(col.cards[cardId('tiger', HERO)], 1);
});

test('판 끝 주머니 닫기가 한 일을 받는다 · 같은 판은 두 번 주지 않는다', () => {
  const col = newCollection();
  assert.equal(closePouch(col, null, 9, true, ['win']).dust, 1);
  assert.equal(closePouch(col, null, 9, true, ['win']), null);
  assert.equal(col.dust, 1);
});

test('옛 저장의 별가루는 새 단위로 바뀌고(진열대 40 → 5 와 같은 비율), 새 저장은 그대로', () => {
  assert.equal(sanitizeCollection({ v: 1, cards: {}, dust: 11565 }).dust, Math.floor(11565 / DUST_OLD_PER_STAR));
  assert.equal(sanitizeCollection({ v: 1, dv: 2, cards: {}, dust: 7, dry: 1 }).dust, 7);
  assert.equal(sanitizeCollection({ v: 1, dv: 2, cards: {}, dust: 7, dry: 9 }).dry, STAR_DRY);
});

test('상위 건물은 도토리와 별가루가 둘 다 든다 · 처음 다섯은 도토리만', () => {
  for (const k of ['field', 'shelter', 'mill', 'market', 'bakery']) assert.ok(!BUILDINGS[k].star, k);
  for (const k of ['power', 'spring', 'stage']) assert.ok(BUILDINGS[k].star > 0, k);
  const v = newVillage();
  v.coins = 10000;
  assert.equal(buildBlocked(v, 'power', 'c3'), 'star');
  assert.equal(buildBlocked(v, 'power', 'c3', { dust: BUILDINGS.power.star - 1 }), 'star');
  assert.equal(startBuild(v, 'power', 'c3', { dust: 0 }), false);
  assert.equal(v.coins, 10000, '막히면 아무것도 쓰지 않는다');
  const wallet = { dust: BUILDINGS.power.star + 1 };
  assert.equal(startBuild(v, 'power', 'c3', wallet), true);
  assert.equal(wallet.dust, 1);
  assert.equal(startBuild(newVillage(), 'field', 'c3', null), true, '도토리만 드는 건물은 지갑이 없어도 된다');
});

test('희귀 · 전설 소품은 별가루도 들고, 다음 건물의 별가루 몫은 남긴다', () => {
  const v = newVillage();
  for (const k of Object.keys(BUILDINGS)) if (k !== 'power') v.built.push({ id: v.nextId++, kind: k, sq: 'a1', tenant: null, level: 0, ready: true });
  assert.equal(shelfReserve(v).star, BUILDINGS.power.star);
  v.shelf.slots = [{ kind: 'fountain', stock: 2 }, { kind: 'bench', stock: 1 }];
  v.coins = 10000;
  assert.equal(buyProp(v, 0, { dust: 0 }), 'star');
  assert.equal(buyProp(v, 0, { dust: PROP_STAR[3] + BUILDINGS.power.star - 1 }), 'reserve');
  const wallet = { dust: PROP_STAR[3] + BUILDINGS.power.star };
  assert.equal(buyProp(v, 0, wallet), null);
  assert.equal(wallet.dust, BUILDINGS.power.star);
  assert.equal(v.coins, 10000 - PROP_PRICE[3]);
  assert.equal(buyProp(v, 1, null), null, '흔한 소품은 별가루가 없어도 산다');
});
