// Polyfork 모델(CC BY 4.0, 12-07): 게임이 쓰는 모델마다 파일이 있고, credits.json 에 credit 줄(CC BY 4.0 · 주소)이 있어
// 「만든 사람들」 화면 · CREDITS.md 에 표기된다. 표기가 빠지면 그 모델의 이용 허락이 멈춘다 — 그래서 시험으로 막는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { FURNITURE } from '../src/village/rooms.js';

const DIR = 'public/packs/legend/isle/pf';
const credits = JSON.parse(readFileSync(`${DIR}/credits.json`, 'utf8'));
const byAs = new Map(credits.map((c) => [c.as, c]));
const PROPS = ['bench', 'fountain', 'flowerbed', 'signpost', 'lantern', 'birdhouse', 'arch', 'statue'];   // islandScene.ts PF_PROPS

test('credits.json 의 모든 줄: 파일이 있고 CC BY 4.0 credit · Polyfork 주소가 있다', () => {
  assert.ok(credits.length > 0);
  for (const c of credits) {
    assert.ok(existsSync(`${DIR}/${c.as}.glb`), c.as);
    assert.match(c.credit, /by Polyfork \(https:\/\/polyfork\.dev\/asset\/[a-z0-9-]+\), CC BY 4\.0$/, c.as);
    assert.ok(c.changes && c.use, `${c.as}: 고친 것 · 쓰는 곳`);
  }
});

test('게임이 쓰는 Polyfork 모델은 모두 표기되어 있다(가구 · 섬 소품 여덟)', () => {
  const used = [...Object.values(FURNITURE).filter((f) => f.model.startsWith('pf/')).map((f) => f.model.slice(3)), ...PROPS.map((k) => `prop-${k}`)];
  for (const name of used) assert.ok(byAs.has(name), `${name} 표기 없음`);
});

test('CREDITS.md 의 Polyfork 절이 credits.json 과 같은 수의 줄을 가진다', () => {
  const md = readFileSync('CREDITS.md', 'utf8');
  const block = md.slice(md.indexOf('<!-- polyfork:start -->'), md.indexOf('<!-- polyfork:end -->'));
  const rows = block.split('\n').filter((l) => l.startsWith('| `isle/pf/'));
  assert.equal(rows.length, credits.length);
});
