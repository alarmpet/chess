// 3단계(냉정 평가 로드맵 「밀물 규칙 · 표적 비대칭 중 시뮬이 좋은 것 하나」) 시뮬.
// 계약을 아는 AI 끼리(보통 단계) 두게 하고 무승부율 · 길이 · 선공 편향 · 끝난 까닭을 잰다. 규칙은 proto/ 의 사본에 넣었다(게임 코드는 건드리지 않는다).
//   node docs/research/2026-11-19-stage3/sim.mjs <방식> <세트 id 들|all> [판수=30] [시드=9300] [꼬리표]
//   방식:
//     base            지금 규칙
//     tide:<a>,<b>    반수 a 뒤에 a · h 줄이, b 뒤에 b · g 줄이 잠긴다. 잠긴 줄에 선 말(킹 빼고)은 떠내려간다
//     tidec:<a>,<b>   위와 같되 떠내려간 말은 상대가 잡은 것으로 센다
//     tidef:<a>,<b>   tidec 와 같되 왕관의 마지막 보석은 떠내려간 말로 채워지지 않는다(직접 잡아야 한다)
//     tidet:<a>,<b>   tidec 와 같되 밀물이 두 왕관을 한꺼번에 완성하면 쓸리기 전 보석이 많은 쪽이 이긴다(같으면 무승부)
//     hill:<n>        조커 낙하: 차례 상한에서 보석 수가 같으면 가운데 빈 칸에 조커가 떨어지고 n 반수를 더 둔다.
//                     그 칸에 말(킹 빼고)을 올리고 상대 차례를 한 번 버티면 이긴다. n 반수 안에 안 끝나면 무승부(판돈 이월)
//     hillb:<n>       위와 같되 조커는 흑 쪽 가운데 칸(d5 · e5)에 먼저 떨어진다 — 연장에서 먼저 두는 백의 이점을 덜려고
//     hill2:<n> · hill2b:<n>   두 차례를 버텨야 이긴다(b 는 조커를 흑 쪽 칸에)
//     hill2t:<n>      두 차례 버티기 + 연장이 끝나면 보석이 많은 쪽이 이긴다(같으면 무승부)
//     hillk:<n>       위와 같되 킹도 올라설 수 있다
//     asym            백과 흑의 세트가 다르다(세트 id 를 「백/흑」 쌍으로 준다: p2nb/pbr). 서로의 표적을 다 안다
//     asymh           위와 같되 상대의 표적을 모른다(제 목표만 노린다)
import { Chess } from 'chess.js';
import { writeFileSync } from 'node:fs';
import { chooseMove, positionKey } from './proto/ai.js';
import { CONTRACT_SETS, CONTRACT_NEED, contractById } from './proto/contractSets.js';
import { CONTRACT_PLY_LIMIT } from './proto/contractGame.js';

const [mode = 'base', ids = 'all', games = '30', seed0 = '9300', tag = 'all'] = process.argv.slice(2);
const N = Number(games);
const [kind, arg = ''] = mode.split(':');
const tideAt = kind.startsWith('tide') ? arg.split(',').map(Number) : null;
const credit = kind === 'tidec' || kind === 'tidef' || kind === 'tidet';
const tieByBefore = kind === 'tidet';
const overtime = kind.startsWith('hill') ? Number(arg) || 12 : 0;
const kingHolds = kind === 'hillk';
const holdNeed = kind.startsWith('hill2') ? 2 : 1;
const noFinish = kind === 'tidef';
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const p90 = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]; };

/** 한쪽의 진도: 사건({ color, captured })을 그 색의 세트로 센다. 조커 세트는 첫 칸이 차 있다. */
function sideProgress(set, events, color) {
  const counts = set.goals.map((g, i) => (set.joker && i === 0 ? g.count : 0));
  let done = set.joker ? 1 : 0;
  let ply = null;
  for (const e of events) {
    if (e.color !== color || done >= CONTRACT_NEED) continue;
    const gi = set.goals.findIndex((g, k) => g.type === e.captured && counts[k] < g.count);
    if (gi < 0) continue;
    // tidef: 떠내려간 말은 왕관을 완성하지 못한다
    if (e.swept && noFinish && counts[gi] + 1 === set.goals[gi].count && done + 1 >= CONTRACT_NEED) continue;
    counts[gi] += 1;
    if (counts[gi] === set.goals[gi].count) done += 1;
    if (done >= CONTRACT_NEED) ply = e.ply;
  }
  return { counts, done, ply };
}

function playGame(setW, setB, seed) {
  const chess = new Chess();
  const rand = mulberry32(seed);
  const keys = [];
  const events = [];      // 잡기와(credit 이면) 떠내려간 말
  let swept = 0;
  let sweptKingSide = 0;
  let plies = 0;
  let end = null;
  let hill = null;        // 조커가 떨어진 칸
  let hillPly = null;
  let held = null;        // { color, count } — 조커 칸에서 버티는 중인 쪽과 버틴 횟수
  const sets = { w: setW, b: setB };
  for (;;) {
    const pw = sideProgress(setW, events, 'w');
    const pb = sideProgress(setB, events, 'b');
    const turn = chess.turn();
    const state = (only) => ({
      goals: setW.goals, goalsW: setW.goals, goalsB: setB.goals, need: CONTRACT_NEED, counts: { w: pw.counts, b: pb.counts }, left: Math.max(0, CONTRACT_PLY_LIMIT + (hill ? overtime : 0) - plies), ...(hill ? { hill: { sq: hill, need: holdNeed, held } } : {}),
      ...(only ? { only } : {}), ...(tideAt ? { tide: { at: tideAt, total: CONTRACT_PLY_LIMIT, credit } } : {})
    });
    const pick = chooseMove(chess.fen(), { level: 'normal', history: keys, rand, contract: state(kind === 'asymh' ? turn : null) });
    if (!pick) { end = { winner: chess.isCheckmate() ? (turn === 'w' ? 'b' : 'w') : null, reason: chess.isCheckmate() ? 'checkmate' : 'stalemate' }; break; }
    const m = chess.move(pick);
    plies += 1;
    keys.push(positionKey(m.after));
    if (m.captured) events.push({ color: m.color, captured: m.captured, ply: plies });
    const before = { w: sideProgress(setW, events, 'w').done, b: sideProgress(setB, events, 'b').done };
    // 밀물: 잠긴 줄에 선 말은 떠내려간다(킹은 남는다). 둔 직후에 쓸린다 — 잠긴 칸으로 들어간 말도.
    if (tideAt) {
      for (let ring = 0; ring < tideAt.length; ring++) {
        if (plies < tideAt[ring]) continue;
        for (const file of ['abcdefgh'[ring], 'abcdefgh'[7 - ring]]) for (let rank = 1; rank <= 8; rank++) {
          const sq = file + rank;
          const p = chess.get(sq);
          if (!p || p.type === 'k') continue;
          chess.remove(sq);
          swept += 1;
          if (credit) events.push({ color: p.color === 'w' ? 'b' : 'w', captured: p.type, ply: plies, swept: true });
        }
      }
    }
    if (chess.isCheckmate()) { end = { winner: m.color, reason: 'checkmate' }; break; }
    const w2 = sideProgress(setW, events, 'w');
    const b2 = sideProgress(setB, events, 'b');
    if (w2.done >= CONTRACT_NEED || b2.done >= CONTRACT_NEED) {
      // 같은 반수에 둘 다 찼으면(밀물이 한꺼번에 쓸었다) 둔 쪽이 이긴다
      const both = w2.done >= CONTRACT_NEED && b2.done >= CONTRACT_NEED;
      const tieWinner = !tieByBefore ? m.color : before.w > before.b ? 'w' : before.b > before.w ? 'b' : null;
      end = { winner: both ? tieWinner : w2.done >= CONTRACT_NEED ? 'w' : 'b', reason: both && !tieWinner ? 'tide-tie' : 'contract', both, byTide: Boolean(events[events.length - 1]?.swept) };
      break;
    }
    if (chess.isStalemate()) { end = { winner: null, reason: 'stalemate' }; break; }
    if (chess.isThreefoldRepetition()) { end = { winner: null, reason: 'threefold' }; break; }
    if (chess.board().flat().filter(Boolean).length <= 2) { end = { winner: null, reason: 'kings' }; break; }
    // 조커 낙하: 조커 칸에 선 상대 말이 내 수를 버텼다
    if (hill) {
      const p = chess.get(hill);
      const stands = p && (kingHolds || p.type !== 'k') ? p.color : null;
      if (stands && stands !== m.color) {
        held = { color: stands, count: (held && held.color === stands ? held.count : 0) + 1 };
        if (held.count >= holdNeed) { end = { winner: p.color, reason: 'hill', hillPlies: plies - hillPly, holder: p.type }; break; }
      } else held = !stands ? null : held && held.color === stands ? held : { color: stands, count: 0 };   // 버티는 쪽이 다른 말을 둬도 횟수는 남는다
      if (plies >= CONTRACT_PLY_LIMIT + overtime) { end = { winner: kind === 'hill2t' ? (w2.done > b2.done ? 'w' : b2.done > w2.done ? 'b' : null) : null, reason: 'hill-timeout', hillPlies: overtime }; break; }
      continue;
    }
    if (plies >= CONTRACT_PLY_LIMIT) {
      if (overtime && w2.done === b2.done) {
        const free = (list) => list.filter((sq) => !chess.get(sq));
        const far = kind === 'hillb' || kind === 'hill2b' ? free(['d5', 'e5']) : [];
        const empty = far.length ? far : free(['d4', 'e4', 'd5', 'e5']);
        if (empty.length) { hill = empty[Math.floor(rand() * empty.length)]; hillPly = plies; continue; }
      }
      end = { winner: w2.done > b2.done ? 'w' : b2.done > w2.done ? 'b' : null, reason: 'limit' };
      break;
    }
  }
  void sets; void sweptKingSide;
  return { plies, ...end, swept, hill: Boolean(hill) };
}

const asym = kind.startsWith('asym');
const list = ids === 'all' ? CONTRACT_SETS.map((s) => s.id) : ids.split(',');
const rows = [];
for (const id of list) {
  const [a, b = a] = id.split('/');
  const setW = contractById(a);
  const setB = contractById(b);
  if (!setW || !setB) continue;
  const t0 = Date.now();
  const gs = [];
  for (let i = 0; i < N; i++) gs.push(playGame(setW, setB, Number(seed0) + i * 7919));
  const decided = gs.filter((g) => g.winner);
  const reasons = gs.reduce((o, g) => { o[g.reason] = (o[g.reason] || 0) + 1; return o; }, {});
  const row = {
    id: asym ? `${a}/${b}` : a, games: N, white: gs.filter((g) => g.winner === 'w').length, black: gs.filter((g) => g.winner === 'b').length, draw: gs.filter((g) => !g.winner).length,
    drawShare: +(gs.filter((g) => !g.winner).length / N).toFixed(2), whiteShare: decided.length ? +(gs.filter((g) => g.winner === 'w').length / decided.length).toFixed(2) : null,
    contractShare: +((reasons.contract || 0) / N).toFixed(2), both: gs.filter((g) => g.both).length, byTide: gs.filter((g) => g.byTide).length, reasons, plies: { median: median(gs.map((g) => g.plies)), p90: p90(gs.map((g) => g.plies)) },
    swept: +(gs.reduce((s, g) => s + g.swept, 0) / N).toFixed(1),
    hill: { dropped: gs.filter((g) => g.hill).length, won: gs.filter((g) => g.reason === 'hill').length, white: gs.filter((g) => g.reason === 'hill' && g.winner === 'w').length,
      timeout: gs.filter((g) => g.reason === 'hill-timeout').length, plies: median(gs.filter((g) => g.reason === 'hill').map((g) => g.hillPlies)),
      holders: gs.filter((g) => g.reason === 'hill').reduce((o, g) => { o[g.holder] = (o[g.holder] || 0) + 1; return o; }, {}) }, sec: Math.round((Date.now() - t0) / 1000)
  };
  rows.push(row);
  console.log(JSON.stringify(row));
  writeFileSync(new URL(`./result-${mode.replace(/[:,]/g, '_')}-${tag}.json`, import.meta.url), JSON.stringify({ mode, seed: Number(seed0), games: N, rows }, null, 1));
}
