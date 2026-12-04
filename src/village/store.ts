// Village save (browser only for now) and the link from a finished chess game to the village.
import { VILLAGE_KEY, rollWeek, sanitizeVillage, settleContract, settleContractWork, settleGame, squareTaken } from './economy.js';
import { addKeepsake } from './keepsakes.js';

export function loadVillage(): any {
  try {
    return sanitizeVillage(JSON.parse(window.localStorage.getItem(VILLAGE_KEY) || 'null'));
  } catch (e) {
    return sanitizeVillage(null);
  }
}

export function saveVillage(v: any) {
  try { window.localStorage.setItem(VILLAGE_KEY, JSON.stringify(v)); } catch (e) { /* a full or blocked store only loses this save */ }
}

/** The shared mission's acorns (cards/missions.js). The card layer calls it once per game, inside its settled-game guard. */
export function payMissionAcorns(coins: number) {
  const v = loadVillage();
  v.coins += coins;
  saveVillage(v);
}

const PHOTOS_KEY = 'wildcrown.islands.v1';
const PHOTOS_MAX = 7;   // 군도의 일곱 섬 — 6 이면 왕관 섬 사진이 첫 섬 사진을 밀어냈다(12-04 D3)

export function loadIslandPhotos(): any[] {
  try {
    return JSON.parse(window.localStorage.getItem(PHOTOS_KEY) || '[]');
  } catch (e) {
    return [];
  }
}

export function addIslandPhoto(entry: { island: number; games: number; photo: string }) {
  try { window.localStorage.setItem(PHOTOS_KEY, JSON.stringify([...loadIslandPhotos(), entry].slice(-PHOTOS_MAX))); } catch (e) { /* the picture is a keepsake, the island goes on without it */ }
}

export function villageRivals(): any[] {
  return (window as any).wizardChess?.getVillageRivals?.() || [];
}

/** The pack's weekly list (garden-short G3). Empty when the pack has none: the week then simply never turns. */
export function villageWeekly(): any[] {
  return (window as any).wizardChess?.getVillageWeekly?.() || [];
}

/**
 * 계약전 한 판이 끝났다(SC-2): 도토리 · 공방 진도를 주고, 일꾼 섬 W1-2(12-03)부터는 섬의 일꾼도 일한다 —
 * 판 수 +1 · 지은 건물 열기 · 수확(settleContractWork). `harvest` 를 일꾼마다 나눈 글은 섬 화면이 workers.js deedsOf 로 만든다
 * (첫 화면 번들에 넣지 않는다 — 399/400KB).
 */
export function settleContractFinished(detail: { gameId: number; coins?: number; reason?: string; color?: 'w' | 'b'; moves?: any[] }): { coins: number; work: number; parts: number; harvest: any; opened: string[] } | null {
  const v = loadVillage();
  const paid = settleContract(v, { gameId: detail.gameId, coins: detail.coins ?? 0, reason: detail.reason ?? '' });
  const shift = settleContractWork(v, { gameId: detail.gameId, color: detail.color ?? 'w', reason: detail.reason ?? '', moves: Array.isArray(detail.moves) ? detail.moves : [] });
  if (paid || shift) saveVillage(v);
  if (!paid) return null;
  return { ...paid, harvest: shift?.harvest ?? null, opened: shift?.opened ?? [] };
}

export function settleFinishedGame(detail: { moves: any[]; color: 'w' | 'b'; result: string; rivalId: string | null; gameId?: number }) {
  const v = loadVillage();
  const now = Date.now();
  const summary = settleGame(v, { ...detail, now } as any);
  if (!summary) return summary;
  // A game's end is one of the two moments the island looks at the calendar; opening the island is the other.
  const week = rollWeek(v, villageWeekly(), now);
  saveVillage(v);
  return { ...summary, week };
}

/**
 * 잡은 자리에 기념물(11-30): 끝난 판 · 푼 연습 문제의 잡기를 섬의 같은 칸에 세운다. 같은 판은 한 번만.
 * 기권한 판은 세우지 않는다. 돌려주는 것: 이번에 선 기념물(없으면 빈 목록).
 */
export function settleKeepsakes(detail: { key: string; mode: 'contract' | 'classic' | 'practice'; color: 'w' | 'b'; moves: any[]; set?: string | null; resigned?: boolean }): any[] {
  if (!detail || detail.resigned || !Array.isArray(detail.moves) || (detail.color !== 'w' && detail.color !== 'b')) return [];
  const v = loadVillage();
  // 비켜 설 칸을 고를 때는 건물 · 소품 · 공방 · 시작 집만 본다(기념물이 선 칸은 비키지 않고 자란다).
  const bare = { ...v, keep: [] };
  const got = addKeepsake(v, { key: detail.key, mode: detail.mode, color: detail.color, moves: detail.moves, set: detail.set ?? null,
    only: detail.mode === 'practice' ? 'last' : null, at: new Date().toISOString().slice(0, 10), isTaken: (sq: string) => squareTaken(bare, sq) });
  if (!got) return [];
  saveVillage(v);
  return [{ ...got.keep, grew: got.grew, moved: got.moved }];
}
