// GLSL 의 pow(x, y) 는 x < 0 이면 정의되지 않는다(대개 NaN). 반정밀(HDR) 화면 보정에서는 NaN 한 점이
// 빛 번짐을 타고 둘레를 검게 만든다(threejs-debug-profiler 디버그 표 1행). 2026-11-30 TS-1.
// src 의 셰이더 글에서 pow( 의 첫 인자가 음수가 될 수 없음을 글자로 확인한다:
//   max( · abs( · clamp( · saturate( 로 시작하거나, `1.0 - saturate(`/`1.0 - clamp(` 꼴이거나, 아래 허용 목록(까닭과 함께).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SAFE_PREFIX = /^(max|abs|clamp|saturate)\(|^1\.0 - (saturate|clamp)\(/;
/** 파일 끝 이름 | 첫 인자 → 까닭 */
const ALLOW = {
  'openSea.js|c / 3.0': 'c 는 1.0 에서 시작해 1/max(길이, 1e-4) 만 더한다 — 늘 1 이상',
  'openSea.js|sun': 'sun = max(dot(dir, uSun), 0.0)',
  'undersea.ts|1.0 - abs(a - b)': 'a · b 는 uNoise(값 잡음, uHash 의 fract 를 섞음) — [0,1) 이라 |a-b| < 1',
  'wizardChessEngine.js|h': 'h = clamp(…, 0.0, 1.0)',
  'wizardChessEngine.js|facing': 'facing = clamp(abs(dot(N, V)), 0.0, 1.0)'
};

function files(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(js|ts|tsx)$/.test(n) ? [p] : [];
  });
}

/** pow( 바로 뒤에서 최상위 쉼표까지 */
function firstArg(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '(') depth++;
    else if (c === ')') { if (depth === 0) return null; depth--; }
    else if (c === ',' && depth === 0) return s.slice(i, j).trim();
  }
  return null;
}

test('셰이더의 pow 첫 인자는 음수가 될 수 없다', () => {
  const bad = [];
  let seen = 0;
  for (const f of files('src')) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/(?<![.\w])pow\(/g)) {
      const arg = firstArg(s, m.index + 4);
      if (arg == null) continue;
      seen++;
      const name = f.replace(/\\/g, '/').split('/').pop();
      if (SAFE_PREFIX.test(arg) || ALLOW[`${name}|${arg}`]) continue;
      const line = s.slice(0, m.index).split('\n').length;
      bad.push(`${f}:${line} pow(${arg}, …)`);
    }
  }
  assert.ok(seen >= 12, `셰이더 pow 를 ${seen} 개만 찾았다 — 찾는 식이 망가졌을 수 있다`);
  assert.deepEqual(bad, [], '밑을 max(·, 0.0) 등으로 감싸거나, 늘 양수인 까닭을 ALLOW 에 적는다');
});
