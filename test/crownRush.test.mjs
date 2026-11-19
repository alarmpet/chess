// 왕관 러시(2026-11-19): 60초 · 틀리면 3초 · 풀면 한 점.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RUSH_NEXT_DELAY, RUSH_PENALTY, RUSH_SEC, addRushResult, newRush, rushOrder, rushPuzzleAt, rushSolved, rushTick, rushWrong, sanitizeRushStore } from '../src/rules/crownRush.js';

test('섞은 차례는 모든 문제를 한 번씩 담고, 한 바퀴를 돌면 처음으로 돌아온다', () => {
  let s = 7;
  const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const order = rushOrder(40, rand);
  assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i));
  assert.notDeepEqual(order, Array.from({ length: 40 }, (_, i) => i));
  const rush = { ...newRush(order), i: 41 };
  assert.equal(rushPuzzleAt(rush), order[1]);
  assert.deepEqual(rushOrder(0), []);
});

test('시계는 생각한 만큼만 줄고 0 에서 끝난다', () => {
  let r = newRush([0, 1, 2]);
  assert.equal(r.left, RUSH_SEC);
  r = rushTick(r, 10);
  assert.equal(r.left, RUSH_SEC - 10);
  assert.equal(r.over, false);
  r = rushTick(r, -5);
  assert.equal(r.left, RUSH_SEC - 10, '거꾸로 가지 않는다');
  r = rushTick(r, 999);
  assert.equal(r.left, 0);
  assert.equal(r.over, true);
  assert.equal(rushTick(r, 1), r, '끝난 뒤에는 그대로');
});

test('풀면 한 점과 짧은 틈, 틀리면 3초 — 틀려서 0 이 되면 끝난다', () => {
  let r = rushSolved(newRush([0]));
  assert.equal(r.score, 1);
  assert.equal(r.nextIn, RUSH_NEXT_DELAY);
  assert.equal(r.left, RUSH_SEC, '푸는 것은 시간을 쓰지 않는다');
  r = rushWrong(r);
  assert.equal(r.wrong, 1);
  assert.equal(r.left, RUSH_SEC - RUSH_PENALTY);
  r = rushWrong({ ...r, left: 2 });
  assert.equal(r.left, 0);
  assert.equal(r.over, true);
  assert.equal(rushSolved(r).score, 1, '끝난 뒤에는 점수가 오르지 않는다');
});

test('최고 기록: 넘으면 새로 쓰고, 깨진 저장은 0 에서 시작한다', () => {
  assert.deepEqual(sanitizeRushStore(null), { v: 1, best: 0, plays: 0, last: 0 });
  assert.deepEqual(sanitizeRushStore({ v: 1, best: -3, plays: 'x', last: 2.9 }), { v: 1, best: 0, plays: 0, last: 2 });
  let r = addRushResult(null, 5);
  assert.deepEqual(r, { store: { v: 1, best: 5, plays: 1, last: 5 }, fresh: true });
  r = addRushResult(r.store, 3);
  assert.deepEqual(r, { store: { v: 1, best: 5, plays: 2, last: 3 }, fresh: false });
  r = addRushResult(r.store, 5);
  assert.equal(r.fresh, false, '같은 점수는 새 기록이 아니다');
});
