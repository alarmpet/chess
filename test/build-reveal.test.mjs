// 짓기 연출(src/village/buildReveal.js): 아래에서 위로 · 같은 삼각형 집합 · 진행은 0 에서 시작해 1 에서 전부 · 줄지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { revealCount, revealOrder } from '../src/village/buildReveal.js';

// 삼각형 셋: 위(y=2) · 아래(y=0) · 가운데(y=1), 인덱스로
const pos = new Float32Array([
  0, 2, 0, 1, 2, 0, 0, 2, 1,
  0, 0, 0, 1, 0, 0, 0, 0, 1,
  0, 1, 0, 1, 1, 0, 0, 1, 1
]);
const idx = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8]);
const triY = (order, k) => (pos[order[k * 3] * 3 + 1] + pos[order[k * 3 + 1] * 3 + 1] + pos[order[k * 3 + 2] * 3 + 1]) / 3;

test('삼각형이 높이 오름차순으로 다시 놓이고, 같은 삼각형 집합이다', () => {
  const o = revealOrder(pos, idx);
  assert.deepEqual([0, 1, 2].map((k) => triY(o, k)), [0, 1, 2]);
  assert.deepEqual([...o].sort((a, b) => a - b), [...idx].sort((a, b) => a - b));
  assert.deepEqual([...revealOrder(pos, null)], [...o], '인덱스 없는 기하도 같은 결과');
});

test('진행: 0 → 0개, 1 이상 → 전부, 삼각형 단위, 줄지 않는다', () => {
  const total = 3000;
  assert.equal(revealCount(total, 0), 0);
  assert.equal(revealCount(total, -1), 0);
  assert.equal(revealCount(total, 1), total);
  assert.equal(revealCount(total, 2), total);
  let last = 0;
  for (let i = 1; i < 100; i++) {
    const n = revealCount(total, i / 100);
    assert.equal(n % 3, 0);
    assert.equal(n >= last, true);
    assert.equal(n <= total, true);
    last = n;
  }
});

test('같은 진행은 늘 같은 수(시계로 건너뛰어도 같다)', () => {
  for (const p of [0.25, 0.5, 0.97]) assert.equal(revealCount(999, p), revealCount(999, p));
});

test('흙먼지: 시작 전 · DUST_END 뒤에는 없고, 그 사이에는 퍼지며 줄어든다', async () => {
  const { dustPuff, DUST_END, DUST_COUNT } = await import('../src/village/buildReveal.js');
  for (let i = 0; i < DUST_COUNT; i++) {
    assert.equal(dustPuff(0, i), null);
    assert.equal(dustPuff(DUST_END, i), null);
    assert.equal(dustPuff(1, i), null, '완성 화면에는 먼지가 없다');
    const early = dustPuff(DUST_END * 0.2, i);
    const late = dustPuff(DUST_END * 0.9, i);
    assert.equal(Math.hypot(late.x, late.z) > Math.hypot(early.x, early.z), true, '바깥으로 퍼진다');
    assert.equal(late.s < early.s, true, '끝으로 갈수록 작아진다');
    assert.equal(Math.hypot(late.x, late.z) < 0.9, true, '이웃 칸 깊이 들어가지 않는다');
  }
});

test('짓기 소리는 짓기 시간 안에 끝난다', async () => {
  const { SOUNDS, recipeLength } = await import('../src/audio/recipes.js');
  const { BUILD_SECONDS } = await import('../src/village/buildReveal.js');
  assert.equal(Array.isArray(SOUNDS.build), true);
  assert.equal(recipeLength(SOUNDS.build) <= BUILD_SECONDS, true, `${recipeLength(SOUNDS.build)}초`);
});
