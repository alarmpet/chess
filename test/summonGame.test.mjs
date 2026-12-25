// 슬롯 소환전 1단계 (src/rules/summonGame.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { chooseMove } from '../src/rules/ai.js';
import {
  SUMMON_ARMIES, SUMMON_ARMY_IDS, SUMMON_NEED, SUMMON_PLY_LIMIT, SUMMON_REEL, emptySummonStore, pickArmy, sanitizeSummonStore,
  spinSummonReel, summonAiContract, summonDropSquare, summonDrops, summonFinished, summonLeverReady, summonSetup, summonStarted, summonVerdict
} from '../src/rules/summonGame.js';

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const fenOf = (pieces, turn = 'w') => { const c = new Chess(); c.clear(); for (const p of pieces) c.put({ type: p.type, color: p.color }, p.sq); return c.fen().replace(/ [KQkq-]+ /, ' - ').replace(/ [wb] /, ` ${turn} `); };

test('군단은 모두 점수 13 · 말 다섯이고, 두 진영이 같은 말을 거울로 세운다', () => {
  for (const id of SUMMON_ARMY_IDS) {
    const army = SUMMON_ARMIES[id];
    assert.equal(army.length, 5, id);
    assert.equal(army.reduce((s, t) => s + VALUE[t], 0), 13, id);
    const set = summonSetup(id);
    const sqs = set.map((p) => p.sq);
    assert.equal(new Set(sqs).size, sqs.length, `${id} 칸이 겹친다`);
    for (const p of set.filter((x) => x.color === 'w')) {
      const mirror = p.sq[0] + (9 - Number(p.sq[1]));
      assert.ok(set.some((x) => x.color === 'b' && x.type === p.type && x.sq === mirror), `${id} ${p.sq} 의 거울이 없다`);
    }
    const chess = new Chess(fenOf(set));
    assert.ok(!chess.isCheck() && chess.moves().length > 0, id);
  }
  assert.ok(!SUMMON_ARMY_IDS.includes('q4p'), '시뮬에서 흑으로 기운 군단은 뺐다');
  assert.equal(pickArmy(0), SUMMON_ARMY_IDS[0]);
  assert.equal(pickArmy(0.9999), SUMMON_ARMY_IDS[SUMMON_ARMY_IDS.length - 1]);
});

test('릴은 표의 확률대로 나오고 ★ 는 두 마리다', () => {
  let a = 7;
  const rand = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  const n = 20000;
  const seen = { p: 0, n: 0, b: 0, r: 0, star: 0 };
  for (let i = 0; i < n; i++) {
    const r = spinSummonReel(rand);
    if (r.star) { seen.star += 1; assert.equal(r.types.length, 2); } else { assert.equal(r.types.length, 1); seen[r.types[0]] += 1; }
  }
  const want = Object.fromEntries(SUMMON_REEL.map(([t, w]) => [t === '*' ? 'star' : t, w / 100]));
  for (const k of Object.keys(want)) assert.ok(Math.abs(seen[k] / n - want[k]) < 0.015, `${k} ${seen[k] / n}`);
});

test('증원은 뒷줄 빈 칸 가운데부터, 폰은 둘째 줄, 바로 체크가 되는 칸은 피한다', () => {
  const fen = fenOf(summonSetup('rnb2p'));
  assert.equal(summonDropSquare(fen, 'w', 'n'), 'd1');
  assert.equal(summonDropSquare(fen, 'b', 'r'), 'd8');
  assert.equal(summonDropSquare(fen, 'w', 'p'), 'e2');   // d2 에는 룩이 있다
  // 백 룩이 d1 에 서면 흑 킹 d8 에게 체크 → 다음 칸
  const open = fenOf([{ type: 'k', color: 'w', sq: 'h1' }, { type: 'k', color: 'b', sq: 'd8' }]);
  assert.equal(summonDropSquare(open, 'w', 'r'), 'e1');
  // 두 마리는 서로 다른 칸
  const two = summonDrops(fen, 'w', ['n', 'n']);
  assert.deepEqual(two.map((d) => d.sq), ['d1', 'c1']);
  // 칸이 없으면 오지 않는다
  const full = fenOf([{ type: 'k', color: 'w', sq: 'a3' }, { type: 'k', color: 'b', sq: 'h8' },
    ...'abcdefgh'.split('').flatMap((f) => [{ type: 'n', color: 'w', sq: f + '1' }, { type: 'p', color: 'w', sq: f + '2' }])]);
  assert.equal(summonDropSquare(full, 'w', 'b'), null);
  assert.deepEqual(summonDrops(full, 'w', ['b']), []);
});

test('판정: 셋을 먼저 잡으면 이기고, 상한에서는 많이 잡은 쪽', () => {
  assert.equal(summonVerdict({ w: 2, b: 2 }, 20), null);
  assert.deepEqual(summonVerdict({ w: SUMMON_NEED, b: 1 }, 20), { over: true, winner: 'w', reason: 'summon' });
  assert.deepEqual(summonVerdict({ w: 1, b: SUMMON_NEED }, 21), { over: true, winner: 'b', reason: 'summon' });
  assert.deepEqual(summonVerdict({ w: 2, b: 1 }, SUMMON_PLY_LIMIT), { over: true, winner: 'w', reason: 'limit' });
  assert.deepEqual(summonVerdict({ w: 1, b: 1 }, SUMMON_PLY_LIMIT), { over: true, winner: null, reason: 'limit' });
  assert.equal(summonLeverReady(1, 0), true);
  assert.equal(summonLeverReady(1, 1), false);
  assert.equal(summonLeverReady(3, 2), true);
});

test('AI 는 「아무 말」 목표를 안다: 셋째 잡기가 있으면 그것을 둔다', () => {
  // 백이 둘을 잡았고, 지키지 않은 흑 폰을 잡으면 끝난다. 더 비싼 기사를 잡는 수도 있지만 판을 끝내는 쪽이 먼저다.
  const fen = fenOf([{ type: 'k', color: 'w', sq: 'a1' }, { type: 'k', color: 'b', sq: 'h8' }, { type: 'r', color: 'w', sq: 'd1' },
    { type: 'p', color: 'b', sq: 'd6' }, { type: 'n', color: 'b', sq: 'a8' }, { type: 'q', color: 'b', sq: 'b2' }]);
  const pick = chooseMove(fen, { level: 'normal', rand: () => 0.5, contract: summonAiContract({ w: 2, b: 0 }, 10) });
  assert.ok(pick && new Chess(fen).get(pick.to), `잡는 수여야 한다: ${JSON.stringify(pick)}`);
  const cut = chooseMove(fen, { level: 'normal', rand: () => 0.5, contract: summonAiContract({ w: 0, b: 0 }, 10) });
  assert.ok(cut, '목표가 비어 있어도 수를 낸다');
});

test('기록은 「한 판 더」와 두다 버린 판을 따로 센다', () => {
  let s = emptySummonStore();
  s = summonStarted(s, 'rnb2p', null);
  s = summonFinished(s, { result: 'win', plies: 19, pulls: 2, aiPulls: 1 });
  s = summonStarted(s, 'rr3p', 'finished');
  s = summonStarted(s, 'rr3p', 'playing');
  assert.equal(s.started, 3);
  assert.equal(s.again, 1);
  assert.equal(s.quitMid, 1);
  assert.equal(s.win, 1);
  assert.equal(s.pulls, 2);
  assert.equal(s.armies.rr3p, 2);
  assert.deepEqual(sanitizeSummonStore(JSON.parse(JSON.stringify(s))), s);
  assert.deepEqual(sanitizeSummonStore({ v: 2 }), emptySummonStore());
  assert.equal(sanitizeSummonStore({ v: 1, started: -3, armies: { evil: 9 } }).started, 0);
});
