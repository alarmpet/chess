// 잠그고 다시 돌리기: 세트 · 잠근 칸마다 무엇이 얼마나 나오는지 그대로 센다(추첨은 가중치대로 — 시뮬이 아니라 계산).
//   node docs/research/2026-11-19-stage2/respin-table.mjs > docs/research/2026-11-19-stage2/RESPIN.md
import { CONTRACT_SETS, isJackpot, respinPool } from '../../../src/rules/contractSets.js';
const NAMES = { p: '미어캣', n: '캥거루', b: '판다', r: '코뿔소', q: '호랑이' };
const word = (g) => `${NAMES[g.type]} ×${g.count}`;
const pct = (x) => `${Math.round(x * 100)}%`;
console.log('| 나온 세트 | 잠근 칸 | 나올 수 있는 세트 | 잭팟 확률 |\n| :-- | :-- | :-- | --: |');
let cells = 0; let dead = 0;
for (const set of CONTRACT_SETS.filter((s) => !isJackpot(s))) {
  for (const lock of [null, 0, 1, 2]) {
    const pool = respinPool(set, lock);
    const total = pool.reduce((s, x) => s + x.weight, 0);
    if (lock != null) { cells += 1; if (!pool.length) dead += 1; }
    const list = pool.map((s) => `${s.id} ${pct(s.weight / total)}`).join(' · ') || '— (잠글 수 없다)';
    const jack = total ? pct(pool.filter(isJackpot).reduce((s, x) => s + x.weight, 0) / total) : '—';
    console.log(`| ${set.id} | ${lock == null ? '없음(셋 다)' : word(set.goals[lock])} | ${list} | ${jack} |`);
  }
}
console.log(`\n잠글 수 있는 칸 ${cells - dead} / ${cells}.`);
