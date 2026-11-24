// Signature captures (DY-1): every animal has its own word, effect and hit, all short, and the capture's timing is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { SIGNATURE_SECONDS, SIGNATURE_WORD, createSignatureFx } from '../src/fx/signatureFx.js';
import { SIGNATURE_SOUNDS, recipeLength } from '../src/audio/recipes.js';
import { IMPACT_TIERS, impactExtraSeconds } from '../src/fx/impactTier.js';

const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

test('six animals, six different words, effects and hits', () => {
  assert.equal(new Set(ROLES.map((r) => SIGNATURE_WORD[r])).size, 6);
  for (const r of ROLES) {
    assert.ok(SIGNATURE_SECONDS[r] > 0 && SIGNATURE_SECONDS[r] <= 0.9, `${r} effect ends within 0.9 s`);
    assert.ok(recipeLength(SIGNATURE_SOUNDS[r]) <= 0.35, `${r} hit is short`);
  }
  assert.equal(new Set(ROLES.map((r) => JSON.stringify(SIGNATURE_SOUNDS[r]))).size, 6);
});

test('the capture still takes the same time (the plan keeps 0.3 s per capture at most)', () => {
  // The signature runs alongside; it reads the tiers and never changes them.
  assert.deepEqual(Object.keys(IMPACT_TIERS), ['small', 'medium', 'big']);
  assert.equal(+impactExtraSeconds('small').toFixed(3), 0.05);
  assert.equal(+impactExtraSeconds('medium').toFixed(3), 0.07);
  assert.ok(impactExtraSeconds('big') <= 0.3);
});

test('contact marks follow the move on one mesh, and expire independently of the game clock', () => {
  const scene = new Scene();
  const fx = createSignatureFx(scene, { surfaceY: 0, square: 0.34 });
  const contact = new Vector3(1, 0, 2);
  for (const role of ROLES) assert.equal(fx.play(contact, role, new Vector3(1, 0, 1)), true);
  assert.equal(fx.state().lastCapture.yaw, Math.PI / 2);
  assert.equal(scene.children.length, 1);
  assert.equal(scene.children[0].visible, true);
  fx.update(1);
  assert.equal(scene.children[0].visible, false);
});

test('promotion uses the chosen role and a reduced-motion outcome keeps only its ground mark', () => {
  const scene = new Scene();
  const fx = createSignatureFx(scene, { surfaceY: 0, square: 0.34 });
  const target = new Vector3(0.27, 0, -0.42);
  assert.equal(fx.outcome('promote', target, { role: 'knight', still: true }), true);
  assert.equal(fx.state().lastOutcome.role, 'knight');
  assert.equal(scene.children[0].geometry.instanceCount, 1);
  fx.setEnabled(false);
  assert.equal(fx.play(target, 'rook'), false);
  assert.equal(fx.outcome('check', target), true);
  fx.clear();
  assert.equal(scene.children[0].geometry.instanceCount, 0);
  assert.equal(scene.children[0].visible, false);
});
