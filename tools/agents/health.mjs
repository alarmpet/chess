// 에이전트 CLI 점검: 있는가 · 판 번호 · (--smoke) 실제로 한 줄을 답하는가.
//   node tools/agents/health.mjs            판 번호만(몇 초)
//   node tools/agents/health.mjs --smoke    세 모델에게 한 줄을 시켜 본다(모델을 실제로 부른다 — 1~3분, 사용량이 든다)
// 결과는 .reports/agents-health.json 에도 적는다(운영 콘솔이 읽는다).
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runModel } from './run-round.mjs';

const OUT = fileURLToPath(new URL('../../.reports/agents-health.json', import.meta.url));
export const CLIS = ['agy', 'grok', 'codex', 'claude'];

export function versions() {
  const out = {};
  for (const c of CLIS) {
    const r = spawnSync('bash', ['-c', `command -v ${c} >/dev/null 2>&1 && ${c} --version 2>&1 | head -1`], { encoding: 'utf8', timeout: 30000 });
    const line = (r.stdout || '').trim().split('\n')[0];
    out[c] = line ? { ok: true, version: line.replace(/\s+/g, ' ').slice(0, 80) } : { ok: false, version: null };
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const res = { at: new Date().toISOString(), versions: versions(), smoke: null };
  for (const [c, v] of Object.entries(res.versions)) console.log(`${v.ok ? '✅' : '❌'} ${c.padEnd(6)} ${v.version || '없다'}`);
  if (process.argv.includes('--smoke')) {
    // 한 줄 과제: 저장소 파일 하나를 읽어야 답할 수 있다(파일 읽기가 되는지도 함께 본다)
    const brief = join(tmpdir(), `wc-smoke-${process.pid}.md`);
    writeFileSync(brief, 'D:/chess/package.json 을 읽고, 그 파일의 "name" 값과 scripts 의 개수를 한국어 한 문장으로 답하라. 파일을 고치지 마라. 답은 200자 이상이 되게, 읽은 scripts 이름을 모두 나열하라.\n');
    res.smoke = {};
    const rs = await Promise.all(['agy', 'grok', 'codex'].map((m) => runModel(m, brief, { timeoutMin: 4 })));
    for (const r of rs) {
      const readFile = /react-example|wild|dev|build|lint/.test(r.text || '');
      res.smoke[r.model] = { ok: r.ok && readFile, readFile, seconds: r.tries.at(-1)?.seconds, tries: r.tries.length, fallback: r.tries.some((t) => t.fallback), why: r.why || '' };
      console.log(`${res.smoke[r.model].ok ? '✅' : '❌'} ${r.model.padEnd(6)} 한 줄 답 ${res.smoke[r.model].seconds}초 · 시도 ${r.tries.length}${res.smoke[r.model].fallback ? '(모델 바꿈)' : ''}${r.ok ? '' : ` · ${r.why}`}`);
    }
  }
  mkdirSync(fileURLToPath(new URL('../../.reports/', import.meta.url)), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(res, null, 1)}\n`);
  const bad = Object.values(res.versions).some((v) => !v.ok) || (res.smoke && Object.values(res.smoke).some((s) => !s.ok));
  process.exit(bad ? 1 : 0);
}
