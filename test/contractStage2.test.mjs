// 냉정 평가 2단계: 잠그고 다시 돌리기 · 걸기 (src/rules/contractSets.js · contractGame.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTRACT_SETS, RESPIN_COIN_MULT, WAGER_COIN_MULT, canWager, contractById, contractProblem, contractProgress, isJackpot,
  respinLayout, respinPick, respinPool, wagerNeed
} from '../src/rules/contractSets.js';
import { CONTRACT_COINS, CONTRACT_PLY_LIMIT, contractAiState, contractCoins, contractVerdict } from '../src/rules/contractGame.js';
import { crownGemList } from '../src/fx/crownGems.js';

const cap = (color, captured, to = 'e4') => ({ color, captured, to, from: 'a1' });
const quiet = (color) => ({ color, to: 'a3', from: 'a2' });

test('다시 돌리기: 나오는 것은 늘 풀 안의 다른 세트이고, 잠근 칸의 목표를 그대로 가진다', () => {
  for (const set of CONTRACT_SETS.filter((s) => !isJackpot(s))) {
    for (const lock of [null, 0, 1, 2]) {
      const pool = respinPool(set, lock);
      for (const s of pool) {
        assert.equal(contractProblem(s), null);
        assert.notEqual(s.id, set.id);
        if (lock != null) assert.ok(s.goals.some((g) => g.type === set.goals[lock].type && g.count === set.goals[lock].count), `${set.id} ${lock} → ${s.id}`);
      }
      for (const roll of [0, 0.31, 0.77, 0.9999]) {
        const next = respinPick(set, lock, roll);
        assert.equal(Boolean(next), pool.length > 0);
        if (next) assert.ok(pool.includes(next));
      }
    }
    assert.ok(respinPool(set, null).length >= CONTRACT_SETS.length - 1);
  }
});

test('다시 돌리기: 잭팟이 나온 판은 다시 돌리지 못하고, 갈 곳이 없는 칸(미어캣 ×3)은 잠글 수 없다', () => {
  for (const set of CONTRACT_SETS.filter(isJackpot)) assert.deepEqual(respinPool(set, null), []);
  assert.deepEqual(respinPool(contractById('p3nb'), 0), []);
  assert.equal(respinPick(contractById('p3nb'), 0, 0.5), null);
  // 호랑이를 잠그면 호랑이 세트나 호랑이 잭팟만 나온다
  assert.deepEqual(respinPool(contractById('pbq'), 2).map((s) => s.id).sort(), ['j-q', 'p2bq']);
});

test('다시 돌리기: 잠근 칸은 릴 제자리에 남고 나머지는 세트 순서대로 놓인다', () => {
  // p2nb 의 판다(셋째 칸)를 잠그고 pbr 이 나왔다 — 판다는 셋째 릴에 그대로, 미어캣·코뿔소가 앞의 두 릴
  assert.deepEqual(respinLayout(contractById('p2nb'), contractById('pbr'), 2), [0, 2, 1]);
  assert.deepEqual(respinLayout(contractById('p2nb'), contractById('nbr'), 1), [1, 0, 2]);
  assert.deepEqual(respinLayout(contractById('p2nb'), contractById('pbq'), null), [0, 1, 2]);
  // 잭팟으로 넘어가도 세 릴이 다 찬다
  const layout = respinLayout(contractById('pbq'), contractById('j-q'), 2);
  assert.deepEqual([...layout].sort(), [0, 1, 2]);
  for (const set of CONTRACT_SETS.filter((s) => !isJackpot(s))) for (const lock of [0, 1, 2]) for (const to of respinPool(set, lock)) {
    const order = respinLayout(set, to, lock);
    assert.deepEqual([...order].sort(), [0, 1, 2]);
    assert.equal(to.goals[order[lock]].type, set.goals[lock].type);
    assert.equal(to.goals[order[lock]].count, set.goals[lock].count);
  }
});

test('걸기: 건 쪽은 셋을 채워야 이기고, 그사이 상대가 둘을 채우면 진다', () => {
  const set = contractById('pbr');   // 미어캣 · 판다 · 코뿔소 하나씩
  const moves = [cap('w', 'p'), quiet('b'), cap('w', 'b')];
  assert.equal(contractProgress(set, moves).winner, 'w');
  const bet = contractProgress(set, moves, wagerNeed({ w: true }));
  assert.equal(bet.winner, null);
  assert.equal(bet.w.done, 2);
  assert.deepEqual(bet.matchPoint, { w: true, b: false });
  assert.equal(contractProgress(set, [...moves, quiet('b'), cap('w', 'r')], wagerNeed({ w: true })).winner, 'w');
  // 상대는 여전히 둘이면 된다
  const lost = contractProgress(set, [...moves, cap('b', 'p'), quiet('w'), cap('b', 'r')], wagerNeed({ w: true }));
  assert.equal(lost.winner, 'b');
  // 보석 목록도 셋까지 센다
  assert.equal(crownGemList(set, [...moves, quiet('b'), cap('w', 'r')], wagerNeed({ w: true })).w.length, 3);
  assert.equal(crownGemList(set, [...moves, quiet('b'), cap('w', 'r')]).w.length, 2);
});

test('걸기: 보석이 꼭 하나일 때만, 남은 표적이 판에 있을 때만 걸 수 있다', () => {
  const set = contractById('p2nb');
  const none = contractProgress(set, []);
  assert.equal(canWager(set, none, 'w'), false);
  const one = contractProgress(set, [cap('w', 'n')]);
  assert.equal(canWager(set, one, 'w'), true);
  assert.equal(canWager(set, one, 'b'), false);
  assert.equal(canWager(set, one, 'w', { w: true }), false);                       // 이미 걸었다
  assert.equal(canWager(set, one, 'w', null, { p: 8, n: 1, b: 0, r: 2, q: 1 }), false);   // 판다가 판에 없다
  assert.equal(canWager(set, one, 'w', null, { p: 1, n: 1, b: 2, r: 2, q: 1 }), false);   // 미어캣이 하나뿐이다
  assert.equal(canWager(set, one, 'w', null, { p: 2, n: 0, b: 1, r: 2, q: 1 }), true);
  // 시뮬에서 떨어진 세트(코뿔소 · 호랑이가 든 것)는 걸 수 없다
  assert.equal(canWager(contractById('pbq'), contractProgress(contractById('pbq'), [cap('w', 'p')]), 'w'), false);
  assert.deepEqual(CONTRACT_SETS.filter((s) => s.wager).map((s) => s.id), ['p2nb', 'p3nb', 'j-p3', 'j-n']);
  // 조커 잭팟: 처음부터 보석 하나 — 캥거루는 둘이라 걸 수 있고, 호랑이는 하나뿐이라 못 건다
  assert.equal(canWager(contractById('j-n'), contractProgress(contractById('j-n'), []), 'w'), true);
  assert.equal(canWager(contractById('j-q'), contractProgress(contractById('j-q'), []), 'w'), false);
  // 미어캣 잭팟(×1 · ×2 · ×1): 하나 잡으면 보석 하나, 셋을 다 채우려면 미어캣 넷
  const jp = contractById('j-p3');
  assert.equal(canWager(jp, contractProgress(jp, [cap('w', 'p')]), 'w'), true);
});

test('걸기: 차례 상한까지 못 채우면 건 쪽이 진다', () => {
  const set = contractById('pbr');
  const moves = [cap('w', 'p'), quiet('b'), cap('w', 'b')];
  while (moves.length < CONTRACT_PLY_LIMIT) moves.push(quiet(moves.length % 2 ? 'b' : 'w'));
  const v = contractVerdict(set, moves, {}, CONTRACT_PLY_LIMIT, { w: true });
  assert.deepEqual([v.over, v.winner, v.reason], [true, 'b', 'limit']);
  // 걸지 않았다면 벌써 계약으로 이긴 판이다
  assert.equal(contractVerdict(set, moves.slice(0, 3), {}).winner, 'w');
  // AI 에게 넘기는 상태에 색별 필요 수가 실린다
  const ai = contractAiState(set, moves.slice(0, 3), CONTRACT_PLY_LIMIT, 2, null, { w: true });
  assert.deepEqual(ai.need, { w: 3, b: 2 });
  assert.deepEqual(ai.wager, { w: true, b: false });
});

test('보상: 다시 돌린 판은 0.7배, 걸고 왕관 셋을 채워 이기면 2배', () => {
  assert.equal(contractCoins('win', 'contract', 'p2nb', { respun: true }), Math.round(CONTRACT_COINS.win * RESPIN_COIN_MULT));
  assert.equal(contractCoins('loss', 'contract', 'p2nb', { respun: true }), Math.round(CONTRACT_COINS.loss * RESPIN_COIN_MULT));
  assert.equal(contractCoins('win', 'contract', 'p2nb', { wager: true }), CONTRACT_COINS.win * WAGER_COIN_MULT);
  // 걸었어도 메이트로 이기면 보통 보상, 지면 보통 보상
  assert.equal(contractCoins('win', 'checkmate', 'p2nb', { wager: true }), CONTRACT_COINS.win);
  assert.equal(contractCoins('loss', 'contract', 'p2nb', { wager: true }), CONTRACT_COINS.loss);
  assert.equal(contractCoins('win', 'contract', 'p2nb'), CONTRACT_COINS.win);
  assert.equal(contractCoins('win', 'resign', 'p2nb', { wager: true }), 0);
});
