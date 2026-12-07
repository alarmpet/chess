// 여러 판에 걸친 명소(2026-12-07 4단계) — 장인만 시작, 판마다 한 단계, 칸 판정 · 저장 왕복 · 꾸밈 점수 · 새 섬.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decorScore, newVillage, sanitizeVillage, settleContractWork, squareFree, startBuild, startNewIsland, placeProp } from '../src/village/economy.js';
import {
  LANDMARK_POINTS, LANDMARK_STAGES, growLandmark, landmarkBlocked, landmarkBuilders, landmarkCost, landmarkDone, landmarkProgress, sanitizeLandmark, startLandmark
} from '../src/village/landmarks.js';

function islandWith(tenant) {
  const v = newVillage();
  v.coins = 1000;
  startBuild(v, 'field', 'c3');
  v.built[0].ready = true;
  v.built[0].tenant = tenant;
  return v;
}
const free = (v) => (sq) => squareFree(v, sq);

test('장인(등급 3) 코뿔소가 살아야 등대를 시작한다', () => {
  assert.deepEqual(landmarkBuilders(islandWith('rhino_2')), []);
  assert.equal(landmarkBlocked(islandWith('rhino_2'), 'rhino', 'e4'), 'builder');
  const v = islandWith('rhino_3');
  assert.deepEqual(landmarkBuilders(v), ['rhino']);
  assert.equal(landmarkBlocked(v, 'rhino', 'e4', free(v)), null);
});

test('모델이 없는 동물의 장인은 아직 짓지 못한다', () => {
  const v = islandWith('lion_3');
  assert.deepEqual(landmarkBuilders(v), []);
  assert.equal(landmarkBlocked(v, 'lion', 'e4'), 'builder');
});

test('짓는 중인(문 열기 전) 건물의 장인은 세지 않는다', () => {
  const v = islandWith('rhino_3');
  v.built[0].ready = false;
  assert.deepEqual(landmarkBuilders(v), []);
});

test('시작하면 값을 내고 단계 0, 판마다 한 단계씩 꼭대기까지', () => {
  const v = islandWith('rhino_3');
  const cost = landmarkCost(v);
  assert.equal(startLandmark(v, 'rhino', 'e4', free(v)), true);
  assert.equal(v.coins, 1000 - 20 - cost);
  assert.deepEqual({ ...v.landmark, since: 0 }, { animal: 'rhino', sq: 'e4', stage: 0, since: 0, seen: 0 });
  assert.equal(landmarkBlocked(v, 'rhino', 'f5'), 'exists');
  const seen = [];
  for (let g = 0; g < LANDMARK_STAGES + 2; g++) seen.push(growLandmark(v));
  assert.deepEqual(seen, [1, 2, 3, 0, 0]);
  assert.equal(landmarkDone(v), true);
});

test('도토리가 모자라거나 칸이 차 있으면 시작하지 않는다', () => {
  const v = islandWith('rhino_3');
  assert.equal(landmarkBlocked(v, 'rhino', 'c3', free(v)), 'taken');
  assert.equal(startLandmark(v, 'rhino', 'c3', free(v)), false);
  v.coins = landmarkCost(v) - 1;
  assert.equal(landmarkBlocked(v, 'rhino', 'e4', free(v)), 'coins');
});

test('명소 칸에는 건물 · 소품을 놓지 못한다(놓을 칸 미리보기와 같은 판정)', () => {
  const v = islandWith('rhino_3');
  startLandmark(v, 'rhino', 'e4', free(v));
  assert.equal(squareFree(v, 'e4'), false);
  v.stash.bench = 1;
  assert.equal(placeProp(v, 'bench', 'e4'), 'blocked');
});

test('계약전 한 판도 명소를 한 단계 올린다, 기권한 판은 쉰다', () => {
  const v = islandWith('rhino_3');
  startLandmark(v, 'rhino', 'e4', free(v));
  assert.equal(settleContractWork(v, { gameId: 1, reason: 'resign' }).landmark, undefined);
  assert.equal(v.landmark.stage, 0);
  assert.equal(settleContractWork(v, { gameId: 2 }).landmark, 1);
  assert.equal(v.landmark.stage, 1);
});

test('꾸밈 점수는 다 지은 단계마다 더한다', () => {
  const v = islandWith('rhino_3');
  const before = decorScore(v);
  startLandmark(v, 'rhino', 'e4', free(v));
  assert.equal(decorScore(v), before);
  growLandmark(v);
  growLandmark(v);
  assert.equal(decorScore(v), before + 2 * LANDMARK_POINTS);
});

test('저장 왕복 — 깨진 명소는 버리고 단계는 0~3 으로 자른다', () => {
  const v = islandWith('rhino_3');
  startLandmark(v, 'rhino', 'e4', free(v));
  growLandmark(v);
  const back = sanitizeVillage(JSON.parse(JSON.stringify(v)));
  assert.deepEqual(back.landmark, v.landmark);
  assert.equal(sanitizeVillage({ ...v, landmark: { animal: 'rhino', sq: 'z9', stage: 1 } }).landmark, null);
  assert.equal(sanitizeVillage({ ...v, landmark: { animal: 'dragon', sq: 'e4', stage: 1 } }).landmark, null);
  assert.equal(sanitizeVillage({ ...v, landmark: { animal: 'rhino', sq: 'e4', stage: 9 } }).landmark.stage, LANDMARK_STAGES);
  assert.equal(sanitizeVillage({ ...v, landmark: undefined }).landmark, null);
});

test('단계마다 멈출 높이는 0 → 기초 → 탑 → 1, 오르기만 한다', () => {
  const cuts = [0, 1, 2, 3].map(landmarkProgress);
  assert.equal(cuts[0], 0);
  assert.equal(cuts[3], 1);
  for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i] > cuts[i - 1]);
  assert.equal(landmarkProgress(9), 1);
});

// 12-07 대표 「다음 섬으로 따라감」으로 바뀐 규칙(예전 기대: 새 섬에서 null). 같은 칸 · 같은 단계 · 낸 값은 다시 내지 않는다.
test('짓던 명소는 다음 섬으로 따라가고, 그 칸은 새 섬에서도 막혀 있으며, 다음 판에 이어서 오른다', () => {
  const v = islandWith('rhino_3');
  assert.equal(startLandmark(v, 'rhino', 'e4', free(v)), true);
  growLandmark(v);
  const coins = v.coins;
  v.built = ['field', 'shelter', 'mill', 'market', 'bakery', 'power', 'spring', 'stage'].map((kind, i) => ({ id: i + 1, kind, sq: `a${i + 1}`, tenant: null, level: 0, ready: true }));
  assert.equal(startNewIsland(v), true);
  assert.deepEqual({ animal: v.landmark.animal, sq: v.landmark.sq, stage: v.landmark.stage }, { animal: 'rhino', sq: 'e4', stage: 1 });
  assert.equal(v.coins, coins, '값을 다시 내지 않는다');
  assert.equal(squareFree(v, 'e4'), false, '새 섬에서도 그 칸에는 짓지 못한다');
  assert.equal(growLandmark(v), 2, '다음 판에 이어서 오른다');
  const back = sanitizeVillage(JSON.parse(JSON.stringify(v)));
  assert.equal(back.landmark.stage, 2);
});

test('seen(섬이 마지막으로 보여 준 단계): 저장에 남고, 단계를 넘지 않고, 없으면 지금 단계(12-07 이어받기)', () => {
  assert.equal(sanitizeLandmark({ animal: 'rhino', sq: 'e4', stage: 2, seen: 1 }).seen, 1, '판을 끝내고 돌아오면 1 → 2 로 오른다');
  assert.equal(sanitizeLandmark({ animal: 'rhino', sq: 'e4', stage: 2, seen: 9 }).seen, 2, '단계보다 클 수 없다');
  assert.equal(sanitizeLandmark({ animal: 'rhino', sq: 'e4', stage: 2 }).seen, 2, '옛 저장은 연출 없이');
  assert.equal(sanitizeLandmark({ animal: 'rhino', sq: 'e4', stage: 3, seen: -4 }).seen, 0);
});
