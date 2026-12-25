import { useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfx.js';
import { freeRewind, opponentStage } from './rivalLadder.js';
import { fxSettings } from '../fx/settings.js';
import CardFace, { ANIMAL_EN, ANIMAL_KO, RARITY_EN, RARITY_KO } from './CardFace';
import {
  ANIMALS, ANIMAL_OF, DROP_TABLE, HERO, HERO_GUARANTEE, MERGE_COST, RARE, RARE_GUARANTEE, RARITIES, UNLOCK_GAMES,
  albumProgress, howToGet, nextGoal, awardCard, buyShelfSlot, cardId, checkCard, closePouch, consolationCard, mergeCard, mergeList, newPouch, withPouch,
  seededRoll, shelfPrice, sparesOf, stardustDeeds, toggleShelf
} from './economy.js';
import { MISSION_ACORNS, raceStep, sharedMission } from './missions.js';
import { bountyMarks, bountyStep, newBounty } from './bounty.js';
import { STAMPS, STAMP_ACORNS, stampById, stampsOf } from './stamps.js';
import { RALLY_ACORNS, newRally, rallyStep } from './rally.js';
import { noteQueue } from './noteQueue.js';
import { TALLY_STEP_MS, acornTally, runningTotal, tallyPitch } from './acornTally.js';
import { QUEST_ACORNS, TIERS, dayNumber, questById, questStep, refreshQuests, sanitizeQuests, swapQuest } from './quests.js';
import { loadVillage, payMissionAcorns } from '../village/store';
import { clearPouch, loadCollection, loadPouch, loadQuestsRaw, logGame, readPlaylog, saveCollection, savePouch, saveQuests } from './store';

// Cards wait out the blow (the 0.55s delay on .card-fly), so they never cover the hit they came from.
const FLY_MS = 1450;
const SHOW_MS = 2050;
const MERGE_MS = 1100;

type Won = { id: string; animal: string; rarity: number; fresh: boolean; check?: boolean };
type Fly = Won & { key: number; x: number; y: number };
type Game = {
  id: number; puzzle: boolean; contract: boolean; lastPly: number; won: Won[]; started: number; captures: number;
  mission: any; missionState: string | null; quest: string | null; boost: boolean; ply: number;
  bounty: { on: Record<string, number> } | null; bountyAcorns: number; stampsOn: boolean; stampAcorns: number; questAcorns: number;
  rally: { active: string | null; offered: number; done: number } | null; rallyAcorns: number; scout: number; rewind: number; usedScout: boolean; usedRewind: boolean;
};
const freshGame = (id: number): Game => ({
  id, puzzle: false, contract: false, lastPly: 0, won: [], started: Date.now(), captures: 0,
  mission: null, missionState: null, quest: null, boost: false, ply: 0, bounty: null, bountyAcorns: 0, stampsOn: false, stampAcorns: 0, questAcorns: 0, rally: null, rallyAcorns: 0, scout: 0, rewind: 0, usedScout: false, usedRewind: false
});
const engine = () => (window as any).wizardChess;
// chess.js piece letters to the engine's piece names (the bounty notes name the animal).
const PIECE_OF: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

import { josa } from '../shared/ko.js';

// 카드를 끈 사람의 연습 판(별가루를 주지 않는다) — 판 시작 신호만 연습인지 알려 준다
let puzzleGameId = -1;
// 별가루를 받은 까닭 한 줄(ME-1) — 「별가루가 왜 생겼지?」에 답한다
const STAR_WHY: Record<string, string> = { win: '이김', big: '큰 말 잡기', mate: '메이트', task: '의뢰' };
const starText = (closed: any, en: boolean) => {
  const st = closed.star;
  const why = [...st.deeds.map((k: string) => (en ? k : STAR_WHY[k])), st.pity && (en ? 'steady' : '꾸준히 둔 판'), st.overflow && (en ? 'cards' : '남는 카드') + ' ' + st.overflow].filter(Boolean).join(' · ');
  return `✨ ${en ? 'Stardust' : '별가루'} +${closed.dust} — ${why}`;
};
const objectParticle = (word: string) => josa(word, '을', '를');

// Today's quests from the save, brought up to the device's day (quests.js). Rolls come from the day, not the game.
function todayQuests() {
  const today = dayNumber();
  return refreshQuests(sanitizeQuests(loadQuestsRaw()), today, (tier: string) => seededRoll(today, `quest-${tier}`, 0));
}

// The end-of-game pouch flips one card at a time and the whole row is done within this many milliseconds.
const REVEAL_MS = 3000;
const REVEAL_MAX = 10;

// Listens to the chess engine, pays cards and shows them. The engine only reports what happened on the board.
export default function CardLayer({ open, onOpen, onClose, lang }: { open: boolean; onOpen: () => void; onClose: () => void; lang: 'ko' | 'en' }) {
  const game = useRef<Game>(freshGame(0));
  const flyKey = useRef(0);
  const [flies, setFlies] = useState<Fly[]>([]);
  const [count, setCount] = useState(0);
  const [result, setResult] = useState<Won[] | null>(null);
  const [reveal, setReveal] = useState<Won[] | null>(null);
  // DR-1b: this game's acorns, counted in one line at a time on the end-of-game pouch. `shown` grows on a timer; a tap ends it.
  const [tally, setTally] = useState<{ items: { key: string; n: number; ko: string; en: string }[]; total: number } | null>(null);
  const [tallyShown, setTallyShown] = useState(0);
  const [col, setCol] = useState<any>(() => loadCollection());
  const [merged, setMerged] = useState<Won[] | null>(null);
  const [odds, setOdds] = useState(false);
  const [howTo, setHowTo] = useState<{ animal: string; rarity: number } | null>(null);
  const [inspect, setInspect] = useState<{ animal: string; rarity: number } | null>(null);
  const [mission, setMission] = useState<{ m: any; state: string | null } | null>(null);
  const [ply, setPly] = useState(0);
  const [bountyWon, setBountyWon] = useState(0);
  const [rallyGoal, setRallyGoal] = useState<{ ko: string; en: string } | null>(null);
  const [quests, setQuests] = useState<any>(() => todayQuests());
  const [playing, setPlaying] = useState(false);
  const [skills, setSkills] = useState({ scout: 0, rewind: 0 });
  const [note, setNote] = useState('');
  const en = lang === 'en';

  // Notes wait in line (cards/noteQueue.js): one move can bring a mission, a bounty, a quest and a comeback note at once.
  const notes = useRef<ReturnType<typeof noteQueue> | null>(null);
  if (!notes.current) notes.current = noteQueue({ show: (text: string) => setNote(text) });
  const say = (text: string, ms = 2400) => notes.current!.say(text, ms);
  // 다른 화면 조각(RivalLadder 등)이 같은 알림 줄을 쓴다: window 사건 `gamenote` {ko, en, ms}.
  useEffect(() => {
    const onNote = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      const text = (en ? d.en : d.ko) || d.ko;
      if (text) notes.current!.say(text, d.ms || 2400, Boolean(d.urgent));
    };
    window.addEventListener('gamenote', onNote);
    return () => window.removeEventListener('gamenote', onNote);
  }, [en]);

  // One game event into today's quests; a finished quest pays its acorns with the game.
  const feedQuest = (event: any) => {
    const g = game.current;
    if (!g.stampsOn || !fxSettings().quests) return;
    const { state, finished } = questStep(todayQuests(), event);
    saveQuests(state);
    setQuests(state);
    for (const f of finished) {
      const reward = QUEST_ACORNS[f.tier as keyof typeof QUEST_ACORNS];
      g.questAcorns += reward;
      const q = questById(f.id)!;
      say(en ? `✅ Quest done: ${q.en}! +${reward} acorns when the game ends` : `✅ 퀘스트 완료: ${q.ko}! 판이 끝나면 도토리 +${reward}`, 3200);
    }
  };
  const onSwapQuest = (i: number) => {
    const today = dayNumber();
    const next = swapQuest(todayQuests(), i, today, seededRoll(today, `swap-${TIERS[i]}`, Date.now() % 997));
    if (next) { saveQuests(next); setQuests(next); }
  };

  const startGame = (id: number) => {
    if (game.current.id === id) return;
    game.current = freshGame(id);
    setCount(0);
    setResult(null);
    setReveal(null);
    setMission(null);
    setPly(0);
    setBountyWon(0);
    setRallyGoal(null);
    engine()?.setBountyMarks?.([]);
    setSkills({ scout: 0, rewind: 0 });
  };

  const syncSkills = () => {
    const g = game.current;
    setSkills({ scout: g.usedScout ? 0 : g.scout, rewind: g.usedRewind ? 0 : g.rewind });
  };

  const show = (card: Won, x = 50, y = 50) => {
    const key = (flyKey.current += 1);
    const hold = card.rarity >= RARE ? SHOW_MS : FLY_MS;
    setFlies((f) => [...f, { ...card, key, x, y }]);
    setTimeout(() => setFlies((f) => f.filter((c) => c.key !== key)), hold);
    if (card.rarity === HERO) sfx.play('mate');
    else if (card.rarity >= RARE) sfx.play('promote');
  };

  const pay = (type: string | null, roll: number, x?: number, y?: number, options?: { floor?: number; boost?: boolean }) => {
    // The card goes into this game's pouch; the album gets it when the game ends (economy.js commitPouch).
    const held = loadPouch();
    const pouch = held && held.gameId === game.current.id ? held : newPouch(game.current.id);
    const preview = withPouch(loadCollection(), pouch);
    const card = type === 'check' ? checkCard(preview) : type ? awardCard(preview, type, roll, options) : consolationCard(preview, roll);
    pouch.cards.push(card);
    savePouch(pouch);
    game.current.won.push(card);
    setCount(game.current.won.length);
    show(card, x, y);
    return card;
  };

  // The shared race (mission round 2026-11-05): 'done' when the player's side takes it first, 'lost' when the other
  // side does. Taking it pays acorns with the game; the other side taking it costs nothing and changes no card odds.
  const settleMission = (state: string | null) => {
    const g = game.current;
    if (!state || !g.mission || g.missionState) return;
    g.missionState = state;
    setMission({ m: g.mission, state });
    if (state === 'done') say(en ? `Mission taken! +${MISSION_ACORNS} acorns when the game ends.` : `미션을 먼저 해냈어요! 판이 끝나면 도토리 +${MISSION_ACORNS}`, 3200);
    if (state === 'done') feedQuest({ kind: 'mission' });
    else say(en ? 'The other side got the mission first.' : '이번 미션은 상대가 먼저 했어요.', 2600);
  };

  useEffect(() => {
    const onCapture = (e: Event) => {
      if (!fxSettings().cards) return;
      const d = (e as CustomEvent).detail;
      startGame(d.gameId);
      const g = game.current;
      // 연습 문제는 정산이 없다 — 카드도 주지 않는다(날아가는 카드를 보여 주고 버리지 않는다).
      if (g.puzzle) return;
      // A taken-back move and its replay share a move number, so a capture pays only once.
      if (!d.byPlayer || d.ply <= g.lastPly) return;
      g.lastPly = d.ply;
      if (d.type === g.quest) setMission((m) => m && { ...m, state: 'done' });
      g.captures += 1;
      const card = pay(d.type, seededRoll(d.gameId, 'capture', d.ply), d.x, d.y, { boost: g.boost });
      g.boost = false;
      if (loadCollection().games >= UNLOCK_GAMES) {
        if (card.animal === 'meerkat') g.scout = 1;
        if (card.rarity >= 1) g.rewind = 1;
        syncSkills();
      }
    };
    const onStarted = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d.resumed && !d.puzzle) say(en ? 'Picking up the last game where you left it.' : '지난 판을 이어서 둡니다.', 6000);
      // A pouch from any other game was left unfinished: those cards are not kept.
      const held = loadPouch();
      if (held && held.gameId !== d.gameId) clearPouch();
      if (d.puzzle) puzzleGameId = d.gameId;
      if (!fxSettings().cards) return;
      startGame(d.gameId);
      if (d.puzzle) { game.current.puzzle = true; setPlaying(false); return; }
      // FN-3: 첫 5판과 연습 단계(쉬움 상대)에서는 되감기 1번이 공짜로 있다.
      {
        const rival = engine()?.getRivalCatalog?.()?.rivals?.find((r: any) => r.id === d.rivalId) || null;
        if (freeRewind(loadCollection().games, opponentStage(loadCollection().games, rival))) {
          game.current.rewind = 1;
          syncSkills();
        }
      }
      if (d.resumed && held?.gameId === d.gameId) {
        game.current.won = [...held.cards];
        setCount(held.cards.length);
      }
      // 왕관 계약전 판에서는 부가 목표를 끈다(냉정 평가 2026-11-19 1단계): 미션 · 현상금 · 반격 목표 · 기술 도장 · 마을의 부탁이
      // 계약의 세 표적과 같은 자리(「지금 무엇을 잡을까」)를 다툰다. 판 중에 볼 목표는 계약 하나다. 카드와 일일 퀘스트 진행은 그대로.
      if (d.contract) { game.current.contract = true; setPlaying(true); return; }
      // Once a village resident is asking, its request replaces the card mission.
      const quest = loadVillage().quest;
      if (quest) {
        game.current.quest = quest.piece;
        setMission({ m: { ko: `마을의 부탁: ${ANIMAL_KO[ANIMAL_OF[quest.piece as keyof typeof ANIMAL_OF]]} 잡기`, en: `Village request: capture a ${ANIMAL_EN[ANIMAL_OF[quest.piece as keyof typeof ANIMAL_OF]].toLowerCase()}` }, state: null });
      } else if (!d.resumed && loadCollection().games >= UNLOCK_GAMES) {
        // One mission, the same for both sides, from the game's own seed: nothing to pick before the first move.
        game.current.mission = sharedMission(seededRoll(d.gameId, 'shared', 0));
        setMission({ m: game.current.mission, state: null });
      }
      // Bounty pieces come with the missions (after the first games), and start fresh with every new game.
      if (!d.resumed && loadCollection().games >= UNLOCK_GAMES) game.current.bounty = newBounty();
      // Comeback goals (OL-6 ③) come with them; a resumed game starts them afresh.
      if (loadCollection().games >= UNLOCK_GAMES) game.current.rally = newRally();
      game.current.stampsOn = loadCollection().games >= UNLOCK_GAMES;
      setPlaying(true);
    };
    const onMoved = (e: Event) => {
      const d = (e as CustomEvent).detail;
      const g = game.current;
      if (g.id === d.gameId) {
        g.ply = d.ply;
        setPly(d.ply);
        if (d.byPlayer && d.move) feedQuest({ kind: 'move', move: d.move });
        const took = g.mission && !g.missionState && raceStep(g.mission, d.move);
        if (took) settleMission(d.byPlayer ? 'done' : 'lost');
        // Technique stamps (OL-2): the player's named moves go into the album at once; a first one pays acorns at the end.
        if (g.stampsOn && d.byPlayer && d.move) {
          const got = stampsOf(d.move);
          if (got.length) {
            const c = loadCollection();
            const fresh = got.filter((id) => !c.stamps[id]);
            for (const id of got) c.stamps[id] = (c.stamps[id] || 0) + 1;
            for (const id of got) feedQuest({ kind: 'stamp', id });
            saveCollection(c);
            setCol(c);
            if (fresh.length) {
              g.stampAcorns += STAMP_ACORNS * fresh.length;
              const s = stampById(fresh[0])!;
              say(en ? `🏅 New technique: ${s.en}! +${STAMP_ACORNS} acorns when the game ends` : `🏅 새 기술 도장: ${s.ko}! 판이 끝나면 도토리 +${STAMP_ACORNS}`, 3400);
            }
          }
        }
        if (g.bounty && d.move) {
          const { claimed, marked } = bountyStep(g.bounty, d.move);
          engine()?.setBountyMarks?.(bountyMarks(g.bounty));
          const name = (letter: string) => names[ANIMAL_OF[PIECE_OF[letter] as keyof typeof ANIMAL_OF] as keyof typeof names] || '';
          if (claimed && d.byPlayer) {
            g.bountyAcorns += claimed.acorns;
            feedQuest({ kind: 'bounty' });
            setBountyWon(g.bountyAcorns);
            say(en ? `💰 Bounty! +${claimed.acorns} acorns when the game ends` : `💰 현상금! 판이 끝나면 도토리 +${claimed.acorns}`, 2800);
          } else if (claimed) say(en ? 'They took your 💰 piece.' : `내 💰 ${name(d.move.captured)}${objectParticle(name(d.move.captured))} 상대가 잡았어요.`, 2400);
          else if (marked) say(d.byPlayer
            ? (en ? 'Your piece now wears a 💰 — guard it!' : `내 ${name(d.move.piece)}에 💰 현상금이 붙었어요. 지켜요!`)
            : (en ? 'A 💰 on their piece: take it for acorns!' : `상대 ${name(d.move.piece)}에 💰 현상금! 잡으면 도토리`), 2600);
        }
      }
      // Comeback goals (OL-6 ③): well behind on material, the player alone gets one small goal. While one shows,
      // the strip drops the 💰 chip (plan N5: one comeback lever at a time). Nothing says how far behind.
      if (g.id === d.gameId && g.rally && d.move?.after) {
        const me = d.byPlayer ? d.move.color : (d.move.color === 'w' ? 'b' : 'w');
        const { state, offered, done } = rallyStep(g.rally, d.move, me);
        g.rally = state;
        if (done) {
          g.rallyAcorns += RALLY_ACORNS;
          setRallyGoal(null);
          say(en ? `🔥 Comeback done: ${done.en}! +${RALLY_ACORNS} acorns when the game ends` : `🔥 반격 성공: ${done.ko}! 판이 끝나면 도토리 +${RALLY_ACORNS}`, 3000);
        } else if (offered) {
          setRallyGoal({ ko: offered.ko, en: offered.en });
          say(en ? `🔥 Comeback goal: ${offered.en} → +${RALLY_ACORNS} acorns` : `🔥 반격 목표: ${offered.ko} → 도토리 +${RALLY_ACORNS}`, 3000);
        }
      }
      // The first check the player gives pays the lion common, once per game (a resumed pouch remembers it).
      if (d.byPlayer && d.check && fxSettings().cards) {
        startGame(d.gameId);
        if (!game.current.puzzle && !game.current.won.some((c: any) => c.check)) pay('check', 0, 50, 30);
      }
    };
    // contract=true: 왕관 계약전 한 판(contractfinished). 카드는 보통 판과 같이 주고(이기면 사자 카드, 빈손이면 위로 카드),
    // 판 수와 일일 퀘스트의 「판 끝」은 올리지 않는다. 이긴·진 도토리는 계약전 결과 상자가 따로 적으므로 집계 줄에서 뺀다.
    const onFinished = (e: Event, contract = false) => {
      const d = (e as CustomEvent).detail;
      if (!fxSettings().cards) {
        // 카드를 꺼도 별가루(섬의 관문 재화)는 판에서 한 일로 받는다 — 아니면 상위 건물이 영영 막힌다(ME-1). 판 수 · 카드는 그대로.
        const c = loadCollection();
        if (d.gameId === puzzleGameId || c.settled.includes(d.gameId >>> 0)) return;
        const closed = closePouch(c, null, d.gameId, false, stardustDeeds({ result: d.resigned ? 'loss' : d.result, moves: d.moves, color: d.color || 'w' }));
        saveCollection(c);
        if (closed?.dust) say(starText(closed, en), 3200);
        return;
      }
      if (loadCollection().settled.includes(d.gameId >>> 0)) return;
      startGame(d.gameId);
      if (game.current.puzzle) return;
      // 잭팟 판(세 칸이 다 같은 말)을 이기면 사자 카드가 희귀 이상이다.
      if (d.result === 'win') pay('king', seededRoll(d.gameId, 'mate', 0), undefined, undefined, contract && d.jackpot ? { floor: RARE } : undefined);
      if (!game.current.won.length) pay(null, seededRoll(d.gameId, 'comfort', 0));
      const g = game.current;
      const saved = loadCollection();
      // 별가루(ME-1): 이김 · 룩이나 퀸 잡기 · 메이트 · 의뢰(미션 · 현상금 · 반격 · 오늘의 퀘스트)마다 1, 판당 최대 3
      const task = g.missionState === 'done' || g.bountyAcorns > 0 || g.rallyAcorns > 0 || g.questAcorns > 0;
      const deeds = stardustDeeds({ result: d.resigned ? 'loss' : d.result, moves: d.moves, color: d.color || 'w', task });
      const closed = closePouch(saved, loadPouch(), d.gameId, !contract, deeds);
      clearPouch();
      saveCollection(saved);
      setCol(saved);
      if (closed?.dust) say(starText(closed, en), 3200);
      if (d.result && !contract) feedQuest({ kind: 'end', result: d.result });
      const extra = (g.missionState === 'done' ? MISSION_ACORNS : 0) + g.bountyAcorns + g.stampAcorns + g.questAcorns + g.rallyAcorns;
      if (extra) payMissionAcorns(extra);
      setTally(acornTally({ result: contract ? null : d.result, mission: g.missionState === 'done' ? MISSION_ACORNS : 0, bounty: g.bountyAcorns, stamps: g.stampAcorns, quests: g.questAcorns, rally: g.rallyAcorns }));
      setTallyShown(0);
      engine()?.setBountyMarks?.([]);
      setPlaying(false);
      setRallyGoal(null);
      setResult([...g.won]);
      setReveal([...g.won]);
      setSkills({ scout: 0, rewind: 0 });
      logGame({
        type: contract ? 'contract' : 'game', at: new Date().toISOString(), gameId: d.gameId, rivalId: d.rivalId || null, color: d.color || null, result: d.result, seconds: Math.round((Date.now() - g.started) / 1000),
        plies: contract ? d.plies : d.moves?.length, captures: g.captures, cards: g.won.map((c) => c.id), fresh: g.won.filter((c) => c.fresh).length,
        mission: g.mission?.id || null, missionState: g.missionState, resigned: Boolean(d.resigned),
        rally: g.rally ? { offered: g.rally.offered, done: g.rally.done } : null, usedScout: g.usedScout, usedRewind: g.usedRewind
      });
    };
    window.addEventListener('piececaptured', onCapture);
    const onContract = (e: Event) => onFinished(e, true);
    window.addEventListener('gamefinished', onFinished);
    window.addEventListener('contractfinished', onContract);
    window.addEventListener('gamestarted', onStarted);
    window.addEventListener('movelanded', onMoved);
    return () => {
      window.removeEventListener('piececaptured', onCapture);
      window.removeEventListener('gamefinished', onFinished);
      window.removeEventListener('contractfinished', onContract);
      window.removeEventListener('gamestarted', onStarted);
      window.removeEventListener('movelanded', onMoved);
    };
  }, []);

  // DR-1b: one line every TALLY_STEP_MS while the pouch is up, each a semitone higher. Reduced motion shows all at once.
  useEffect(() => {
    if (!reveal || !tally) return;
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still) { setTallyShown(tally.items.length); return; }
    if (tallyShown >= tally.items.length) return;
    const t = setTimeout(() => {
      sfx.play('button', 0, tallyPitch(tallyShown));
      setTallyShown((k) => k + 1);
    }, tallyShown === 0 ? 450 : TALLY_STEP_MS);
    return () => clearTimeout(t);
  }, [reveal, tally, tallyShown]);

  useEffect(() => {
    if (!open) return;
    setCol(loadCollection());
    setQuests(todayQuests());
    logGame({ type: 'book', at: new Date().toISOString() });
  }, [open]);

  // FN-0: 정찰·되감기를 판의 몇 번째 수에서 썼는지 판 기록에 남긴다.
  const logSkill = (kind: 'scout' | 'rewind', ply?: number) => {
    const st = engine()?.getHandBrainState?.();
    logGame({ type: 'skill', at: new Date().toISOString(), kind, gameId: st?.gameId ?? game.current.id, ply: ply ?? (st?.history?.length || 0) });
  };

  const useScout = () => {
    const found = engine()?.showThreats?.();
    if (found === undefined || found < 0) return say(en ? 'Use it on your turn.' : '내 차례에 쓸 수 있어요.');
    game.current.usedScout = true;
    logSkill('scout');
    syncSkills();
    say(found ? (en ? `${found} pieces in danger` : `위험한 말 ${found}개`) : (en ? 'All safe' : '위험한 말이 없어요'));
  };

  const useRewind = () => {
    const before = engine()?.getHandBrainState?.()?.history?.length || 0;   // 되감기 전 반수를 남긴다
    if (!engine()?.takeBackMove?.()) return say(en ? 'Use it on your turn, after a move.' : '내 차례, 수를 둔 뒤에 쓸 수 있어요.');
    game.current.usedRewind = true;
    logSkill('rewind', before);
    syncSkills();
    sfx.play('button');
  };

  const onShelf = (id: string) => {
    const fresh = loadCollection();
    if (!toggleShelf(fresh, id)) return say(en ? 'The shelf is full.' : '전시대가 찼어요.');
    saveCollection(fresh);
    setCol(fresh);
  };

  const onBuySlot = () => {
    const fresh = loadCollection();
    if (!buyShelfSlot(fresh)) return say(en ? 'Not enough stardust.' : '별가루가 모자라요.');
    saveCollection(fresh);
    setCol(fresh);
  };

  const doMerge = (animal: string, rarity: number) => {
    const fresh = loadCollection();
    const card = mergeCard(fresh, animal, rarity);
    if (!card) return;
    saveCollection(fresh);
    setCol(fresh);
    setMerged([card]);
    sfx.play('promote');
    logGame({ type: 'merge', at: new Date().toISOString(), card: card.id });
    setTimeout(() => setMerged(null), MERGE_MS);
  };

  const mergeAll = () => {
    const fresh = loadCollection();
    const made: Won[] = [];
    for (let list = mergeList(fresh); list.length; list = mergeList(fresh)) {
      made.push(mergeCard(fresh, list[0].animal, list[0].rarity) as Won);
    }
    if (!made.length) return;
    saveCollection(fresh);
    setCol(fresh);
    setMerged(made);
    sfx.play('promote');
    logGame({ type: 'merge', at: new Date().toISOString(), cards: made.map((c) => c.id) });
    setTimeout(() => setMerged(null), MERGE_MS + Math.min(800, made.length * 80));
  };

  // 카드 보기(2026-11-14): 도감의 카드를 누르면 크게 뜬다. 가진 카드끼리 앞뒤로 넘긴다.
  const ownedList = ANIMALS.flatMap((a: string) => RARITIES.map((_: string, r: number) => ({ animal: a, rarity: r }))).filter((c) => col.cards[cardId(c.animal, c.rarity)]);
  const merges = mergeList(col);
  const how = howTo ? howToGet(col, howTo.animal, howTo.rarity) : null;
  const album = albumProgress(col);
  const heroLeft = HERO_GUARANTEE - col.sinceHero;
  const rareLeft = RARE_GUARANTEE - col.sinceRare;
  const best = result?.length ? [...result].sort((a, b) => b.rarity - a.rarity)[0] : null;
  const names = en ? ANIMAL_EN : ANIMAL_KO;
  const grades = en ? RARITY_EN : RARITY_KO;

  return (
    <>
      {flies.map((c) => (
        <div key={c.key} className={`card-fly${c.rarity === HERO ? ' hero' : c.rarity >= RARE ? ' rare' : ''}`} style={{ left: `${c.x}%`, top: `${c.y}%` }}>
          <CardFace animal={c.animal} rarity={c.rarity} isNew={c.fresh} lang={lang} size={c.rarity >= RARE ? 'lg' : 'sm'} />
        </div>
      ))}

      {note && <div className="card-note">{note}</div>}

      {/* The game strip: this game's shared mission and the move number, small, out of the board's way. */}
      {playing && !open && !result && (ply > 0 || mission) && (
        <div className={`game-strip${mission?.state ? ` ${mission.state}` : ''}`} id="game-strip">
          {mission && (
            <span className="game-strip-mission" id="mission-chip">
              🎯 {en ? mission.m.en : mission.m.ko}
              {mission.state === 'done' && <b>{mission.m.hit ? (en ? ' · you first ✓' : ' · 내가 먼저 ✓') : ' ✓'}</b>}
              {mission.state === 'lost' && <b> · {en ? 'they were first' : '상대가 먼저'}</b>}
            </span>
          )}
          {rallyGoal && <span className="game-strip-rally" id="game-strip-rally">🔥 {en ? rallyGoal.en : rallyGoal.ko}</span>}
          {bountyWon > 0 && !rallyGoal && <span className="game-strip-bounty" id="game-strip-bounty">💰 +{bountyWon}</span>}
          {quests && game.current.stampsOn && fxSettings().quests && <span className="game-strip-quests" id="game-strip-quests">📋 {quests.slots.filter((q: any) => q.done).length}/3</span>}
          <span className="game-strip-ply" id="game-strip-ply">{en ? `Move ${Math.floor(ply / 2) + 1}` : `${Math.floor(ply / 2) + 1}번째 차례`}</span>
        </div>
      )}

      {(skills.scout > 0 || skills.rewind > 0) && !open && !result && (
        <div className="card-skills" id="card-skills">
          {skills.scout > 0 && <button type="button" id="skill-scout" onClick={useScout}>👀 {en ? 'Scout' : '정찰'}</button>}
          {skills.rewind > 0 && <button type="button" id="skill-rewind" onClick={useRewind}>⏳ {en ? 'Rewind' : '되감기'}</button>}
        </div>
      )}

      {count > 0 && !open && !result && (
        <button type="button" className="card-dock" id="card-dock" onClick={onOpen}>🎴 {count}</button>
      )}

      {reveal && !open && (() => {
        const shown = reveal.slice().sort((a, b) => a.rarity - b.rarity).slice(-REVEAL_MAX);
        const checks = reveal.filter((c) => c.check).length;
        const step = Math.min(350, REVEAL_MS / Math.max(1, shown.length));
        const doneAt = step * shown.length + 400;
        const goal = nextGoal(col);
        const gn = goal.animal ? `${names[goal.animal]} ${grades[goal.rarity as number]}` : '';
        const prey = goal.animal === 'lion' ? '' : names[goal.animal as string] || '';
        const goalText = {
          merge: en ? `Merge now: ${gn}` : `지금 합성하면 ${gn}`,
          spares: en ? `${gn}: ${goal.left} more spare${goal.left === 1 ? '' : 's'} to merge` : `${gn}까지 예비 ${goal.left}장`,
          rare: en ? `A rare within ${goal.left} cards` : `${goal.left}장 안에 희귀 이상`,
          capture: goal.animal === 'lion' && goal.rarity === 0
            ? (en ? `Next: ${gn} — give check` : `다음 칸: ${gn} — 킹에게 체크하면`)
            : goal.animal === 'lion'
            ? (en ? `Next: ${gn} — win by checkmate` : `다음 칸: ${gn} — 체크메이트로 이기면`)
            : (en ? `Next: ${gn} — capture a ${prey}` : `다음 칸: ${gn} — ${prey}${objectParticle(prey)} 잡으면`),
          full: en ? 'Album complete!' : '도감을 다 채웠어요!'
        }[goal.kind as 'merge' | 'spares' | 'rare' | 'capture' | 'full'];
        return (
          <div className="card-reveal" id="card-reveal" role="dialog" aria-label={en ? 'Cards from this game' : '이번 판 카드'}>
            {/* TA-1 (2026-11-04 시험 A): 사자 카드는 잡은 것이 아니라 체크로 얻은 것이라 제목과 카드에 그 이유를 적는다. */}
            <div className="card-reveal-title">
              🎒 {en ? `This game's pouch · ${reveal.length}` : `이번 판 주머니 · ${reveal.length}장`}
              {checks > 0 && <small> ({en ? `${reveal.length - checks} caught + ${checks} for check` : `잡은 ${reveal.length - checks} + 체크 ${checks}`})</small>}
            </div>
            {tally && tally.items.length > 0 && (
              <button type="button" className={`acorn-tally${tallyShown >= tally.items.length ? ' done' : ''}`} id="acorn-tally"
                onClick={() => setTallyShown(tally.items.length)} aria-label={en ? `Acorns this game: ${tally.total}` : `이번 판 도토리 ${tally.total}`}>
                <span className="acorn-tally-lines">
                  {tally.items.slice(0, tallyShown).map((x) => <span key={x.key} className="acorn-tally-line">{en ? x.en : x.ko} <b>+{x.n}</b></span>)}
                </span>
                <span className="acorn-tally-total">🌰 <b>{runningTotal(tally.items, tallyShown)}</b>{tallyShown < tally.items.length ? <small>{en ? ' tap to skip' : ' 누르면 바로'}</small> : null}</span>
              </button>
            )}
            <div className="card-reveal-row">
              {shown.map((c, i) => (
                <div key={i} className={`card-reveal-card${c.rarity === HERO ? ' hero' : c.rarity >= RARE ? ' rare' : ''}`} style={{ animationDelay: `${i * step}ms` }}>
                  <CardFace animal={c.animal} rarity={c.rarity} isNew={c.fresh} lang={lang} size="sm" />
                  {c.check && <div className="card-reveal-tag">👑 {en ? 'for check' : '체크로 얻음'}</div>}
                </div>
              ))}
              {reveal.length > shown.length && <span className="card-reveal-more">+{reveal.length - shown.length}</span>}
            </div>
            <div className="card-reveal-after" style={{ animationDelay: `${doneAt}ms` }}>
              <div className="card-reveal-gauges">
                <span>{en ? 'Rare within' : '희귀까지'} <b>{rareLeft}</b></span>
                <span>{en ? 'Hero within' : '영웅까지'} <b>{heroLeft}</b></span>
                <span>{en ? 'Album' : '도감'} <b>{album.owned}/{album.total}</b></span>
              </div>
              <div className="card-reveal-goal" id="card-reveal-goal">🎯 {goalText}</div>
              <div className="card-reveal-actions">
                <button type="button" onClick={() => { setReveal(null); onOpen(); }}>{en ? 'Open album' : '도감 열기'}</button>
                <button type="button" className="secondary" onClick={() => setReveal(null)}>{en ? 'Close' : '닫기'}</button>
              </div>
            </div>
          </div>
        );
      })()}

      {result && !reveal && !open && (
        <button type="button" className={`card-toast${merges.length ? ' ready' : ''}`} id="card-toast" onClick={onOpen}>
          🎴 {en ? `${result.length} cards` : `카드 ${result.length}장`}
          {merges.length > 0 && <b>{en ? ` · ${merges.length} ready to merge` : ` · 합성 ${merges.length}개`}</b>}
        </button>
      )}

      {open && (
        <div className="panel-overlay" role="dialog" aria-modal="true" onClick={onClose}>
          <div className="panel-card card-book" id="card-book" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div className="panel-title">
                <span>🎴</span>
                <span>{en ? 'Card album' : '카드 도감'}</span>
                <small>{album.owned}/{album.total}</small>
              </div>
              <button type="button" className="panel-close" onClick={onClose}>✕</button>
            </div>
            <div className="panel-body">
              {result && result.length > 0 && (
                <section className="card-result">
                  <h4>{en ? 'This game' : '이번 판'}</h4>
                  <div className="card-result-row">
                    {best && <CardFace animal={best.animal} rarity={best.rarity} isNew={best.fresh} lang={lang} />}
                    <ul>
                      {RARITIES.map((_, r) => {
                        const n = result.filter((c) => c.rarity === r).length;
                        return n ? <li key={r}>{grades[r]} {n}</li> : null;
                      }).reverse()}
                      <li>{en ? 'New' : '새 카드'} {result.filter((c) => c.fresh).length}</li>
                    </ul>
                  </div>
                </section>
              )}

              {merges.length > 0 && (
                <section className="card-merges">
                  <h4>{en ? `${MERGE_COST} spares make 1 of the next rarity` : `같은 카드 ${MERGE_COST}장을 합치면 다음 등급 1장`}</h4>
                  <div className="card-merge-list">
                    {merges.map((m: any) => (
                      <button key={cardId(m.animal, m.rarity)} type="button" className="card-merge-btn" onClick={() => doMerge(m.animal, m.rarity)}>
                        {names[m.animal]} {grades[m.rarity]} → {grades[m.rarity + 1]}
                      </button>
                    ))}
                    {merges.length > 1 && <button type="button" className="card-merge-btn all" onClick={mergeAll}>{en ? 'Merge all' : '모두 합성'}</button>}
                  </div>
                </section>
              )}

              <section className="card-shelf">
                <span>✨ {en ? 'Stardust' : '별가루'} {col.dust}</span>
                <span>🏡 {en ? 'Village shelf' : '마을 전시'} {col.shelf.length}/{col.shelfSlots}</span>
                {shelfPrice(col) !== null && <button type="button" onClick={onBuySlot}>{en ? 'Add slot' : '칸 늘리기'} ✨{shelfPrice(col)}</button>}
                <small>{en ? 'Tap a card to see it up close, an empty slot to see how to get it.' : '카드를 누르면 크게 볼 수 있고, 빈 칸을 누르면 얻는 길이 보여요.'}</small>
              </section>

              <section className="card-gauges">
                <div><span>{en ? 'Rare within' : '희귀까지'}</span><meter min={0} max={RARE_GUARANTEE} value={RARE_GUARANTEE - rareLeft}></meter><b>{rareLeft}</b></div>
                <div><span>{en ? 'Hero within' : '영웅까지'}</span><meter min={0} max={HERO_GUARANTEE} value={HERO_GUARANTEE - heroLeft}></meter><b>{heroLeft}</b></div>
              </section>

              {how && howTo && (
                <div className="card-howto" id="card-howto">
                  <b>{names[howTo.animal]} {grades[howTo.rarity]}</b>
                  <span>
                    {how.byCheck
                      ? (en ? 'Give check: once every game' : '킹에게 체크를 걸면 · 판마다 한 장')
                      : howTo.animal === 'lion'
                      ? (en ? `Checkmate: ${how.chance}%` : `체크메이트로 이기면 ${how.chance}%`)
                      : (en ? `Capture a ${names[howTo.animal]}: ${how.chance}%` : `${names[howTo.animal]}${objectParticle(names[howTo.animal])} 잡으면 ${how.chance}%`)}
                  </span>
                  {how.merge && (
                    <span>{en ? `Merge ${how.merge.need} ${grades[how.merge.from]} spares (${how.merge.have}/${how.merge.need})` : `${grades[how.merge.from]} 예비 ${how.merge.need}장 합성 (지금 ${how.merge.have}/${how.merge.need})`}</span>
                  )}
                  {how.guaranteeIn !== null && howTo.rarity === HERO && (
                    <span>{en ? `Hero guarantee in ${how.guaranteeIn} cards, as a hero you still lack` : `영웅 보장까지 ${how.guaranteeIn}장 · 없는 영웅으로 나와요`}</span>
                  )}
                  {how.guaranteeIn !== null && howTo.rarity === RARE && (
                    <span>{en ? `A rare or better within ${how.guaranteeIn} cards` : `${how.guaranteeIn}장 안에 희귀 이상 1장`}</span>
                  )}
                </div>
              )}

              <div className="card-grid">
                {ANIMALS.map((a) => RARITIES.map((_, r) => (
                  <button
                    key={cardId(a, r)}
                    type="button"
                    className={`card-slot${col.shelf.includes(cardId(a, r)) ? ' shelved' : ''}${!col.cards[cardId(a, r)] ? ' empty' : ''}${howTo?.animal === a && howTo?.rarity === r ? ' asked' : ''}`}
                    onClick={() => (col.cards[cardId(a, r)] ? setInspect({ animal: a, rarity: r }) : setHowTo(howTo?.animal === a && howTo?.rarity === r ? null : { animal: a, rarity: r }))}
                  >
                    <CardFace animal={a} rarity={r} owned={Boolean(col.cards[cardId(a, r)])} spares={sparesOf(col, a, r)} lang={lang} size="sm" />
                  </button>
                )))}
              </div>

              {fxSettings().quests && quests && loadCollection().games >= UNLOCK_GAMES && (
                <section className="card-quests" id="card-quests">
                  <h4>📋 {en ? "Today's quests" : '오늘의 퀘스트'} {quests.slots.filter((q: any) => q.done).length}/3</h4>
                  {quests.slots.map((s: any, i: number) => {
                    const q = questById(s.id)!;
                    const today = dayNumber();
                    return (
                      <div key={i} className={`card-quest${s.done ? ' done' : ''}`}>
                        <b>{s.done ? '✅' : '▫️'} {en ? q.en : q.ko}</b>
                        <small>{s.have}/{q.need} · 🌰 {QUEST_ACORNS[q.tier as keyof typeof QUEST_ACORNS]}{s.day < today && !s.done ? (en ? ' · from yesterday, until tomorrow' : ' · 어제 것 · 오늘까지') : ''}</small>
                        {!s.done && quests.swapDay !== today && (
                          <button type="button" className="card-quest-swap" onClick={() => onSwapQuest(i)}>{en ? 'Swap' : '바꾸기'}</button>
                        )}
                      </div>
                    );
                  })}
                  <small>{en ? 'One swap a day. Nothing is lost for a missed day.' : '하루 한 번 바꿀 수 있어요. 못 한 날도 잃는 건 없어요.'}</small>
                </section>
              )}

              <section className="card-stamps" id="card-stamps">
                <h4>🏅 {en ? 'Technique stamps' : '기술 도장'} {STAMPS.filter((s) => col.stamps?.[s.id]).length}/{STAMPS.length}</h4>
                <div className="card-stamp-grid">
                  {STAMPS.map((s) => (
                    <div key={s.id} className={`card-stamp${col.stamps?.[s.id] ? ' got' : ''}`} title={en ? s.howEn : s.how}>
                      <b>{col.stamps?.[s.id] ? '🏅' : '○'} {en ? s.en : s.ko}</b>
                      <small>{col.stamps?.[s.id] ? (en ? `× ${col.stamps[s.id]}` : `${col.stamps[s.id]}번`) : (en ? s.howEn : s.how)}</small>
                    </div>
                  ))}
                </div>
              </section>

              <button type="button" className="card-odds-toggle" onClick={() => setOdds(!odds)}>{en ? 'Odds' : '자세히: 확률'}</button>
              {odds && (
                <>
                <table className="card-odds">
                  <thead><tr><th></th>{grades.map((g) => <th key={g}>{g}</th>)}</tr></thead>
                  <tbody>
                    {[['pawn', 'meerkat'], ['knight', 'kangaroo'], ['bishop', 'panda'], ['rook', 'rhino'], ['queen', 'tiger'], ['king', 'lion']].map(([type, a]) => (
                      <tr key={type}><td>{names[a]}{type === 'king' ? (en ? ' (checkmate)' : ' (체크메이트)') : ''}</td>{(DROP_TABLE as any)[type].map((p: number, i: number) => <td key={i}>{p}%</td>)}</tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" className="card-odds-toggle" onClick={() => navigator.clipboard?.writeText(readPlaylog()).then(() => say(en ? 'Copied' : '복사했어요'))}>{en ? 'Copy play record' : '플레이 기록 복사'}</button>
                </>
              )}
            </div>
          </div>
          {inspect && col.cards[cardId(inspect.animal, inspect.rarity)] && (() => {
            const id = cardId(inspect.animal, inspect.rarity);
            const at = ownedList.findIndex((c) => c.animal === inspect.animal && c.rarity === inspect.rarity);
            const go = (d: number) => setInspect(ownedList[(at + d + ownedList.length) % ownedList.length]);
            const shelved = col.shelf.includes(id);
            return (
              <div className={`card-inspect g${inspect.rarity}`} id="card-inspect" role="dialog" aria-label={`${grades[inspect.rarity]} ${names[inspect.animal]}`} onClick={(e) => { e.stopPropagation(); setInspect(null); }}>
                <div className="card-inspect-rays" aria-hidden="true"></div>
                <div className="card-inspect-stage" onClick={(e) => e.stopPropagation()}>
                  <div className="card-inspect-grade" id="card-inspect-grade">{'★'.repeat(inspect.rarity + 1)} {grades[inspect.rarity]}</div>
                  <CardFace key={id} animal={inspect.animal} rarity={inspect.rarity} lang={lang} size="lg" />
                  <div className="card-inspect-info">
                    <b>{names[inspect.animal]}</b>
                    <span>{en ? `Owned ${col.cards[id]} · ${at + 1}/${ownedList.length}` : `${col.cards[id]}장 보유 · ${at + 1}/${ownedList.length}`}</span>
                  </div>
                  <div className="card-inspect-actions">
                    <button type="button" id="card-inspect-prev" onClick={() => go(-1)} aria-label={en ? 'Previous card' : '앞 카드'}>◀</button>
                    <button type="button" id="card-inspect-shelf" className={shelved ? 'on' : ''} onClick={() => onShelf(id)}>🏡 {shelved ? (en ? 'On the shelf ✓' : '전시 중 ✓') : (en ? 'Show in village' : '마을에 전시')}</button>
                    <button type="button" id="card-inspect-next" onClick={() => go(1)} aria-label={en ? 'Next card' : '다음 카드'}>▶</button>
                  </div>
                  <small>{en ? 'Rub the card: the light follows.' : '카드를 문지르면 빛이 따라와요'}</small>
                </div>
                <button type="button" className="panel-close card-inspect-close" id="card-inspect-close" onClick={() => setInspect(null)}>✕</button>
              </div>
            );
          })()}
          {merged && (
            <div className="card-merge-show" onClick={(e) => e.stopPropagation()}>
              {merged.slice(0, 8).map((c, i) => (
                <CardFace key={i} animal={c.animal} rarity={c.rarity} isNew={c.fresh} lang={lang} size={merged.length > 2 ? 'md' : 'lg'} />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
