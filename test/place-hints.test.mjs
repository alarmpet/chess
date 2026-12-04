// 자리 읽기(src/village/placeHints.js): 금색 칸 = 실제 정산에서 이웃 도움이 붙는 칸. 무작위 섬 200개에서 어긋남 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, influenceBonus, newVillage, squareFree } from '../src/village/economy.js';
import { HELPED_KINDS, helpSquares, propSpots } from '../src/village/placeHints.js';

const FILES = 'abcdefgh';
const ALL = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`));
const ANIMALS = ['meerkat', 'kangaroo', 'panda', 'rhino', 'tiger', 'lion'];
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function randomIsland(seed) {
  const r = rng(seed);
  const v = newVillage();
  const kinds = Object.keys(BUILDINGS);
  const used = new Set();
  const n = 2 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    let sq;
    do sq = ALL[Math.floor(r() * 64)]; while (used.has(sq));
    used.add(sq);
    const tenant = r() < 0.75 ? `${ANIMALS[Math.floor(r() * 6)]}_${Math.floor(r() * 4)}` : null;
    v.built.push({ id: i + 1, kind: kinds[i % kinds.length], sq, tenant, level: 0, ready: r() < 0.85 });
  }
  for (let i = 0; i < 20; i++) { const sq = ALL[Math.floor(r() * 64)]; v.map.steps[sq] = (v.map.steps[sq] || 0) + 1 + Math.floor(r() * 3); }
  return v;
}

test('HELPED_KINDS 는 있는 건물 종류다', () => {
  for (const k of HELPED_KINDS) assert.ok(BUILDINGS[k], k);
});

test('금색 칸 = 그 칸에 지어 문을 열면 이웃 도움이 붙는 칸 (무작위 섬 200개 · 다섯 종 · 64칸, 어긋남 0)', () => {
  let checked = 0;
  let green = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const v = randomIsland(seed);
    for (const kind of HELPED_KINDS) {
      const shown = new Map(helpSquares(v, kind).map((h) => [h.sq, h.bonus]));
      for (const sq of ALL) {
        if (!squareFree(v, sq)) { assert.equal(shown.has(sq), false); continue; }
        const b = { id: 999, kind, sq, tenant: null, level: 0, ready: true };
        const after = { ...v, built: [...v.built, b] };
        const real = influenceBonus(after, b);
        assert.equal(shown.get(sq) || 0, real, `섬 ${seed} ${kind} ${sq}`);
        checked += 1;
        if (real > 0) green += 1;
      }
    }
  }
  assert.ok(checked > 40000 && green > 0, `칸 ${checked} · 초록 ${green}`);
});

test('도움이 생산에 안 쓰이는 건물(집 · 물레방아 · 발전소 · 무대)은 금색 칸이 없다', () => {
  const v = randomIsland(7);
  for (const k of Object.keys(BUILDINGS).filter((k) => !HELPED_KINDS.includes(k))) assert.deepEqual(helpSquares(v, k), [], k);
});

test('소품 자리: 길 옆 · 입주한 집 문 앞, 빈 칸만', () => {
  const v = newVillage();
  v.map.steps.d4 = 3;      // 길(단계 2)
  v.map.steps.a8 = 1;      // 닳은 풀(단계 1) — 길이 아니다
  v.built.push({ id: 1, kind: 'house', sq: 'f6', tenant: 'panda_0', level: 0, ready: true });
  v.built.push({ id: 2, kind: 'bakery', sq: 'b6', tenant: null, level: 0, ready: true });
  const spots = new Set(propSpots(v));
  for (const sq of ['c4', 'e4', 'd3', 'd5', 'f5']) assert.ok(spots.has(sq), sq);
  for (const sq of ['a7', 'b8', 'b5', 'd4', 'f6']) assert.equal(spots.has(sq), false, sq);
  v.decor.push({ kind: 'bench', sq: 'c4' });
  assert.equal(propSpots(v).includes('c4'), false, '찬 칸은 아니다');
});
