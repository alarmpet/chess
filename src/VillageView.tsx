// The village screen: the player's chess games as an island on water, and the captured animals who live on it.
// The scene is in village/islandScene.ts; this file holds the save and the panels over it.
import { useEffect, useRef, useState } from 'react';
import { BUILDINGS, BREAD_MAX, DEW_GRAIN, GRAIN_MAX, PET_DAILY_CAP, buildBlocked, dewReady, rollWeek, influenceBonus, influenceSquares, islandDone, moveIn, moveOut, nightOpen, pet, reconcileTenants, startBuild, startNewIsland, tenantAnimal, tenantBlocked, tenantRarity, tickVillage, roleOfSlot, GUESTS, collectGifts, decorScore, nextScoreLevel, shelfLevel, PROPS, TIER_KO, PROP_PRICE, SHELF_ODDS, SHELF_XP, SHELF_LEVEL_MAX, stockShelf, buyProp, placeProp, storeProp, shelfReserve } from './village/economy.js';
// 섬 장면(three 장면 코드 약 110KB)은 마을을 열 때 받는다 — 첫 화면 JS 상한(방향 계획서 §7-2, 2026-11-10).
import type { createIsland } from './village/islandScene';
import { sfx } from './audio/sfx.js';
import CardFace, { ANIMAL_KO, RARITY_KO } from './cards/CardFace';
import { KEEP_KINDS } from './village/keepsakes.js';
import { keepsakeText } from './village/keepsakeText.js';
const PIECE_ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const KEEP_ICON: Record<string, string> = { flowerbed: '🌷', signpost: '🪧', lantern: '🏮', arch: '🌸', statue: '👑' };
import { loadCollection, saveCollection } from './cards/store';
import { addIslandPhoto, loadIslandPhotos, loadVillage, saveVillage, villageRivals, villageWeekly } from './village/store';
import { certificateLines, drawCertificate } from './village/certificate.js';
import { earnedMarks } from './village/marks.js';
import LoopStrip from './village/LoopStrip';
import { CRAFT_COINS, CRAFT_PARTS, GRAIN_BUY_PRICE, PARTS_MAX, PARTS_PER_DAY, WORKSHOP_AFTER_GAMES, WORKSHOP_GIFT_GRAIN, WORK_MAX, buyGrain, claimWorkshop, craftCost, craftProp, workshopOffered } from './village/workshop.js';
import { PROP_STAR, buildingCost, buildingStar, newVillage, squareFree, squareTaken } from './village/economy.js';
import { helpSquares, propSpots } from './village/placeHints.js';
import { yardPropsFor } from './village/yard.js';
import { FURNITURE, ROOMS, footprint, itemAt, placeFurniture, placeableCells, roomItems, sanitizeFurniture, storeFurniture, craftFurniture, craftableFor, furnitureCost, FAVORITE, favoriteIn, roomPoints } from './village/rooms.js';
import { JOBS, LANDMARKS } from './village/workers.js';
import { LANDMARK_STAGES, MODELS as LANDMARK_MODELS, STAGE_KO as LANDMARK_STAGE_KO, landmarkBlocked, landmarkCost, startLandmark } from './village/landmarks.js';
import { ISLANDS_TOTAL, LAST_THEME, MIDDLE_THEMES, THEMES, boostedAnimals, finishArch, islandIndex, nextChoices } from './village/archipelago.js';
import './village/archipelago.css';
import './village/village.css';
import HudIcon from './shared/HudIcon';
import { heightColor, islandHeightmap, ISLAND_LOOKS } from './village/islandNoise.js';

/** 군도 지도의 섬 그림(절차적 섬 PI-2): 그 섬의 높이 지도를 색표로 칠한다. 안 간 섬은 실루엣만. 사진이 없어도 일곱 섬이 제 모양이다. */
function IslandPic({ theme, seed, fog, dots }: { theme: string; seed: number; fog: boolean; dots?: { sq: string }[] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const map = islandHeightmap(theme, { size: 48, playerSeed: seed });
    const g = c.getContext('2d');
    if (!g) return;
    const img = g.createImageData(map.size, map.size);
    const pal = (ISLAND_LOOKS as any)[theme]?.palette;
    for (let i = 0; i < map.h.length; i++) {
      const v = map.h[i];
      const hex = fog ? (v >= 0 ? '#5f7c8f' : v < -0.35 ? '#173b55' : '#24506c') : heightColor(v, pal);
      const n = parseInt(hex.slice(1), 16);
      img.data[i * 4] = n >> 16; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // 끝낸 섬: 건물 자리를 작은 점으로(판의 8×8 이 섬 가운데에 있다고 보고)
    if (!fog && dots) {
      g.fillStyle = '#fff6d8';
      for (const d of dots) { const f = 'abcdefgh'.indexOf(d.sq[0]); const r = Number(d.sq[1]); g.fillRect(16 + f * 2, 31 - r * 2, 2, 2); }
    }
  }, [theme, seed, fog, dots]);
  return <canvas ref={ref} width={48} height={48} className="arch-canvas" data-island={theme} />;
}
import { ZONES, zoneOf, zoneSquares } from './village/zones.js';

const FILES = 'abcdefgh';
const ROLE_OF: Record<string, string> = { a: 'rook', b: 'knight', c: 'bishop', d: 'queen', e: 'king', f: 'bishop', g: 'knight', h: 'rook' };
const SPECIES: Record<string, string> = { king: 'lion', queen: 'tiger', rook: 'rhino', bishop: 'panda', knight: 'kangaroo', pawn: 'meerkat' };
const ROLE_OF_ANIMAL: Record<string, string> = { lion: 'king', tiger: 'queen', rhino: 'rook', panda: 'bishop', kangaroo: 'knight', meerkat: 'pawn' };
const SHAPE_KO: Record<string, string> = { meerkat: '앞 칸', kangaroo: 'L자', panda: '대각선', rhino: '십자', tiger: '십자와 대각선', lion: '주변 8칸' };
const PIECE_ANIMAL: Record<string, string> = { pawn: '미어캣', knight: '캥거루', bishop: '판다', rook: '코뿔소', queen: '호랑이' };

import { josa } from './shared/ko.js';
import { PLOTS_MAX, STAGES, TREES, TREE_KINDS, buyPlot, gamesToFruit, orchardOpen, plantBlocked, plantTree, plotCost, readOrchard, sellFruit, stageOf, tendOrchard, treeHelpers } from './village/orchard.js';
const role = (slot: string) => (slot[3] === '2' || slot[3] === '7' ? 'pawn' : ROLE_OF[slot[2]]);
export const slotLabel = (slot: string, names: Record<string, string>) => {
  if (names[slot]) return names[slot];
  const r = role(slot);
  const species = ANIMAL_KO[SPECIES[r]];
  if (r === 'pawn') return `${species} ${FILES.indexOf(slot[2]) + 1}호`;
  if (r === 'king' || r === 'queen') return species;
  return `${FILES.indexOf(slot[2]) < 4 ? '왼쪽' : '오른쪽'} ${species}`;
};

type Props = { open: boolean; onClose: () => void; lang: 'ko' | 'en'; summary: any | null; kept?: any[]; dive?: boolean };

const CARD_QUIET_MS = 7000;

export default function VillageView({ open, onClose, lang, summary, kept = [], dive = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const [village, setVillage] = useState<any>(null);
  const [col, setCol] = useState<any>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [trying, setTrying] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [away, setAway] = useState<any[]>([]);
  const [night, setNight] = useState(false);
  const [photos, setPhotos] = useState<any[] | null>(null);
  const [cert, setCert] = useState<{ url: string; file: File } | null>(null);
  const [marks, setMarks] = useState<any[] | null>(null);
  const [dew, setDew] = useState(false);
  const [newWeek, setNewWeek] = useState<any>(null);
  const [shelfOpen, setShelfOpen] = useState(false);
  const [propAt, setPropAt] = useState<string | null>(null);
  const [keepAt, setKeepAt] = useState<string | null>(null);   // 누른 기념물의 칸(11-30) — 그 수의 카드
  const [cardQuiet, setCardQuiet] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);     // 공방 창(WS-1)
  const [mapOpen, setMapOpen] = useState<null | 'look' | 'choose'>(null);   // 바다 지도(군도 AR-1): 보기 · 다음 섬 고르기
  const [viewing, setViewing] = useState<any>(null);   // 지난 섬 보기(읽기만)
  const [groveOpen, setGroveOpen] = useState(false);   // 과수원 창(ME-2)
  const island = useRef<ReturnType<typeof createIsland> | null>(null);
  const live = useRef<{ picking: any; selected: any; viewing?: any }>({ picking, selected });
  live.current = { picking, selected, viewing };

  const commit = (v: any) => {
    saveVillage(v);
    setVillage({ ...v });
  };

  useEffect(() => {
    if (!open) return;
    setPicking(null);
    setSelected(null);
    setTrying(null);
    setNote('');
    setPhotos(null);
    const collection = loadCollection();
    const v = reconcileTenants(loadVillage(), collection);
    const t = Date.now();
    const events = tickVillage(v, villageRivals(), t);
    const week = rollWeek(v, villageWeekly(), t);
    stockShelf(v);
    const crop = tendOrchard(v);   // ME-2: 그동안 끝난 판만큼 나무가 자라고 열매를 바구니로
    v.lastSeen = t;
    setShelfOpen(false);
    setShopOpen(false);
    setMapOpen(null);
    setViewing(null);
    setPropAt(null);
    setKeepAt(kept.length ? kept[kept.length - 1].sq : null);   // 방금 선 기념물이 있으면 그 카드부터
    saveVillage(v);
    setCol(collection);
    setVillage({ ...v });
    setNight(Boolean(v.night) && nightOpen(v));
    setAway(events);
    setDew(dewReady(v, t));
    const cropLine = [...Object.entries(crop.picked), ...Object.entries(crop.groves)].map(([k, n]) => `${(TREES as any)[k].icon} ${(TREES as any)[k].fruit} ${n}`).join(' · ');
    if (cropLine) setNote(`🧺 과수원에서 거뒀어요: ${cropLine}`);
    setGroveOpen(false);
    setNewWeek(week || summary?.week || null);
    (window as any).wizardChess?.setRenderPaused?.(true);
    // Closing forgets this opening's save. Kept, it reached the next opening's scene before the fresh load did, so the
    // island was first drawn from the old save and a saved night opened as day (found in the AT-9 LLM round, 2026-11-05).
    return () => {
      (window as any).wizardChess?.setRenderPaused?.(false);
      setVillage(null);
    };
  }, [open]);

  // Build the island once per opening; later state changes redraw only what sits on it.
  // The scene module arrives on the first opening (a later chunk); `sceneReady` lets the effects that read the scene run again.
  const [sceneReady, setSceneReady] = useState(0);
  useEffect(() => {
    if (!open || !hostRef.current || !village) return;
    let dead = false;
    let api: ReturnType<typeof createIsland> | null = null;
    import('./village/islandScene').then(({ createIsland: make }) => {
      if (dead || !hostRef.current) return;
      api = make(hostRef.current, {
      onTile(sq) {
        if (live.current.viewing) return;       // 지난 섬은 보기만
        const kind = live.current.picking;
        if (!kind) {
          setSelected(null);
          setTrying(null);
          const saved = loadVillage();
          const here = saved.decor.find((d: any) => d.sq === sq && PROPS[d.kind as keyof typeof PROPS]);
          setPropAt(here ? sq : null);
          const memo = (saved.keep || []).find((k: any) => k.sq === sq);
          setKeepAt(memo ? sq : null);
          if (memo) { island.current?.setOverlay([memo.memos?.[memo.memos.length - 1]?.at || sq], [], sq); return; }
          // The dome's quarters have names, shown like a place sign when a square is tapped (atlantis AT-6).
          const zoneKey = zoneOf(sq);
          const zone = ZONES[zoneKey as keyof typeof ZONES];
          if (zone && !here) {
            setNote(`${zone.icon} ${lang === 'en' ? zone.en : zone.ko}`);
            island.current?.setOverlay(zoneSquares(zoneKey), [], sq);
          }
          return;
        }
        const v = loadVillage();
        if (kind.startsWith('prop:')) {
          const prop = kind.slice(5);
          const why = placeProp(v, prop, sq);
          if (why) {
            setNote('여기에는 놓을 수 없습니다.');
            return;
          }
          commit(v);
          setPicking(v.stash[prop] > 0 ? kind : null);
          setNote(`${PROPS[prop as keyof typeof PROPS].ko}${josa(PROPS[prop as keyof typeof PROPS].ko, '을', '를')} 놓았어요.`);
          return;
        }
        if (kind.startsWith('tree:')) {
          const tree = kind.slice(5);
          const wallet = loadCollection();
          const why = plantBlocked(v, tree, sq, wallet, (s: string) => !squareFree(v, s));
          if (why || !plantTree(v, tree, sq, wallet, (s: string) => !squareFree(v, s))) { setNote(why === 'taken' ? '여기에는 심을 수 없어요.' : why === 'plots' ? '빈 과수원 칸이 없어요. 칸을 넓히세요.' : why === 'star' ? `별가루가 ✨${(TREES as any)[tree].star} 필요해요.` : '도토리가 모자라요.'); return; }
          if ((TREES as any)[tree].star) { saveCollection(wallet); setCol(wallet); }
          commit(v);
          setPicking(null);
          sfx.play('button');
          setNote(`${(TREES as any)[tree].icon} ${(TREES as any)[tree].ko}${josa((TREES as any)[tree].ko, '을', '를')} 심었어요. 판을 ${(TREES as any)[tree].first}번 끝내면 첫 열매가 열려요 — 이기지 않아도 자라요.`);
          return;
        }
        if (kind.startsWith('landmark:')) {
          const animal = kind.slice(9);
          if (!startLandmark(v, animal, sq, (s: string) => squareFree(v, s))) { setNote('여기에는 지을 수 없습니다.'); return; }
          commit(v);
          setPicking(null);
          setNote(`${LANDMARKS[animal as keyof typeof LANDMARKS].ko} 자리를 정했어요. 판이 끝날 때마다 한 층씩 올라갑니다.`);
          return;
        }
        const wallet = loadCollection();
        if (startBuild(v, kind, sq, wallet)) {
          if (buildingStar(kind)) { saveCollection(wallet); setCol(wallet); }
          commit(v);
          setPicking(null);
          setSelected(v.built[v.built.length - 1].id);
          setNote('다음 판이 끝나면 문을 엽니다.');
        } else setNote('여기에는 지을 수 없습니다.');
      },
      onRoom(id) {
        setRoomOpen(id);
      },
      onRoomPick(hit) {
        roomPick.current?.(hit);
      },
      onWorkshop() {
        if (live.current.viewing) return;
        setPicking(null);
        setSelected(null);
        setShopOpen(true);
      },
      onBuilding(id) {
        if (live.current.viewing) return;
        setPicking(null);
        setSelected(id);
        setTrying(null);
        setNote('');
      },
      onActor(slot, animal) {
        if (!slot) {
          sfx.voice(ROLE_OF_ANIMAL[animal]);
          setNote(`${ANIMAL_KO[animal]}, 오늘도 일하는 중이에요.`);
          return;
        }
        const v = loadVillage();
        const gained = pet(v, slot, Date.now());
        commit(v);
        if (gained) sfx.voice(roleOfSlot(slot));
        setNote(gained ? `${slotLabel(slot, v.names)}: 💗 ${v.hearts[slot]}` : '오늘은 충분히 쓰다듬었어요. 내일 또 만나요.');
      }
    });
    island.current = api;
    (window as any).wcIsland = api;     // 확인 스크립트용
    if (dive) api.enter();
    api.draw(village);
    // 명소(12-07): 이번에 보여 준 단계를 저장에 적는다 — 다음 열림이 「지난 높이 → 새 높이」를 안다. 다시 그리지 않게 조용히 저장만.
    if (village.landmark && village.landmark.seen !== village.landmark.stage) {
      const v = loadVillage();
      if (v.landmark) { v.landmark.seen = v.landmark.stage; saveVillage(v); }
    }
    // 방금 선 기념물이 있으면 그 칸으로 다가가 잡은 칸을 밝힌다(도착 연출이 끝난 뒤).
    const fresh = kept.length ? (village.keep || []).find((k: any) => k.id === kept[kept.length - 1].id) : null;
    if (fresh) {
      const go = () => { const a = island.current; if (!dead && a && a === api) { a.focus(fresh.sq); a.setOverlay([fresh.memos[fresh.memos.length - 1].at], [], fresh.sq); } };
      window.setTimeout(go, dive ? 1500 : 300);
    }
    api.drawShelf(loadCollection().shelf as string[]);
    api.drawRivalFlags(villageRivals());
    api.setNight(Boolean(village.night) && nightOpen(village));
    api.setDew(dewReady(village, Date.now()) ? village.built.filter((b: any) => b.kind === 'field' && b.ready && b.tenant).map((b: any) => b.sq) : []);
      setSceneReady((n) => n + 1);
    });
    return () => {
      dead = true;
      api?.dispose();
      island.current = null;
    };
    // the scene is rebuilt per opening, not per coin
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, !!village]);

  useEffect(() => {
    if (village) island.current?.draw(village);
    // DR-3: guests waiting with gifts stand over their props.
    if (village) island.current?.setGifts((village.pending || []).map((g: any) => ({ sq: g.sq, icon: (GUESTS as any)[g.guest]?.icon || '🎁' })));
  }, [village, sceneReady]);

  // DR-3 「모아 받기」: every waiting gift in one tap, counted with a rising note per gift (DR-1a ladder).
  const collect = () => {
    const v = loadVillage();
    const got = collectGifts(v);
    if (!got.acorns) return;
    commit(v);
    got.gifts.slice(0, 8).forEach((_: any, i: number) => window.setTimeout(() => sfx.play('button', 0, 2 ** (Math.min(7, i) / 12)), i * 110));
    setNote(`🧺 손님 선물 ${got.gifts.length}개 · 🌰 +${got.acorns}`);
  };

  // The loop strip and the note card sit under the top row whatever height it wraps to. On a phone the pills and the tool
  // buttons wrap to four rows and the strip covered 「체스로」 (AT-9 LLM round, 11-phone-dome).
  useEffect(() => {
    const top = topRef.current;
    const view = viewRef.current;
    if (!open || !top || !view) return;
    const fit = () => {
      const bottom = Math.round(top.getBoundingClientRect().bottom - view.getBoundingClientRect().top);
      view.style.setProperty('--village-top-bottom', `${bottom}px`);
      // The loop strip sits under the top row; together they are what covers the top of the scene.
      const loop = view.querySelector('.village-loop');
      island.current?.setTopInset(loop ? Math.round(loop.getBoundingClientRect().bottom - view.getBoundingClientRect().top) : bottom);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(top);
    return () => watch.disconnect();
  }, [open, !!village, sceneReady]);

  const building = village?.built.find((b: any) => b.id === selected) || null;
  // 문간 보기(재해석 3단계): 패널을 닫거나 다른 건물로 옮기면 들어오기 전 구도로 돌아간다.
  const [door, setDoor] = useState<string | null>(null);
  useEffect(() => {
    if (!door || building?.sq === door) return;
    island.current?.doorView(null);
    setDoor(null);
  }, [selected, building?.sq]);
  // 건물 안 꾸미기 R1: 고른 건물을 장면에 알려 확대로 방이 열리게 하고, 패널을 닫거나 옮기면 방도 닫는다.
  const [roomOpen, setRoomOpen] = useState<number | null>(null);
  useEffect(() => {
    const api = island.current;
    if (!api) return;
    api.setRoomCandidate(selected);
    if (roomOpen != null && roomOpen !== selected) { api.room(null); setRoomOpen(null); }
  }, [selected, sceneReady]);
  const roomable = Boolean(building?.ready && building.kind in ROOMS);
  // 방 꾸미기(R2): 가구를 고르면(방 안을 누르거나 목록에서) 놓을 수 있는 칸이 크림색, 그 가구 자리가 금색으로 보인다.
  // 크림색 칸을 누르면 옮긴다. 판정은 rooms.js 하나(미리보기 = 실제 놓기).
  const [roomSel, setRoomSel] = useState<{ from: number | 'pouch'; id: string; r: number } | null>(null);
  const roomPick = useRef<((hit: any) => void) | null>(null);
  const inRoom = Boolean(building && roomOpen === building.id);
  const roomNow: any[] = inRoom ? roomItems(building) : [];
  const FUR = FURNITURE as Record<string, any>;
  useEffect(() => {
    if (!inRoom) setRoomSel(null);
  }, [inRoom]);
  useEffect(() => {
    const api = island.current;
    if (!api || !inRoom) return;
    if (!roomSel) { api.setRoomCells([]); return; }
    const skip = roomSel.from === 'pouch' ? -1 : roomSel.from;
    const strong = roomSel.from === 'pouch' ? [] : footprint(roomNow[roomSel.from]);
    api.setRoomCells(placeableCells(roomNow, roomSel.id, roomSel.r, skip), strong);
  }, [roomSel, inRoom, village]);
  const placeAt = (cx: number, cz: number) => {
    if (!building || !roomSel) return;
    const v = loadVillage();
    const res = placeFurniture(v, building.id, { id: roomSel.id, cx, cz, r: roomSel.r }, roomSel.from);
    if (!res.ok) { setNote(res.why || ''); return; }
    commit(v);
    setNote(`${FUR[roomSel.id].ko}${josa(FUR[roomSel.id].ko, '을', '를')} 놓았어요.`);
    setRoomSel(null);
  };
  roomPick.current = (hit: any) => {
    if (!inRoom) return;
    if ('index' in hit) {
      const it = roomNow[hit.index];
      if (it) setRoomSel(roomSel?.from === hit.index ? null : { from: hit.index, id: it.id, r: it.r || 0 });
      return;
    }
    if (roomSel) { placeAt(hit.cx, hit.cz); return; }
    const i = itemAt(roomNow, hit.cx, hit.cz);
    if (i >= 0) setRoomSel({ from: i, id: roomNow[i].id, r: roomNow[i].r || 0 });
  };
  const rotateSel = () => {
    if (!building || !roomSel) return;
    const r = (roomSel.r + 1) % 4;
    if (roomSel.from !== 'pouch') {
      // 제자리에서 돌려 본다 — 안 되면(벽 · 문 칸 · 겹침) 돌린 모양으로 옮길 칸을 고르게 둔다
      const it = roomNow[roomSel.from];
      const v = loadVillage();
      if (placeFurniture(v, building.id, { id: it.id, cx: it.cx, cz: it.cz, r }, roomSel.from).ok) { commit(v); setRoomSel({ ...roomSel, r }); return; }
      setNote('여기서는 그렇게 못 돌려요. 크림색 칸을 골라 옮겨 주세요.');
    }
    setRoomSel({ ...roomSel, r });
  };
  const storeSel = () => {
    if (!building || !roomSel || roomSel.from === 'pouch') return;
    const v = loadVillage();
    const res = storeFurniture(v, building.id, roomSel.from);
    if (!res.ok) { setNote(res.why || ''); return; }
    commit(v);
    setNote(`${FUR[roomSel.id].ko}${josa(FUR[roomSel.id].ko, '은', '는')} 가구 주머니에 넣었어요.`);
    setRoomSel(null);
  };
  const yard = building ? village && yardPropsFor(village).find((y: any) => y.sq === building.sq) : null;


  // The tinted squares answer "what would this do?" before anything is decided.
  useEffect(() => {
    const api = island.current;
    if (!api || !village) return;
    api.setPicking(Boolean(picking));
    if (picking) {
      // 실제 짓기 · 놓기와 같은 판정(공방 · 기념물 칸도 막힌다) — 노란 칸을 눌렀는데 안 지어지는 일이 없게(12-04 D1)
      const free: string[] = [];
      for (const f of FILES) for (let r = 1; r <= 8; r++) if (squareFree(village, `${f}${r}`)) free.push(`${f}${r}`);
      // 자리 읽기(12-04): 금색 칸 = 건물이면 이웃 일꾼이 생산을 돕는 칸, 소품이면 길 옆 · 문 앞. 노란 칸에도 그대로 놓을 수 있다
      const good = picking.startsWith('prop:') ? propSpots(village) : picking.startsWith('landmark:') ? [] : picking.startsWith('tree:') ? free.filter((sq) => { const h = treeHelpers(village, sq); return h.farmer || h.gardener; }) : helpSquares(village, picking).map((h: any) => h.sq);
      api.setOverlay(free, good, null, true);
      return;
    }
    const card = trying || building?.tenant;
    if (!building || !card) {
      api.setOverlay([], [], building?.sq || null);
      return;
    }
    const reach = influenceSquares(tenantAnimal(card), building.sq, boostedAnimals(village.arch).includes(tenantAnimal(card)));
    const homes = village.built.filter((b: any) => reach.includes(b.sq)).map((b: any) => b.sq);
    api.setOverlay(reach, homes, building.sq);
  }, [picking, trying, building, village, sceneReady]);

  function currentMarks() {
    return earnedMarks({ rivals: villageRivals(), v: loadVillage(), col: loadCollection(), photos: loadIslandPhotos() });
  }

  // Lord's certificate (desire plan D5): the island with its record, shared through the phone's own sheet or saved.
  async function makeCert() {
    const shot = island.current?.photo(1080);
    if (!shot) return;
    const lines = certificateLines(loadVillage(), loadCollection(), villageRivals());
    lines.marks = currentMarks().filter((m) => m.earned).map((m) => `${m.icon} ${m.name}`);
    const blob = await drawCertificate(lines, shot);
    if (!blob) return;
    const file = new File([blob], `wildcrown-${lines.date.replace(/\./g, '')}.png`, { type: 'image/png' });
    setCert({ url: URL.createObjectURL(file), file });
  }
  function closeCert() {
    if (cert) URL.revokeObjectURL(cert.url);
    setCert(null);
  }
  function canShare(file: File) {
    const nav = navigator as any;
    return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
  }
  async function shareCert(file: File) {
    try {
      await (navigator as any).share({ files: [file], title: 'WILD CROWN 영주 증명서' });
    } catch (e) {
      // closing the share sheet is not an error worth showing
    }
  }

  // The card sat over the island's near-left squares on a desktop (the market there was named by none of three models,
  // 11-05). It folds to a small button after a while, and opens again with new news or a tap.
  const cardKey = [note, away.length, dew, Boolean(newWeek), propAt, keepAt, picking, Boolean(summary), village?.quest?.buildingId].join('|');
  useEffect(() => setCardQuiet(false), [cardKey, open]);
  useEffect(() => {
    if (!open || cardQuiet || picking || propAt || keepAt) return;
    const t = setTimeout(() => setCardQuiet(true), CARD_QUIET_MS);
    return () => clearTimeout(t);
  }, [cardKey, open, cardQuiet]);

  if (!open) return null;
  const en = lang === 'en';
  const rivals = villageRivals();
  const rivalName = (id: string) => rivals.find((r: any) => r.id === id)?.name?.[en ? 'en' : 'ko'] || rivals.find((r: any) => r.id === id)?.name?.ko || id;
  const hero = village?.walk?.slot;
  const quest = village?.quest;
  const questHome = quest && village.built.find((b: any) => b.id === quest.buildingId);
  const done = village && islandDone(village);
  const owned = col ? Object.keys(col.cards).filter((id) => col.cards[id] > 0).sort((a, b) => tenantRarity(b) - tenantRarity(a)) : [];
  const reason = (id: string) => {
    const why = tenantBlocked(village, col, building.id, id);
    return why === 'rarity' ? (en ? `${RARITY_KO[BUILDINGS[building.kind as keyof typeof BUILDINGS].minRarity]}+ only` : `${RARITY_KO[BUILDINGS[building.kind as keyof typeof BUILDINGS].minRarity]} 이상만`) : why === 'busy' ? (en ? 'Lives elsewhere' : '다른 집에 살아요') : '';
  };

  return (
    <div className={`village-view${dive ? ' diving' : ''}`} id="village-view" ref={viewRef}>
      <div className="village-canvas" ref={hostRef} />
      <div className="village-top" ref={topRef}>
        <span className="village-pill" title={en ? 'Acorns — earned after each match' : '도토리 — 판이 끝나면 받아요'}><HudIcon name="acorn" size={14} /> <span className="vp-lbl">{en ? 'Acorns' : '도토리'}</span> {village?.coins ?? 0}</span>
        <span className="village-pill star" id="village-star" title={en ? 'Stardust — from chess deeds (win, big capture, mate, task). Opens the top buildings and rare props' : '별가루 — 체스에서 한 일(이김 · 큰 말 잡기 · 메이트 · 의뢰)로 받아요. 상위 건물 · 희귀 소품에 들어요'}><HudIcon name="stardust" size={14} /> <span className="vp-lbl">{en ? 'Stardust' : '별가루'}</span> {col?.dust ?? 0}</span>
        <span className="village-pill basket" id="village-basket" title={en ? 'Basket — grain grows in fields, bread is baked from grain. Sold at the market for acorns' : '바구니 — 곡물은 밭에서 자라고 빵은 빵집이 구워요. 장터가 도토리로 팔아요'}><span className="vp-lbl">{en ? 'Basket' : '바구니'}</span> <HudIcon name="grain" size={14} /> {village?.grain ?? 0}/{GRAIN_MAX} <HudIcon name="bread" size={14} /> {village?.bread ?? 0}/{BREAD_MAX}{village && Object.entries(readOrchard(village).fruit).map(([k, n]: [string, any]) => ` ${(TREES as any)[k].icon} ${n}`).join('')}</span>
        {village && (() => {
          const score = decorScore(village);
          const nx = nextScoreLevel(village);
          return <span className="village-pill" id="village-decor" title={nx ? (en ? `Decor — ${nx.need} more for Stall Lv.${nx.level}` : `꾸밈 점수 — ${nx.need}점 더 모으면 매대 Lv.${nx.level}`) : (en ? 'Decor — stall at max level' : '꾸밈 점수 — 매대가 가장 높은 레벨이에요')}><HudIcon name="trophy" size={14} /> <span className="vp-lbl">{en ? 'Decor' : '꾸밈'}</span> {score}</span>;
        })()}
        {village && (
          <span className="village-pill" id="village-guests" title={en ? 'Guestbook — visitors attracted by props' : `손님 도감 — ${Object.keys(GUESTS).map((k) => `${(GUESTS as any)[k].icon} ${(GUESTS as any)[k].ko}${village.guestBook?.[k] ? ` ${village.guestBook[k]}번` : ' ?'}`).join(' · ')}`}>
            <HudIcon name="friends" size={14} /> <span className="vp-lbl">{en ? 'Guests' : '손님'}</span> {Object.keys(village.guestBook || {}).length}/{Object.keys(GUESTS).length}
          </span>
        )}
        <span className="village-pill" title={en ? 'Pets — up to 10 a day' : '쓰다듬기 — 하루에 열 번까지'}><HudIcon name="pet" size={14} /> <span className="vp-lbl">{en ? 'Pets' : '쓰다듬기'}</span> {Math.min(village?.petCount ?? 0, PET_DAILY_CAP)}/{PET_DAILY_CAP}</span>
        <span className="village-tools">
          <button type="button" className="hud-btn vt-cam" aria-label={en ? 'Rotate left' : '왼쪽으로 돌리기'} onClick={() => island.current?.rotate(-1)}>⟲</button>
          <button type="button" className="hud-btn vt-cam" aria-label={en ? 'Rotate right' : '오른쪽으로 돌리기'} onClick={() => island.current?.rotate(1)}>⟳</button>
          <button type="button" className="hud-btn vt-cam" id="village-zoom-in" aria-label={en ? 'Zoom in' : '크게 보기'} onClick={() => island.current?.zoomStep(1)}>➕</button>
          <button type="button" className="hud-btn vt-cam" id="village-zoom-out" aria-label={en ? 'Zoom out' : '돔 전체 보기'} onClick={() => island.current?.zoomStep(-1)}>➖</button>
          {village && nightOpen(village) && (
            <button
              type="button"
              className="hud-btn"
              id="village-night"
              onClick={() => {
                const on = !night;
                setNight(on);
                island.current?.setNight(on);
                commit({ ...loadVillage(), night: on });
              }}
            >
              {night ? (en ? '☀️ Day' : '☀️ 낮') : (en ? '🌙 Night' : '🌙 밤')}
            </button>
          )}
          {(village?.pending?.length || 0) > 0 && (
            <button type="button" className="hud-btn village-collect" id="village-collect" onClick={collect}>
              🧺 {en ? 'Collect' : '모아 받기'} · 🎁 {village.pending.length} · 🌰 {village.pending.reduce((n: number, g: any) => n + (g.acorns || 0), 0)}
            </button>
          )}
          <button type="button" className={`hud-btn${village && workshopOffered(village) ? ' village-new' : ''}`} id="village-workshop" aria-label={en ? 'Workshop' : '공방'} onClick={() => { setShelfOpen(false); setShopOpen(!shopOpen); }}>🔨</button>
          <button type="button" className="hud-btn" id="village-map" aria-label={en ? 'Archipelago map' : '군도 지도'} title={village ? `${THEMES[village.arch.current as keyof typeof THEMES].ko} — ${THEMES[village.arch.current as keyof typeof THEMES].rule}` : ''} onClick={() => setMapOpen(mapOpen ? null : 'look')}>🗺 {village ? `${Math.min(ISLANDS_TOTAL, islandIndex(village.arch))}/${ISLANDS_TOTAL}` : ''}</button>
          <button type="button" className="hud-btn" id="village-shelf" aria-label={en ? 'Market stall' : '매대'} onClick={() => setShelfOpen(!shelfOpen)}>🛒</button>
          {village && orchardOpen(village) && (
            <button type="button" className={`hud-btn${readOrchard(village).trees.length === 0 ? ' village-new' : ''}`} id="village-orchard" aria-label={en ? 'Orchard' : '과수원'} onClick={() => { setShelfOpen(false); setGroveOpen(!groveOpen); }}>🌳</button>
          )}
          <button type="button" className="hud-btn" id="village-album" aria-label={en ? 'Island album' : '섬 앨범'} onClick={() => setPhotos(photos ? null : loadIslandPhotos())}>📷</button>
          <button type="button" className="hud-btn" id="village-marks" aria-label={en ? 'Badges' : '표식'} onClick={() => setMarks(marks ? null : currentMarks())}>🏅</button>
          <button type="button" className="hud-btn" id="village-cert" aria-label={en ? 'Certificate' : '영주 증명서'} onClick={makeCert}>📜</button>
          <button type="button" className="hud-btn" onClick={onClose}>{en ? 'Back to Chess' : '♟ 체스로'}</button>
        </span>
      </div>

      <LoopStrip village={village} summary={summary} hasCards={owned.length > 0} dew={dew} dust={col?.dust ?? 0} lang={lang} onPlay={onClose} />

      {(summary || away.length > 0 || note || questHome || dew || newWeek || propAt || keepAt || (village && workshopOffered(village))) && (
        <div className={`village-card${cardQuiet ? ' quiet' : ''}`} id="village-card">
          {cardQuiet ? (
            <button type="button" className="village-card-open" id="village-card-open" onClick={() => setCardQuiet(false)}>💬 소식</button>
          ) : (<>
          {summary && (
            <div>
              <b>이번 판 활약</b> {slotLabel(summary.mvp, village?.names || {})}
              {summary.added.trees.length > 0 && ` · 나무 ${summary.added.trees.length}그루`}
              {summary.added.houses.length > 0 && ' · 승급한 폰의 집'}
            </div>
          )}
          {summary?.shelfUp && <div>🛒 섬 매대 레벨이 올랐어요(Lv.{village ? shelfLevel(village) : 1}). 더 귀한 소품이 들어와요.</div>}
          {summary?.guests?.length > 0 && (
            <div id="village-guest-line">
              {summary.guests.map((g: any) => `${(GUESTS as any)[g.guest]?.icon} ${(GUESTS as any)[g.guest]?.ko}${g.fresh ? '(새 손님!)' : ''}`).join(' · ')}{josa((GUESTS as any)[summary.guests[summary.guests.length - 1].guest]?.ko || '손님', '이', '가')} 소품 보고 놀러 왔어요 — 선물 🌰 {summary.guests.reduce((n: number, g: any) => n + g.acorns, 0)} 기다리는 중
            </div>
          )}
          {summary?.dew && <div>💧 밤사이 이슬이 내려 밭마다 곡물 +{DEW_GRAIN}</div>}
          {summary?.gifts?.length > 0 && <div id="village-gift-line">🗺 지난 섬의 특산물: {summary.gifts.map((g: any) => `${THEMES[g.theme as keyof typeof THEMES].icon} ${g.ko}`).join(' · ')}</div>}
          {summary?.work > 0 && <div id="village-work-line">🔨 공방 진도 +{summary.work}일{summary.parts > 0 ? ` · 부품 +${summary.parts}` : village?.grain ? '' : ' · 곡물이 없어 부품은 아직'}</div>}
          {village && workshopOffered(village) && !summary && <div id="village-workshop-offer">🔨 공방을 무료로 받을 수 있어요. 위의 🔨 를 눌러 보세요.</div>}
          {dew && !summary && <div>💧 밤사이 밭에 이슬이 맺혔어요. 오늘 첫 판을 끝내면 밭마다 곡물 +{DEW_GRAIN}.</div>}
          {newWeek && <div className="village-week" id="village-week">📅 새 주가 왔어요.{newWeek.guest && ` 이번 주 손님은 ${rivalName(newWeek.guest)}.`} {newWeek.line?.[lang] || newWeek.line?.ko}</div>}
          {summary?.opened?.length > 0 && <div>🎉 {summary.opened.map((k: string) => BUILDINGS[k as keyof typeof BUILDINGS].ko).join(', ')} 문을 열었어요!</div>}
          {summary?.quest?.done && <div>🔔 의뢰 성공!{summary.quest.grew ? ' 건물이 한 단계 자랐어요.' : ''}{summary.quest.festival && ` ${ANIMAL_KO[summary.quest.festival]} 축제가 열렸어요!`}</div>}
          {questHome && (
            <div className="village-quest" id="village-quest">🔔 {BUILDINGS[questHome.kind as keyof typeof BUILDINGS].ko}의 부탁: 다음 판에 {PIECE_ANIMAL[quest.piece]}{josa(PIECE_ANIMAL[quest.piece], '을', '를')} 잡아 주세요.</div>
          )}
          {hero && !note && !summary && <div>{slotLabel(hero, village?.names || {})}, 오늘 지나간 길을 다시 걷는 중이에요.</div>}
          {away.length === 1 && <div>💌 {rivalName(away[0].rival)} 다녀감, 선물 {PROPS[away[0].gift as keyof typeof PROPS]?.icon || '🎁'} {PROPS[away[0].gift as keyof typeof PROPS]?.ko || ''}{away[0].memory ? ` — "지난번 ${slotLabel(away[0].memory.mvp, village?.names || {})} 멋졌어!"` : ''}</div>}
          {away.length > 1 && <div>💌 손님 {away.length}팀 다녀감, 선물 {away.map((e) => PROPS[e.gift as keyof typeof PROPS]?.icon || '🎁').join('')}</div>}
          {note && <div>{note}{(picking?.startsWith('prop:') || picking?.startsWith('tree:')) && <button type="button" className="village-link" onClick={() => { setPicking(null); setNote(''); }}>그만두기</button>}</div>}
          {keepAt && (() => {
            const k = (village?.keep || []).find((x: any) => x.sq === keepAt);
            const t = k && keepsakeText(k, (type: string) => ANIMAL_KO[SPECIES[PIECE_ROLE[type]]]);
            if (!t) return null;
            const fresh = kept.some((x: any) => x.id === k.id);
            return (
              <div id="village-keepsake" className="village-keepsake">
                <b>{fresh ? '새 기념물 · ' : ''}{KEEP_ICON[(KEEP_KINDS as any)[k.kind].prop]} {t.title}</b>
                <div>{t.line}</div>
                <div><small>{t.sub}</small></div>
                {t.older.map((line: string, i: number) => <div key={i} className="village-keepsake-older"><small>이 칸의 지난 수 · {line}</small></div>)}
                <button type="button" className="village-link" id="village-keepsake-replay" onClick={() => {
                  const wc = (window as any).wizardChess;
                  const why = wc?.keepsakeBusy?.();
                  if (why) {
                    setNote(why === 'game' ? '지금 두고 있는 판이 있어요. 그 판이 끝나면 이 수를 다시 볼 수 있어요.'
                      : why === 'puzzle' ? '지금 푸는 연습 문제가 있어요. 다 풀거나 「그만」을 누르면 볼 수 있어요.' : '잠깐만요 — 판이 움직이는 중이에요.');
                    return;
                  }
                  const m = k.memos[k.memos.length - 1];
                  onClose();
                  window.setTimeout(() => { wc?.replayKeepsake?.({ moves: m.moves, color: m.color, set: m.set, line: t.line }); }, 500);
                }}>그 수 다시 보기 ▶</button>
                {fresh && kept.length > 1 && <small> · 이번에 {kept.length}개가 섰어요 — 다른 것도 눌러 보세요</small>}
              </div>
            );
          })()}
          {propAt && (() => {
            const d = village?.decor.find((x: any) => x.sq === propAt);
            const p = d && PROPS[d.kind as keyof typeof PROPS];
            return p ? (
              <div id="village-prop">
                {p.icon} {p.ko}
                <button type="button" className="village-link" onClick={() => { const v = loadVillage(); storeProp(v, propAt); commit(v); setPropAt(null); setNote(`${p.ko}${josa(p.ko, '을', '를')} 보관함에 넣었어요.`); }}>보관함으로</button>
              </div>
            ) : null;
          })()}
          </>)}
        </div>
      )}

      {shopOpen && village && (() => {
        const w = village.workshop;
        const reserve = shelfReserve(village)?.cost ?? 0;
        const craftable = (Object.keys(PROPS) as (keyof typeof PROPS)[]).filter((k) => craftCost(k));
        return (
          <div className="panel-overlay" role="dialog" aria-modal="true" onClick={() => setShopOpen(false)}>
            <div className="panel-card shelf-panel workshop-panel" id="workshop-panel" onClick={(e) => e.stopPropagation()}>
              <div className="panel-header">
                <div className="panel-title"><span>🔨</span><span>공방</span></div>
                <button type="button" className="panel-close" onClick={() => setShopOpen(false)}>✕</button>
              </div>
              <div className="panel-body">
                {!w ? (
                  <>
                    <p className="look-note">판이 끝날 때마다 공방 일꾼이 일해요. 곡물로 부품을 만들고, 부품과 도토리로 갖고 싶은 소품을 골라 만들어요.</p>
                    {workshopOffered(village) ? (
                      <button type="button" className="hud-btn workshop-claim" id="workshop-claim" onClick={() => {
                        const v = loadVillage();
                        if (claimWorkshop(v, (sq: string) => squareTaken(v, sq))) { setNote('공방을 놓을 빈 칸이 없어요.'); return; }
                        commit(v);
                        sfx.play('promote');
                        setNote(`🔨 공방이 섰어요! 기본 일꾼 한 명과 곡물 ${WORKSHOP_GIFT_GRAIN}을 받았어요.`);
                      }}>🎁 공방 받기 — 무료 · 일꾼 1 · 곡물 {WORKSHOP_GIFT_GRAIN}</button>
                    ) : (
                      <p className="shelf-reserve" id="workshop-wait">판을 {WORKSHOP_AFTER_GAMES}번 끝내면 받을 수 있어요({Math.min(village.games || 0, WORKSHOP_AFTER_GAMES)}/{WORKSHOP_AFTER_GAMES}).</p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="workshop-meters" id="workshop-meters">
                      <div><span>작업 진도</span><b id="workshop-work">{w.work}일</b><i style={{ width: `${Math.min(100, (w.work / WORK_MAX) * 100)}%` }} /></div>
                      <div><span>곡물</span><b id="workshop-grain">{village.grain}</b><i style={{ width: `${Math.min(100, (village.grain / GRAIN_MAX) * 100)}%` }} /></div>
                      <div><span>부품 🔩</span><b id="workshop-parts">{w.parts}/{PARTS_MAX}</b><i style={{ width: `${(w.parts / PARTS_MAX) * 100}%` }} /></div>
                    </div>
                    <p className="look-note">일반 판 1일 · 왕관 계약전 0.5일. 진도 1일 + 곡물 1 → 부품 {PARTS_PER_DAY}. 곡물이 없으면 진도는 쌓여서 기다려요.</p>
                    <button type="button" className="hud-btn" id="workshop-buy-grain" disabled={village.coins - GRAIN_BUY_PRICE < reserve || village.grain >= GRAIN_MAX} onClick={() => {
                      const v = loadVillage();
                      if (buyGrain(v, { reserve: shelfReserve(v)?.cost ?? 0, max: GRAIN_MAX })) return;
                      commit(v);
                      setNote(`곡물 1을 샀어요(🌰 ${GRAIN_BUY_PRICE}). 다음 판이 끝나면 부품이 돼요.`);
                    }}>🌾 곡물 사기 🌰 {GRAIN_BUY_PRICE}</button>
                    {reserve > 0 && <p className="shelf-reserve">🏗️ 다음 건물 몫 🌰 {reserve}은 남겨 둬요.</p>}
                    <b className="workshop-head">골라 만들기</b>
                    <div className="shelf-slots workshop-crafts">
                      {craftable.map((k) => {
                        const p = PROPS[k];
                        const c = craftCost(k)!;
                        const short = w.parts < c.parts ? `부품 ${c.parts - w.parts} 모자람` : c.coins > 0 && village.coins - c.coins < reserve ? '도토리 모자람' : '';
                        return (
                          <div className={`shelf-slot tier-${p.tier}`} key={k} data-craft={k}>
                            <span className="shelf-icon">{p.icon}</span>
                            <b>{p.ko}</b>
                            <span className={`shelf-tier tier-${p.tier}`}>{TIER_KO[p.tier]}</span>
                            <button type="button" className="hud-btn shelf-buy" disabled={Boolean(short)} onClick={() => {
                              const v = loadVillage();
                              if (craftProp(v, k, { reserve: shelfReserve(v)?.cost ?? 0 })) return;
                              commit(v);
                              sfx.play('clap');
                              setShopOpen(false);
                              setSelected(null);
                              setPicking(`prop:${k}`);
                              setNote(`${p.ko}${josa(p.ko, '을', '를')} 만들었어요! 놓을 칸을 누르세요.`);
                            }}>🌰{c.coins} · 🔩{c.parts}</button>
                            <small className="shelf-stock">{short || `매대 값 🌰 ${c.shop}`}</small>
                          </div>
                        );
                      })}
                    </div>
                    <p className="shelf-odds">매대는 무작위로 들어오고, 공방은 골라서 만들어요. 왕관 동상은 매대에서만. 지금까지 부품 {w.made} · 만든 소품 {w.crafted}.</p>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {viewing && (
        <div className="arch-viewing" id="arch-viewing">
          <span>{THEMES[viewing.theme as keyof typeof THEMES].icon} {THEMES[viewing.theme as keyof typeof THEMES].ko} — {viewing.games}판째에 끝낸 섬(보기만)</span>
          <button type="button" className="hud-btn" id="arch-viewing-back" onClick={() => { setViewing(null); island.current?.draw(loadVillage()); }}>지금 섬으로</button>
        </div>
      )}

      {mapOpen && village && (() => {
        const arch = village.arch;
        const photos = loadIslandPhotos();
        const choices = nextChoices(arch);
        const order = ['kelp', ...MIDDLE_THEMES, LAST_THEME];
        const choosing = mapOpen === 'choose' && islandDone(village) && choices.length > 0;
        const pick = (theme: string) => {
          const shot = island.current?.photo();
          const v = loadVillage();
          if (shot) addIslandPhoto({ island: v.island, games: v.games, photo: shot });
          if (!startNewIsland(v, theme)) return;
          tendOrchard(v);   // ME-2: 열매 맺은 나무는 끝낸 섬의 과수원으로 남는다 — 옮긴 바로 그때 읽어야 어린 나무가 섞이지 않는다
          commit(v);
          setMapOpen(null);
          sfx.play('promote');
          setNote(`${THEMES[theme as keyof typeof THEMES].icon} ${THEMES[theme as keyof typeof THEMES].ko}에 왔어요. ${THEMES[theme as keyof typeof THEMES].rule}. 건물 값이 조금 올랐어요.`);
        };
        return (
          <div className="panel-overlay" role="dialog" aria-modal="true" onClick={() => setMapOpen(null)}>
            <div className="panel-card arch-panel" id="arch-panel" onClick={(e) => e.stopPropagation()}>
              <div className="panel-header">
                <div className="panel-title"><span>🗺</span><span>{choosing ? '다음 섬 고르기' : `군도 ${arch.done.length}/${ISLANDS_TOTAL}`}</span></div>
                <button type="button" className="panel-close" onClick={() => setMapOpen(null)}>✕</button>
              </div>
              <div className="panel-body">
                <p className="arch-note">{choosing ? '끝낸 섬은 지도에 남아 판마다 특산물을 보내요. 다음 섬에서는 그 동물 주민의 영향권이 넓어져요.' : arch.finished ? '👑 일곱 섬을 모두 지었어요. 섬을 눌러 다시 볼 수 있어요.' : `지금 섬: ${THEMES[arch.current as keyof typeof THEMES].icon} ${THEMES[arch.current as keyof typeof THEMES].ko} — ${THEMES[arch.current as keyof typeof THEMES].rule}`}</p>
                <div className="arch-sea" id="arch-sea">
                  {order.map((theme, i) => {
                    const t = THEMES[theme as keyof typeof THEMES];
                    const rec = arch.done.find((d: any) => d.theme === theme);
                    const here = arch.current === theme && !arch.finished;
                    const can = choosing && choices.includes(theme);
                    const photo = rec ? photos.find((p: any) => p.island === rec.island)?.photo : null;
                    const state = rec ? 'done' : here ? 'here' : can ? 'pick' : 'fog';
                    return (
                      <div className={`arch-isle arch-${state}`} key={theme} data-theme={theme} data-state={state} style={{ gridArea: `i${i}` }}>
                        <div className="arch-pic">
                          <IslandPic theme={theme} seed={arch.seed || 0} fog={state === 'fog'} dots={rec?.built} />
                          {photo && <img className="arch-photo" src={photo} alt="" />}
                          {state === 'fog' && <span className="arch-fogmark">☁️</span>}
                        </div>
                        <b>{t.icon} {t.ko}</b>
                        <small>{rec ? `${rec.games}판째 · ${t.landmark}` : here ? '지금 짓는 중' : t.rule}</small>
                        {rec && t.gift && <small className="arch-gift">판마다 {t.gift.ko}</small>}
                        {rec && <button type="button" className="hud-btn" data-view={theme} onClick={() => {
                          setMapOpen(null);
                          setViewing(rec);
                          const view = { ...newVillage(), hearts: village.hearts, names: village.names, built: rec.built.map((b: any, k: number) => ({ ...b, id: 1000 + k, ready: true })), decor: rec.decor, keep: rec.keep || [], workshop: null, arch: village.arch };
                          island.current?.draw(view);
                        }}>보기</button>}
                        {can && <button type="button" className="hud-btn arch-go" data-pick={theme} onClick={() => pick(theme)}>이 섬으로</button>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {groveOpen && village && (() => {
        const o = readOrchard(village);
        const dust = col?.dust ?? 0;
        const next = plotCost(o.plots + 1);
        const market = village.built.some((b: any) => b.kind === 'market' && b.ready);
        return (
          <div className="panel-overlay" role="dialog" aria-modal="true" onClick={() => setGroveOpen(false)}>
            <div className="panel-card shelf-panel grove-panel" id="grove-panel" onClick={(e) => e.stopPropagation()}>
              <div className="panel-header">
                <div className="panel-title"><span>🌳</span><span>과수원 {o.trees.length}/{o.plots}칸</span></div>
                <button type="button" className="panel-close" onClick={() => setGroveOpen(false)}>✕</button>
              </div>
              <div className="panel-body">
                <p className="look-note">나무는 판이 끝날 때마다 자라요 — 이긴 판이 아니라 끝낸 판. 열매가 열리면 판마다 하나씩 바구니로 와요. 나무는 시들지 않아요.</p>
                {o.trees.length > 0 && (
                  <div className="grove-trees" id="grove-trees">
                    {o.trees.map((t: any) => {
                      const h = treeHelpers(village, t.sq);
                      const left = gamesToFruit(village, t);
                      const st = stageOf(t, village.games || 0, h.gardener ? 1 : 0);
                      return (
                        <div className="grove-tree" key={t.sq} data-sq={t.sq} data-stage={st}>
                          <span className="shelf-icon">{(TREES as any)[t.kind].icon}</span>
                          <b>{(TREES as any)[t.kind].ko}</b> <small>{t.sq} · {STAGES[st]}</small>
                          <small> · {left > 0 ? `첫 열매까지 ${left}판` : `매달린 열매 ${t.hang}개`}{h.farmer ? ' · 🐾 미어캣 +1' : ''}{h.gardener ? ' · 🐼 판다 한 판 빨리' : ''}</small>
                        </div>
                      );
                    })}
                  </div>
                )}
                {o.trees.length >= o.plots && <p className="shelf-reserve" id="grove-full">빈 칸이 없어요. 아래에서 칸을 넓히면 더 심을 수 있어요.</p>}
                <div className="shelf-slots grove-seeds">
                  {TREE_KINDS.map((k: string) => {
                    const t = (TREES as any)[k];
                    const why = plantBlocked(village, k, null, col);
                    return (
                      <div className="shelf-slot" key={k} data-tree={k}>
                        <span className="shelf-icon">{t.icon}</span>
                        <b>{t.ko}</b>
                        <small>첫 열매 {t.first}판 · {t.fruit} 🌰{t.price}</small>
                        <button
                          type="button"
                          className="hud-btn shelf-buy"
                          disabled={Boolean(why)}
                          title={why === 'plots' ? '빈 칸이 없어요 — 칸을 넓히세요' : why === 'star' ? `별가루가 ✨${t.star} 필요해요(지금 ${dust})` : why === 'coins' ? '도토리가 모자라요' : '심을 칸을 고르세요'}
                          onClick={() => { setGroveOpen(false); setPicking(`tree:${k}`); setNote(`${t.icon} ${t.ko}${josa(t.ko, '을', '를')} 심을 빈 칸을 누르세요.`); }}
                        >
                          🌰 {t.cost}{t.star ? ` + ✨${t.star}` : ''}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {o.plots < PLOTS_MAX ? (
                  <button
                    type="button"
                    className="hud-btn"
                    id="grove-plot"
                    disabled={village.coins < next.coins || dust < next.star}
                    onClick={() => {
                      const v = loadVillage();
                      const wallet = loadCollection();
                      const why = buyPlot(v, wallet);
                      if (why) { setNote(why === 'star' ? `별가루가 ✨${next.star} 필요해요.` : '도토리가 모자라요.'); return; }
                      if (next.star) { saveCollection(wallet); setCol(wallet); }
                      commit(v);
                      setNote(`과수원이 ${o.plots + 1}칸이 됐어요.`);
                    }}
                  >
                    ➕ 칸 넓히기 🌰 {next.coins}{next.star ? ` + ✨${next.star}` : ''}
                  </button>
                ) : <p className="look-note">과수원이 가장 넓어요({PLOTS_MAX}칸).</p>}
                <div className="grove-basket" id="grove-basket">
                  <b>바구니의 과일</b>
                  {Object.keys(o.fruit).length === 0 && <span> 아직 없어요.</span>}
                  {Object.entries(o.fruit).map(([k, n]: [string, any]) => (
                    <button
                      key={k}
                      type="button"
                      className="hud-btn"
                      data-fruit={k}
                      disabled={!market}
                      title={market ? '장터에 모두 팔아요' : '장터를 지으면 팔 수 있어요'}
                      onClick={() => {
                        const v = loadVillage();
                        const got = sellFruit(v, k);
                        if (typeof got !== 'number' || !got) return;
                        commit(v);
                        sfx.play('button');
                        setNote(`${(TREES as any)[k].icon} ${(TREES as any)[k].fruit} ${n}개를 팔았어요 · 🌰 +${got}`);
                      }}
                    >
                      {(TREES as any)[k].icon} {n} → 🌰 {n * (TREES as any)[k].price}
                    </button>
                  ))}
                  {o.groves.length > 0 && <small> · 지난 섬 과수원이 판마다 보내요: {o.groves.map((g: any) => `${(TREES as any)[g.kind].icon}×${g.n}`).join(' ')}</small>}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {shelfOpen && village && (
        <div className="panel-overlay" role="dialog" aria-modal="true" onClick={() => setShelfOpen(false)}>
          <div className="panel-card shelf-panel" id="shelf-panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div className="panel-title"><span>🛒</span><span>섬 매대 Lv.{shelfLevel(village)}</span></div>
              <button type="button" className="panel-close" onClick={() => setShelfOpen(false)}>✕</button>
            </div>
            <div className="panel-body">
              <p className="look-note">판이 끝나면 세 칸이 새로 들어와요. 도토리로는 다시 굴리거나 레벨을 살 수 없어요.</p>
              {shelfReserve(village) && (
                <p className="shelf-reserve" id="shelf-reserve">
                  🏗️ 다음 건물({BUILDINGS[shelfReserve(village)!.kind as keyof typeof BUILDINGS].ko}) 몫 🌰 {shelfReserve(village)!.cost}{shelfReserve(village)!.star ? ` · ✨ ${shelfReserve(village)!.star}` : ''}은 남겨 둬요. 매대에 쓸 수 있는 도토리 {Math.max(0, village.coins - shelfReserve(village)!.cost)}개{shelfReserve(village)!.star ? ` · 별가루 ${Math.max(0, (col?.dust ?? 0) - shelfReserve(village)!.star)}개` : ''}.
                </p>
              )}
              <div className="shelf-slots">
                {village.shelf.slots.map((s: any, i: number) => {
                  const p = PROPS[s.kind as keyof typeof PROPS];
                  const price = PROP_PRICE[p.tier];
                  return (
                    <div className={`shelf-slot tier-${p.tier}`} key={i} data-slot={i} data-kind={s.kind}>
                      <span className="shelf-icon">{p.icon}</span>
                      <b>{p.ko}</b>
                      <span className={`shelf-tier tier-${p.tier}`}>{TIER_KO[p.tier]}</span>
                      {s.stock > 0 ? (
                        <button
                          type="button"
                          className="hud-btn shelf-buy"
                          disabled={village.coins - price < (shelfReserve(village)?.cost ?? 0) || (PROP_STAR[p.tier] > 0 && (col?.dust ?? 0) - PROP_STAR[p.tier] < (shelfReserve(village)?.star ?? 0))}
                          onClick={() => {
                            const v = loadVillage();
                            const wallet = loadCollection();
                            const why = buyProp(v, i, wallet);
                            if (why) { if (why === 'star' || why === 'reserve') setNote(why === 'star' ? `별가루가 ✨${PROP_STAR[p.tier]} 필요해요. 체스에서 이기거나 큰 말을 잡으면 생겨요.` : '다음 건물 몫은 남겨 둬요.'); return; }
                            if (PROP_STAR[p.tier]) { saveCollection(wallet); setCol(wallet); }
                            commit(v);
                            setNote(`${p.ko}${josa(p.ko, '을', '를')} 샀어요. 보관함에서 놓을 칸을 고르세요.`);
                          }}
                        >
                          🌰 {price}{PROP_STAR[p.tier] ? ` + ✨${PROP_STAR[p.tier]}` : ''}
                        </button>
                      ) : null}
                      {s.stock > 0 ? (
                        <small className="shelf-stock">남은 {s.stock}개</small>
                      ) : (
                        <span className="shelf-out">다음 판 뒤 입고</span>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="shelf-odds" id="shelf-odds">
                이 레벨의 확률: {SHELF_ODDS[shelfLevel(village) - 1].map((w: number, t: number) => `${TIER_KO[t + 1]} ${w}%`).join(' · ')}
                {shelfLevel(village) < SHELF_LEVEL_MAX ? ` — 두 판마다 1점이 쌓여요(${village.shelf.xp}/${SHELF_XP[village.shelf.lv - 1]}점), 또는 🏆 꾸밈 점수로도 올라요${nextScoreLevel(village) ? `(${nextScoreLevel(village)!.need}점 더 모으면 Lv.${nextScoreLevel(village)!.level})` : ''}.` : ' — 가장 높은 레벨이에요.'}
              </p>
              <div className="shelf-stash" id="shelf-stash">
                <b>보관함</b>
                {Object.keys(village.stash || {}).length === 0 && <span> 비어 있어요.</span>}
                {Object.entries(village.stash || {}).map(([kind, n]: [string, any]) => (
                  <button
                    key={kind}
                    type="button"
                    className="hud-btn"
                    data-stash={kind}
                    onClick={() => {
                      setShelfOpen(false);
                      setSelected(null);
                      setPicking(`prop:${kind}`);
                      setNote(`${PROPS[kind as keyof typeof PROPS].ko}${josa(PROPS[kind as keyof typeof PROPS].ko, '을', '를')} 놓을 칸을 누르세요.${village && propSpots(village).length ? ' 금색 칸은 길 옆 · 문 앞이에요.' : ''}`);
                    }}
                  >
                    {PROPS[kind as keyof typeof PROPS].icon} {PROPS[kind as keyof typeof PROPS].ko} ×{n} 놓기
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {cert && (
        <div className="panel-overlay" role="dialog" aria-modal="true" onClick={closeCert}>
          <div className="cert-view" id="cert-view" onClick={(e) => e.stopPropagation()}>
            <img src={cert.url} alt="영주 증명서" />
            <div className="cert-actions">
              {canShare(cert.file) && <button type="button" className="hud-btn" id="cert-share" onClick={() => shareCert(cert.file)}>📤 공유하기</button>}
              <a className="hud-btn" id="cert-save" href={cert.url} download={cert.file.name}>💾 저장하기</a>
              <button type="button" className="hud-btn" onClick={closeCert}>닫기</button>
            </div>
            <small>사진에는 섬과 기록만 담깁니다. 말 이름은 넣지 않아요.</small>
          </div>
        </div>
      )}

      {marks && (
        <div className="panel-overlay" role="dialog" aria-modal="true" onClick={() => setMarks(null)}>
          <div className="panel-card marks-panel" id="marks-panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div className="panel-title"><span>🏅</span><span>표식</span></div>
              <button type="button" className="panel-close" onClick={() => setMarks(null)}>✕</button>
            </div>
            <div className="panel-body">
              <p className="look-note">표식은 플레이로만 얻습니다. 상점에서 팔지 않아요.</p>
              {marks.map((m) => (
                <div className={`mark-row${m.earned ? ' earned' : ''}`} key={m.id} data-mark={m.id}>
                  <span className="mark-icon">{m.earned ? m.icon : '🔒'}</span>
                  <div className="mark-text">
                    <b>{m.name}</b> <small>{m.have}/{m.need}</small>
                    <div className="mark-bar"><i style={{ width: `${Math.min(100, (100 * m.have) / Math.max(1, m.need))}%` }} /></div>
                    <div className="mark-how">{m.how}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {photos && (
        <div className="village-album" id="island-album">
          {photos.length === 0 && <span>섬을 완성하면 여기에 사진이 남습니다.</span>}
          {photos.map((p: any) => (
            <figure key={p.island}><img src={p.photo} alt={`${p.island}번째 섬`} /><figcaption>{p.island}번째 섬 · {p.games}판</figcaption></figure>
          ))}
        </div>
      )}

      {building && col && (
        <div className="village-panel" id="village-panel">
          <div className="village-panel-head">
            <b>{BUILDINGS[building.kind as keyof typeof BUILDINGS].icon} {BUILDINGS[building.kind as keyof typeof BUILDINGS].ko}{building.level ? ` Lv.${building.level + 1}` : ''}</b>
            <button type="button" className="panel-close" aria-label="닫기" onClick={() => { setSelected(null); setTrying(null); }}>✕</button>
          </div>
          <p>{BUILDINGS[building.kind as keyof typeof BUILDINGS].effect}{influenceBonus(village, building) > 0 && ` · 이웃 영향 +${influenceBonus(village, building)}`}</p>
          {!building.ready && <p>🔨 다음 판이 끝나면 문을 엽니다.</p>}
          {building.ready && (
            <p>
              <button
                type="button"
                className="village-link"
                id="door-view"
                onClick={() => {
                  const api = island.current;
                  if (!api) return;
                  if (roomOpen != null) { api.room(null); setRoomOpen(null); }
                  if (door) { api.doorView(null); setDoor(null); } else { api.doorView(building.sq); setDoor(building.sq); }
                }}
              >
                {door ? '↩ 섬 전체로' : '🚪 문간 보기'}
              </button>
              {roomable && (
                <button
                  type="button"
                  className="village-link"
                  id="room-view"
                  onClick={() => {
                    const api = island.current;
                    if (!api) return;
                    if (door) { api.doorView(null); setDoor(null); }
                    if (roomOpen != null) { api.room(null); setRoomOpen(null); } else setRoomOpen(api.room(building.id));
                  }}
                >
                  {roomOpen != null ? '↩ 방 닫기' : '🛋 안 보기'}
                </button>
              )}
              {yard && <small> 마당: {yard.ko}</small>}
            </p>
          )}
          <p>
            {building.tenant ? `주민: ${RARITY_KO[tenantRarity(building.tenant)]} ${ANIMAL_KO[tenantAnimal(building.tenant)]}` : '아직 주민이 없어요. 카드를 고르면 영향권이 보입니다.'}
            {building.tenant && <button type="button" className="village-link" onClick={() => { const v = loadVillage(); moveOut(v, building.id); commit(v); setTrying(null); }}>내보내기</button>}
          </p>
          {inRoom && (
            <div className="room-tools" id="room-tools">
              <p>
                <b>🛋 방 꾸미기</b>{' '}
                <small id="room-points">⭐ 어울림 +{roomPoints(building.kind, roomNow)}</small>{' '}
                <small>{roomSel ? `${FUR[roomSel.id].ko} — 크림색 칸을 누르면 그리로 옮겨요` : '가구를 누르면 옮기고 돌릴 수 있어요'}</small>
              </p>
              <p className="room-list">
                {roomNow.map((it: any, i: number) => (
                  <button key={`r${i}`} type="button" className={`village-link${roomSel?.from === i ? ' on' : ''}`} data-room-item={i} onClick={() => setRoomSel(roomSel?.from === i ? null : { from: i, id: it.id, r: it.r || 0 })}>
                    {FUR[it.id].ko}{FUR[it.id].room !== building.kind ? ' (다른 방)' : ''}
                  </button>
                ))}
                {Object.entries(sanitizeFurniture(village?.furniture)).map(([id, n]) => (
                  <button key={`p${id}`} type="button" className={`village-link${roomSel?.from === 'pouch' && roomSel.id === id ? ' on' : ''}`} data-room-pouch={id} onClick={() => setRoomSel({ from: 'pouch', id, r: 0 })}>
                    📦 {FUR[id].ko} ×{n as number}
                  </button>
                ))}
              </p>
              {building.tenant && (() => {
                const job = (JOBS as any)[tenantAnimal(building.tenant)];
                const fav = job && (FAVORITE as any)[job.id];
                if (!fav) return null;
                const here = favoriteIn(roomNow, job.id) >= 0;
                return (
                  <p id="room-favorite">
                    <small>💛 {ANIMAL_KO[tenantAnimal(building.tenant)]}({job.ko})의 단골 가구: {FUR[fav].ko} — {here ? '방에 있어서 가끔 신나 해요' : '이 방에 두면 좋아해요(어느 방 가구든 놓을 수 있어요)'}</small>
                  </p>
                );
              })()}
              <p className="room-craft" id="room-craft">
                <small>🔨 공방에서 만들기{village?.workshop ? ` · 부품 ${village.workshop.parts}` : ''}</small>{' '}
                {!village?.workshop && <small>— 공방을 받으면 이 방의 가구를 만들 수 있어요.</small>}
                <small> 이 방 목록의 가구는 꾸밈 점수(흔함 +5 · 고급 +10, 처음 가구 몫 빼고)를 받아요. 다른 방 가구는 점수 없이 꾸밈만.</small>{' '}
                {village?.workshop && craftableFor(building.kind).map((id: string) => {
                  const cost = furnitureCost(id)!;
                  const reserve = shelfReserve(village)?.cost ?? 0;
                  const short = village.workshop.parts < cost.parts ? `부품 ${cost.parts}` : village.coins < cost.coins || (cost.coins > 0 && village.coins - cost.coins < reserve) ? `🌰 ${cost.coins}` : '';
                  return (
                    <button key={`c${id}`} type="button" className={`village-link${short ? ' off' : ''}`} data-room-craft={id} disabled={Boolean(short)} title={short ? `${short} 모자라요` : ''} onClick={() => {
                      const v = loadVillage();
                      const why = craftFurniture(v, id, { reserve: shelfReserve(v)?.cost ?? 0 });
                      if (why) { setNote(why === 'reserve' ? '다음 건물 몫 도토리는 남겨 둬요.' : '아직 만들 수 없어요.'); return; }
                      commit(v);
                      sfx.play('clap');
                      setNote(`${FUR[id].ko}${josa(FUR[id].ko, '을', '를')} 만들었어요. 주머니에서 골라 놓아 보세요.`);
                      setRoomSel({ from: 'pouch', id, r: 0 });
                    }}>
                      {FUR[id].ko} <small>(부품 {cost.parts}{cost.coins ? ` · 🌰 ${cost.coins}` : ''})</small>
                    </button>
                  );
                })}
              </p>
              {roomSel && (
                <p>
                  <button type="button" className="village-link" id="room-rotate" onClick={rotateSel}>↻ 돌리기</button>{' '}
                  {roomSel.from !== 'pouch' && !FUR[roomSel.id].fixed && <button type="button" className="village-link" id="room-store" onClick={storeSel}>📦 치우기</button>}{' '}
                  <button type="button" className="village-link" onClick={() => setRoomSel(null)}>그만</button>
                </p>
              )}
            </div>
          )}
          {owned.length === 0 && <p>대국에서 말을 잡으면 주민 카드가 생깁니다.</p>}
          <div className="village-residents">
            {owned.map((id) => {
              const why = reason(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`village-resident${trying === id ? ' on' : ''}${why ? ' off' : ''}`}
                  data-card={id}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') setTrying(id); }}
                  onPointerLeave={(e) => { if (e.pointerType === 'mouse') setTrying(null); }}
                  onClick={() => {
                    if (why) {
                      setTrying(id);
                      return;
                    }
                    const v = loadVillage();
                    moveIn(v, loadCollection(), building.id, id);
                    commit(v);
                    const who = ANIMAL_KO[tenantAnimal(id)];
                    setNote(`${who}${josa(who, '이', '가')} 입주했어요. 영향권: ${SHAPE_KO[tenantAnimal(id)]}`);
                  }}
                >
                  <CardFace animal={tenantAnimal(id)} rarity={tenantRarity(id)} lang={lang} size="sm" />
                  {why && <small>{why}</small>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {done && !building && !viewing && (
        <button
          type="button"
          className="village-toast island-done"
          id="island-done"
          onClick={() => {
            const v = loadVillage();
            if (v.arch?.current === LAST_THEME) {
              const shot = island.current?.photo();
              if (shot && !v.arch.finished) addIslandPhoto({ island: v.island, games: v.games, photo: shot });
              if (finishArch(v.arch, v)) { commit(v); sfx.play('mate'); setNote('👑 군도를 완성했어요! 일곱 섬이 모두 바다 지도에 남았어요.'); }
              setMapOpen('look');
              return;
            }
            setMapOpen('choose');
          }}
        >
          {village?.arch?.current === LAST_THEME ? (village.arch.finished ? '🗺 완성한 군도 보기' : '👑 왕관 섬 완성! 군도를 끝내기') : '📷 섬 완성! 지도에서 다음 섬 고르기'}
        </button>
      )}

      {/* 명소 진행 줄은 섬을 다 지은 뒤에도 보인다 — 명소 값(150)은 보통 여덟 채를 다 지은 뒤에야 모인다(12-07 이어받기, 봇 시뮬) */}
      {!building && !viewing && village?.landmark && (
        <div className="village-landmark" id="village-landmark" data-stage={village.landmark.stage}>
          {(() => {
            const m = village.landmark;
            const name = LANDMARKS[m.animal as keyof typeof LANDMARKS]?.ko || '명소';
            if (m.stage >= LANDMARK_STAGES) return `🗼 ${name} 완성! · 꾸밈 점수 +${m.stage * 20}`;
            const now = m.stage > 0 ? `${LANDMARK_STAGE_KO[m.stage]}까지 올림 (${m.stage}/${LANDMARK_STAGES})` : '자리를 정함 (0/3)';
            return `🗼 ${name} — ${now} · 다음 판이 끝나면 ${LANDMARK_STAGE_KO[m.stage + 1]}`;
          })()}
        </div>
      )}

      {/* 섬을 다 지은 뒤에는 짓기 목록이 비므로 명소 단추만 남는다 */}
      {!building && !viewing && (!done || (village && !village.landmark)) && (
        <div className={`village-build${done ? ' after-done' : ''}`} id="village-build">
          {Object.entries(BUILDINGS).filter(([id]) => !village?.built.some((b: any) => b.kind === id)).map(([id, b]) => {
            const blocked = village ? buildBlocked(village, id, '', col) : 'busy';
            return (
              <button
                key={id}
                type="button"
                data-kind={id}
                className={`village-build-btn${picking === id ? ' active' : ''}`}
                disabled={Boolean(blocked)}
                title={blocked === 'star' ? `${b.effect} — 별가루가 ✨${buildingStar(id)} 필요해요(지금 ${col?.dust ?? 0}). 체스에서 이기거나 큰 말을 잡으면 생겨요.` : b.effect}
                onClick={() => { setPicking(picking === id ? null : id); setNote(picking === id ? '' : `지을 칸을 누르세요.${village && helpSquares(village, id).length ? ' 금색 칸은 이웃 일꾼이 도와요.' : ''}`); }}
              >
                <img className="b-thumb" src={`./packs/legend/ui/town/${id}.webp`} alt="" />
                <span>{lang === 'en' ? b.en : b.ko}</span>
                <small>🌰 {village ? buildingCost(village, id) : b.cost}{buildingStar(id) ? <span className={`b-star${blocked === 'star' ? ' short' : ''}`}> + ✨{buildingStar(id)}</span> : null}{b.minRarity > 0 ? ` · ${RARITY_KO[b.minRarity]}` : ''}</small>
              </button>
            );
          })}
          {village && !village.landmark && Object.keys(LANDMARK_MODELS).map((animal) => {
            const blocked = landmarkBlocked(village, animal);
            const pick = `landmark:${animal}`;
            const name = LANDMARKS[animal as keyof typeof LANDMARKS].ko;
            return (
              <button
                key={pick}
                type="button"
                data-kind={pick}
                className={`village-build-btn landmark${picking === pick ? ' active' : ''}`}
                disabled={Boolean(blocked)}
                title={blocked === 'builder' ? `장인(${RARITY_KO[3]}) ${ANIMAL_KO[animal as keyof typeof ANIMAL_KO] || animal}가 섬에 살면 지을 수 있어요` : '판이 끝날 때마다 한 층씩 올라가요(3판)'}
                onClick={() => { setPicking(picking === pick ? null : pick); setNote(picking === pick ? '' : `${name}${josa(name, '을', '를')} 세울 칸을 누르세요. 세 판에 걸쳐 올라갑니다.`); }}
              >
                <span className="b-thumb landmark-icon" aria-hidden="true">🗼</span>
                <span>{name}</span>
                <small>🌰 {landmarkCost(village)} · {blocked === 'builder' ? `장인 ${ANIMAL_KO[animal as keyof typeof ANIMAL_KO] || animal} 필요` : '3판'}</small>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
