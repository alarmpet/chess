// 효과 난수 고정(TS-9, 2026-11-30): seedFx 뒤 같은 사건은 같은 불꽃을 낸다 — 점수표 캡처 · 화면 회귀의 전제.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fxRand, seedFx } from '../src/fx/fxRandom.js';
import { createHitGlow } from '../src/fx/hitGlow.js';

/** 한 번 터뜨리고 0.1초 뒤 입자 자리 · 모양 전부 */
function shot(seed) {
  const scene = new THREE.Scene();
  const glow = createHitGlow(scene);
  seedFx(seed);
  glow.hit(new THREE.Vector3(0, 0, 0), null, 'big', 0xff8800);   // 방향 없음 → 사방(난수를 가장 많이 쓴다)
  glow.update(0.1);
  const geo = scene.getObjectByName('hit-glow').geometry;
  return [...geo.getAttribute('aPos').array.slice(0, geo.instanceCount * 3), ...geo.getAttribute('aShape').array.slice(0, geo.instanceCount * 4)];
}

test('fxRand: 같은 시드 → 같은 수열, 다른 시드 → 다른 수열', () => {
  seedFx(42); const a = [fxRand(), fxRand(), fxRand()];
  seedFx(42); const b = [fxRand(), fxRand(), fxRand()];
  seedFx(43); const c = [fxRand(), fxRand(), fxRand()];
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.every((x) => x >= 0 && x < 1));
});

test('타격 불빛: 같은 시드면 불꽃 자리가 같다', () => {
  const a = shot(7), b = shot(7), c = shot(8);
  assert.ok(a.length > 20, `입자 ${a.length / 7} 개 — 터지지 않았다`);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});
