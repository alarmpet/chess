// 꾸미기 게임 재해석 라운드(2026-12-04, docs/plans/2026-12-04-cozy-games-reinterpret-plan.md §2)가 찾은 확정 결함 넷.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_MAX, newVillage, placeProp, settleContractWork, settleGame, squareFree, startBuild } from '../src/village/economy.js';
import { archiveIsland, emptyArch, sanitizeArch } from '../src/village/archipelago.js';
import { Chess } from 'chess.js';

const FILES = 'abcdefgh';
const all = () => [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`));
const memo = (sq) => ({ kind: 'n', sq, memos: [{ at: sq, from: 'b1', to: sq, piece: 'n', color: 'w', game: 1 }] });

test('D1: 놓을 칸 표시(squareFree)는 실제 짓기 · 소품 놓기와 64칸 모두 같다 — 공방 · 기념물 칸 포함', () => {
  const v = newVillage();
  v.coins = 10000;
  v.built.push({ id: 1, kind: 'house', sq: 'a1', tenant: null, level: 0, ready: true });
  v.decor.push({ kind: 'bench', sq: 'b2' });
  v.workshop = { sq: 'c3', work: 0, parts: 0 };
  v.keep = [memo('d4')];
  v.stash = { flowerbed: 64 };
  for (const sq of all()) {
    const shown = squareFree(v, sq);
    const b = structuredClone(v);
    assert.equal(startBuild(b, 'bakery', sq), shown, `건물 ${sq}`);
    const p = structuredClone(v);
    assert.equal(placeProp(p, 'flowerbed', sq) === null, shown, `소품 ${sq}`);
  }
  for (const sq of ['a1', 'b2', 'c3', 'd4']) assert.equal(squareFree(v, sq), false, sq);
});

test('D2: 최고 단계 건물의 의뢰는 성공해도 「자랐다」고 하지 않는다', () => {
  for (const [level, grew] of [[0, true], [LEVEL_MAX - 1, true], [LEVEL_MAX, false]]) {
    const v = newVillage();
    v.games = 10;
    v.built.push({ id: 7, kind: 'house', sq: 'a1', tenant: 'kangaroo', level, ready: true });
    v.quest = { buildingId: 7, piece: 'pawn' };
    const c = new Chess();
    for (const san of ['e4', 'd5', 'exd5']) c.move(san);
    const out = settleGame(v, { moves: c.history({ verbose: true }), color: 'w', result: 'win', gameId: 1 });
    assert.equal(out.quest.done, true);
    assert.equal(out.quest.grew, grew, `단계 ${level}`);
    assert.equal(v.built[0].level, Math.min(LEVEL_MAX, level + 1));
  }
});

test('D4: 계약전 판도 내 수만큼 발자국을 남기고, 나무 · 깃발은 남기지 않는다', () => {
  const v = newVillage();
  const moves = [{ color: 'w', from: 'e2', to: 'e4' }, { color: 'b', from: 'e7', to: 'e5' }, { color: 'w', from: 'g1', to: 'f3' }];
  const r = settleContractWork(v, { gameId: 3, color: 'w', moves });
  assert.equal(r.steps, 2);
  assert.equal(v.map.steps.e4, 1);
  assert.equal(v.map.steps.f3, 1);
  assert.equal(v.map.steps.e5, undefined, '상대 수는 아니다');
  assert.equal(v.map.trees.length, 0);
  assert.equal(settleContractWork(v, { gameId: 3, color: 'w', moves }), null, '같은 판 두 번 없음');
  assert.equal(v.map.steps.e4, 1);
  const old = settleContractWork(newVillage(), { gameId: 4 });
  assert.equal(old.steps, 0, '기보 없이 불러도 된다');
});

test('D3: 끝낸 섬 기록에 그때의 기념물 사본이 남고, 저장 왕복에서도 남는다', () => {
  const v = newVillage();
  v.keep = [memo('e5')];
  const arch = emptyArch();
  const rec = archiveIsland(arch, v);
  assert.equal(rec.keep.length, 1);
  v.keep[0].sq = 'h8';
  assert.equal(rec.keep[0].sq, 'e5', '사본 — 지금 섬의 기념물이 바뀌어도 기록은 그대로');
  const back = sanitizeArch(JSON.parse(JSON.stringify(arch)));
  assert.equal(back.done[0].keep[0].sq, 'e5');
  const legacy = sanitizeArch({ ...JSON.parse(JSON.stringify(arch)), done: [{ ...arch.done[0], keep: undefined }] });
  assert.deepEqual(legacy.done[0].keep, [], '예전 기록(keep 없음)도 읽힌다');
});
