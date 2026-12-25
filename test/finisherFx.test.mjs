import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { createFinisherFx, FINISHER_TIMING } from '../src/fx/finisherFx.js';

const context = {
  createRadialGradient: () => ({ addColorStop() {} }),
  fillRect() {}, beginPath() {}, lineTo() {}, moveTo() {}, closePath() {}, fill() {}
};
const from = new Vector3(0, 0, 0), impact = new Vector3(1, 0, 1), crown = new Vector3(-1, 1, -1);
function setup() {
  const prior = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const scene = new Scene();
    return { scene, fx: createFinisherFx(scene, new PerspectiveCamera()) };
  } finally {
    if (prior) globalThis.document = prior;
    else delete globalThis.document;
  }
}

test('동물별 결정타 문양 네 개는 진행 방향을 타고 같은 메시를 쓴다', () => {
  const { scene, fx } = setup();
  const ground = scene.getObjectByName('finisher-ground');
  const phases = ['pawn', 'bishop', 'rook', 'king'].map((role) => {
    fx.finisher(impact, role, null, null, { from });
    assert.equal(ground.position.x, impact.x);
    assert.equal(ground.position.z, impact.z);
    const mode = fx.state().groundMode;
    fx.clear();
    return mode;
  });
  assert.equal(new Set(phases).size, 4);
  assert.equal(scene.children.length, 4);
  assert.equal(fx.busy(), false);
  assert.deepEqual(fx.state().visible, []);
});

test('마지막 보석 착지 뒤 포효가 한 번 나오고, 취소된 예약은 재생하지 않는다', () => {
  const { fx } = setup();
  const heard = [];
  fx.finisher(impact, 'bishop', crown, null, {
    onProof: (done) => fx.carryToCrown(impact, crown, 'bishop', () => { heard.push('보석'); done(); }),
    onRoar: () => heard.push('포효')
  });
  for (let i = 0; i < 16; i++) fx.update(0.05);
  assert.deepEqual(heard, ['보석']);
  fx.update(FINISHER_TIMING.roarAt - 0.8 + 0.01);
  assert.deepEqual(heard, ['보석', '포효']);
  const proof = fx.state().lastProof;
  assert.ok(proof.launchedAt < proof.landedAt && proof.landedAt < proof.roaredAt);
  fx.finisher(impact, 'rook', crown, null, { onProof: () => heard.push('남은 예약') });
  fx.clear();
  fx.update(2);
  assert.deepEqual(heard, ['보석', '포효']);
  assert.equal(fx.state().queued, 0);
});
