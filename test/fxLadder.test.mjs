// 도파민 사다리 (src/fx/fxLadder.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { contractById } from '../src/rules/contractSets.js';
import { captureStreak, contractLadder, contractMoveCue, flashAllowed, ladderStep, plainLadder, summonLadder } from '../src/fx/fxLadder.js';

const play = (sans) => { const g = new Chess(); for (const s of sans) g.move(s); return g.history({ verbose: true }); };

test('계단은 높은 것 하나: 결정타 > 매치 포인트 > 보석 > 연속 > 보통', () => {
  assert.equal(ladderStep({ captured: false }), null);
  assert.equal(ladderStep({ captured: true }), 0);
  assert.equal(ladderStep({ captured: true, streak: 2 }), 2);
  assert.equal(ladderStep({ captured: true, gemsBefore: 0, gemsAfter: 1, streak: 3 }), 1);
  assert.equal(ladderStep({ captured: true, gemsBefore: 0, gemsAfter: 1, stageBefore: 'open', stageAfter: 'matchPoint' }), 3);
  // 이미 매치 포인트였고 그대로면 3 이 아니다. 결승점으로 넘어가면 3
  assert.equal(ladderStep({ captured: true, stageBefore: 'matchPoint', stageAfter: 'matchPoint' }), 0);
  assert.equal(ladderStep({ captured: true, gemsBefore: 0, gemsAfter: 1, stageBefore: 'matchPoint', stageAfter: 'finalPoint' }), 3);
  assert.equal(ladderStep({ captured: true, gemsAfter: 2, stageAfter: 'done', over: true }), 4);
  assert.equal(ladderStep({ captured: false, over: true }), 4);   // 조용한 수로 메이트
});

test('연속 공세는 잡기만 센다(체크는 끊긴다)', () => {
  const h = play(['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qxg2']);
  assert.equal(captureStreak(h, 'b'), 2);
  assert.equal(captureStreak(h, 'w'), 0);
  const h2 = play(['e4', 'f5', 'exf5', 'g6', 'fxg6', 'Nf6', 'gxh7']);
  assert.equal(captureStreak(h2, 'w'), 3);
  // 체크(조용한 수)는 잡기가 아니라 끊는다
  const h3 = play(['e4', 'f5', 'exf5', 'e6', 'Qh5+', 'g6', 'fxg6']);
  assert.equal(captureStreak(h3, 'w'), 1);
});

test('계약전: 보석을 채우면 1, 하나 남기면 3, 완성하면 4', () => {
  const set = contractById('pbq');   // 미어캣 · 판다 · 호랑이, 둘이면 왕관
  assert.ok(set);
  // 백이 폰을 잡아 첫 보석 → 한 개 남음 = 매치 포인트(3)
  const h1 = play(['e4', 'd5', 'exd5']);
  assert.equal(contractLadder(set, h1), 3);
  // 흑이 같은 수에 폰을 잡아 결승점 — 판이 결승점으로 넘어가니 3
  const h2 = play(['e4', 'd5', 'exd5', 'Qxd5']);
  assert.equal(contractLadder(set, h2), 3);
  // 표적이 아닌 잡기는 0, 조용한 수는 null
  const h3 = play(['Nf3', 'e5', 'Nxe5']);
  assert.equal(contractLadder(set, h3), 3);   // 폰 = 표적 → 첫 보석
  const h4 = play(['Nf3', 'Nc6', 'Nd4', 'Nxd4']);
  assert.equal(contractLadder(set, h4), 0);   // 나이트는 pbq 의 표적이 아니다
  assert.equal(contractLadder(set, play(['e4'])), null);
});

test('계약전 결정타: 둘째 보석으로 왕관 완성이면 4', () => {
  const set = contractById('pbq');
  // 폰 보석 뒤 비숍을 잡는 수
  const h2 = play(['e4', 'd5', 'exd5', 'Bg4', 'f3', 'e6', 'fxg4']);
  assert.equal(contractLadder(set, h2), 4);
});

test('보석 비행은 결정타나 매치 포인트의 실제 증가량을 받는다', () => {
  const set = contractById('pbq');
  assert.deepEqual(contractMoveCue(set, play(['e4', 'd5', 'exd5'])), { step: 3, gems: 1 });
  assert.deepEqual(contractMoveCue(set, play(['e4', 'd5', 'exd5', 'Bg4', 'f3', 'e6', 'fxg4'])), { step: 4, gems: 1 });
  assert.deepEqual(contractMoveCue(set, play(['f3', 'e5', 'g4', 'Qh4#'])), { step: 4, gems: 0 });
});

test('보통 체스와 소환전', () => {
  assert.equal(plainLadder(play(['f3', 'e5', 'g4', 'Qh4#'])), 4);
  assert.equal(plainLadder(play(['e4', 'd5', 'exd5'])), 0);
  assert.equal(summonLadder(true, 1, 3), 1);
  assert.equal(summonLadder(true, 3, 3), 4);
  assert.equal(summonLadder(false, 1, 3, true), 4);
  assert.equal(summonLadder(false, 1, 3), null);
});

test('섬광 간격', () => {
  assert.equal(flashAllowed(1, null), true);
  assert.equal(flashAllowed(1.2, 1), false);
  assert.equal(flashAllowed(1.25, 1), true);
});
