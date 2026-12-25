// 시뮬 묶음을 프로세스 여럿으로 나눠 돌리고 결과를 한 파일에 모은다.
//   node run.mjs 0a  — 군단 쌍 21개 × 배치 둘 × 보석 2 · 3, 레버 없음
//   node run.mjs 0b  — 거울 쌍 여섯 × 레버 방식들
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { ARMIES } from './sim.mjs';

const which = process.argv[2] || '0a';
const names = Object.keys(ARMIES);
const pairs = [];
for (let i = 0; i < names.length; i++) for (let j = i; j < names.length; j++) pairs.push(`${names[i]}/${names[j]}`);
const jobs = [];
if (which === '0a') {
  for (const layout of ['near', 'far']) for (const need of [2, 3]) for (const pair of pairs) jobs.push({ pair, n: 50, need, layout, seed: 9500 });
}
if (which === '0b') {
  const mirrors = names.map((n) => `${n}/${n}`);
  const variants = [
    { tag: 'none', leverW: 'none', leverB: 'none', gauge: 1 },
    { tag: 'free-g1', leverW: 'free', leverB: 'free', gauge: 1 },
    { tag: 'free-g2', leverW: 'free', leverB: 'free', gauge: 2 },
    { tag: 'cost-g1', leverW: 'cost', leverB: 'cost', gauge: 1 },
    { tag: 'cost-g2', leverW: 'cost', leverB: 'cost', gauge: 2 },
    // 한쪽만 레버를 안다 — 레버가 얼마나 센지(색을 바꿔 두 번)
    { tag: 'costW-g1', leverW: 'cost', leverB: 'none', gauge: 1 },
    { tag: 'costB-g1', leverW: 'none', leverB: 'cost', gauge: 1 },
    { tag: 'freeW-g1', leverW: 'free', leverB: 'none', gauge: 1 },
    { tag: 'freeB-g1', leverW: 'none', leverB: 'free', gauge: 1 }
  ];
  for (const need of [2, 3]) for (const v of variants) for (const pair of mirrors) jobs.push({ pair, n: 40, need, layout: 'near', seed: 9700, ...v });
}
const rows = [];
let next = 0;
const WORKERS = 20;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    const args = Object.entries(job).filter(([k]) => k !== 'tag').map(([k, v]) => `${k}=${v}`);
    const out = await new Promise((ok) => {
      let s = '';
      const p = spawn(process.execPath, ['sim.mjs', ...args], { cwd: import.meta.dirname });
      p.stdout.on('data', (d) => { s += d; });
      p.stderr.on('data', (d) => process.stderr.write(d));
      p.on('close', () => ok(s));
    });
    try { rows.push({ tag: job.tag || null, ...JSON.parse(out.trim().split('\n').pop()) }); } catch { console.error('실패', job, out.slice(0, 300)); }
    process.stdout.write(`\r${rows.length}/${jobs.length}`);
  }
}));
writeFileSync(`result-${which}.json`, JSON.stringify(rows, null, 1));
console.log(`\nresult-${which}.json`);
