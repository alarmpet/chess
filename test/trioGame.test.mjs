// 3대 3 소환전 규칙(src/rules/trioGame.js): 판 차리기 · 판정 · 조커 칸 · AI 문맥 · 기록. 그리고 AI · 심판이 킹 없는 판을 읽는가.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIO_HILL_AT, TRIO_NEED, TRIO_PLY_LIMIT, TRIO_REEL, dealTrio, emptyTrioStore, openTrio, sanitizeTrioStore, trioAiContract, trioFinished, trioMirror, trioQuiet, trioStarted, trioVerdict } from '../src/rules/trioGame.js';
import { chooseMove } from '../src/rules/ai.js';
import { Referee } from '../src/rules/referee.js';

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('판 차리기: 말 셋씩, 양쪽 같은 종류, 킹 없음, 반 바퀴 돌린 자리, 첫 수에 잡히는 말 없음', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const d = dealTrio(mulberry32(seed));
    assert.equal(d.types.length, 3);
    const w = d.cells.filter((c) => c.color === 'w');
    const b = d.cells.filter((c) => c.color === 'b');
    assert.equal(w.length, 3);
    assert.equal(b.length, 3);
    assert.deepEqual(w.map((c) => c.type).sort(), b.map((c) => c.type).sort(), `시드 ${seed}: 양쪽 말이 다르다`);
    assert.ok(!d.cells.some((c) => c.type === 'k'), '킹이 있다');
    for (const c of w) {
      assert.ok(b.some((x) => x.type === c.type && x.sq === trioMirror(c.sq)), `시드 ${seed}: ${c.sq} 의 짝이 반 바퀴 자리에 없다`);
      assert.ok(c.sq[1] === '2' || c.sq[1] === '3', `시드 ${seed}: 백 말이 둘째 · 셋째 줄 밖(${c.sq})`);
      if (c.type === 'p') assert.equal(c.sq[1], '2', '폰은 둘째 줄');
    }
    assert.equal(new Set(d.cells.map((c) => c.sq)).size, 6, '칸이 겹친다');
    assert.ok(trioQuiet(d.cells), `시드 ${seed}: 첫 수에 잡히는 말이 있다`);
    assert.equal(openTrio(d.fen).moves().length > 0, true);
  }
});

test('릴: 확률 합 100, 킹은 없다', () => {
  assert.equal(TRIO_REEL.reduce((s, [, w]) => s + w, 0), 100);
  assert.ok(!TRIO_REEL.some(([t]) => t === 'k'));
});

test('판정: 둘 먼저 잡으면 이긴다, 그 전에는 계속', () => {
  assert.equal(TRIO_NEED, 2);
  assert.deepEqual(trioVerdict({ w: 1, b: 1 }, []).over, false);
  const w = trioVerdict({ w: 2, b: 1 }, []);
  assert.equal(w.over, true); assert.equal(w.winner, 'w'); assert.equal(w.reason, 'trio');
  assert.equal(trioVerdict({ w: 0, b: 2 }, []).winner, 'b');
  const stuck = trioVerdict({ w: 0, b: 0 }, [], true);
  assert.equal(stuck.over, true); assert.equal(stuck.winner, null); assert.equal(stuck.reason, 'stuck');
});

/** 잡지 않고 오가는 판을 만들어 반수를 채운다(두 기사가 제자리를 오간다). */
function shuffleGame(plies) {
  const g = openTrio('8/8/5n2/8/8/2N5/8/8 w - - 0 1');
  const seq = ['c3b1', 'f6g8', 'b1c3', 'g8f6'];
  for (let i = 0; i < plies; i++) g.move({ from: seq[i % 4].slice(0, 2), to: seq[i % 4].slice(2) });
  return g;
}

/** 백 룩(h 줄을 오간다) · 흑 퀸 a8 과 폰 g7. 25반수 뒤 흑 차례, 퀸은 한두 수에 가운데 어느 칸이든 간다. */
function hillGame() {
  const g = openTrio('q7/6p1/8/8/8/8/8/7R w - - 0 1');
  const seq = ['h1h2', 'a8b8', 'h2h1', 'b8a8'];
  for (let i = 0; i < TRIO_HILL_AT; i++) g.move({ from: seq[i % 4].slice(0, 2), to: seq[i % 4].slice(2) });
  return g;
}
const verdictOf = (g) => trioVerdict({ w: 0, b: 0 }, g.history({ verbose: true }));

test('조커: 25반수 뒤에 떨어지고(연장의 첫 수는 흑), 그 칸에서 상대 차례를 두 번 버티면 이긴다', () => {
  assert.equal(TRIO_HILL_AT % 2, 1, '조커는 홀수 반수에 — 연장은 흑부터(백부터면 백 0.61, 시뮬)');
  const before = openTrio('q7/6p1/8/8/8/8/8/7R w - - 0 1');
  assert.equal(trioVerdict({ w: 0, b: 0 }, before.history({ verbose: true })).hill, null, '처음에는 조커가 없다');
  const g = hillGame();
  assert.equal(g.turn(), 'b');
  let v = verdictOf(g);
  assert.equal(v.over, false);
  assert.ok(v.hill && ['d4', 'e4', 'd5', 'e5'].includes(v.hill.sq), '조커 칸이 가운데가 아니다');
  assert.equal(v.pliesLeft, TRIO_PLY_LIMIT - TRIO_HILL_AT);
  const sq = v.hill.sq;
  // 흑 퀸을 조커 칸에 올린다(한 수에 안 닿으면 거쳐 간다). 백은 룩을 h 줄에서 오르내린다.
  const whiteShuffle = () => { const r = g.board().flat().find((p) => p && p.type === 'r').square; g.move({ from: r, to: r === 'h2' ? 'h3' : 'h2' }); };
  for (let k = 0; k < 3 && g.get(sq)?.type !== 'q'; k++) {
    const direct = g.moves({ verbose: true }).find((m) => m.piece === 'q' && m.to === sq);
    const via = direct || g.moves({ verbose: true }).find((m) => {
      if (m.piece !== 'q') return false;
      const probe = openTrio(g.fen()); probe.move(m); probe.move(probe.moves({ verbose: true }).find((x) => x.piece === 'r' && !x.captured));
      return probe.moves({ verbose: true }).some((x) => x.piece === 'q' && x.to === sq);
    });
    g.move(via);
    if (g.get(sq)?.type !== 'q') whiteShuffle();
  }
  assert.equal(g.get(sq)?.type, 'q', '퀸이 조커 칸에 서지 못했다');
  whiteShuffle();                                   // 백의 첫 차례를 버텼다
  v = verdictOf(g);
  assert.deepEqual(v.hill.held, { color: 'b', count: 1 });
  assert.equal(v.over, false);
  g.move({ from: 'g7', to: 'g6' });                 // 버티는 쪽은 다른 말을 둬도 된다
  whiteShuffle();                                   // 두 번째도 버텼다
  v = verdictOf(g);
  assert.equal(v.over, true); assert.equal(v.winner, 'b'); assert.equal(v.reason, 'hill');
});

test('조커: 칸을 비우면 버틴 횟수가 지워진다', () => {
  const g = hillGame();
  const sq = verdictOf(g).hill.sq;
  const direct = g.moves({ verbose: true }).find((m) => m.piece === 'q' && m.to === sq);
  if (!direct) return;   // 이 국면의 조커 칸이 한 수 거리가 아니면 위 테스트가 맡는다
  g.move(direct);
  g.move({ from: 'h2', to: 'h3' });
  assert.equal(verdictOf(g).hill.held.count, 1);
  g.move(g.moves({ verbose: true }).find((m) => m.piece === 'q' && !m.captured));   // 퀸이 칸을 떠난다
  g.move({ from: 'h3', to: 'h2' });
  assert.equal(verdictOf(g).hill.held, null);
});

test('상한: 조커 뒤 20반수 안에 안 나면 무승부', () => {
  const g = shuffleGame(TRIO_PLY_LIMIT);
  const v = trioVerdict({ w: 0, b: 0 }, g.history({ verbose: true }));
  assert.equal(v.over, true); assert.equal(v.winner, null); assert.equal(v.reason, 'limit');
});

test('AI 문맥: 아무 말 둘, 조커가 떨어지면 그 칸을 싣는다', () => {
  const c = trioAiContract({ w: 1, b: 0 }, []);
  assert.equal(c.need, 2); assert.deepEqual(c.counts, { w: [1, 0], b: [0, 0] }); assert.equal(c.left, TRIO_HILL_AT); assert.equal(c.hill, undefined);
  const g = shuffleGame(TRIO_HILL_AT);
  const late = trioAiContract({ w: 0, b: 0 }, g.history({ verbose: true }));
  assert.ok(late.hill && late.hill.need === 2);
  assert.equal(late.left, TRIO_PLY_LIMIT - TRIO_HILL_AT);
});

test('AI 는 킹 없는 판에서 수를 고르고, 공짜 말을 잡는다', () => {
  const fen = '8/8/8/3r4/8/2N5/8/8 w - - 0 1';   // 백 기사가 d5 의 룩을 잡을 수 있다
  const pick = chooseMove(fen, { level: 'normal', seed: 7, contract: trioAiContract({ w: 1, b: 0 }, []) });
  assert.deepEqual({ from: pick.from, to: pick.to }, { from: 'c3', to: 'd5' });
  const d = dealTrio(mulberry32(11));
  assert.ok(chooseMove(d.fen, { level: 'normal', seed: 3, contract: trioAiContract({ w: 0, b: 0 }, []) }));
});

test('심판은 킹 없는 판을 싣고, 반복 · 기물 부족으로 끝내지 않는다', () => {
  const r = new Referee();
  r.load('8/8/5n2/8/8/2N5/8/8 w - - 0 1');   // 말이 둘뿐 — 보통 체스라면 「기물 부족」
  assert.equal(r.gameOverReason(), null);
  assert.equal(r.inCheck('w'), false);
  assert.ok(r.allLegalMoves('w').length > 0);
  assert.ok(r.allLegalMoves('b').length > 0, '차례가 아닌 쪽의 수도 읽는다');
  assert.ok(r.move({ fromR: 5, fromC: 2, toR: 3, toC: 3 }), '기사 c3 → d5');
  // 킹이 있는 판은 예전 그대로
  const std = new Referee();
  assert.equal(std.gameOverReason(), null);
  assert.equal(std.allLegalMoves('w').length, 20);
});

test('기록: 연 판 · 끝난 판 · 한 판 더 · 두다 버린 판', () => {
  let s = trioStarted(emptyTrioStore(), null);
  s = trioFinished(s, { result: 'win', reason: 'trio', plies: 14, types: ['n', 'b', 'p'] });
  s = trioStarted(s, 'finished');
  s = trioStarted(s, 'playing');
  assert.deepEqual({ started: s.started, finished: s.finished, win: s.win, again: s.again, quitMid: s.quitMid }, { started: 3, finished: 1, win: 1, again: 1, quitMid: 1 });
  assert.deepEqual(s.last, { result: 'win', reason: 'trio', plies: 14, types: 'nbp' });
  assert.equal(s.byReason.trio, 1);
  assert.deepEqual(sanitizeTrioStore({ v: 2, started: 9 }), emptyTrioStore());
  assert.equal(sanitizeTrioStore({ v: 1, started: -3 }).started, 0);
});
