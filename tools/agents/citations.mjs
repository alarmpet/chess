// 인용 판정기: 모델의 답(라운드 보고서)에 적힌 `파일:줄` 이 저장소에 실제로 있는가. LLM 을 쓰지 않는다.
// 세 모델 라운드에서 통합자가 손으로 하던 대조의 첫 단계다 — 「없는 파일 · 없는 줄을 대면 그 항목을 버린다」(tri-agent-review).
// 이것이 통과해도 **주장이 참이라는 뜻은 아니다**: 그 줄이 있다는 것만 본다. 내용 대조는 여전히 통합자의 일이다.
//   node tools/agents/citations.mjs <보고서.md …> [--json] [--root D:/chess]
// 끝 값: 0 = 틀린 인용 없음, 1 = 없는 파일이나 범위 밖의 줄이 있다, 2 = 읽을 보고서가 없다.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
// 저장소 안의 경로로 보이는 것만: 알려진 꼭대기 폴더로 시작하거나 꼭대기의 알려진 파일. 줄 번호는 `:12` · `:12-20` · `:12~20` · `:12–20`.
const TOP = '(?:src|docs|tools|test|public|worker|audio|node_modules|\\.github|\\.claude|\\.reports)';
const TOP_FILES = '(?:CLAUDE\\.md|CREDITS\\.md|package\\.json|vite\\.config\\.ts|wrangler\\.jsonc|index\\.html|tsconfig\\.json)';
// 경로의 가운데에서 시작하지 않는다(앞이 글자 · 점 · 빗금이면 인용의 머리가 아니다) — `.reports/…/src/README.md` 를 `src/README.md` 로 잘못 읽지 않게.
// 판정은 라운드 직후에 한다: 파일이 나중에 줄거나 옮겨지면 그때 맞던 인용도 「범위 밖」이 된다.
const CITE = new RegExp(`(?<![\\w.\\\\/-])(?:[A-Za-z]:[\\\\/](?:chess)[\\\\/])?((?:${TOP}[\\\\/][^\\s:\`'"()\\[\\]<>|,]+?\\.[A-Za-z0-9]+)|${TOP_FILES}):(\\d+)(?:\\s*[-–~]\\s*(\\d+))?`, 'g');

const lineCounts = new Map();
function linesOf(file) {
  if (!lineCounts.has(file)) {
    let n = -1;
    try { if (existsSync(file) && statSync(file).isFile()) n = readFileSync(file, 'utf8').split('\n').length; } catch { n = -1; }
    lineCounts.set(file, n);
  }
  return lineCounts.get(file);
}

/** 글에서 인용을 뽑는다: [{ path, from, to, at(글의 줄 번호) }]. 같은 인용은 한 번만. */
export function extractCitations(text) {
  const out = [];
  const seen = new Set();
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(CITE)) {
      const path = m[1].replace(/\\/g, '/');
      const from = Number(m[2]);
      const to = m[3] ? Number(m[3]) : from;
      const key = `${path}:${from}-${to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ path, from, to, at: i + 1 });
    }
  });
  return out;
}

/** 인용 하나를 판정: 'ok' | 'missing'(파일이 없다) | 'range'(줄이 파일 밖이거나 앞뒤가 뒤집혔다). */
export function judge(c, root = ROOT) {
  const file = isAbsolute(c.path) ? c.path : join(root, c.path);
  const n = linesOf(resolve(file));
  if (n < 0) return 'missing';
  if (c.from < 1 || c.to < c.from || c.to > n) return 'range';
  return 'ok';
}

/** 보고서 글 하나의 결과: { total, ok, missing: [...], range: [...] } */
export function checkText(text, root = ROOT) {
  const res = { total: 0, ok: 0, missing: [], range: [] };
  for (const c of extractCitations(text)) {
    res.total += 1;
    const v = judge(c, root);
    if (v === 'ok') res.ok += 1;
    else res[v].push({ ...c, lines: v === 'range' ? linesOf(resolve(isAbsolute(c.path) ? c.path : join(root, c.path))) : undefined });
  }
  return res;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const ri = args.indexOf('--root');
  const root = ri >= 0 ? args[ri + 1] : ROOT;
  const files = args.filter((a, i) => !a.startsWith('--') && (ri < 0 || i !== ri + 1));
  if (!files.length) { console.error('쓰는 법: node tools/agents/citations.mjs <보고서.md …> [--json]'); process.exit(2); }
  const all = {};
  let bad = 0;
  for (const f of files) {
    if (!existsSync(f)) { console.error(`없는 보고서: ${f}`); process.exit(2); }
    const r = checkText(readFileSync(f, 'utf8'), root);
    all[f] = r;
    bad += r.missing.length + r.range.length;
    if (!json) {
      console.log(`${r.missing.length + r.range.length ? '❌' : '✅'} ${f} — 인용 ${r.total} · 맞음 ${r.ok} · 없는 파일 ${r.missing.length} · 범위 밖 ${r.range.length}`);
      for (const c of r.missing) console.log(`   없는 파일  ${c.path}:${c.from}  (보고서 ${c.at}줄)`);
      for (const c of r.range) console.log(`   범위 밖    ${c.path}:${c.from}${c.to !== c.from ? `-${c.to}` : ''}  (파일은 ${c.lines}줄, 보고서 ${c.at}줄)`);
    }
  }
  if (json) console.log(JSON.stringify(all, null, 1));
  process.exit(bad ? 1 : 0);
}
