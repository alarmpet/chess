// 자리 읽기(2026-12-04, 재해석 계획 1단계 — Urban Jungle 의 「좋은 자리 찾기」 + Architect Life 의 「제약을 읽고 짓기」).
// 놓기 전에 「여기 두면 무엇이 좋은가」를 보여 준다. 새 규칙 · 새 점수는 없다 — 이미 있는 규칙을 보이게만 한다.
//   · 건물: 이웃 일꾼(입주자)의 체스 모양이 닿아 생산이 느는 칸 = 지금 정산(economy.js harvest 의 influenceBonus)과 같은 계산.
//   · 소품: 길 옆 · 입주한 집 문 앞 — 점수는 주지 않는다(가점은 대표 결정 전, 계획 §6-2). 보기 좋은 자리의 안내일 뿐.
// 섬 화면(VillageView)만 부른다 — 첫 화면 번들에 넣지 않는다(399/400KB). 순수 함수.
import { influenceBonus, squareFree } from './economy.js';
import { villageTiles } from './roster.js';

const FILES = 'abcdefgh';
const ALL = [...FILES].flatMap((f) => [1, 2, 3, 4, 5, 6, 7, 8].map((r) => `${f}${r}`));

/** 이웃 도움(influenceBonus)이 생산에 더해지는 건물 — economy.js harvest 의 output(b) 를 쓰는 다섯. */
export const HELPED_KINDS = ['field', 'bakery', 'shelter', 'spring', 'market'];

/** 이 건물을 지으면 이웃 일꾼이 돕는 빈 칸들과 그 도움(1~). 도움이 안 쓰이는 건물이면 빈 목록. */
export function helpSquares(v, kind) {
  if (!HELPED_KINDS.includes(kind)) return [];
  const out = [];
  for (const sq of ALL) {
    if (!squareFree(v, sq)) continue;
    const bonus = influenceBonus(v, { kind, sq });
    if (bonus > 0) out.push({ sq, bonus });
  }
  return out;
}

const PATH_LEVEL = 2;   // villageTiles: 0 풀 · 1 닳음 · 2 길 · 3 꽃길 — 길로 보이는 것부터

/** 소품이 어울리는 빈 칸: 길(발자국 단계 2 이상) 옆, 또는 입주한 건물의 문 앞(문은 +z = 한 줄 아래 칸). */
export function propSpots(v) {
  const tiles = villageTiles(v.map || { steps: {} });
  const path = new Set(Object.entries(tiles).filter(([, lv]) => lv >= PATH_LEVEL).map(([sq]) => sq));
  const doors = new Set((v.built || []).filter((b) => b.ready && b.tenant && Number(b.sq[1]) > 1).map((b) => `${b.sq[0]}${Number(b.sq[1]) - 1}`));
  const out = [];
  for (const sq of ALL) {
    if (!squareFree(v, sq)) continue;
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq[1]);
    const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([df, dr]) => path.has(`${FILES[f + df] ?? ''}${r + dr}`));
    if (beside || doors.has(sq)) out.push(sq);
  }
  return out;
}
