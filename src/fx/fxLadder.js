// 도파민 사다리(필살기 연출 계획서 docs/plans/2026-11-22-skill-fx-plan.md §3, SK-1a).
// 한 수가 끝났을 때 「몇 번째 계단으로 터지는가」를 고른다. 순수 함수 — 화면 · 소리는 부르는 쪽(엔진 · finisherFx)이 맡는다.
//   0 보통 잡기   지금의 잡기 연출 그대로
//   1 보석 착지   잡기가 왕관 목표 하나를 채움(소환전은 셋째 전의 잡기)
//   2 연속 공세   같은 편이 잡기만으로 두 번째 이상 이어감(체크는 세지 않는다 — momentumSteps 와 다르다)
//   3 매치 포인트 이 수로 한쪽이 보석 하나만 남김(open → matchPoint · finalPoint)
//   4 결정타      이 수로 판이 끝남(왕관 완성 · 체크메이트 · 소환전 셋째 잡기)
// 같은 수에 둘 이상이면 높은 계단 하나만 낸다(섬광을 두 번 내지 않는다).
import { contractProgress, contractStage } from '../rules/contractSets.js';

export const LADDER = ['capture', 'gem', 'streak', 'matchPoint', 'finisher'];

/** color 가 자기 수만 거슬러 세어, 잡기만으로 이어간 수. 마지막 자기 수가 잡기가 아니면 0. */
export function captureStreak(history = [], color) {
  let n = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i];
    if (m.color !== color) continue;
    if (m.captured) n += 1;
    else break;
  }
  return n;
}

/**
 * 계단 고르기. 잡기도 아니고 판도 안 끝났으면 null(조용한 수 · 체크는 지금 연출 그대로).
 * @param {{ captured: boolean, gemsBefore?: number, gemsAfter?: number, stageBefore?: string, stageAfter?: string, over?: boolean, streak?: number }} e
 */
export function ladderStep(e) {
  if (e.over) return 4;
  const pointNow = e.stageAfter === 'matchPoint' || e.stageAfter === 'finalPoint';
  const pointBefore = e.stageBefore === 'matchPoint' || e.stageBefore === 'finalPoint';
  if (pointNow && (!pointBefore || e.stageAfter !== e.stageBefore)) return 3;
  if (!e.captured) return null;
  if ((e.gemsAfter || 0) > (e.gemsBefore || 0)) return 1;
  if ((e.streak || 0) >= 2) return 2;
  return 0;
}

/**
 * 계약전의 마지막 수(history 의 끝)를 계단으로. history 는 chess.js 자세한 기록, need 는 { w, b }.
 * 체크메이트는 `san` 의 '#' 로 본다.
 */
export function contractMoveCue(set, history = [], need = null) {
  const last = history[history.length - 1];
  if (!last) return { step: null, gems: 0 };
  const before = contractProgress(set, history.slice(0, -1), need);
  const after = contractProgress(set, history, need);
  const mover = last.color;
  const step = ladderStep({
    captured: Boolean(last.captured),
    gemsBefore: before[mover].done,
    gemsAfter: after[mover].done,
    stageBefore: contractStage(before),
    stageAfter: contractStage(after),
    over: Boolean(after.winner) && !before.winner || /#$/.test(last.san || ''),
    streak: captureStreak(history, mover)
  });
  return { step, gems: Math.max(0, after[mover].done - before[mover].done) };
}

export function contractLadder(set, history = [], need = null) {
  return contractMoveCue(set, history, need).step;
}

/** 보통 체스: 메이트면 4, 잡기면 연속 여부로 2 · 0. */
export function plainLadder(history = []) {
  const last = history[history.length - 1];
  if (!last) return null;
  return ladderStep({ captured: Boolean(last.captured), over: /#$/.test(last.san || ''), streak: captureStreak(history, last.color) });
}

/** 소환전: 잡은 수(이 수까지)가 need 에 닿으면 4, 그 전의 잡기는 1(「나 ●●○」 한 칸). */
export function summonLadder(capturedNow, capturesAfter, need, mate = false) {
  if (mate || capturesAfter >= need) return 4;
  return capturedNow ? 1 : null;
}

/** 섬광 간격 지키기: 마지막 섬광에서 gap 초가 지났는가. */
export const flashAllowed = (now, last, gap = 0.25) => last == null || now - last >= gap;
