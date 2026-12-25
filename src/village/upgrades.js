// 건물 업그레이드가 섬에서 보이는 모습(2026-12-03, MengTo site-3d-game-structures 「업그레이드마다 카메라에서 알아볼 변화 하나 ·
// 문 자리는 그대로」). 예전에는 단계마다 건물이 5% 커지기만 했다. 이제 단계마다 부품 하나가 칸 둘레에 붙고 건물 크기 · 문 자리는 그대로다.
// 부품 모델은 tools/make_isle_buildings.py 의 up-* (public/packs/legend/isle/up-*.glb). 좌표는 칸 중심 기준, 건물의 문은 +z.
// 순수 데이터 · 함수 — three 없음.

// s 는 배율. 첫 그림(12-03)에서 화분 · 깃발이 기본 카메라에서 거의 안 보여 키웠고, 깃발은 건물 뒤에 숨어 카메라 쪽 앞 모서리로 옮겼다.
export const UPGRADE_PARTS = [
  { id: 'planter', level: 1, ko: '화분과 등', x: -0.25, z: 0.42, yaw: 0, s: 1.6 },
  { id: 'shed', level: 2, ko: '옆 덧채', x: 0.36, z: -0.22, yaw: Math.PI / 2, s: 1.15 },
  { id: 'banner', level: 3, ko: '금 깃발', x: 0.42, z: 0.4, yaw: Math.PI / 2, s: 1.5 }
];

/** 이 단계의 건물에 붙는 부품들(낮은 단계 것도 남는다). */
export function upgradePartsFor(level = 0) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return UPGRADE_PARTS.filter((p) => p.level <= lv);
}
