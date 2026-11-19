// 걸기(냉정 평가 2단계) 시뮬: 계약을 아는 AI 끼리(보통 단계) 두다가, 한쪽(「나」)이 정책대로 「셋 다 채우기」를 건다.
// 같은 시드의 걸지 않은 판과 짝을 지어, 걸 기회가 온 판에서 걸면 승률 · 길이 · 끝난 까닭이 어떻게 바뀌는지 잰다.
//   node docs/research/2026-11-19-stage2/wager-sim.mjs <세트 id 들(쉼표)|all> [판수=40] [시드=9200] [정책=first|lead] [방식=solo|both]
//     solo: 건 쪽만 셋을 채워야 한다(상대는 둘) · both: 걸면 양쪽 다 셋을 채워야 한다(「판 키우기」)
//     first: 걸 수 있게 되는 첫 순간(내 차례)에 건다 · lead: 그때 상대 보석이 0 일 때만 건다
// 결과: wager-<방식>-<정책>-<꼬리표>.json. 판정·AI 는 게임과 같은 코드(src/rules).
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { CONTRACT_SETS, canWager, contractProgress, wagerNeed } from '../../../src/rules/contractSets.js';
import { contractAiState, contractCoins, contractVerdict, CONTRACT_PLY_LIMIT, RUNG_FULL } from '../../../src/rules/contractGame.js';

const [ids = 'all', games = '40', seed0 = '9200', policy = 'first', mode = 'solo'] = process.argv.slice(2);
const N = Number(games);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };

/** 판 위에 남은 `color` 의 말 수. */
function remainingOf(chess, color) {
  const out = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const p of chess.board().flat()) if (p && p.color === color && p.type in out) out[p.type] += 1;
  return out;
}

/** `me` 가 정책대로 거는 판. `declare` 가 false 면 걸지 않고(기준 판) 걸 기회가 왔는지만 적는다. */
function playGame(set, seed, me, declare) {
  const chess = new Chess();
  const rand = mulberry32(seed);
  const keys = [];
  const wager = { w: false, b: false };
  let chance = null;      // 걸 기회가 처음 온 반수
  let declaredAt = null;
  let verdict = null;
  for (;;) {
    const moves = chess.history({ verbose: true });
    if (chess.turn() === me && !wager[me]) {
      const progress = contractProgress(set, moves, wagerNeed(wager));
      const other = me === 'w' ? 'b' : 'w';
      if (canWager(set, progress, me, wager, remainingOf(chess, other)) && (policy !== 'lead' || progress[other].done === 0)) {
        if (chance == null) chance = moves.length;
        if (declare) { wager[me] = true; if (mode === 'both') wager[other] = true; declaredAt = moves.length; }
      }
    }
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, moves, CONTRACT_PLY_LIMIT, RUNG_FULL, null, wager) });
    if (!pick) break;
    const m = chess.move(pick);
    keys.push(positionKey(m.after));
    verdict = contractVerdict(set, chess.history({ verbose: true }), {
      checkmate: chess.isCheckmate(), stalemate: chess.isStalemate(), threefold: chess.isThreefoldRepetition(),
      fifty: chess.isDrawByFiftyMoves ? chess.isDrawByFiftyMoves() : false, kingsOnly: chess.board().flat().filter(Boolean).length <= 2
    }, CONTRACT_PLY_LIMIT, wager);
    if (verdict.over) break;
  }
  const result = !verdict?.winner ? 'draw' : verdict.winner === me ? 'win' : 'loss';
  const reason = verdict?.reason || 'none';
  return { plies: chess.history().length, result, reason, chance, declaredAt, coins: contractCoins(result, reason, set.id, { wager: wager[me] }) };
}

const sets = CONTRACT_SETS.filter((s) => ids === 'all' || ids.split(',').includes(s.id));
const rows = [];
for (const set of sets) {
  const t0 = Date.now();
  const pairs = [];
  for (let i = 0; i < N; i++) {
    const seed = Number(seed0) + i * 7919;
    const me = i % 2 ? 'b' : 'w';
    const base = playGame(set, seed, me, false);
    // 기회가 오지 않은 판은 걸어도 같은 판이다 — 다시 두지 않는다
    const bet = base.chance == null ? null : playGame(set, seed, me, true);
    pairs.push({ me, base, bet });
  }
  const had = pairs.filter((p) => p.bet);
  const rate = (xs, f) => (xs.length ? +(xs.filter(f).length / xs.length).toFixed(2) : null);
  const reasons = (xs) => xs.reduce((o, g) => { const k = `${g.result}:${g.reason}`; o[k] = (o[k] || 0) + 1; return o; }, {});
  const row = {
    id: set.id, games: N, chances: had.length, chanceRate: +(had.length / N).toFixed(2), chancePly: median(had.map((p) => p.base.chance)),
    base: { win: rate(had.map((p) => p.base), (g) => g.result === 'win'), loss: rate(had.map((p) => p.base), (g) => g.result === 'loss'), plies: median(had.map((p) => p.base.plies)),
      coins: had.length ? +(had.reduce((s, p) => s + p.base.coins, 0) / had.length).toFixed(1) : null },
    bet: { win: rate(had.map((p) => p.bet), (g) => g.result === 'win'), crown3: rate(had.map((p) => p.bet), (g) => g.result === 'win' && g.reason === 'contract'),
      loss: rate(had.map((p) => p.bet), (g) => g.result === 'loss'), plies: median(had.map((p) => p.bet.plies)),
      coins: had.length ? +(had.reduce((s, p) => s + p.bet.coins, 0) / had.length).toFixed(1) : null, reasons: reasons(had.map((p) => p.bet)) },
    // 걸지 않았으면 이겼을 판을 걸어서 진 비율(역전당함) · 걸지 않았으면 졌을 판을 걸어서 이긴 비율
    flippedDown: rate(had, (p) => p.base.result === 'win' && p.bet.result === 'loss'), flippedUp: rate(had, (p) => p.base.result !== 'win' && p.bet.result === 'win'),
    sec: Math.round((Date.now() - t0) / 1000)
  };
  rows.push(row);
  console.log(JSON.stringify(row));
  writeFileSync(new URL(`./wager-${mode}-${policy}-${process.env.SIM_TAG || 'all'}.json`, import.meta.url), JSON.stringify({ seed: Number(seed0), games: N, policy, mode, rows }, null, 1));
}
