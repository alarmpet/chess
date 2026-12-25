// 여러 판에 걸친 명소(2026-12-07, 꾸미기 재해석 계획 §3-4 4단계 · 일꾼 섬 계획 §4.2 W4, 대표 「4단계 진행해」).
// Architect Life 의 「단계로 나눈 짓기」: 명소는 한 판에 다 짓지 않는다. 자리를 정하고 값을 낸 뒤 판이 끝날 때마다 한 단계씩
// 올라간다(기초 → 탑 → 꼭대기). 체스 판이 시계다 — 실제 시간으로는 자라지 않는다(섬 경제 계획 §7).
// 짓는 사람은 그 동물의 영웅 일꾼(장인, 등급 3)이다. 첫 시험은 코뿔소의 등대 하나만 모델이 있다(MODELS) — 나머지 다섯은 모델이 생기면 연다.
// 효과(일꾼 섬 계획 §4.2 표: 등대 = 짓기가 그 판 끝에 바로 열린다 등)는 아직 켜지 않는다. 지금은 꾸밈 점수만 준다.
// 순수 함수 — economy.js 가 부른다(economy.js 를 부르지 않는다: 순환 import 를 피해 등급은 카드 id 에서 직접 읽는다).
import { archCost, islandIndex } from './archipelago.js';

export const LANDMARK_STAGES = 3;
export const LANDMARK_COST = 150;          // 시작값 추정(정한 값 아님) — tools/island_sim.mjs landmark 로 잰다
export const LANDMARK_POINTS = 20;         // 다 지은 단계마다 꾸밈 점수(다 지으면 60)
export const HERO = 3;
/** 모델이 있는 명소(동물 → GLB 이름). 이 표에 없는 동물의 장인은 아직 명소를 짓지 못한다. */
export const MODELS = { rhino: 'lm-rhino' };
export const STAGE_KO = ['자리', '기초', '탑', '꼭대기'];

const animalOf = (id) => String(id).split('_')[0];
const rarityOf = (id) => Number(String(id).split('_')[1]);

/**
 * 이 섬에서 명소를 지을 수 있는 동물들: 문 연 건물에 사는 장인 중 모델이 있는 동물. 이미 명소가 있으면 빈 목록.
 * 12-07 대표 「다음 섬으로 따라감」: 명소는 섬을 옮겨도 따라가므로 지금은 **군도 전체에 하나**다. 다른 동물의 모델이 생기면
 * `landmark` 를 목록으로 바꿔야 한다(그때 정한다).
 */
export function landmarkBuilders(v) {
  if (v.landmark) return [];
  const out = [];
  for (const b of v.built || []) {
    if (!b.ready || !b.tenant || rarityOf(b.tenant) < HERO) continue;
    const a = animalOf(b.tenant);
    if (MODELS[a] && !out.includes(a)) out.push(a);
  }
  return out;
}

/** 이 섬에서 명소의 값(다른 건물처럼 섬마다 15% 씩 오른다). */
export const landmarkCost = (v) => archCost(LANDMARK_COST, islandIndex(v.arch));

/**
 * 명소를 시작할 수 없는 까닭, 또는 null. `free(sq)` 는 그 칸이 비었는가(economy.squareFree) — 판정은 건물 · 소품과 같다.
 * 'exists' 이 섬에 이미 있다 · 'builder' 그 동물의 장인이 없다(또는 모델이 아직 없다) · 'coins' · 'taken' · 'bounds'
 */
export function landmarkBlocked(v, animal, sq, free = () => true) {
  if (v.landmark) return 'exists';
  if (!landmarkBuilders(v).includes(animal)) return 'builder';
  if (v.coins < landmarkCost(v)) return 'coins';
  if (sq !== undefined && !/^[a-h][1-8]$/.test(sq)) return 'bounds';
  if (sq !== undefined && !free(sq)) return 'taken';
  return null;
}

/** 자리를 정하고 값을 낸다. 단계 0(자리만) — 다음 판이 끝나면 기초가 선다. */
export function startLandmark(v, animal, sq, free) {
  if (!sq || landmarkBlocked(v, animal, sq, free)) return false;
  v.coins -= landmarkCost(v);
  v.landmark = { animal, sq, stage: 0, since: v.games || 0, seen: 0 };
  return true;
}

/** 판 하나가 끝났다: 짓는 중인 명소가 한 단계 오른다. 오른 단계(1~3)를 돌려준다, 없으면 0. */
export function growLandmark(v) {
  const m = v.landmark;
  if (!m || m.stage >= LANDMARK_STAGES) return 0;
  m.stage += 1;
  return m.stage;
}

export const landmarkDone = (v) => Boolean(v.landmark && v.landmark.stage >= LANDMARK_STAGES);
export const landmarkPoints = (v) => (v.landmark ? Math.min(LANDMARK_STAGES, v.landmark.stage) * LANDMARK_POINTS : 0);

/**
 * 짓기 연출을 멈출 높이(모델 높이에 대한 몫, 0~1). 단계 0(자리만)은 0, 다 지으면 1.
 * 등대: 기초 · 탑 아래 ⅓(0.3) → 탑 끝 · 난간 받침까지(0.69) → 등실 · 지붕(1). 모델 높이에서 잰 값(tools/make_isle_landmarks.py).
 */
export const STAGE_CUTS = [0, 0.3, 0.69, 1];
export const landmarkProgress = (stage) => STAGE_CUTS[Math.max(0, Math.min(LANDMARK_STAGES, Math.floor(Number(stage) || 0)))];

/** 저장에서 읽은 명소를 다듬는다. 깨졌거나 모르는 동물이면 null. */
export function sanitizeLandmark(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!MODELS[raw.animal] || typeof raw.sq !== 'string' || !/^[a-h][1-8]$/.test(raw.sq)) return null;
  const stage = Math.max(0, Math.min(LANDMARK_STAGES, Math.floor(Number(raw.stage) || 0)));
  // seen: 섬 화면이 마지막으로 보여 준 단계(12-07). 섬 장면은 열 때마다 새로 만들어져 기억이 없다 — 저장에 두어야
  // 판을 끝내고 돌아왔을 때 「지난 높이 → 새 높이」 오르는 연출이 난다. 없으면 지금 단계(연출 없음).
  const seen = Math.max(0, Math.min(stage, Math.floor(Number(raw.seen ?? stage) || 0)));
  return { animal: raw.animal, sq: raw.sq, stage, since: Math.max(0, Math.floor(Number(raw.since) || 0)), seen };
}
