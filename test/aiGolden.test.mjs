// AI 기록-재생 회귀(빠른 묶음): 적어 둔 국면 · 옵션으로 `chooseMove` 를 다시 불러 같은 수가 나오는지 본다.
// 평가표 · 수 정렬 · 탐색을 건드리면 여기서 걸린다(단위 테스트 다섯 개는 그런 변화를 못 잡는다 — 계획서 §2).
// 전체 묶음(hard 포함)은 test/slow/ai-golden-full.test.mjs. 다시 기록: node tools/ai_golden.mjs record
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { QUICK_FILE, describe, load, replay } from '../tools/ai_golden.mjs';

const golden = load(QUICK_FILE);

test('AI 기록-재생: 빠른 묶음의 모든 호출이 기록과 같은 수를 낸다', () => {
  assert.ok(golden.calls.length >= 60, `기록이 너무 적다(${golden.calls.length})`);
  const r = replay(golden.calls);
  assert.equal(r.mismatch, 0, describe(r, 'test/fixtures/ai-golden.json'));
});

test('AI 기록-재생: 기록은 지금의 chess.js 판으로 만든 것이다', () => {
  // chess.js 가 오르면 수 순서가 달라질 수 있다 — 조용히 넘어가지 않게 판 번호를 함께 적어 둔다
  const now = createRequire(import.meta.url)('chess.js/package.json').version;
  assert.equal(golden.chess, now, `기록은 chess.js ${golden.chess}, 지금은 ${now} — 재생이 통과하는지 보고 다시 기록한다`);
});

test('AI 기록-재생: 단계와 계약전이 고루 들어 있다', () => {
  const games = new Set(golden.calls.map((c) => c.game));
  for (const id of ['free-step1', 'free-step4', 'free-step6', 'contract-rung0', 'contract-rung1', 'contract-rung2']) assert.ok(games.has(id), `${id} 판이 기록에 없다`);
  // 옵션이 켜져 있기만 한 호출로는 그 길을 지키지 못한다 — 그 옵션이 실제로 답을 바꾼 호출이 있어야 한다
  assert.ok(golden.calls.some((c) => c.tags.includes('blind')), '못 보는 수(blind)가 답을 바꾼 호출이 기록에 없다');
  assert.ok(golden.calls.some((c) => c.tags.includes('slip')), '실수(slip)가 답을 바꾼 호출이 기록에 없다');
  assert.ok(golden.calls.some((c) => c.opts.contract), '계약전 호출이 기록에 없다');
});
