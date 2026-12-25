// 에이전트 배선의 결정론 부품: 인용 판정기 · 라운드 실행기의 답 고르기와 재시도 · GPU 락. 모델을 부르지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkText, extractCitations } from '../tools/agents/citations.mjs';
import { LAST_RESORT_CMD, MODELS, answered, cleanAnswer, codexAnswer, runModel, stripPreamble } from '../tools/agents/run-round.mjs';
import { acquire, lockState, release } from '../tools/gpu_lock.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'wc-agents-'));

test('인용 뽑기: 줄 하나 · 범위 · 절대 경로 · 마크다운 링크, 같은 인용은 한 번', () => {
  const text = [
    '`src/rules/ai.js:205-207` 에서 수를 만든다. (src/rules/ai.js:205-207) 같은 인용.',
    '[ci.yml:32](D:/chess/.github/workflows/ci.yml:32) · D:\\chess\\tools\\bundle_gate.mjs:16 · CLAUDE.md:13',
    '줄 번호가 없는 src/App.tsx 와, 주소 http://localhost:3000 은 인용이 아니다. 12:30 도 아니다.',
    'docs/research/2026-11-21-summon-sim/README.md:40~41',
    '경로 가운데의 src 는 머리가 아니다: D:/chess/.reports/round/src/README.md:23 · node_modules/chess.js/src/chess.ts:1636'
  ].join('\n');
  const c = extractCitations(text);
  assert.deepEqual(c.map((x) => `${x.path}:${x.from}-${x.to}`), [
    'src/rules/ai.js:205-207', '.github/workflows/ci.yml:32-32', 'tools/bundle_gate.mjs:16-16', 'CLAUDE.md:13-13', 'docs/research/2026-11-21-summon-sim/README.md:40-41',
    '.reports/round/src/README.md:23-23', 'node_modules/chess.js/src/chess.ts:1636-1636'
  ]);
});

test('인용 판정(사보타주): 없는 파일 · 범위 밖의 줄 · 뒤집힌 범위를 잡고, 맞는 것은 통과', () => {
  const root = tmp();
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'src', 'a.js'), 'one\ntwo\nthree\n');   // 네 줄(끝의 빈 줄 포함)
  const r = checkText('맞음 src/a.js:2 · src/a.js:1-3\n없는 파일 src/ghost.js:5\n범위 밖 src/a.js:99\n뒤집힘 src/a.js:3-1', root);
  assert.equal(r.total, 5);
  assert.equal(r.ok, 2);
  assert.deepEqual(r.missing.map((c) => c.path), ['src/ghost.js']);
  assert.deepEqual(r.range.map((c) => `${c.from}-${c.to}`), ['99-99', '3-1']);
  rmSync(root, { recursive: true, force: true });
});

test('인용 판정: 이 저장소의 실제 파일에 대고', () => {
  const r = checkText('package.json:1 · tools/agents/citations.mjs:1-5 · src/no/such/file.ts:1');
  assert.equal(r.ok, 2);
  assert.equal(r.missing.length, 1);
});

test('codex 의 답 고르기: 도구 기록 뒤 마지막 `codex` 줄 다음, 「tokens used」 앞까지(되풀이된 사본은 버린다)', () => {
  const raw = ['OpenAI Codex v0.172', 'user', '지시서…', 'codex', '중간에 한 말', 'exec', 'rg -n foo', 'codex', '## 1. 답', '본문 첫 줄', 'tokens used', '12,345', '## 1. 답', '본문 첫 줄'].join('\n');
  assert.equal(codexAnswer(raw), '## 1. 답\n본문 첫 줄');
  assert.equal(codexAnswer('표식이 없는 출력\n그대로'), '표식이 없는 출력\n그대로');
});

test('grok · agy 의 진행 문장 떼기: 첫 제목부터', () => {
  assert.equal(stripPreamble('파일을 읽겠습니다.\n\n더 읽습니다.\n### 1. 도입 후보\n내용'), '### 1. 도입 후보\n내용');
  assert.equal(stripPreamble('제목 없는 답'), '제목 없는 답');
  assert.equal(cleanAnswer('grok', '읽는 중\n## 결론\n가'), '## 결론\n가');
});

test('답으로 치는 기준: 200자 이상이고 오류로 시작하지 않는다', () => {
  assert.equal(answered('짧다'), false);
  assert.equal(answered('가'.repeat(300)), true);
  assert.equal(answered(`ERROR: {"status":400}\n${'가'.repeat(300)}`), false);
});

test('실행기: 설정의 모델이 400 을 내면 codex 는 다른 모델로 다시 돈다', async () => {
  const calls = [];
  const run = async (cmd) => {
    calls.push(cmd);
    return cmd.includes('model=gpt-6-sol') ? { out: `codex\n## 답\n${'나'.repeat(300)}\ntokens used\n1`, code: 0, killed: false, seconds: 3 }
      : { out: "ERROR: The 'gpt-6.2-sol' model is not supported when using Codex with a ChatGPT account. model_not_found", code: 1, killed: false, seconds: 1 };
  };
  const r = await runModel('codex', 'BRIEF.md', { run });
  assert.equal(r.ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1], MODELS.codex.fallback);
  assert.equal(r.tries[1].fallback, true);
  assert.ok(r.text.startsWith('## 답'));
});

test('실행기: 빈 답은 한 번만 더, 시간 초과는 다시 돌리지 않는다', async () => {
  let n = 0;
  const empty = await runModel('grok', 'BRIEF.md', { run: async () => { n++; return { out: '', code: 0, killed: false, seconds: 1 }; } });
  assert.equal(empty.ok, false);
  assert.equal(n, 2);
  n = 0;
  const slow = await runModel('agy', 'BRIEF.md', { timeoutMin: 1, run: async () => { n++; return { out: '쓰다 만 답', code: null, killed: true, seconds: 180 }; } });
  assert.equal(slow.ok, false);
  assert.equal(n, 1);
  assert.match(slow.why, /시간 초과/);
  n = 0;
  const second = await runModel('grok', 'BRIEF.md', { run: async () => { n++; return { out: n === 1 ? '' : `## 답\n${'다'.repeat(300)}`, code: 0, killed: false, seconds: 1 }; } });
  assert.equal(second.ok, true);
  assert.equal(second.tries.length, 2);
});

test('지시서의 글자는 명령 줄에 들어가지 않는다(파일에서 읽는다)', () => {
  for (const m of Object.values(MODELS)) {
    assert.ok(m.cmd.includes('$BRIEF'), '지시서는 $BRIEF 파일로');
    assert.ok(!/\$\{?PROMPT/.test(m.cmd));
  }
});

test('GPU 락: 잡으면 남이 못 잡고, 놓으면 잡는다. 남의 락은 못 놓는다', () => {
  const file = join(tmp(), 'gpu.lock');
  const live = () => true;
  assert.equal(acquire('trellis', { file, pid: 111, isAlive: live }).ok, true);
  const second = acquire('drawcall-gate', { file, pid: 222, isAlive: live });
  assert.equal(second.ok, false);
  assert.match(second.why, /trellis/);
  assert.equal(release('drawcall-gate', { file, isAlive: live }).ok, false);
  assert.equal(acquire('trellis', { file, pid: 111, isAlive: live }).ok, true, '같은 이름은 다시 잡는다(시간 연장)');
  assert.equal(release('trellis', { file, isAlive: live }).ok, true);
  assert.equal(existsSync(file), false);
  assert.equal(acquire('drawcall-gate', { file, pid: 222, isAlive: live }).ok, true);
});

test('GPU 락: 잡은 프로세스가 죽었거나 시간이 지나면 낡은 락으로 보고 넘겨받는다', () => {
  const file = join(tmp(), 'gpu.lock');
  acquire('blender', { file, pid: 333, isAlive: () => true, now: 1000, ttlMin: 10 });
  assert.equal(lockState(file, 2000, () => true).held, true);
  assert.equal(lockState(file, 2000, () => false).stale, true, '프로세스가 없다');
  assert.equal(lockState(file, 1000 + 11 * 60000, () => true).stale, true, 'ttl 이 지났다');
  const took = acquire('trellis', { file, pid: 444, isAlive: () => false, now: 2000 });
  assert.equal(took.ok, true);
  assert.match(took.took, /낡은 락/);
});

test('GPU 락: 손으로 잡은 락(pid 없음)은 프로세스가 없어도 ttl 까지 남는다', () => {
  const file = join(tmp(), 'gpu.lock');
  acquire('hand', { file, pid: null, now: 1000, ttlMin: 5, isAlive: () => false });
  assert.equal(lockState(file, 2000, () => false).held, true);
  assert.equal(acquire('other', { file, pid: 9, now: 2000, isAlive: () => false }).ok, false);
  assert.equal(lockState(file, 1000 + 6 * 60000, () => false).stale, true);
});

test('GPU 락: 빈 VRAM 이 모자라면 잡지 않는다', () => {
  const file = join(tmp(), 'gpu.lock');
  const no = acquire('trellis', { file, need: 6000, vram: { used: 4162, total: 8188, free: 4026 }, isAlive: () => true });
  assert.equal(no.ok, false);
  assert.match(no.why, /VRAM/);
  assert.equal(acquire('trellis', { file, need: 3000, vram: { used: 4162, total: 8188, free: 4026 }, isAlive: () => true }).ok, true);
});

test('실행기: 모델이 한도로 막히면 마지막 수단(llm-free)이 채우고 engine 이 남는다', async () => {
  const calls = [];
  const run = async (cmd, env) => {
    calls.push(cmd);
    if (cmd === LAST_RESORT_CMD) return { out: `## 답\n${'무'.repeat(300)}`, code: 0, killed: false, seconds: 2 };
    return { out: 'You have hit your usage limit. 429', code: 1, killed: false, seconds: 1 };
  };
  const r = await runModel('grok', 'BRIEF.md', { run });
  assert.equal(r.ok, true);
  assert.equal(calls.at(-1), LAST_RESORT_CMD);
  assert.equal(r.engine, 'llm-free/(이름 모름)');   // 모의 실행이라 engine 파일이 없다
  assert.equal(r.tries.at(-1).lastResort, true);
  // 한도가 아닌 빈 답 · 시간 초과에는 쓰지 않는다
  let n = 0;
  const e = await runModel('grok', 'BRIEF.md', { run: async (c) => { n++; return { out: '', code: 0, killed: false, seconds: 1 }; } });
  assert.equal(e.ok, false);
  assert.equal(e.engine, undefined);
});
