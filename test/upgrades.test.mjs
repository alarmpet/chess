// 건물 업그레이드 부품(src/village/upgrades.js): 단계마다 새 부품 정확히 하나, 칸 안, 앞 단계 부품은 남는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { LEVEL_MAX } from '../src/village/economy.js';
import { UPGRADE_PARTS, upgradePartsFor } from '../src/village/upgrades.js';

test('단계 0 은 부품 없음, 단계마다 새 부품 하나씩, 앞 단계 것은 남는다', () => {
  assert.deepEqual(upgradePartsFor(0), []);
  for (let lv = 1; lv <= LEVEL_MAX; lv++) {
    const now = upgradePartsFor(lv).map((p) => p.id);
    const before = upgradePartsFor(lv - 1).map((p) => p.id);
    assert.equal(now.length, before.length + 1, `단계 ${lv}`);
    assert.deepEqual(now.slice(0, before.length), before);
  }
  assert.equal(UPGRADE_PARTS.length, LEVEL_MAX, '최고 단계까지 단계마다 하나');
});

test('부품은 칸 안(중심에서 ±0.5)에 있고 모델 파일이 있다', () => {
  for (const p of UPGRADE_PARTS) {
    assert.equal(Math.abs(p.x) < 0.5 && Math.abs(p.z) < 0.5, true, p.id);
    assert.equal(existsSync(`public/packs/legend/isle/up-${p.id}.glb`), true, p.id);
  }
});

test('이상한 단계 값은 0 으로', () => {
  assert.deepEqual(upgradePartsFor(undefined), []);
  assert.deepEqual(upgradePartsFor('x'), []);
  assert.equal(upgradePartsFor(99).length, UPGRADE_PARTS.length);
});
