// AI 기록-재생 회귀(전체 묶음, hard 포함). 빠른 묶음은 test/aiGolden.test.mjs. 다시 기록: node tools/ai_golden.mjs record
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL_FILE, describe, load, replay } from '../../tools/ai_golden.mjs';

test('AI 기록-재생: 전체 묶음(7단계 포함)의 모든 호출이 기록과 같은 수를 낸다', () => {
  const golden = load(FULL_FILE);
  assert.ok(golden.calls.some((c) => c.hard), '7단계(hard) 호출이 기록에 없다');
  const r = replay(golden.calls);
  assert.equal(r.mismatch, 0, describe(r, 'test/fixtures/ai-golden-full.json'));
});
