// 짓기 연출(2026-12-03, MengTo animate-3d-construction): 합쳐진 한 덩어리 모델은 삼각형을 「아래에서 위로」 정렬해 두고
// drawRange 를 늘려 보여 준다 — 돌 기초 → 벽 · 기둥 → 지붕 → 굴뚝 순서가 높이에서 저절로 나온다.
// 진행은 하나의 정규화 시계(0~1)의 순수 함수라, 어느 시각으로 건너뛰어도 끝까지 재생한 것과 같은 모습이다. 1 이면 평소 모델과 같다.
// three 없음 — 위치 배열과 인덱스만 받는다.

/**
 * 삼각형을 무게중심 높이(y) 오름차순으로 다시 놓은 인덱스. 같은 높이는 원래 순서(안정 정렬).
 * `index` 가 없으면(인덱스 없는 기하) 0,1,2,… 로 본다.
 */
export function revealOrder(positions, index = null) {
  const triCount = Math.floor((index ? index.length : positions.length / 3) / 3);
  const at = (i) => (index ? index[i] : i);
  const tris = new Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2);
    tris[t] = { t, y: (positions[a * 3 + 1] + positions[b * 3 + 1] + positions[c * 3 + 1]) / 3 };
  }
  tris.sort((p, q) => p.y - q.y || p.t - q.t);
  const big = (index ? Math.max(...index) : triCount * 3) > 65535;
  const out = big ? new Uint32Array(triCount * 3) : new Uint16Array(triCount * 3);
  tris.forEach(({ t }, k) => {
    out[k * 3] = at(t * 3);
    out[k * 3 + 1] = at(t * 3 + 1);
    out[k * 3 + 2] = at(t * 3 + 2);
  });
  return out;
}

/** 진행 0~1 → 보일 인덱스 수(삼각형 단위). 처음은 빠르게 기초가 앉고 끝은 지붕이 천천히 덮인다(ease-out). */
export function revealCount(total, p) {
  if (!(p > 0)) return 0;
  if (p >= 1) return total;
  const e = 1 - (1 - p) * (1 - p);
  return Math.min(total, Math.round((e * total) / 3) * 3);
}

export const BUILD_SECONDS = 1.6;

// 흙먼지 한 번(2026-12-04, MengTo animate-3d-construction 「기초가 앉을 때 먼지 한 번」): 짓기 첫 DUST_END 동안
// 기초 둘레에서 작은 흙덩이 n 개가 고리로 퍼지며 떠오르고 줄어 사라진다. 진행 p 의 순수 함수 — 멈춰 찍어도 같다.
export const DUST_END = 0.45;
export const DUST_COUNT = 10;

/** p 에서 i 번째 먼지(칸 중심 기준 x · y · z, 크기 s). 보이지 않으면 null. */
export function dustPuff(p, i, n = DUST_COUNT) {
  if (!(p > 0) || p >= DUST_END) return null;
  const k = p / DUST_END;
  const a = (i / n) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.35;
  const r = 0.3 + 0.32 * (1 - (1 - k) * (1 - k)) + (i % 3) * 0.04;
  // 12-04 첫 그림에서 칸 폭의 8%(화면 6px)라 길 돌과 구별되지 않았다 — 구름 덩이로 키운다
  const s = (0.13 + 0.13 * k) * (1 - k * k * k);
  return { x: Math.cos(a) * r, y: 0.06 + 0.22 * k * (1 + (i % 2) * 0.4), z: Math.sin(a) * r, s };
}

/**
 * 높이로 멈추기(2026-12-07 명소 4단계): `revealOrder` 로 다시 놓은 인덱스에서, 무게중심 높이가 모델 높이의 `frac` 이하인
 * 삼각형 수(인덱스 단위). 삼각형 수로 멈추면 돌 기초처럼 잘게 나뉜 아래쪽이 몫을 다 먹어 ⅓ 에서 탑이 거의 다 보였다(12-07 첫 그림).
 */
export function heightCount(positions, order, frac) {
  if (!(frac > 0)) return 0;
  const tri = order.length / 3;
  const ys = new Float32Array(tri);
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < tri; t++) {
    const y = (positions[order[t * 3] * 3 + 1] + positions[order[t * 3 + 1] * 3 + 1] + positions[order[t * 3 + 2] * 3 + 1]) / 3;
    ys[t] = y;
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  if (frac >= 1) return order.length;
  const cut = lo + (hi - lo) * frac;
  let n = 0;
  while (n < tri && ys[n] <= cut) n++;
  return n * 3;
}
