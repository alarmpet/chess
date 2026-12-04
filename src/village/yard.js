// 마당 소품 · 문간 보기(2026-12-04, 재해석 계획 3단계 — Fairytale Furnishing 의 「가구가 주인을 말한다」 + Architect Life 의
// 「다 지은 집 둘러보기」를 1인칭 없이). 입주한 동물의 직업(workers.js JOBS)마다 작은 소품 하나가 건물 칸의 앞 왼쪽에 놓인다.
// 새 규칙 · 새 점수 · 새 저장은 없다 — 이미 있는 입주(b.tenant)를 보이게만 한다.
// 소품은 상자 · 원기둥 · 원뿔 · 공 몇 개(정점 색)라 섬 화면이 한 메시로 합친다(+1콜). 순수 데이터 · 함수 — three 없음.
import { tenantAnimal } from './economy.js';
import { JOBS } from './workers.js';

/**
 * 소품 자리: 칸 중심 기준, 문은 +z. 업그레이드 부품(upgrades.js)이 앞 왼쪽(화분) · 뒤 오른쪽(덧채) · 앞 오른쪽 모서리(깃발, 3단계)를 쓴다.
 * 문 오른쪽 앞에 둔다. 첫 자리(왼쪽 옆 -0.34, 0.16)는 둥근 빵집 벽 안에 묻혀 문간 보기에서도 보이지 않았다(12-04 캡처).
 */
export const YARD_SPOT = { x: 0.2, z: 0.36 };

// 부품: shape box [w,h,d] · cyl [rTop,rBot,h] · cone [r,h] · ball [r]. at = 소품 바닥 중심 기준 [x,y,z], rot = [x,y,z] 라디안.
const WOOD = 0xb07a45;
const DARK_WOOD = 0x8a5a32;
/** 직업 id → 소품 이름 · 부품들. 크기는 칸 1 기준(건물 높이 약 1, 주민 키 약 0.56). */
export const YARD_PROPS = {
  farmer: {
    ko: '당근 상자',
    parts: [
      { shape: 'box', size: [0.22, 0.1, 0.15], at: [0, 0.05, 0], color: WOOD },
      { shape: 'cone', size: [0.035, 0.11], at: [-0.06, 0.13, 0], rot: [Math.PI, 0, 0], color: 0xff8a2a },
      { shape: 'cone', size: [0.035, 0.11], at: [0.01, 0.13, 0.02], rot: [Math.PI, 0, 0], color: 0xff8a2a },
      { shape: 'cone', size: [0.035, 0.11], at: [0.07, 0.13, -0.02], rot: [Math.PI, 0, 0], color: 0xff8a2a },
      { shape: 'cone', size: [0.03, 0.07], at: [-0.06, 0.21, 0], color: 0x5fae3c },
      { shape: 'cone', size: [0.03, 0.07], at: [0.01, 0.21, 0.02], color: 0x5fae3c },
      { shape: 'cone', size: [0.03, 0.07], at: [0.07, 0.21, -0.02], color: 0x5fae3c }
    ]
  },
  courier: {
    ko: '우체통',
    parts: [
      { shape: 'cyl', size: [0.022, 0.022, 0.24], at: [0, 0.12, 0], color: DARK_WOOD },
      { shape: 'box', size: [0.13, 0.11, 0.17], at: [0, 0.29, 0], color: 0xd9483b },
      { shape: 'cyl', size: [0.065, 0.065, 0.17], at: [0, 0.345, 0], rot: [Math.PI / 2, 0, 0], color: 0xd9483b },
      { shape: 'box', size: [0.012, 0.09, 0.035], at: [0.072, 0.37, -0.03], color: 0xffd24a }
    ]
  },
  gardener: {
    ko: '꽃 화분',
    parts: [
      { shape: 'cyl', size: [0.075, 0.055, 0.11], at: [0, 0.055, 0], color: 0xc8683e },
      { shape: 'ball', size: [0.06], at: [0, 0.13, 0], color: 0x5fae3c },
      { shape: 'ball', size: [0.042], at: [-0.04, 0.19, 0.02], color: 0xff8fc0 },
      { shape: 'ball', size: [0.042], at: [0.045, 0.18, -0.01], color: 0xfff4f8 },
      { shape: 'ball', size: [0.042], at: [0.005, 0.22, -0.03], color: 0xffd24a }
    ]
  },
  builder: {
    ko: '널빤지 더미',
    parts: [
      { shape: 'box', size: [0.26, 0.035, 0.07], at: [0, 0.018, -0.04], color: 0xd9b27a },
      { shape: 'box', size: [0.26, 0.035, 0.07], at: [0, 0.018, 0.04], color: 0xd9b27a },
      { shape: 'box', size: [0.26, 0.035, 0.07], at: [0, 0.053, 0], rot: [0, 0.35, 0], color: 0xe6c48e },
      { shape: 'box', size: [0.08, 0.05, 0.05], at: [0.06, 0.095, 0.01], color: 0xa8553a },
      { shape: 'box', size: [0.08, 0.05, 0.05], at: [-0.05, 0.095, -0.01], color: 0xa8553a }
    ]
  },
  foreman: {
    ko: '알림판',
    parts: [
      { shape: 'cyl', size: [0.018, 0.018, 0.3], at: [-0.09, 0.15, 0], color: DARK_WOOD },
      { shape: 'cyl', size: [0.018, 0.018, 0.3], at: [0.09, 0.15, 0], color: DARK_WOOD },
      { shape: 'box', size: [0.24, 0.16, 0.025], at: [0, 0.24, 0], color: 0x9a6a3c },
      { shape: 'box', size: [0.08, 0.1, 0.006], at: [-0.045, 0.245, 0.016], color: 0xfff6e0 },
      { shape: 'box', size: [0.07, 0.07, 0.006], at: [0.055, 0.25, 0.016], color: 0xffe08a }
    ]
  },
  mayor: {
    ko: '종 걸이',
    parts: [
      { shape: 'cyl', size: [0.018, 0.018, 0.34], at: [-0.1, 0.17, 0], color: DARK_WOOD },
      { shape: 'cyl', size: [0.018, 0.018, 0.34], at: [0.1, 0.17, 0], color: DARK_WOOD },
      { shape: 'box', size: [0.25, 0.03, 0.04], at: [0, 0.33, 0], color: DARK_WOOD },
      { shape: 'cone', size: [0.07, 0.1], at: [0, 0.27, 0], color: 0xffc93c },
      { shape: 'ball', size: [0.022], at: [0, 0.215, 0], color: 0xe0a020 }
    ]
  }
};

/** 섬의 마당 소품들: 문 연(ready) 건물 중 입주자가 있는 것마다 하나. `{ sq, job, ko }` */
export function yardPropsFor(v) {
  return (v.built || [])
    .filter((b) => b.ready && b.tenant)
    .map((b) => {
      const job = (JOBS[tenantAnimal(b.tenant)] || JOBS.meerkat).id;
      return { sq: b.sq, job, ko: YARD_PROPS[job].ko };
    });
}

const TAU = Math.PI * 2;
/**
 * 문간 보기의 카메라 목표: 그 칸의 문(+z) 앞을 보고, 문이 정면에 오는 방위(0 + 2πk) 중 지금 방위에서 가장 가까운 것.
 * zoom 은 섬 화면의 가장 가까운 값(ZOOM_MIN)을 쓴다. 칸 좌표 → 섬 좌표는 화면 쪽 squareXZ 가 한다.
 */
export function doorViewAzimuth(azimuth) {
  return Math.round(azimuth / TAU) * TAU;
}
/** 문 앞을 볼 때 칸 중심에서 문 쪽으로 옮기는 거리(칸 1 기준). 건물 · 소품 · 문 앞 길이 한 구도에 들게. */
export const DOOR_LOOK_AHEAD = 0.7;
