// 일꾼 섬(docs/plans/2026-12-03-worker-island-plan.md §2 · W1-1): 잡은 말 카드 = 섬의 일꾼. 순수 함수 — DOM · three · 저장 없음.
// 새 진행 축을 만들지 않는다: 일꾼 = 건물에 입주한 카드(economy.js moveIn), 등급 = 카드 희귀도 4단, 승급 = 카드 합치기(3장 → 한 단계).
// 동물의 직업은 체스 이동 모양(economy.js influenceSquares)에서 온다. 일하는 시계는 판 끝이다 — 실시간으로 쌓이는 것은 없다.
import { BUILDINGS, influenceSquares, tenantAnimal, tenantRarity } from './economy.js';

/** 동물 → 직업. `move` 는 영향 칸 모양의 말(사람에게 보여 줄 설명). */
export const JOBS = {
  meerkat: { id: 'farmer', ko: '농부', icon: '🧑‍🌾', move: '바로 앞 한 칸', does: '밭 · 과수원을 일군다' },
  kangaroo: { id: 'courier', ko: '배달부', icon: '📦', move: 'L자로 뛴다', does: '건물 사이로 짐을 나른다' },
  panda: { id: 'gardener', ko: '정원사', icon: '🌸', move: '대각선 줄', does: '나무 · 꽃 · 대나무를 심는다' },
  rhino: { id: 'builder', ko: '건축가', icon: '🔨', move: '가로 · 세로 줄', does: '집을 짓고 길 · 돌담 · 다리를 놓는다' },
  tiger: { id: 'foreman', ko: '반장', icon: '📜', move: '여덟 방향 두 칸', does: '둘레 일꾼을 돕는다' },
  lion: { id: 'mayor', ko: '촌장', icon: '👑', move: '둘레 한 칸', does: '섬 전체 행사 · 다음 섬 열기' }
};

/**
 * 등급(카드 희귀도 0~3)마다 새로 열리는 일. `live` 는 지금 코드가 실제로 하는가 — 아직 아닌 것은 화면에 「다음 단계」로만 쓴다.
 * 특기 1 · 2 는 W3, 명소는 W4(새 모델 — 대표 승인 대기)에서 켠다.
 */
export const GRADES = [
  { rarity: 0, ko: '일손', unlock: '맡은 건물이 돌아간다', live: true },
  { rarity: 1, ko: '숙련공', unlock: '특기 1 — 판이 끝날 때 영향 칸에 직업의 흔적을 남긴다', live: false },
  { rarity: 2, ko: '반장', unlock: '특기 2 — 건물 증축 · 영향 칸 일꾼 돕기', live: false },
  { rarity: 3, ko: '장인', unlock: '그 동물의 명소를 지을 수 있다', live: false }
];

/** 동물별 명소(W4). 지금은 이름과 효과 설명만 — 짓는 규칙은 없다. */
export const LANDMARKS = {
  meerkat: { ko: '해바라기 풍차', gives: '모든 밭 +1' },
  kangaroo: { ko: '조개 우체국', gives: '짐이 모든 건물에 닿는다' },
  panda: { ko: '대나무 정원', gives: '섬 전체 꽃 · 나무 밀도 한 단계' },
  rhino: { ko: '등대', gives: '짓기 · 증축이 그 판 끝에 바로 열린다' },
  tiger: { ko: '축제 광장', gives: '의뢰 축제가 더 자주' },
  lion: { ko: '왕관 성', gives: '섬 단계 「왕국」 · 다음 섬 열기' }
};

/** 건물 종류 → 그 판에 한 일(수확 결과에서 읽는다). 나머지 건물은 「돕는다」. */
const OUTPUT_OF = { field: 'grain', bakery: 'bread', market: 'coins', shelter: 'hearts', spring: 'hearts' };
const OUTPUT_KO = { grain: '곡물', bread: '빵', coins: '도토리', hearts: '하트' };

/** 섬의 일꾼 목록: 입주자가 있는 건물마다 한 명. 일하는 중(ready)인지, 직업 · 등급 · 다음 등급에 열리는 일. */
export function workersOf(v) {
  return (v.built || [])
    .filter((b) => b.tenant)
    .map((b) => {
      const animal = tenantAnimal(b.tenant);
      const rarity = Math.max(0, Math.min(3, tenantRarity(b.tenant) || 0));
      const job = JOBS[animal] || JOBS.meerkat;
      return {
        buildingId: b.id,
        kind: b.kind,
        sq: b.sq,
        animal,
        rarity,
        job: job.id,
        jobKo: job.ko,
        grade: GRADES[rarity].ko,
        working: Boolean(b.ready),
        reach: influenceSquares(animal, b.sq),
        next: rarity < 3 ? { grade: GRADES[rarity + 1].ko, unlock: GRADES[rarity + 1].unlock } : null
      };
    });
}

/**
 * 판 하나에서 일꾼이 한 일(카드 「방금 한 일」용). `harvest` 는 settleGame · settleContractWork 의 수확 결과.
 * 같은 종류 건물이 여럿이면 그 종류의 몫을 첫 일꾼에게 몰지 않고 나눠 적는다(한 종류는 지금 한 채뿐이라 실제로는 하나다).
 */
export function deedsOf(v, harvest) {
  if (!harvest) return [];
  const out = [];
  const byKind = {};
  for (const w of workersOf(v)) if (w.working) (byKind[w.kind] ||= []).push(w);
  for (const [kind, ws] of Object.entries(byKind)) {
    const key = OUTPUT_OF[kind];
    const amount = key ? Number(harvest[key]) || 0 : 0;
    ws.forEach((w, i) => {
      const share = key ? Math.floor(amount / ws.length) + (i < amount % ws.length ? 1 : 0) : 0;
      const what = key && share > 0 ? `${OUTPUT_KO[key]} +${share}` : `${BUILDINGS[kind]?.ko || kind}을(를) 돌봤다`;
      out.push({ buildingId: w.buildingId, animal: w.animal, rarity: w.rarity, job: w.job, kind, what, amount: share });
    });
  }
  return out;
}

/** 섬 단계(계산값, 저장하지 않는다). 조건은 시작값 — 시뮬(docs/research/2026-12-03-workers/)로 다시 맞춘다. */
export const STAGES = [
  { id: 'hut', ko: '오두막 섬', built: 0, uncommon: 0, rare: 0, hero: 0 },
  { id: 'village', ko: '마을', built: 4, uncommon: 1, rare: 0, hero: 0 },
  { id: 'town', ko: '읍', built: 6, uncommon: 0, rare: 2, hero: 0 },
  { id: 'kingdom', ko: '왕국', built: 8, uncommon: 0, rare: 0, hero: 1 }
];

/**
 * 지금 섬의 단계와 다음 단계까지 모자란 것. 등급 조건은 「그 등급 이상」 일꾼 수(희귀 둘 = 희귀 이상 둘).
 * 건물은 열린(ready) 것만 센다. 왕국의 명소 조건은 명소가 생기는 W4 에서 더한다.
 */
export function islandStage(v) {
  const ready = (v.built || []).filter((b) => b.ready).length;
  const ws = workersOf(v).filter((w) => w.working);
  const atLeast = (r) => ws.filter((w) => w.rarity >= r).length;
  const meets = (s) => ready >= s.built && atLeast(1) >= s.uncommon && atLeast(2) >= s.rare && atLeast(3) >= s.hero;
  let i = 0;
  for (let k = 1; k < STAGES.length; k++) if (meets(STAGES[k])) i = k; else break;
  const next = STAGES[i + 1] || null;
  const need = next
    ? {
        built: Math.max(0, next.built - ready),
        uncommon: Math.max(0, next.uncommon - atLeast(1)),
        rare: Math.max(0, next.rare - atLeast(2)),
        hero: Math.max(0, next.hero - atLeast(3))
      }
    : null;
  return { index: i, id: STAGES[i].id, ko: STAGES[i].ko, next: next ? { id: next.id, ko: next.ko, need } : null };
}
