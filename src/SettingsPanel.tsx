import { useEffect, useState } from 'react';
import { sfx } from './audio/sfx.js';
import { fxSettings, writeFxSettings } from './fx/settings.js';
import { loadCollection } from './cards/store';
import { UNLOCK_GAMES } from './cards/economy.js';
import { STEP_COUNT, freePlayOf, loadSkill, pickStep, saveSkill, setAuto, stepLabel } from './rules/strength.js';
import './panels.css';
import HudIcon, { type IconName } from './shared/HudIcon';

// One place for the show-versus-speed choices, so the top bar does not grow a button for each.
export default function SettingsPanel({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: 'ko' | 'en' }) {
  const [fx, setFx] = useState(fxSettings());
  const [soundOn, setSoundOn] = useState(!sfx.isMuted());
  const [skill, setSkill] = useState(() => loadSkill(typeof window === 'undefined' ? null : window.localStorage));
  // 만든 사람들(12-07): 게임에 들어간 남의 라이브러리 · 모델의 출처 표기. Polyfork 모델(CC BY 4.0)은 tools/import_polyfork.py 가 쓰는 credits.json 을 읽는다.
  const [credits, setCredits] = useState<null | any[]>(null);
  const [showCredits, setShowCredits] = useState(false);
  useEffect(() => {
    if (!showCredits || credits) return;
    fetch('./packs/legend/isle/pf/credits.json').then((r) => (r.ok ? r.json() : [])).then(setCredits).catch(() => setCredits([]));
  }, [showCredits, credits]);
  if (!open) return null;
  // DR-M1: AI 세기 — 자동 맞춤(기본) 또는 직접 고르기. 다음 판부터(판 중에는 바뀌지 않는다).
  const saveStrength = (next: any) => {
    setSkill(next);
    saveSkill(window.localStorage, next);
    (window as any).wizardChess?.setFreePlay?.(freePlayOf(next.step));
  };

  const en = lang === 'en';
  const setOption = (key: 'shake' | 'quick' | 'cards' | 'dive' | 'quests' | 'blitz' | 'post', value: boolean) => {
    const next = { ...fx, [key]: value };
    setFx(next);
    writeFxSettings(window.localStorage, next);
    if (key === 'post') (window as any).wizardChess?.setPost?.(value);   // 화면 보정은 바로 바뀐다
  };
  const rows: Array<{ id: string; icon: IconName; label: string; hint: string; on: boolean; toggle: () => void }> = [
    { id: 'sound', icon: soundOn ? 'sound' : 'mute', label: en ? 'Sound' : '소리', hint: en ? 'Animal voices and effects' : '동물 목소리와 효과음', on: soundOn, toggle: () => { sfx.setMuted(soundOn); setSoundOn(!soundOn); } },
    { id: 'shake', icon: 'shake', label: en ? 'Screen shake' : '화면 흔들림', hint: en ? 'Shake on big captures' : '큰 잡기 때 화면이 흔들립니다', on: fx.shake, toggle: () => setOption('shake', !fx.shake) },
    { id: 'post', icon: 'looks', label: en ? 'Picture polish' : '화면 보정', hint: en ? 'Soft corner shading, glow and colour. Turn off if the game feels slow' : '구석 그늘 · 빛 번짐 · 색 보정. 느리면 끄세요', on: fx.post, toggle: () => setOption('post', !fx.post) },
    { id: 'cards', icon: 'cards', label: en ? 'Capture cards' : '잡기 카드', hint: en ? 'Captures drop cards' : '말을 잡으면 카드가 나옵니다', on: fx.cards, toggle: () => setOption('cards', !fx.cards) },
    { id: 'quick', icon: 'lightning', label: en ? 'Quick games' : '빠른 대국', hint: en ? 'Skips the capture close-up' : '잡을 때 카메라가 다가가지 않습니다', on: fx.quick, toggle: () => setOption('quick', !fx.quick) },
    { id: 'dive', icon: 'village', label: en ? 'Dive to the village' : '마을로 잠수', hint: en ? 'The camera plunges under the board on the way to the island' : '마을로 갈 때 카메라가 판 아래 물속으로 내려갑니다', on: fx.dive, toggle: () => setOption('dive', !fx.dive) },
    { id: 'quests', icon: 'quest', label: en ? "Today's quests" : '오늘의 퀘스트', hint: en ? 'Three small goals a day, filled over any games. Nothing is lost for a missed day' : '하루 세 가지 작은 목표, 여러 판에 걸쳐 채워요. 못 해도 잃는 건 없어요', on: fx.quests, toggle: () => setOption('quests', !fx.quests) }
  ];
  // The lightning board is a choice for players past the first games (dynamic-chess DY-3).
  if (loadCollection().games >= UNLOCK_GAMES) rows.push({ id: 'blitz', icon: 'lightning', label: en ? 'Lightning board' : '번개 판', hint: en ? 'An hourglass on your turn: move within 10 s for an acorn (10 a game). Running out costs nothing' : '내 차례에 모래시계. 10초 안에 두면 도토리 1개(판당 10개). 시간이 다 돼도 잃는 건 없어요. 다음 판부터', on: fx.blitz, toggle: () => setOption('blitz', !fx.blitz) });

  return (
    <div className="panel-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="panel-card settings-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <HudIcon name="settings" size={20} />
            <span>{en ? 'Settings' : '설정'}</span>
          </div>
          <button type="button" className="panel-close" onClick={onClose}>✕</button>
        </div>
        <div className="panel-body">
          <div className="settings-row settings-strength" id="setting-strength">
            <span className="settings-icon"><HudIcon name="sliders" size={20} /></span>
            <span className="settings-text">
              <b>{en ? 'AI strength' : 'AI 세기'}</b>
              <span className="strength-step" id="strength-step">{stepLabel(skill.step, en)}</span>
              <small>{skill.mode === 'auto'
                ? (en ? 'Auto: matched to you after each game (you win a bit more than half). Next game on' : '자동: 판이 끝날 때마다 나에게 맞춰요(절반 조금 넘게 이기도록). 다음 판부터')
                : (en ? 'Fixed at this step. Next game on' : '이 단계로 고정. 다음 판부터')}</small>
            </span>
            <span className="strength-controls">
              <button type="button" id="strength-down" aria-label={en ? 'Easier' : '더 쉽게'} disabled={skill.step <= 1} onClick={() => saveStrength(pickStep(skill, skill.step - 1))}>−</button>
              <button type="button" id="strength-up" aria-label={en ? 'Harder' : '더 어렵게'} disabled={skill.step >= STEP_COUNT} onClick={() => saveStrength(pickStep(skill, skill.step + 1))}>+</button>
              <button type="button" id="strength-auto" className={`settings-switch${skill.mode === 'auto' ? ' on' : ''}`} aria-pressed={skill.mode === 'auto'} onClick={() => saveStrength(setAuto(skill, skill.mode !== 'auto'))}>{en ? 'Auto' : '자동'}</button>
            </span>
          </div>
          {rows.map((r) => (
            <button key={r.id} type="button" className="settings-row" id={`setting-${r.id}`} aria-pressed={r.on} onClick={r.toggle}>
              <span className="settings-icon"><HudIcon name={r.icon} size={20} /></span>
              <span className="settings-text">
                <b>{r.label}</b>
                <small>{r.hint}</small>
              </span>
              <span className={`settings-switch${r.on ? ' on' : ''}`}>{r.on ? (en ? 'On' : '켜짐') : (en ? 'Off' : '꺼짐')}</span>
            </button>
          ))}
          <button type="button" className="settings-row" id="setting-credits" aria-pressed={showCredits} onClick={() => setShowCredits(!showCredits)}>
            <span className="settings-icon"><HudIcon name="cards" size={20} /></span>
            <span className="settings-text">
              <b>{en ? 'Credits' : '만든 사람들'}</b>
              <small>{en ? 'Libraries and 3D models used in this game' : '이 게임에 쓴 라이브러리와 3D 모델의 출처'}</small>
            </span>
            <span className={`settings-switch${showCredits ? ' on' : ''}`}>{showCredits ? (en ? 'Hide' : '닫기') : (en ? 'Show' : '보기')}</span>
          </button>
          {showCredits && (
            <div className="credits-view" id="credits-view">
              <p><b>{en ? 'Made with' : '만든 도구'}</b></p>
              <ul>
                <li>three.js — MIT</li>
                <li>chess.js — BSD-2-Clause</li>
                <li>React — MIT</li>
              </ul>
              <p><b>{en ? '3D models' : '3D 모델'}</b> <small>{en ? 'Animals, buildings and rooms are our own. These come from Polyfork, adjusted to fit the island:' : '동물 · 건물 · 방은 우리가 만들었고, 아래는 Polyfork 모델을 섬에 맞게 고쳐 썼어요:'}</small></p>
              <ul className="credits-models">
                {(credits || []).map((c: any) => (
                  <li key={c.as}>{c.credit}{(c.extras || []).map((x: string) => ` + ${x}`).join('')} <small>— {c.use}{en ? '' : ' · 고친 것: '}{en ? '' : c.changes}</small></li>
                ))}
                {credits === null && <li>…</li>}
              </ul>
              <p><small>{en ? 'Sound effects: made by us (ElevenLabs) and synthesised in the game.' : '효과음: 우리가 만들었어요(ElevenLabs) · 게임 안에서 합성.'}</small></p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
