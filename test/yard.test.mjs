// 마당 소품 · 문간 보기(src/village/yard.js): 직업마다 소품 하나, 문 연 · 입주한 건물만, 칸 안에 들어가고 업그레이드 부품과 겹치지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newVillage } from '../src/village/economy.js';
import { JOBS } from '../src/village/workers.js';
import { UPGRADE_PARTS } from '../src/village/upgrades.js';
import { YARD_PROPS, YARD_SPOT, doorViewAzimuth, yardPropsFor } from '../src/village/yard.js';

/** 부품이 바닥에서 차지하는 반폭 [x, z]. 상자는 y 회전을, 눕힌 원기둥(x 로 π/2)은 길이를 z 로 본다. */
function extent(p) {
  const [ax, ay] = p.rot || [0, 0, 0];
  if (p.shape === 'box') {
    const t = ay;
    const [w, , d] = p.size;
    return [Math.abs((w / 2) * Math.cos(t)) + Math.abs((d / 2) * Math.sin(t)), Math.abs((w / 2) * Math.sin(t)) + Math.abs((d / 2) * Math.cos(t))];
  }
  const r = p.shape === 'cyl' ? Math.max(p.size[0], p.size[1]) : p.size[0];
  if (p.shape === 'cyl' && Math.abs(ax - Math.PI / 2) < 1e-6) return [r, p.size[2] / 2];
  return [r, r];
}

test('여섯 직업마다 소품이 있고 서로 다르다', () => {
  const jobs = Object.values(JOBS).map((j) => j.id);
  assert.deepEqual(Object.keys(YARD_PROPS).sort(), [...jobs].sort());
  const names = new Set(Object.values(YARD_PROPS).map((p) => p.ko));
  assert.equal(names.size, jobs.length);
});

test('소품은 칸 안에 들어가고 주민 키(0.56)보다 낮다 · 업그레이드 부품 자리와 겹치지 않는다', () => {
  for (const [job, prop] of Object.entries(YARD_PROPS)) {
    for (const p of prop.parts) {
      const [ex, ez] = extent(p);
      assert.ok(Math.abs(YARD_SPOT.x + p.at[0]) + ex <= 0.5, `${job} x`);
      assert.ok(Math.abs(YARD_SPOT.z + p.at[2]) + ez <= 0.5, `${job} z`);
      assert.ok(p.at[1] + (p.size[1] || p.size[0]) / 2 < 0.56, `${job} 높이`);
    }
  }
  for (const u of UPGRADE_PARTS) {
    const d = Math.hypot(u.x - YARD_SPOT.x, u.z - YARD_SPOT.z);
    assert.ok(d >= 0.2, `${u.id} 와 ${d.toFixed(2)}`);   // 깃발(3단계)은 가는 기둥이라 0.2 면 닿지 않는다
  }
});

test('문 연 · 입주한 건물만 소품이 놓이고, 동물의 직업을 따른다', () => {
  const v = newVillage();
  v.built.push(
    { id: 1, kind: 'field', sq: 'b3', tenant: 'meerkat_0', level: 0, ready: true },
    { id: 2, kind: 'house', sq: 'd3', tenant: 'kangaroo_2', level: 1, ready: true },
    { id: 3, kind: 'bakery', sq: 'e5', tenant: 'lion_1', level: 0, ready: false },
    { id: 4, kind: 'market', sq: 'g6', tenant: null, level: 0, ready: true }
  );
  assert.deepEqual(yardPropsFor(v), [
    { sq: 'b3', job: 'farmer', ko: '당근 상자' },
    { sq: 'd3', job: 'courier', ko: '우체통' }
  ]);
});

test('문간 보기 방위: 문(+z)이 정면인 방위 중 지금에서 가장 가까운 것', () => {
  assert.equal(doorViewAzimuth(Math.PI / 4), 0);
  assert.equal(doorViewAzimuth(Math.PI / 4 + 2 * Math.PI), 2 * Math.PI);
  assert.equal(doorViewAzimuth(-Math.PI / 4 - 2 * Math.PI), -2 * Math.PI);
  assert.ok(Math.abs(doorViewAzimuth(Math.PI / 4 + 3 * Math.PI / 2) - 2 * Math.PI) < 1e-9);
});
