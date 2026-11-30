// 흔들림 trauma²(TS-4, 2026-11-30): 세기 상한은 그대로, 끝으로 갈수록 빨리 잦아들고, 같은 시간 흐름이면 같은 떨림.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createImpactFx } from '../src/fx/impactFx.js';

function trace(power) {
  const fx = createImpactFx(new THREE.Scene());
  fx.shake(power);
  const out = [];
  for (let i = 0; i < 16; i++) { fx.update(1 / 60); out.push(fx.shakeOffset.length()); }
  return out;
}

test('흔들림: 상한 안 · 잦아듦 · 0.24초 뒤 0 · 같은 흐름이면 같은 떨림', () => {
  const a = trace(0.028);
  const b = trace(0.028);
  assert.deepEqual(a, b);
  const cap = 0.028 * 0.5 * Math.sqrt(3);
  assert.ok(a.every((v) => v <= cap + 1e-9), `상한 ${cap} 넘음`);
  const early = a.slice(0, 4).reduce((s, v) => s + v, 0), late = a.slice(8, 12).reduce((s, v) => s + v, 0);
  assert.ok(late < early * 0.5, `뒤쪽(${late.toFixed(4)})이 앞쪽(${early.toFixed(4)})의 절반 아래여야`);
  assert.equal(a[15], 0);
});
