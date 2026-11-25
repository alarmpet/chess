// 세 모드의 판 길이를 같은 AI(5단계 「코뿔소」: normal · 실수 0.08 · 못 보는 수 0.1)끼리 둬서 잰다. 화면 없음.
//   node docs/research/2026-11-24-three-modes/pace.mjs [판 수=100]
// 클래식 = 보통 체스, 하이브리드 = 왕관 계약전(조커 세트 제외, 사다리 정식), 스피드 = 슬롯 소환전(게임의 규칙 파일 그대로).
// 스피드는 후보도 함께 잰다: 보석 2개, 차례 상한 32.
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { CONTRACT_SETS } from '../../../src/rules/contractSets.js';
import { RUNG_FULL, contractAiState, contractVerdict } from '../../../src/rules/contractGame.js';
import { SUMMON_ARMY_IDS, spinSummonReel, summonDrops, summonSetup } from '../../../src/rules/summonGame.js';

const N = Number(process.argv[2] || 100);
const BASE = { level: 'normal', slip: 0.08, blind: 0.1 };
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const q = (xs, f) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * f))] : null; };

function classic(seed) {
  const g = new Chess(); const keys = []; let first = null; let caps = 0;
  for (let ply = 0; ply < 400 && !g.isGameOver(); ply++) {
    const m = g.move(chooseMove(g.fen(), { ...BASE, history: keys.slice(-10), seed: seed * 1000 + ply }));
    keys.push(positionKey(m.after)); if (m.captured) { caps++; first ??= ply + 1; }
  }
  return { plies: g.history().length, first, caps, winner: g.isCheckmate() ? (g.turn() === 'w' ? 'b' : 'w') : null, end: g.isCheckmate() ? 'mate' : g.isGameOver() ? 'draw' : 'cap400' };
}
const SETS = CONTRACT_SETS.filter((s) => !s.joker);
function hybrid(seed) {
  const set = SETS[seed % SETS.length]; const g = new Chess(); const keys = []; let first = null; let caps = 0; let v = null;
  for (let ply = 0; ply < 200 && !g.isGameOver(); ply++) {
    const hist = g.history({ verbose: true });
    const m = g.move(chooseMove(g.fen(), { ...BASE, history: keys.slice(-10), seed: seed * 1000 + ply, contract: contractAiState(set, hist, undefined, RUNG_FULL, g.turn(), null) }));
    keys.push(positionKey(m.after)); if (m.captured) { caps++; first ??= ply + 1; }
    v = contractVerdict(set, g.history({ verbose: true }), {}); if (v.over) break;
  }
  return { plies: g.history().length, first, caps, winner: v?.over ? v.winner ?? null : g.isCheckmate() ? (g.turn() === 'w' ? 'b' : 'w') : null, end: v?.over ? v.reason : g.isCheckmate() ? 'mate' : 'draw' };
}
function speed(seed, { need = 3, limit = 48 } = {}) {
  const rand = mulberry32(seed * 7919); const army = SUMMON_ARMY_IDS[seed % SUMMON_ARMY_IDS.length];
  let g = new Chess(); g.clear(); for (const p of summonSetup(army)) g.put({ type: p.type, color: p.color }, p.sq);
  g = new Chess(g.fen().replace(/ [KQkq-]+ /, ' - '));
  const keys = []; const cap = { w: 0, b: 0 }; let first = null; let caps = 0; let pulls = 0; let plies = 0; let winner = null; let end = null;
  const goals = Array.from({ length: need }, () => ({ type: '*', count: 1 })); const fill = (n) => goals.map((_, i) => (i < n ? 1 : 0));
  while (plies < limit) {
    if (g.isGameOver()) { end = g.isCheckmate() ? 'mate' : 'draw'; winner = g.isCheckmate() ? (g.turn() === 'w' ? 'b' : 'w') : null; break; }
    const pick = chooseMove(g.fen(), { ...BASE, history: keys.slice(-10), seed: seed * 1000 + plies, contract: { goals, need, counts: { w: fill(cap.w), b: fill(cap.b) }, left: Math.max(0, limit - plies) } });
    const m = g.move(pick); plies++; keys.push(positionKey(m.after));
    if (m.captured) {
      caps++; first ??= plies; cap[m.color]++;
      if (cap[m.color] >= need) { winner = m.color; end = 'summon'; break; }
      // 공짜 레버 · 게이지 한 칸: 잡은 쪽이 곧바로 증원을 받는다(체크 중인 쪽은 못 당긴다 — 잡은 쪽은 방금 뒀으니 해당 없음)
      const drops = summonDrops(g.fen(), m.color, spinSummonReel(rand).types);
      if (drops.length) { pulls++; const b = new Chess(g.fen()); for (const d of drops) b.put({ type: d.type, color: m.color }, d.sq); g = new Chess(b.fen()); }
    }
  }
  if (!end) { end = 'limit'; winner = cap.w > cap.b ? 'w' : cap.b > cap.w ? 'b' : null; }
  return { plies, first, caps, pulls, winner, end };
}
const MODES = { classic, hybrid, speed, 'speed-need2': (s) => speed(s, { need: 2 }), 'speed-limit32': (s) => speed(s, { limit: 32 }) };
const out = {};
for (const [name, play] of Object.entries(MODES)) {
  const t0 = performance.now(); const rows = [];
  for (let i = 1; i <= N; i++) rows.push(play(i));
  const decided = rows.filter((r) => r.winner); const ends = {}; for (const r of rows) ends[r.end] = (ends[r.end] || 0) + 1;
  out[name] = { games: N, plies: { p10: q(rows.map((r) => r.plies), 0.1), median: q(rows.map((r) => r.plies), 0.5), p90: q(rows.map((r) => r.plies), 0.9) },
    myTurns: Math.ceil(q(rows.map((r) => r.plies), 0.5) / 2), firstCapture: q(rows.map((r) => r.first ?? 999), 0.5), captures: q(rows.map((r) => r.caps), 0.5),
    pulls: rows[0].pulls == null ? null : +(rows.reduce((s, r) => s + r.pulls, 0) / N).toFixed(2),
    draw: +(1 - decided.length / N).toFixed(2), white: decided.length ? +(decided.filter((r) => r.winner === 'w').length / decided.length).toFixed(2) : null, ends, seconds: +((performance.now() - t0) / 1000).toFixed(1) };
  console.log(name, JSON.stringify(out[name]));
}
writeFileSync(new URL('./pace.json', import.meta.url), `${JSON.stringify({ at: new Date().toISOString().slice(0, 10), ai: BASE, out }, null, 1)}\n`);
