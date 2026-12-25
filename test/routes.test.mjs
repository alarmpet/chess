// 배달 길(src/village/routes.js): 일하는 건물의 문을 차례로 잇고, 이웃끼리 붙어 있고, 건물 · 소품 칸을 밟지 않고, 밟은 칸을 탄다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newVillage } from '../src/village/economy.js';
import { ROUTE_ORDER, deliveryRoute, doorSquare } from '../src/village/routes.js';

const FILES = 'abcdefgh';
const adj = (a, b) => Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])) + Math.abs(Number(a[1]) - Number(b[1])) === 1;
const work = (id, kind, sq) => ({ id, kind, sq, tenant: 'kangaroo_0', level: 0, ready: true });

test('일하는 건물이 둘 미만이면 길이 없다 · 문 안 연 건물 · 빈 건물은 들르지 않는다', () => {
  const v = newVillage();
  v.built.push(work(1, 'field', 'b3'));
  assert.equal(deliveryRoute(v), null);
  v.built.push({ ...work(2, 'market', 'g6'), ready: false });
  v.built.push({ ...work(3, 'bakery', 'e6'), tenant: null });
  assert.equal(deliveryRoute(v), null);
});

test('밭 → 빵집 → 시장 차례로 문을 잇고, 이어지고, 막힌 칸을 밟지 않는다', () => {
  const v = newVillage();
  v.built.push(work(1, 'market', 'g6'), work(2, 'field', 'b3'), work(3, 'bakery', 'e5'), { id: 4, kind: 'house', sq: 'd3', tenant: null, level: 0, ready: true });
  v.decor.push({ kind: 'bench', sq: 'c2' });
  const r = deliveryRoute(v);
  assert.deepEqual(r.kinds, ['field', 'bakery', 'market']);
  assert.deepEqual(r.stops, ['b2', 'e4', 'g5']);
  assert.equal(r.squares[0], 'b2');
  assert.equal(r.squares[r.squares.length - 1], 'g5');
  for (let i = 1; i < r.squares.length; i++) assert.ok(adj(r.squares[i - 1], r.squares[i]), `${r.squares[i - 1]}→${r.squares[i]}`);
  for (const sq of r.squares) assert.ok(!['b3', 'e5', 'g6', 'd3', 'c2'].includes(sq), `막힌 칸 ${sq}`);
});

test('밟은 칸을 탄다 — 같은 길이면 내 말이 지나간 칸으로', () => {
  const v = newVillage();
  v.built.push(work(1, 'field', 'a2'), work(2, 'market', 'a8'));
  const plain = deliveryRoute(v).squares;
  assert.deepEqual(plain, ['a1', 'b1', 'b2', 'b3', 'a3', 'a4', 'a5', 'a6', 'a7']);   // 밭 문 a1 → 시장 문 a7, 밭 칸 a2 만 돌아간다
  for (const sq of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']) v.map.steps[sq] = 2;
  const walked = deliveryRoute(v).squares;
  assert.deepEqual(walked, ['a1', 'b1', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'b7', 'a7'], '두 칸 더 걸어도 밟은 c 줄을 탄다');
});

test('문은 한 줄 아래(+z) 칸, 막히면 이웃', () => {
  assert.equal(doorSquare('d4', new Set(['d4'])), 'd3');
  assert.equal(doorSquare('d4', new Set(['d4', 'd3'])), 'e4');
  assert.equal(doorSquare('d1', new Set(['d1'])), 'e1');
  assert.deepEqual(ROUTE_ORDER, ['field', 'mill', 'bakery', 'market']);
});
