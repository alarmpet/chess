// 잡은 자리에 기념물이 선다(src/village/keepsakes.js) — 2026-11-30.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { KEEP_MEMO_MAX, josa, addKeepsake, bestCapture, capturesOf, fallSquare, keepStage, nearestFree, sanitizeKeep } from '../src/village/keepsakes.js';
import { keepsakeText } from '../src/village/keepsakeText.js';
import { newVillage, sanitizeVillage, squareTaken } from '../src/village/economy.js';

const play = (san) => { const c = new Chess(); for (const s of san.split(' ')) c.move(s); return c.history({ verbose: true }); };

test('한 판의 대표 잡기는 가장 값진 말, 같으면 먼저 둔 수', () => {
  // 백: exd5(폰) · Nxc7+(폰) / 흑: Qxd5(폰) · Qxc7(나이트)
  const moves = play('e4 d5 exd5 Qxd5 Nc3 Qd8 Nb5 a6 Nxc7+ Qxc7');
  assert.deepEqual(capturesOf(moves, 'w').map((k) => [k.kind, k.sq]), [['p', 'd5'], ['p', 'c7']]);
  const w = bestCapture(moves, 'w');
  assert.deepEqual([w.kind, w.sq, w.moves], ['p', 'd5', 'e2e4 d7d5 e4d5']);   // 같은 폰이면 먼저 잡은 것 · 그 수까지의 기보
  assert.deepEqual([bestCapture(moves, 'b').kind, bestCapture(moves, 'b').sq], ['n', 'c7']);
});

test('앙파상은 폰이 있던 칸 · 연습 문제는 마지막 수만(앞의 기보는 봇 판)', () => {
  assert.equal(fallSquare({ from: 'e5', to: 'd6', flags: 'e' }), 'd5');
  const moves = play('e4 d5 exd5 e6 dxe6 Bxe6');
  assert.equal(bestCapture(moves, 'w', { only: 'last' }), null);              // 마지막 수는 흑의 것
  assert.equal(bestCapture(moves.slice(0, 5), 'w', { only: 'last' }).kind, 'p');
});

test('찬 칸이면 가장 가까운 빈 칸, 판이 꽉 차면 null', () => {
  assert.equal(nearestFree('e4', () => false), 'e4');
  assert.equal(nearestFree('e4', (s) => s === 'e4'), 'd3');
  assert.equal(nearestFree('a1', () => true), null);
});

test('같은 판은 한 번만 · 같은 칸에서 또 잡으면 자란다(지우지 않는다) · 더 값진 말이면 모양이 바뀐다', () => {
  const v = newVillage();
  const pawn = play('e4 d5 exd5');
  const a = addKeepsake(v, { key: 'c1', mode: 'contract', color: 'w', moves: pawn });
  assert.deepEqual([a.grew, a.keep.sq, a.keep.kind, keepStage(a.keep)], [false, 'd5', 'p', 1]);
  assert.equal(addKeepsake(v, { key: 'c1', mode: 'contract', color: 'w', moves: pawn }), null);
  assert.equal(addKeepsake(v, { key: 'r1', mode: 'rush', color: 'w', moves: pawn }), null);   // 러시는 세우지 않는다
  const queenOnD5 = [{ color: 'w', captured: 'q', piece: 'n', from: 'c3', to: 'd5', flags: 'c' }];
  const b = addKeepsake(v, { key: 'c2', mode: 'classic', color: 'w', moves: queenOnD5 });
  assert.deepEqual([b.grew, b.keep.kind, b.keep.n, v.keep.length], [true, 'q', 2, 1]);
  for (let i = 3; i < 9; i++) addKeepsake(v, { key: `c${i}`, mode: 'classic', color: 'w', moves: pawn });
  assert.equal(v.keep.length, 1);
  assert.equal(v.keep[0].kind, 'q');                        // 폰을 또 잡아도 동상은 동상
  assert.equal(v.keep[0].memos.length, KEEP_MEMO_MAX);      // 기록은 가장 최근 셋
  assert.equal(keepStage(v.keep[0]), 3);
});

test('건물이 선 칸은 비켜 서고 잡은 칸은 기억한다 · 기념물 칸에는 건물·소품을 놓지 않는다 · 저장을 다시 읽어도 남는다', () => {
  const v = newVillage();
  v.built.push({ id: 1, kind: 'field', sq: 'd5', ready: true });
  const r = addKeepsake(v, { key: 'p1', mode: 'practice', color: 'w', moves: play('e4 d5 exd5'), only: 'last', isTaken: (sq) => v.built.some((b) => b.sq === sq) });
  assert.equal(r.moved, true);
  assert.notEqual(r.keep.sq, 'd5');
  assert.equal(r.keep.memos[0].at, 'd5');
  assert.equal(squareTaken(v, r.keep.sq), true);
  const back = sanitizeVillage(JSON.parse(JSON.stringify(v)));
  assert.equal(back.keep.length, 1);
  assert.deepEqual(sanitizeKeep([{ kind: 'k', sq: 'e1', memos: [{}] }, { kind: 'p', sq: 'z9', memos: [{}] }, { kind: 'p', sq: 'a1', memos: [] }, null]), []);
});

test('카드 글: 누가 어느 칸에서 무엇을 · 그 칸의 지난 수', () => {
  const v = newVillage();
  addKeepsake(v, { key: 'p1', mode: 'practice', color: 'w', moves: play('e4 d5 exd5'), only: 'last' });
  const t1 = keepsakeText(v.keep[0], (type) => ({ p: '미어캣' })[type]);
  assert.equal(t1.title, '꽃밭');
  assert.match(t1.line, /^내 미어캣\(폰\)이 d5 칸에서 상대 미어캣\(폰\)을 잡았어요$/);
  assert.match(t1.sub, /첫 연습 · 2수째/);
  addKeepsake(v, { key: 'c9', mode: 'contract', color: 'w', moves: [{ color: 'w', captured: 'r', piece: 'n', from: 'c3', to: 'd5', flags: 'c' }] });
  const t2 = keepsakeText(v.keep[0], (type) => ({ p: '미어캣', n: '캥거루', r: '코뿔소' })[type]);
  assert.equal(t2.title, '꽃 아치 · 이 칸에서 2번째');
  assert.match(t2.line, /^내 캥거루\(나이트\)가 d5 칸에서 상대 코뿔소\(룩\)을 잡았어요$/);
  assert.equal(t2.older.length, 1);
});

test('조사: 받침이 있으면 이 · 을, 없으면 가 · 를', () => {
  assert.equal(`이정표${josa('이정표', '이', '가')}`, '이정표가');
  assert.equal(`꽃밭${josa('꽃밭', '이', '가')}`, '꽃밭이');
  assert.equal(`등불${josa('등불', '을', '를')}`, '등불을');
});
