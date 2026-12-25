import RivalEntrance from './RivalEntrance';
import CardLayer from './cards/CardLayer';
import { HAND_BRAIN_ENABLED, loadHandBrain } from './cards/teamPlay.js';
import Blitz from './Blitz';
import SessionLog from './SessionLog';
import RivalLadder from './RivalLadder';
import QuitDialog from './QuitDialog';
import { loadVillage, settleContractFinished, settleFinishedGame, settleKeepsakes } from './village/store';
import { KEEP_KINDS, josa } from './village/keepsakes.js';
import { stageForHearts } from './village/economy.js';
import { gainText } from './village/gainText.js';
import { fxSettings } from './fx/settings.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
// 누를 때만 여는 화면은 늦게 받는다(첫 화면 JS 상한 400KB, 2026-11-16 「예산 비우기」). 한 번 연 뒤에는 닫아도 붙여 둔다 —
// 닫을 때 정리하는 효과(마을의 판 그리기 재개 등)가 그대로 돈다.
const VillageView = lazy(() => import('./VillageView'));
const LookPanel = lazy(() => import('./LookPanel'));
const RivalPanel = lazy(() => import('./RivalPanel'));
const SettingsPanel = lazy(() => import('./SettingsPanel'));
// 친구 대전: 닫혀 있고 방이 없으면 아무것도 그리지 않는다. 초대 링크(?room=)로 들어왔거나 👫 를 누르면 붙인다.
const Online = lazy(() => import('./Online'));
// 손과 뇌는 꺼져 있다(HAND_BRAIN_ENABLED) — 꺼져 있으면 빌드가 화면과 스타일을 통째로 뺀다.
const HandBrain = loadHandBrain ? lazy(loadHandBrain) : null;
const ROOM_IN_URL = typeof window !== 'undefined' && /[?&]room=/.test(window.location.search);
/** 한 번 열린 적이 있는가. */
function useOnce(open: boolean) {
  const [ever, setEver] = useState(open);
  if (open && !ever) setEver(true);
  return ever || open;
}
import { initWizardChess } from './wizardChessEngine.js';
import { getCurrentLang, getTranslations, setAppLanguage, subscribeLanguage, Language } from './i18n';
import HudIcon from './shared/HudIcon';

const KEEP_ICON: Record<string, string> = { flowerbed: '🌷', signpost: '🪧', lantern: '🏮', arch: '🌸', statue: '👑' };
/** 방금 선 기념물을 알림 한 줄로: 「🌷 잡은 자리 d5 에 꽃밭이 섰어요 — 섬에서 보기」. 여럿이면 마지막 것과 개수. */
function keptLine(kept: any[], en: boolean) {
  const k = kept[kept.length - 1];
  const def = (KEEP_KINDS as any)[k.kind];
  const icon = KEEP_ICON[def?.prop] || '';
  const more = kept.length > 1 ? (en ? ` (+${kept.length - 1})` : ` 외 ${kept.length - 1}개`) : '';
  return en ? `${icon} A ${def?.en || 'keepsake'} stands where you captured, on ${k.sq}${more} — see the island` : `${icon} 잡은 자리 ${k.sq} 에 ${def?.ko || '기념물'}${josa(def?.ko || '기념물', '이', '가')} ${k.grew ? '한 단계 자랐어요' : '섰어요'}${more} — 섬에서 보기`;
}

export default function App() {
  const initializedRef = useRef(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [lang, setLang] = useState<Language>(getCurrentLang());
  const [lookOpen, setLookOpen] = useState(false);
  const [rivalOpen, setRivalOpen] = useState(false);
  const [handBrainOpen, setHandBrainOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [villageOpen, setVillageOpen] = useState(false);
  const [lastGame, setLastGame] = useState<any>(null);
  const [keptNow, setKeptNow] = useState<any[]>([]);   // 방금 섬에 선 기념물(11-30) — 알림 한 줄과 마을의 첫 화면이 쓴다
  // 잠수 전환 (아틀란티스 계획서 AT-2): 체스 카메라가 판 아래로 내려가는 0.42초 뒤에 마을이 열리고, 남색 물막이 덮였다 걷힌다.
  const [veil, setVeil] = useState<'in' | 'out' | null>(null);
  const [diving, setDiving] = useState(false);
  const diveOn = () => fxSettings().dive && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const openVillage = () => {
    if (villageOpen) return;
    if (!diveOn()) { setDiving(false); setVillageOpen(true); return; }
    (window as any).wizardChess?.diveCamera?.(0.45);
    setVeil('in');
    setDiving(true);
    window.setTimeout(() => setVillageOpen(true), 420);
    window.setTimeout(() => setVeil(null), 1150);
  };
  const closeVillage = () => {
    setVillageOpen(false);
    setLastGame(null);
    setKeptNow([]);
    if (!diveOn()) return;
    (window as any).wizardChess?.surfaceCamera?.(0.6);
    setVeil('out');
    window.setTimeout(() => setVeil(null), 750);
  };
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const t = getTranslations(lang);
  const en = lang === 'en';
  const villageMounted = useOnce(villageOpen);
  const lookMounted = useOnce(lookOpen);
  const rivalMounted = useOnce(rivalOpen);
  const settingsMounted = useOnce(settingsOpen);
  const onlineMounted = useOnce(onlineOpen || ROOM_IN_URL);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMobileSheetOpen(false);
      menuButtonRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileSheetOpen]);

  // A finished game pays the village at once; the card below is the way in.
  useEffect(() => {
    // 잡은 자리에 기념물(11-30): 어느 판이든(보통 · 계약전 · 첫 연습) 내가 잡은 칸에 섬의 같은 칸 기념물이 선다.
    const keep = (detail: any) => { const added = settleKeepsakes(detail); if (added.length) setKeptNow((was) => [...was, ...added].slice(-6)); };
    const onFinished = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const summary = settleFinishedGame(detail);
      if (summary) setLastGame(summary);
      keep({ key: `g${detail?.gameId ?? ''}`, mode: 'classic', color: detail?.color, moves: detail?.moves, resigned: Boolean(detail?.resigned) });
    };
    // 계약전 한 판(SC-2): 도토리만 준다. 마을 요약 카드는 띄우지 않는다 — 결과 상자에 한 줄로 적힌다.
    const onContract = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const paid = settleContractFinished(detail);
      if (paid && detail?.reply) detail.reply.work = paid.work || 0;
      keep({ key: `c${detail?.gameId ?? ''}`, mode: 'contract', color: detail?.color, moves: detail?.moves, set: detail?.set ?? null, resigned: detail?.reason === 'resign' });
    };
    const onSolved = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.kind !== 'practice' || detail?.id == null) return;   // 왕관 러시 · 놓친 왕관 다시 보기는 세우지 않는다
      keep({ key: `p${detail.id}`, mode: 'practice', color: detail.color, moves: detail.moves, set: detail.set ?? null });
    };
    window.addEventListener('gamefinished', onFinished);
    window.addEventListener('contractfinished', onContract);
    window.addEventListener('puzzlesolved', onSolved);
    // 그 수 다시 보기(K-2)의 「섬으로」: 판은 새로 차려 두고 섬을 다시 연다.
    const onBack = () => window.setTimeout(() => document.getElementById('btn-village')?.click(), 300);
    window.addEventListener('keepsakeback', onBack);
    return () => { window.removeEventListener('gamefinished', onFinished); window.removeEventListener('contractfinished', onContract); window.removeEventListener('puzzlesolved', onSolved); window.removeEventListener('keepsakeback', onBack); };
  }, []);

  // 놀이 방식 (왕관 계약전 · 3대3 스피드 · 클래식). 메뉴를 열 때 엔진에서 읽는다.
  const [contractOn, setContractOn] = useState(false);
  const [playMode, setPlayMode] = useState<'contract' | 'trio' | 'classic' | 'summon'>('contract');
  useEffect(() => {
    if (!mobileSheetOpen) return;
    const wc = (window as any).wizardChess;
    setContractOn(Boolean(wc?.isContractOn?.()));
    if (wc?.getPlayMode) setPlayMode(wc.getPlayMode());
  }, [mobileSheetOpen]);
  const choosePlayMode = (mode: 'contract' | 'trio' | 'classic') => {
    const wc = (window as any).wizardChess;
    if (wc?.setPlayMode) {
      const next = wc.setPlayMode(mode);
      setPlayMode(next);
      setContractOn(next === 'contract');
      setMobileSheetOpen(false);
    } else if (mode !== 'trio') {
      setContractOn(Boolean(wc?.setContractLab?.(mode === 'contract', true)));
    }
  };

  const appliedStages = useRef('{}');   // 엔진이 처음 가진 외형(모두 아기)
  // 절차적 섬(PI-3): 체스 판 둘레의 해안선이 군도의 지금 섬을 따른다 — 마을에서 섬을 옮기고 돌아오면 판 화면이 바뀐다.
  useEffect(() => {
    if (villageOpen) return;
    const apply = () => { const a = loadVillage().arch; (window as any).wizardChess?.setIslandCoast?.(a?.current || 'kelp', a?.seed || 0); };
    if ((window as any).wizardChess?.isStarted?.()) { apply(); return; }
    const timer = window.setInterval(() => { if ((window as any).wizardChess?.isStarted?.()) { window.clearInterval(timer); apply(); } }, 300);
    return () => window.clearInterval(timer);
  }, [villageOpen]);
  // Coming back to the board, each piece shows the look its hearts earned.
  // 게임을 막 켰을 때는 엔진이 아직 없어서 이 효과가 헛돌았다 — 마을을 한 번 다녀오기 전까지 별빛 말도 아기 모습이었다
  // (끝까지 키우기 시뮬의 끝 상태를 화면에 심어 찾음, 2026-11-16). 엔진이 시작될 때까지 기다렸다가 입힌다.
  useEffect(() => {
    if (villageOpen) return;
    const apply = () => {
      const hearts = loadVillage().hearts as Record<string, number>;
      const stages = Object.fromEntries(Object.entries(hearts).map(([slot, n]) => [slot, stageForHearts(n)]).filter(([, st]) => st !== 'baby'));
      // 바뀐 것이 없으면 말을 다시 만들지 않는다(32마리를 다시 만드는 일이다)
      const key = JSON.stringify(stages);
      if (key === appliedStages.current) return;
      appliedStages.current = key;
      (window as any).wizardChess?.setSlotStages?.(stages);
    };
    if ((window as any).wizardChess?.isStarted?.()) { apply(); return; }
    const timer = window.setInterval(() => { if ((window as any).wizardChess?.isStarted?.()) { window.clearInterval(timer); apply(); } }, 300);
    return () => window.clearInterval(timer);
  }, [villageOpen]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    initWizardChess();
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeLanguage((newLang) => {
      setLang(newLang);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth > 768) {
        setMobileSheetOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleToggleLang = () => {
    const nextLang: Language = lang === 'ko' ? 'en' : 'ko';
    setAppLanguage(nextLang);
  };

  const handleRestoreUI = () => {
    const win = window as unknown as { wizardChess?: { toggleUI?: (force?: boolean) => void } };
    if (win.wizardChess?.toggleUI) {
      win.wizardChess.toggleUI(false);
    } else {
      document.body.classList.remove('cinematic-ui-hidden');
      const btnHide = document.getElementById('btn-hide-ui');
      if (btnHide) btnHide.textContent = t.hideUi;
    }
  };

  return (
    <>
      <div id="loading-overlay">
        <div className="loader-card">
          <div className="loader-crest"><HudIcon name="crown" size={38} /></div>
          <div className="loader-title">{t.loadingTitle}</div>
          <div className="loader-bar-wrap">
            <div className="loader-bar" id="loader-bar"></div>
          </div>
          <div id="loader-text">{t.loadingSub}</div>
        </div>
      </div>

      <div id="canvas-container"></div>

      <button
        type="button"
        className="hud-btn mobile-only-restore-ui"
        id="btn-mobile-show-ui"
        onClick={handleRestoreUI}
        title={t.showUiMobile}
      >
        {t.showUiMobile}
      </button>

      <div id="hud-top">
        <div className="hud-group" id="hud-left">
          <div className="brand-pill">
            <span className="brand-title">{t.brandTitle}</span>
          </div>
          <div className="status-pill" id="status-pill">
            <span className="turn-dot" id="turn-dot"></span>
            <span id="turn-text">{t.turnWhite}</span>
            <span className="mode-badge" id="mode-badge">{t.playingAsWhite}</span>
          </div>
        </div>

        {/* Always on screen: the four places a player goes between moves. Everything else sits in the menu. */}
        <div className="hud-group" id="hud-quick">
          <button type="button" className="hud-btn quick-btn" id="btn-cards" onClick={() => setCardsOpen(true)} title={en ? 'Card album' : '카드 도감'}>
            <HudIcon name="cards" size={16} /><span className="quick-label">{en ? 'Cards' : '카드'}</span>
          </button>
          <button type="button" className="hud-btn quick-btn" id="btn-village" onClick={openVillage} title={en ? 'Your island village' : '내 말들이 사는 섬 마을'}>
            <HudIcon name="village" size={16} /><span className="quick-label">{en ? 'Village' : '마을'}</span>
          </button>
          <button type="button" className="hud-btn quick-btn" id="btn-rivals" onClick={() => setRivalOpen(true)} title={en ? 'Beat a rival to win its item' : '라이벌을 이기고 소품 얻기'}>
            <HudIcon name="trophy" size={16} /><span className="quick-label">{en ? 'Rivals' : '라이벌'}</span>
          </button>
          {HAND_BRAIN_ENABLED && (
            <button type="button" className="hud-btn quick-btn" id="btn-handbrain" onClick={() => setHandBrainOpen(true)} title={en ? 'Hand and brain: two play one side' : '손과 뇌: 둘이 한 편'}>
              <HudIcon name="friends" size={16} /><span className="quick-label">{en ? 'Together' : '함께'}</span>
            </button>
          )}
          <button type="button" className="hud-btn quick-btn" id="btn-online" onClick={() => setOnlineOpen(true)} title={en ? 'Invite a friend for a 1:1 game' : '친구를 초대해 1:1 대전'}>
            <HudIcon name="friends" size={16} /><span className="quick-label">{en ? 'Friend' : '친구'}</span>
          </button>
          <button
            type="button"
            className={`hud-btn quick-btn menu-trigger ${mobileSheetOpen ? 'active' : ''}`}
            id="btn-mobile-controls"
            ref={menuButtonRef}
            aria-expanded={mobileSheetOpen}
            aria-controls="hud-right"
            onClick={() => setMobileSheetOpen((prev) => !prev)}
          >
            <HudIcon name="menu" size={16} /><span className="quick-label">{en ? 'Menu' : '메뉴'}</span>
          </button>
        </div>

        <div
          className={`mobile-sheet-backdrop ${mobileSheetOpen ? 'open' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setMobileSheetOpen(false);
          }}
          aria-hidden="true"
        ></div>

        <div className={`hud-group ${mobileSheetOpen ? 'mobile-sheet-open' : ''}`} id="hud-right" role="group" aria-label={en ? 'Game menu' : '대국 메뉴'} inert={!mobileSheetOpen}>
          <div className="mobile-sheet-header">
            <span className="mobile-sheet-title">{en ? 'Menu' : '메뉴'}</span>
            <button
              type="button"
              className="mobile-sheet-close"
              id="btn-mobile-sheet-close"
              onClick={(e) => {
                e.stopPropagation();
                setMobileSheetOpen(false);
                menuButtonRef.current?.focus();
              }}
              aria-label={t.close}
            >
              ✕
            </button>
          </div>

          <div className="mobile-sheet-section-label">{en ? 'This game' : '이번 판'}</div>
          <button className="hud-btn" id="btn-reset" title={en ? 'Start a fresh game' : '새 판 시작'} onClick={() => setMobileSheetOpen(false)}>
            <HudIcon name="daily" size={14} /><span>{en ? 'New game' : '새 판'}</span>
          </button>
          <button className="hud-btn" id="btn-resign" title={en ? 'Resign this game' : '이번 판 기권하기'} onClick={() => setMobileSheetOpen(false)}>
            <HudIcon name="quest" size={14} /><span>{en ? 'Resign' : '기권'}</span>
          </button>
          <button className="hud-btn" id="btn-side-toggle" title={en ? 'Switch between White and Black' : '백/흑 바꾸기'} onClick={() => setMobileSheetOpen(false)}>
            {t.playAsBlack}
          </button>

          <div className="mobile-sheet-section-label">{en ? 'Game type' : '놀이 방식'}</div>
          <div className="mode-grid" role="group" aria-label={en ? 'Game type' : '놀이 방식'}>
            <button
              type="button"
              className={`mode-card${playMode === 'contract' ? ' active' : ''}`}
              id="btn-contract"
              aria-pressed={playMode === 'contract'}
              title={en ? 'Crown Contract: first to fill two of three goals wins' : '왕관 계약전: 세 목표 가운데 둘을 먼저 채우면 승리'}
              onClick={() => choosePlayMode('contract')}
            >
              <HudIcon name="crown" size={16} />
              <span>{en ? 'Contract' : '왕관 계약'}</span>
              <small>{en ? '2 of 3 goals' : '목표 2개'}</small>
            </button>
            <button
              type="button"
              className={`mode-card${playMode === 'trio' ? ' active' : ''}`}
              id="btn-trio"
              aria-pressed={playMode === 'trio'}
              title={en ? '3v3 Trio: three matching pieces each, first to capture two wins' : '3대3 스피드: 같은 말 셋으로 겨루어 둘 먼저 잡기'}
              onClick={() => choosePlayMode('trio')}
            >
              <HudIcon name="lightning" size={16} />
              <span>{en ? '3v3 Trio' : '3대3 스피드'}</span>
              <small>{en ? 'First to 2' : '둘 잡기'}</small>
            </button>
            <button
              type="button"
              className={`mode-card${playMode === 'classic' ? ' active' : ''}`}
              id="btn-classic"
              aria-pressed={playMode === 'classic'}
              title={en ? 'Classic chess rules' : '정통 체스 규칙으로 한 판'}
              onClick={() => choosePlayMode('classic')}
            >
              <HudIcon name="trophy" size={16} />
              <span>{en ? 'Classic' : '클래식'}</span>
              <small>{en ? 'Standard' : '정통 체스'}</small>
            </button>
          </div>
          {(playMode === 'contract' || contractOn) && (
            <button className="hud-btn hud-btn-wide" id="btn-daily" title={en ? 'Daily Contract: one contract a day, the same for everyone. Your first game of the day is recorded.' : '오늘의 계약: 하루에 하나, 모두 같은 계약 · 같은 상대. 그날의 첫 판이 기록에 남아요.'} onClick={() => { setMobileSheetOpen(false); (window as any).wizardChess?.startDaily?.(); }}>
              <HudIcon name="daily" size={15} /><span>{en ? 'Daily Contract' : '오늘의 계약'}</span>
            </button>
          )}
          {(playMode === 'contract' || contractOn) && (
            <button className="hud-btn hud-btn-wide" id="btn-rush" title={en ? 'Crown Rush: finish as many one-move crowns as you can in 60 seconds' : '왕관 러시: 한 수로 왕관을 완성하는 문제를 60초 동안 연달아'} onClick={() => { setMobileSheetOpen(false); (window as any).wizardChess?.startRush?.(); }}>
              <HudIcon name="lightning" size={15} /><span>{en ? 'Crown Rush · 60s' : '왕관 러시 · 60초'}</span>
            </button>
          )}
          <div className="mobile-sheet-section-label">{en ? 'View' : '보기'}</div>
          <button className="hud-btn active" id="btn-cam-player" title={t.camPlayer}>{t.camPlayer}</button>
          <button className="hud-btn" id="btn-cam-top" title={t.camTop}>{t.camTop}</button>
          <button className="hud-btn" id="btn-cam-side" title={t.camSide}>{t.camSide}</button>
          <button className="hud-btn" id="btn-cam-wide" title={t.camWide}>{t.camWide}</button>

          <div className="mobile-sheet-section-label">{en ? 'More' : '더 보기'}</div>
          <button type="button" className="hud-btn" id="btn-looks" onClick={() => { setLookOpen(true); setMobileSheetOpen(false); }} title={en ? 'Looks only; the moves stay the same' : '외형만 바뀌고 수는 같습니다'}>
            <HudIcon name="looks" size={15} /><span>{en ? 'Looks' : '외형'}</span>
          </button>
          <button className="hud-btn" id="btn-settings" onClick={() => { setSettingsOpen(true); setMobileSheetOpen(false); }}>
            <HudIcon name="settings" size={15} /><span>{en ? 'Settings' : '설정'}</span>
          </button>
          <button type="button" className="hud-btn" id="btn-lang-toggle" onClick={handleToggleLang} title={lang === 'ko' ? 'Switch to English' : '한국어로 전환'}>
            {t.langSwitchLabel}
          </button>
          <button className="hud-btn" id="btn-hide-ui" title={t.hideUi} onClick={() => setMobileSheetOpen(false)}>
            {t.hideUi}
          </button>
        </div>
      </div>

      <div id="hud-bottom">
        <div className="hint-pill" id="controls-hint">
          {t.desktopHint}
        </div>
        <div className="captured-pill" id="captured-tray"></div>
      </div>

      <div id="checkmate-overlay" role="status" aria-live="polite">
        <div className="checkmate-banner">
          <div className="checkmate-ornament">{t.judgment}</div>
          <div className="checkmate-crown" id="checkmate-crown">♔</div>
          <div className="checkmate-title" id="checkmate-title">{t.checkmateTitle}</div>
          <div className="checkmate-rule"></div>
          <div className="checkmate-subtitle" id="checkmate-subtitle">
            {t.whiteTriumphs}
          </div>
          <div className="checkmate-actions">
            <button className="checkmate-btn" id="btn-checkmate-replay">
              {t.replayFall}
            </button>
            <button className="checkmate-btn" id="btn-checkmate-newgame">
              {t.newGame}
            </button>
            <button className="checkmate-btn secondary" id="btn-checkmate-dismiss">
              {t.dismiss}
            </button>
          </div>
        </div>
      </div>

      <QuitDialog lang={lang === 'en' ? 'en' : 'ko'} />
      {lookMounted && <Suspense fallback={null}><LookPanel open={lookOpen} onClose={() => setLookOpen(false)} lang={lang === 'en' ? 'en' : 'ko'} /></Suspense>}
      {rivalMounted && <Suspense fallback={null}><RivalPanel open={rivalOpen} onClose={() => setRivalOpen(false)} lang={lang === 'en' ? 'en' : 'ko'} /></Suspense>}
      <RivalEntrance lang={lang === 'en' ? 'en' : 'ko'} />
      {settingsMounted && <Suspense fallback={null}><SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} lang={lang === 'en' ? 'en' : 'ko'} /></Suspense>}
      <Blitz lang={lang === 'en' ? 'en' : 'ko'} />
      <SessionLog />
      <RivalLadder lang={lang === 'en' ? 'en' : 'ko'} />
      {onlineMounted && <Suspense fallback={null}><Online open={onlineOpen} onOpen={() => setOnlineOpen(true)} onClose={() => setOnlineOpen(false)} lang={lang === 'en' ? 'en' : 'ko'} /></Suspense>}
      {HandBrain && <Suspense fallback={null}><HandBrain open={handBrainOpen} onClose={() => setHandBrainOpen(false)} lang={lang === 'en' ? 'en' : 'ko'} /></Suspense>}
      <CardLayer open={cardsOpen} onOpen={() => setCardsOpen(true)} onClose={() => setCardsOpen(false)} lang={lang === 'en' ? 'en' : 'ko'} />
      {(lastGame || keptNow.length > 0) && !villageOpen && (
        <button type="button" className="village-toast" id="village-toast" onClick={openVillage}>
          <HudIcon name="village" size={15} />
          <span>{keptNow.length ? keptLine(keptNow, en) : en ? `Game done \u2713 \u2192 Harvest ${gainText(lastGame)} \u2014 Island` : `심기 \u2192 한 판 \u2713 \u2192 거두기 ${gainText(lastGame)} \u2014 섬으로`}</span>
        </button>
      )}
      {villageMounted && <Suspense fallback={null}><VillageView open={villageOpen} onClose={closeVillage} lang={lang === 'en' ? 'en' : 'ko'} summary={lastGame} kept={keptNow} dive={diving} /></Suspense>}
      {veil && (
        <div className={`dive-veil ${veil}`} id="dive-veil" aria-hidden="true">
          {[8, 22, 37, 51, 64, 78, 90, 44].map((left, i) => <i key={i} style={{ left: `${left}%`, animationDelay: `${i * 0.07}s`, width: `${10 + (i % 3) * 5}px`, height: `${10 + (i % 3) * 5}px` }} />)}
        </div>
      )}
    </>
  );
}
