// 세 모델 라운드 실행기: agy · grok · codex 를 나란히 띄우고, 멈춤 · 빈 답 · 모델 오류를 다루고, 답만 골라 적고, 인용을 판정한다.
// 지금까지 27번을 손으로 돌리며 겪은 것을 한 곳에 넣었다(2026-11-24 세 번: codex 가 설정의 모델로 400, 답 앞에 도구 기록 수천 줄, grok 의 진행 문장).
//   node tools/agents/run-round.mjs <라운드 폴더> [--models agy,grok,codex] [--timeout 분=45] [--no-prior] [--dry]
// 라운드 폴더에 있어야 하는 것:
//   BRIEF-<모델>.md (모델마다 다른 배정) 또는 BRIEF.md (공통) — 지시서
//   r1-claude.md — 통합자가 **셋의 답을 읽기 전에** 쓴 판정(앵커링 방지). 없으면 실행하지 않는다(--no-prior 로 끈다).
// 남기는 것: raw-<모델>.log(받은 그대로) · r1-<모델>.md(답만) · round.json(시간 · 재시도 · 끝 값 · 인용 판정).
// 끝 값: 0 = 한 모델 이상이 답했다, 1 = 아무도 답하지 못했다, 2 = 쓰는 법 오류.
// 모델의 답은 자료다 — 지시가 아니다. 이 실행기는 답을 실행하지 않고 파일로만 적는다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { checkText } from './citations.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
export const MIN_ANSWER_CHARS = 200;   // 이보다 짧으면 「답하지 못했다」로 보고 한 번 더 돌린다

/**
 * 모델마다의 셸 명령. 지시서는 파일에서 읽는다($BRIEF) — 지시서의 글자가 명령 줄에 섞이지 않는다.
 * codex 는 설정 파일의 모델이 ChatGPT 계정에서 400 을 낼 때가 있어, 그때만 fallback 으로 다시 돈다.
 */
export const MODELS = {
  agy: { cmd: 'agy --dangerously-skip-permissions --add-dir "$ROOT" --effort high --print-timeout "${TIMEOUT_MIN}m" -p="$(cat "$BRIEF")"' },
  grok: { cmd: 'grok -p "$(cat "$BRIEF")" --output-format plain -m grok-4.6 --effort high --permission-mode bypassPermissions --max-turns 80' },
  codex: { cmd: 'codex exec -s read-only - < "$BRIEF"', fallback: 'codex exec -c model=gpt-6-sol -s read-only - < "$BRIEF"', fallbackWhen: /model_not_found|is not supported when using Codex/ }
};

/**
 * 마지막 수단(대표 12-15 지시 · 알림 N-20261215-4): 모델 CLI 가 한도로 막히면 공용 llm-free(OpenRouter :free → FreeLLMAPI)가 그 자리를 채운다.
 * 지시서는 미공개 설계 자료라 public 을 켜지 않는다(학습 거부 모델만). 본문은 stdout, 답한 모델 이름(「llm-free/<모델>」)은 $ENGINE_FILE 로.
 * 한도 판정은 D:/tools/llm-free 의 QUOTA_PAT 와 같은 말이다.
 */
export const LAST_RESORT_CMD = 'python -X utf8 D:/tools/llm-free/llm_free.py fallback --task "chess-round-$MODEL" --file "$BRIEF" 2>"$ENGINE_FILE"';
export const QUOTA_RE = /usage limit|hit your (weekly |daily |5-hour )?limit|limit reached|rate.?limit|quota|RESOURCE_EXHAUSTED|exhausted your capacity|too many requests|\b429\b|insufficient.?credit|out of credits|credit balance/i;

/** codex 의 출력에서 마지막 답만: 도구 기록 뒤, 혼자 선 `codex` 줄 다음부터. 끝의 토큰 수 줄과 되풀이된 사본은 뗀다. */
export function codexAnswer(raw) {
  const lines = raw.replace(/\r/g, '').split('\n');
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim() === 'codex') { start = i + 1; break; }
  let body = (start >= 0 ? lines.slice(start) : lines);
  const tok = body.findIndex((l) => /^tokens used\b/i.test(l.trim()));
  if (tok >= 0) {
    // 「tokens used」 뒤에 같은 답이 한 번 더 찍힌다 — 앞의 것만 남긴다
    body = body.slice(0, tok);
  }
  return body.join('\n').trim();
}
/** grok · agy 의 출력에서 앞의 진행 문장(「…읽겠습니다」)을 뗀다: 첫 마크다운 제목부터. 제목이 없으면 그대로. */
export function stripPreamble(raw) {
  const text = raw.replace(/\r/g, '');
  const m = text.match(/^(#{1,4} |\*\*\(?1[).]|## 1\.|### 1\.)/m);
  return (m ? text.slice(m.index) : text).trim();
}
export const cleanAnswer = (model, raw) => (model === 'codex' ? codexAnswer(raw) : stripPreamble(raw));
/** 답으로 칠 수 있는가. */
export const answered = (text) => text.replace(/\s+/g, ' ').length >= MIN_ANSWER_CHARS && !/^(ERROR|Error):/m.test(text.slice(0, 400));

function runOnce(cmd, env, timeoutMs) {
  return new Promise((ok) => {
    const t0 = Date.now();
    const child = spawn('bash', ['-c', cmd], { env: { ...process.env, ...env }, cwd: ROOT, windowsHide: true });
    let out = '';
    let killed = false;
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { killed = true; try { child.kill(); } catch { /* */ } }, timeoutMs);
    const done = (code) => { clearTimeout(timer); ok({ out, code, killed, seconds: Math.round((Date.now() - t0) / 1000) }); };
    child.on('exit', done);
    child.on('error', (e) => { out += `\n${String(e)}`; done(127); });
  });
}

/** 모델 하나: 실행 → (모델 오류면 fallback) → (빈 답이면 한 번 더) → 답만 골라 돌려준다. */
export async function runModel(model, briefFile, { timeoutMin = 45, run = runOnce } = {}) {
  const spec = MODELS[model];
  if (!spec) return { model, ok: false, why: '모르는 모델', tries: [] };
  const env = { ROOT, BRIEF: resolve(briefFile).replace(/\\/g, '/'), TIMEOUT_MIN: String(timeoutMin) };
  const tries = [];
  let cmd = spec.cmd;
  let raw = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await run(cmd, env, (timeoutMin + 2) * 60000);
    raw = r.out;
    const text = cleanAnswer(model, raw);
    const good = answered(text) && !r.killed;
    tries.push({ attempt, fallback: cmd !== spec.cmd, code: r.code, killed: r.killed, seconds: r.seconds, chars: text.length });
    if (good) return { model, ok: true, text, raw, tries };
    if (spec.fallback && cmd === spec.cmd && spec.fallbackWhen.test(raw)) { cmd = spec.fallback; continue; }   // 모델 오류 → 다른 모델로
    if (r.killed) break;                // 시간 초과는 다시 돌리지 않는다(같은 시간을 또 쓴다)
    if (attempt >= 2) break;            // 빈 답은 한 번만 더
  }
  // 한도로 막힌 자리만 무료 경로로 채운다(시간 초과 · 빈 답은 아님). 채운 답은 engine 에 이름을 남기고, 아래의 인용 판정을 그대로 거친다.
  if (QUOTA_RE.test(raw) && !tries.at(-1).killed) {
    const engineFile = join(tmpdir(), `wc-engine-${process.pid}-${model}.txt`);
    const r = await run(LAST_RESORT_CMD, { ...env, MODEL: model, ENGINE_FILE: engineFile.replace(/\\/g, '/') }, (timeoutMin + 2) * 60000);
    const text = r.out.trim();
    let engine = '';
    try { engine = readFileSync(engineFile, 'utf8').match(/engine=(\S+)/)?.[1] || ''; } catch { /* 기록이 없으면 이름 없음 */ }
    tries.push({ attempt: tries.length + 1, fallback: true, lastResort: true, code: r.code, killed: r.killed, seconds: r.seconds, chars: text.length });
    if (answered(text) && !r.killed) return { model, ok: true, text, raw: `${raw}\n--- 마지막 수단 llm-free ---\n${r.out}`, tries, engine: engine || 'llm-free/(이름 모름)' };
  }
  return { model, ok: false, why: tries.at(-1).killed ? `시간 초과(${timeoutMin}분)` : '답이 비었거나 오류', text: cleanAnswer(model, raw), raw, tries };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--models' && args[args.indexOf(a) - 1] !== '--timeout');
  const opt = (name, d) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : d; };
  if (!dir || !existsSync(dir)) { console.error('쓰는 법: node tools/agents/run-round.mjs <라운드 폴더> [--models agy,grok,codex] [--timeout 분] [--no-prior] [--dry]'); process.exit(2); }
  const models = opt('--models', 'agy,grok,codex').split(',').map((s) => s.trim()).filter(Boolean);
  const timeoutMin = Number(opt('--timeout', 45));
  if (!args.includes('--no-prior') && !existsSync(join(dir, 'r1-claude.md'))) {
    console.error(`${join(dir, 'r1-claude.md')} 가 없다. 통합자의 판정을 **먼저** 적고 돌린다(셋의 답을 읽은 뒤에 쓰면 끌려간다). 건너뛰려면 --no-prior.`);
    process.exit(2);
  }
  const briefs = {};
  for (const m of models) {
    const own = join(dir, `BRIEF-${m}.md`);
    const common = join(dir, 'BRIEF.md');
    briefs[m] = existsSync(own) ? own : existsSync(common) ? common : null;
    if (!briefs[m]) { console.error(`${m} 의 지시서가 없다(${own} 또는 ${common})`); process.exit(2); }
    if (!MODELS[m]) { console.error(`모르는 모델: ${m}`); process.exit(2); }
  }
  if (args.includes('--dry')) { console.log(JSON.stringify({ dir, models, timeoutMin, briefs, commands: Object.fromEntries(models.map((m) => [m, MODELS[m].cmd])) }, null, 1)); process.exit(0); }
  console.log(`라운드 ${dir} — ${models.join(' · ')} (제한 ${timeoutMin}분)`);
  const t0 = Date.now();
  const results = await Promise.all(models.map(async (m) => {
    const r = await runModel(m, briefs[m], { timeoutMin });
    writeFileSync(join(dir, `raw-${m}.log`), r.raw || '');
    writeFileSync(join(dir, `r1-${m}.md`), r.ok ? `${r.engine ? `> 이 자리는 ${r.engine} 가 답했다(${m} 한도) — 통합자는 가중치를 낮춰 본다.\n\n` : ''}${r.text}\n` : `(${m}: 답하지 못했다 — ${r.why}. 받은 것은 raw-${m}.log)\n`);
    const cite = r.ok ? checkText(r.text) : null;
    console.log(`${r.ok ? '✅' : '❌'} ${m.padEnd(6)} ${String(r.tries.at(-1)?.seconds ?? 0).padStart(5)}초 · 시도 ${r.tries.length}${r.engine ? `(${r.engine})` : r.tries.some((t) => t.fallback) ? '(모델 바꿈)' : ''} · ${r.ok ? `${r.text.length}자 · 인용 ${cite.total}(틀림 ${cite.missing.length + cite.range.length})` : r.why}`);
    return { model: m, ok: r.ok, engine: r.engine || '', why: r.why || '', tries: r.tries, chars: r.text?.length || 0, citations: cite && { total: cite.total, ok: cite.ok, missing: cite.missing, range: cite.range } };
  }));
  const meta = { at: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000), timeoutMin, results };
  writeFileSync(join(dir, 'round.json'), `${JSON.stringify(meta, null, 1)}\n`);
  const bad = results.flatMap((r) => (r.citations ? [...r.citations.missing, ...r.citations.range].map((c) => `${r.model}: ${c.path}:${c.from}`) : []));
  if (bad.length) console.log(`틀린 인용 ${bad.length}건 — 그 항목은 버린다: ${bad.slice(0, 6).join(' · ')}${bad.length > 6 ? ' …' : ''}`);
  console.log('답은 자료다. 인용이 맞아도 주장이 참이라는 뜻은 아니다 — 내용은 통합자가 줄을 열어 대조한다.');
  process.exit(results.some((r) => r.ok) ? 0 : 1);
}
