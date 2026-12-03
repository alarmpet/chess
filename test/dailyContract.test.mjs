// 오늘의 계약 (src/rules/dailyContract.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { CONTRACT_SETS, contractById, contractProblem } from '../src/rules/contractSets.js';
import {
  addDailyResult, dailyCells, dailyDone, dailyMoveSeed, dailyRecord, dailySeed, dailySet, dailyShareText, dayKey, dayNumber, emptyDailyStore, sanitizeDailyStore, seededRand
} from '../src/rules/dailyContract.js';

test('하루의 경계는 한국 시간 자정이다', () => {
  assert.equal(dayKey(Date.UTC(2026, 10, 19, 14, 59, 59)), '2026-11-19');   // 한국 23:59:59
  assert.equal(dayKey(Date.UTC(2026, 10, 19, 15, 0, 0)), '2026-11-20');     // 한국 00:00:00
  assert.equal(dayNumber('2026-11-20') - dayNumber('2026-11-19'), 1);
  assert.ok(Number.isNaN(dayNumber('오늘')));
});

test('같은 날은 누구에게나 같은 세트 · 같은 시드, 다른 날은 다르다', () => {
  assert.equal(dailySeed('2026-11-19'), dailySeed('2026-11-19'));
  assert.notEqual(dailySeed('2026-11-19'), dailySeed('2026-11-20'));
  assert.equal(dailySet('2026-11-19').id, dailySet('2026-11-19').id);
  const seen = new Set();
  for (let d = 0; d < 120; d++) {
    const key = dayKey(Date.UTC(2026, 10, 19) + d * 86400000);
    const set = dailySet(key);
    assert.equal(contractProblem(set), null);
    assert.ok(CONTRACT_SETS.includes(set));
    seen.add(set.id);
  }
  assert.ok(seen.size >= 9, `120일에 세트 ${seen.size}종`);   // 한두 세트만 되풀이되지 않는다
  // 반수마다 시드가 다르고, 같은 날 같은 반수는 같다
  assert.equal(dailyMoveSeed('2026-11-19', 3), dailyMoveSeed('2026-11-19', 3));
  assert.notEqual(dailyMoveSeed('2026-11-19', 3), dailyMoveSeed('2026-11-19', 5));
  const a = seededRand(7), b = seededRand(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('칸 줄: 표적 잡기는 🟩, 그 밖의 잡기는 🟨, 조용한 수는 ⬜, 상대의 진도는 🟥, 끝은 👑', () => {
  const set = contractById('p2nb');   // 미어캣 ×2 · 캥거루 · 판다
  const g = new Chess();
  // 1.e4 Nc6 2.Bb5 a6 3.Bxc6(캥거루 — 보석 1) dxc6(판다 — 상대 보석 1) 4.Nf3 Bg4 5.h3 Bxf3(상대 캥거루 — 상대 왕관)
  for (const san of ['e4', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6']) g.move(san);
  const mid = dailyCells(set, g.history({ verbose: true }), 'w');
  assert.deepEqual([mid.cells, mid.mine, mid.hits], ['⬜⬜🟩🟥', 3, 1]);
  // 흑에서 보면 반대
  assert.equal(dailyCells(set, g.history({ verbose: true }), 'b').cells, '⬜⬜🟥🟩');
  // 이긴 판의 마지막 칸은 끝난 모양
  const win = new Chess();
  for (const san of ['e4', 'd5', 'exd5', 'Nf6', 'Bb5+', 'c6', 'dxc6', 'a6', 'cxb7+']) win.move(san);   // 미어캣 셋: 둘째에서 칸 하나
  const cells = dailyCells(set, win.history({ verbose: true }), 'w', { result: 'win', reason: 'contract' });
  assert.equal(Array.from(cells.cells).at(-1), '👑');
  assert.equal(Array.from(dailyCells(set, win.history({ verbose: true }), 'w', { result: 'win', reason: 'hill' }).cells).at(-1), '⭐');
  // 진 판은 끝 모양을 붙이지 않는다
  assert.notEqual(Array.from(dailyCells(set, win.history({ verbose: true }), 'w', { result: 'loss', reason: 'contract' }).cells).at(-1), '👑');
});

test('공유 글: 날짜 · 결과 · 차례 수 · 칸 줄(여덟 칸씩), 주소와 이름은 없다', () => {
  const set = contractById('p2nb');
  const g = new Chess();
  for (const san of ['e4', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6']) g.move(san);
  const rec = dailyRecord('2026-11-19', set, g.history({ verbose: true }), 'w', { result: 'loss', reason: 'contract' });
  assert.deepEqual([rec.set, rec.plies, rec.turns, rec.hits], ['p2nb', 6, 3, 1]);
  const text = dailyShareText(rec, 3);
  assert.deepEqual(text.split('\n'), ['WILD CROWN 오늘의 계약 11/19', '패 · 왕관 완성 · 3차례 · 🔥3일', '⬜⬜🟩🟥']);
  assert.ok(!/http|@/.test(text));
  const long = dailyShareText({ ...rec, cells: '⬜'.repeat(19) });
  assert.deepEqual(long.split('\n').slice(2).map((r) => Array.from(r).length), [8, 8, 3]);
  assert.ok(!/🔥/.test(long));
});

test('저장: 그날의 첫 판만 남고, 연속 일수는 둔 날로 센다', () => {
  const rec = (key, result = 'win') => ({ key, set: 'p2nb', result, reason: 'contract', plies: 20, turns: 10, hits: 3, cells: '⬜🟩👑' });
  let s = emptyDailyStore();
  assert.equal(dailyDone(s, '2026-11-19'), false);
  let r = addDailyResult(s, rec('2026-11-19'));
  assert.deepEqual([r.first, r.streak], [true, 1]);
  s = r.store;
  assert.equal(dailyDone(s, '2026-11-19'), true);
  // 같은 날 다시 — 기록은 그대로
  r = addDailyResult(s, rec('2026-11-19', 'loss'));
  assert.deepEqual([r.first, r.store.days['2026-11-19'].result, r.streak], [false, 'win', 1]);
  // 다음 날 — 져도 연속
  r = addDailyResult(s, rec('2026-11-20', 'loss'));
  assert.deepEqual([r.first, r.streak, r.store.best], [true, 2, 2]);
  // 하루 건너뛰면 다시 1, 최고 기록은 남는다
  r = addDailyResult(r.store, rec('2026-11-22'));
  assert.deepEqual([r.streak, r.store.best], [1, 2]);
  // 저장을 다시 읽어도 같다, 망가진 날은 버린다
  const back = sanitizeDailyStore(JSON.parse(JSON.stringify(r.store)));
  assert.deepEqual(back, r.store);
  assert.deepEqual(Object.keys(sanitizeDailyStore({ v: 1, days: { '2026-11-19': { set: 'nope', result: 'win' }, bad: rec('bad') }, streak: 9, last: 'bad' }).days), []);
  assert.equal(sanitizeDailyStore(null).streak, 0);
});

test('AI 는 같은 시드면 같은 수를 둔다(시드가 없으면 Math.random)', async () => {
  const { chooseMove } = await import('../src/rules/ai.js');
  const { contractAiState, RUNG_FULL } = await import('../src/rules/contractGame.js');
  const { resumeRecord, sanitizeResume } = await import('../src/rules/resume.js');
  const key = '2026-11-20';
  const set = dailySet(key);
  // 같은 날의 판을 두 번 끝까지(30반수) 둔다 — 양쪽 다 시드에서 고르면 기보가 똑같아야 한다
  const play = () => {
    const g = new Chess();
    for (let ply = 0; ply < 30 && !g.isGameOver(); ply++) {
      const hist = g.history({ verbose: true });
      const m = chooseMove(g.fen(), { level: 'normal', contract: contractAiState(set, hist, undefined, RUNG_FULL, g.turn(), null), seed: dailyMoveSeed(key, ply) });
      g.move(m);
    }
    return g.history().join(' ');
  };
  const a = play();
  assert.equal(a, play());
  assert.ok(a.split(' ').length >= 10);
  // 이어 하기 기록은 날짜 열쇠를 지닌다
  const g = new Chess(); g.move('e4'); g.move('e5');
  const rec = resumeRecord({ gameId: 7, color: 'w', history: g.history({ verbose: true }), contract: set.id, daily: key });
  assert.equal(rec.daily, key);
  assert.equal(sanitizeResume(JSON.parse(JSON.stringify(rec))).daily, key);
  assert.equal(resumeRecord({ gameId: 7, color: 'w', history: g.history({ verbose: true }), contract: set.id, daily: 'x' }).daily, undefined);
});
