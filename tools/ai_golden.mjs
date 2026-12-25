// AI 기록-재생 회귀 (계획서 docs/plans/2026-11-24-fast-anything-triagent-plan.md §4-1).
// `chooseMove` 의 실제 호출(국면 + 옵션)과 그때 고른 수를 적어 두고, 다시 불러 같은 수가 나오는지 본다.
//   node tools/ai_golden.mjs record   기록을 다시 만든다(AI 를 일부러 바꿨을 때만 — 무엇이 왜 달라졌는지 PR 에 적는다)
//   node tools/ai_golden.mjs replay   기록을 재생해 불일치를 찍는다
// 기록 파일은 손으로 고치지 않는다. 테스트: test/aiGolden.test.mjs(빠른 묶음) · test/slow/ai-golden-full.test.mjs(전체).
// 방법의 출처: EL4CTEO/fast-anything 의 「실제 호출을 기록해 재생」(코드는 가져오지 않았다).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { chooseMove, positionKey } from '../src/rules/ai.js';
import { CONTRACT_SETS } from '../src/rules/contractSets.js';
import { RUNG_ATTACK, RUNG_FULL, RUNG_NOVICE, contractAiState, contractVerdict } from '../src/rules/contractGame.js';
import { STEPS } from '../src/rules/strength.js';

export const QUICK_FILE = new URL('../test/fixtures/ai-golden.json', import.meta.url);
export const FULL_FILE = new URL('../test/fixtures/ai-golden-full.json', import.meta.url);
const MAX_CALLS = 500;      // 원문의 상한(「records up to 500 real calls」)을 그대로 둔다
const MAX_PLIES = 40;      // 열두 판 × 40 = 480 — 상한 안
const keyOf = (pick) => (pick ? pick.from + pick.to + (pick.promotion || '') : null);
const chessVersion = () => createRequire(import.meta.url)('chess.js/package.json').version;

// 판 목록: 자유 대국 일곱 단계(src/rules/strength.js — 실수율 · 못 보는 수까지 게임과 같은 옵션)와
// 계약전(사다리 세 칸 · 오늘의 계약처럼 normal 고정)을 섞는다. 무작위는 전부 `seed` 로 준다(게임의 오늘의 계약과 같은 길).
function gamePlans() {
  const sets = CONTRACT_SETS.filter((s) => !s.joker);
  const plans = [];
  STEPS.forEach((s, i) => plans.push({ id: `free-step${s.step}`, base: { level: s.search, slip: s.slip, blind: s.blind }, set: null, rung: null, seed: 101 + i }));
  [RUNG_NOVICE, RUNG_ATTACK, RUNG_FULL].forEach((rung, i) => plans.push({ id: `contract-rung${rung}`, base: { level: 'normal' }, set: sets[(i * 5 + 1) % sets.length], rung, seed: 211 + i }));
  [5, 7].forEach((step, i) => { const s = STEPS[step - 1]; plans.push({ id: `contract-step${step}`, base: { level: s.search, slip: s.slip, blind: s.blind }, set: sets[(i * 3 + 2) % sets.length], rung: RUNG_FULL, seed: 307 + i }); });
  return plans;
}

/** 판을 실제로 두며 호출을 모은다. 양쪽 모두 같은 옵션의 AI 다. */
export function recordCalls() {
  const calls = [];
  for (const plan of gamePlans()) {
    const g = new Chess();
    const keys = [];
    for (let ply = 0; ply < MAX_PLIES && !g.isGameOver(); ply++) {
      // 탐색은 지난 열 국면만 본다(src/rules/ai.js 의 `history.slice(-10)`) — 그만큼만 적어 파일을 작게 둔다
      const opts = { ...plan.base, history: keys.slice(-10), seed: plan.seed * 1000 + ply };
      if (plan.set) opts.contract = contractAiState(plan.set, g.history({ verbose: true }), undefined, plan.rung, g.turn(), null);
      const clean = JSON.parse(JSON.stringify(opts));   // 파일에 적힌 그대로 부른다(undefined · 함수가 빠진 모양)
      const fen = g.fen();
      const pick = chooseMove(fen, clean);
      // 실수(slip) · 못 보는 수(blind)가 답을 바꾼 호출에 표시를 단다 — 그 길이 실제로 쓰인 호출이라 빠른 묶음에 꼭 넣는다
      const tags = [];
      if (clean.blind > 0 && keyOf(chooseMove(fen, { ...clean, blind: 0 })) !== keyOf(pick)) tags.push('blind');
      if (clean.slip > 0 && keyOf(chooseMove(fen, { ...clean, slip: 0 })) !== keyOf(pick)) tags.push('slip');
      calls.push({ game: plan.id, ply, hard: plan.base.level === 'hard', tags, fen, opts: clean, out: keyOf(pick) });
      if (!pick) break;
      const m = g.move(pick);
      keys.push(positionKey(m.after));
      if (plan.set && contractVerdict(plan.set, g.history({ verbose: true }), {}).over) break;
    }
  }
  return calls;
}

/** 기록을 재생한다. 돌려주는 것: 불일치 목록과 걸린 시간. */
export function replay(calls) {
  const t0 = performance.now();
  const bad = [];
  for (const c of calls) {
    const got = keyOf(chooseMove(c.fen, JSON.parse(JSON.stringify(c.opts))));
    if (got !== c.out) bad.push({ game: c.game, ply: c.ply, fen: c.fen, want: c.out, got });
  }
  return { calls: calls.length, mismatch: bad.length, ms: Math.round(performance.now() - t0), bad };
}

export const load = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** 불일치를 사람이 읽는 한 줄로(테스트 실패 글). */
export function describe(result, file) {
  const head = result.bad.slice(0, 5).map((b) => `  ${b.game} ${b.ply}번째 수: 기록 ${b.want} → 지금 ${b.got}  (${b.fen})`).join('\n');
  return `AI 가 기록과 다른 수를 둔다: ${result.mismatch}/${result.calls}건 (${file})\n${head}\n`
    + 'AI 를 일부러 바꿨으면 `node tools/ai_golden.mjs record` 로 다시 기록하고, 몇 건이 왜 달라졌는지 PR 에 적는다. 아니면 고친 곳을 본다.';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const cmd = process.argv[2];
  if (cmd === 'record') {
    const all = recordCalls();
    if (all.length > MAX_CALLS) throw new Error(`호출이 ${all.length}개다 — 상한 ${MAX_CALLS} 을 넘지 않게 판 목록을 줄인다`);
    // 빠른 묶음: hard 를 빼고 세 수에 하나(판마다 처음 · 중간 · 끝이 고루 들어간다) + 실수 · 못 보는 수가 답을 바꾼 호출 전부
    const quick = all.filter((c) => !c.hard && (c.ply % 3 === 0 || c.tags.length));
    const head = { v: 1, made: new Date().toISOString().slice(0, 10), chess: chessVersion() };
    writeFileSync(FULL_FILE, `${JSON.stringify({ ...head, calls: all })}\n`);
    writeFileSync(QUICK_FILE, `${JSON.stringify({ ...head, calls: quick })}\n`);
    const games = {};
    for (const c of all) games[c.game] = (games[c.game] || 0) + 1;
    console.log(JSON.stringify({ full: all.length, quick: quick.length, blind: all.filter((c) => c.tags.includes('blind')).length, slip: all.filter((c) => c.tags.includes('slip')).length, games }));
  } else if (cmd === 'replay') {
    let failed = false;
    for (const [name, file] of [['quick', QUICK_FILE], ['full', FULL_FILE]]) {
      const r = replay(load(file).calls);
      console.log(name, JSON.stringify({ calls: r.calls, mismatch: r.mismatch, ms: r.ms }));
      if (r.mismatch) { failed = true; console.log(describe(r, name)); }
    }
    process.exit(failed ? 1 : 0);
  } else {
    console.log('쓰는 법: node tools/ai_golden.mjs record | replay');
    process.exit(2);
  }
}
