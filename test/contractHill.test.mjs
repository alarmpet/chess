// 조커 낙하(연장) · 판돈 이월 (src/rules/contractGame.js, 2026-11-19)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { contractById } from '../src/rules/contractSets.js';
import {
  CONTRACT_COINS, HILL_HOLD, HILL_OVERTIME, HILL_SQUARES, addContractResult, contractAiState, contractCoins, contractPotAdd, contractVerdict,
  emptyContractStore, hillSquare, hillState, sanitizeContractStore
} from '../src/rules/contractGame.js';
import { chooseMove } from '../src/rules/ai.js';

const set = contractById('p2nb');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// 상한을 2반수로 줄여 본다: 두 수 뒤 보석 0 대 0 → 연장
const LIMIT = 2;
const quiet = (color, from, to, piece = 'p') => ({ color, from, to, piece });
const opening = (fen = START) => [quiet('w', 'a2', 'a3'), { ...quiet('b', 'a7', 'a6'), after: fen }];

test('조커 칸: 상한 뒤 국면의 빈 가운데 칸 하나이고, 같은 국면이면 늘 같은 칸', () => {
  const sq = hillSquare(opening(), LIMIT);
  assert.ok(HILL_SQUARES.includes(sq));
  assert.equal(hillSquare(opening(), LIMIT), sq);
  // e4 · d5 가 차 있으면 d4 · e5 가운데서 고른다
  const some = hillSquare(opening('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'), LIMIT);
  assert.ok(['d4', 'e5'].includes(some));
  // 네 칸이 다 차 있으면 연장이 없다
  assert.equal(hillSquare(opening('rnbqkbnr/ppp2ppp/8/3pp3/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3'), LIMIT), null);
  assert.equal(hillSquare([quiet('w', 'a2', 'a3'), quiet('b', 'a7', 'a6')], LIMIT), null);   // 국면을 모른다
  assert.equal(hillState([quiet('w', 'a2', 'a3')], LIMIT), null);                             // 아직 상한 전
});

test('조커 칸에 올라 상대 차례를 두 번 버티면 이긴다 — 다른 말을 둬도 횟수는 남는다', () => {
  const base = opening();
  const sq = hillSquare(base, LIMIT);
  const up = [...base, quiet('w', 'g1', sq, 'n')];
  assert.deepEqual(hillState(up, LIMIT).held, { color: 'w', count: 0 });
  const one = [...up, quiet('b', 'h7', 'h6')];
  assert.deepEqual([hillState(one, LIMIT).held, hillState(one, LIMIT).winner], [{ color: 'w', count: 1 }, null]);
  const two = [...one, quiet('w', 'h2', 'h3'), quiet('b', 'h6', 'h5')];
  assert.deepEqual([hillState(two, LIMIT).held.count, hillState(two, LIMIT).winner], [HILL_HOLD, 'w']);
  const v = contractVerdict(set, two, {}, LIMIT);
  assert.deepEqual([v.over, v.winner, v.reason], [true, 'w', 'hill']);
  assert.equal(contractVerdict(set, one, {}, LIMIT).over, false);
  assert.equal(contractVerdict(set, one, {}, LIMIT).pliesLeft, HILL_OVERTIME - 2);
});

test('조커 칸: 잡히거나 비우면 처음부터, 킹은 올라서도 세지 않는다', () => {
  const base = opening();
  const sq = hillSquare(base, LIMIT);
  const one = [...base, quiet('w', 'g1', sq, 'n'), quiet('b', 'h7', 'h6')];
  // 흑이 그 말을 잡고 올라섰다 — 이제 흑이 버틴다
  const taken = [...one, quiet('w', 'h2', 'h3'), { ...quiet('b', 'g8', sq, 'n'), captured: 'n' }];
  assert.deepEqual(hillState(taken, LIMIT).held, { color: 'b', count: 0 });
  // 스스로 내려왔다
  const left = [...one, quiet('w', sq, 'g1', 'n')];
  assert.equal(hillState(left, LIMIT).held, null);
  // 킹
  const king = [...base, quiet('w', 'e1', sq, 'k'), quiet('b', 'h7', 'h6'), quiet('w', 'h2', 'h3'), quiet('b', 'h6', 'h5')];
  assert.deepEqual([hillState(king, LIMIT).held, hillState(king, LIMIT).winner], [null, null]);
});

test('연장이 끝나도 안 났으면 무승부, 상한에서 보석이 달랐으면 연장 없이 판정', () => {
  const moves = opening();
  while (moves.length < LIMIT + HILL_OVERTIME) moves.push(quiet(moves.length % 2 ? 'b' : 'w', 'a1', 'a1'));
  const v = contractVerdict(set, moves, {}, LIMIT);
  assert.deepEqual([v.over, v.winner, v.reason], [true, null, 'limit']);
  assert.equal(contractVerdict(set, moves.slice(0, -1), {}, LIMIT).over, false);
  // 흑이 캥거루를 잡아 1 대 0 으로 상한에 닿았다 — 연장 없이 흑 승
  const ahead = [quiet('w', 'a2', 'a3'), { ...quiet('b', 'a7', 'a6'), captured: 'n', after: START }];
  assert.deepEqual([contractVerdict(set, ahead, {}, LIMIT).winner, contractVerdict(set, ahead, {}, LIMIT).reason], ['b', 'limit']);
});

test('AI 는 연장에서 조커 칸을 안다: 상태에 조커 칸이 실리고, 상대가 버티는 말은 잡는다', () => {
  // 실제 수로: 1.Nf3 Nf6 뒤 상한(2반수) — 0 대 0, 조커가 떨어진다
  const g = new Chess();
  g.move('Nf3'); g.move('Nf6');
  const hist = g.history({ verbose: true });
  const sq = hillSquare(hist, LIMIT);
  const state = contractAiState(set, hist, LIMIT);
  assert.deepEqual([state.hill.sq, state.hill.need, state.left], [sq, HILL_HOLD, HILL_OVERTIME]);
  assert.equal(contractAiState(set, hist.slice(0, 1), LIMIT).hill, undefined);
  // 흑 캥거루가 d4 에서 한 번 버틴 자리: 백이 그 말을 잡을 수 있으면 잡는다(안 잡으면 진다)
  const t = new Chess('rnbqkb1r/pppppppp/8/8/3n4/4P3/PPPP1PPP/RNBQKBNR w KQkq - 0 1');
  const pick = chooseMove(t.fen(), { level: 'normal', slip: 0, rand: () => 0.5, contract: { goals: set.goals, need: 2, counts: { w: [0, 0, 0], b: [0, 0, 0] }, left: 10, hill: { sq: 'd4', need: 2, held: { color: 'b', count: 1 } } } });
  assert.deepEqual([pick.from, pick.to], ['e3', 'd4']);
});

test('판돈 이월: 비긴 판은 받지 않고 쌓이고, 다음 판을 이기면 다 받고, 지면 사라진다', () => {
  assert.equal(contractCoins('draw', 'limit', 'p2nb'), 0);
  assert.equal(contractPotAdd('draw', 'p2nb'), CONTRACT_COINS.draw);
  assert.equal(contractPotAdd('draw', 'j-n'), CONTRACT_COINS.draw * 2);
  assert.equal(contractPotAdd('win', 'p2nb'), 0);
  assert.equal(contractCoins('win', 'contract', 'p2nb', { pot: 24 }), CONTRACT_COINS.win + 24);
  assert.equal(contractCoins('loss', 'contract', 'p2nb', { pot: 24 }), CONTRACT_COINS.loss);
  let store = emptyContractStore();
  store = addContractResult(store, { set: 'p2nb', result: 'draw', reason: 'limit', plies: 68 });
  assert.equal(store.pot, CONTRACT_COINS.draw);
  store = addContractResult(store, { set: 'j-n', result: 'draw', reason: 'threefold', plies: 30 });
  assert.equal(store.pot, CONTRACT_COINS.draw * 3);
  assert.equal(sanitizeContractStore(JSON.parse(JSON.stringify(store))).pot, store.pot);
  assert.equal(addContractResult(store, { set: 'p2nb', result: 'win', reason: 'contract', plies: 20 }).pot, 0);
  assert.equal(addContractResult(store, { set: 'p2nb', result: 'loss', reason: 'contract', plies: 20 }).pot, 0);
  assert.equal(sanitizeContractStore({ v: 1 }).pot, 0);
});
