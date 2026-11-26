// 왕관 슬롯머신 (2026-11-18, 사용자 결정: 「진짜 기계 · 내가 레버를 당긴다 · 돌고 · 터지고 · 크게」).
// 판을 열면 화면 가운데에 기계가 내려와 기다린다. 레버(또는 큰 단추)를 당기면 창 세 칸의 동물 그림 띠가 돌다가
// 「쿵 · 쿵 · … 쾅」 하나씩 감속해 멈추며 이번 판의 표적 셋을 공개하고, 마지막에 전구·동전이 터진 뒤 HUD 쪽으로 빠진다.
// 연출만 한다: 계약은 이미 정해져 있다(src/rules/contractSets.js `pickContract`). 당기는 것은 「언제」만 정한다.
// 도는 동안 아무 데나 누르면 바로 멈춘다(건너뛰기). 결과는 같다.
// 전부 DOM 이라 드로우콜을 쓰지 않는다. 그림은 카드 그림(packs/legend/cards/<동물>_0.webp)의 가운데를 잘라 쓴다.
// 늦게 받는 묶음이라 화면 틀(React)이 아니라 여기서 DOM 과 CSS 를 만든다(contractHud.js 와 같은 방식).

export const SLOT_SPEED = 13;                 // 초당 그림 수(가장 빠를 때)
export const SLOT_STOPS = [1.3, 2.1, 3.3];    // 당긴 뒤 각 릴이 멈추는 때 — 셋째는 뜸을 들인다
export const SLOT_DECEL = [0.55, 0.65, 1.25]; // 멈추기 전 감속 구간
export const SLOT_HOLD = 1.9;                 // 마지막 멈춤 뒤 결과를 보여 주는 시간
export const SLOT_HOLD_SKIPPED = 0.9;
// 잠그고 다시 돌리기(2단계): 멈춘 뒤 이만큼 고를 시간을 준다. 칸을 잠그면 시계가 서고, 그냥 두면 이대로 시작한다.
export const SLOT_CHOICE_SEC = 4;
export const SLOT_LEAVE = 0.5;                // 기계가 빠지는 시간
export const SLOT_TOTAL = SLOT_STOPS[2] + SLOT_HOLD + SLOT_LEAVE;
export const SLOT_ORDER = ['p', 'n', 'b', 'r', 'q'];
// 잭팟(세 칸이 다 같은 말): 둘이 맞은 뒤 셋째 릴이 더 오래 끈다
export const SLOT_JACKPOT_EXTRA = 0.9;
export const SLOT_JACKPOT_DECEL = 2.0;
export const slotIsJackpot = (goals) => goals.length === 3 && goals.every((g) => g.type === goals[0].type);

/** 릴 i 가 멈출 자리까지 남은 그림 수. 등속으로 돌다가 감속 구간에서 속도가 0 까지 줄어 정확히 0 에 닿는다. */
export function slotRemaining(i, t, stops = SLOT_STOPS, decel = SLOT_DECEL) {
  const ts = stops[i];
  const d = Math.max(0.01, decel[i]);
  if (t >= ts) return 0;
  if (t >= ts - d) return SLOT_SPEED * (ts - t) ** 2 / (2 * d);
  return SLOT_SPEED * (ts - d - t) + SLOT_SPEED * d / 2;
}
/** 멈춘 직후의 되튐(그림 수 단위): 살짝 지나쳤다가 돌아온다. */
export const slotBounce = (u) => (u <= 0 || u >= 0.45 ? 0 : 0.16 * Math.exp(-u * 9) * Math.sin(u * 26));
/** 멈출 그림의 띠 위 자리: 큰 정수이고 SLOT_ORDER 에서 그 종류를 가리킨다. */
export const slotTarget = (type) => 40 + Math.max(0, SLOT_ORDER.indexOf(type));

const NAMES = { p: '미어캣', n: '캥거루', b: '판다', r: '코뿔소', q: '호랑이' };
const NAMES_EN = { p: 'Meerkat', n: 'Kangaroo', b: 'Panda', r: 'Rhino', q: 'Tiger' };
const ANIMALS = { p: 'meerkat', n: 'kangaroo', b: 'panda', r: 'rhino', q: 'tiger' };
const isEnDoc = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';
const tName = (t) => (isEnDoc() ? NAMES_EN[t] : NAMES[t]) || '';
const GLYPHS = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
// 판 위 보석 · HUD 와 같은 색(src/fx/crownGems.js)
const GEM_COLORS = { p: '#ffc233', n: '#35d6b8', b: '#a877ff', r: '#ff7a5c', q: '#ff7ec0' };
const TILES = 15;
const CENTER = 9;

const CSS = `
#slot-machine { position: fixed; inset: 0; z-index: 45; display: none; align-items: center; justify-content: center; overflow: hidden;
  background: radial-gradient(ellipse at 50% 44%, #14454543, #061b20e8); touch-action: manipulation; user-select: none; -webkit-user-select: none; }
#slot-machine.on { display: flex; }
#slot-machine .sm-rays { position: absolute; left: 50%; top: 46%; width: 170vmax; height: 170vmax; margin: -85vmax 0 0 -85vmax; pointer-events: none; opacity: 0.5;
  background: radial-gradient(ellipse at center, #ffd58640, transparent 43%); }
#slot-machine.win .sm-rays { opacity: 1; animation-duration: 5s; }
#slot-machine .sm-cab { --w: min(540px, 78vw, 70vh); position: relative; width: var(--w); font-size: calc(var(--w) / 27); transform: translateX(-1.5em);
  font-family: inherit; color: #3b2408; animation: sm-drop 0.5s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
#slot-machine.shake .sm-cab { animation: sm-shake 0.55s linear both; }
#slot-machine.leave .sm-cab { transition: transform ${SLOT_LEAVE}s cubic-bezier(0.5, 0, 0.9, 0.4), opacity ${SLOT_LEAVE}s ease-in; transform: translate(var(--lx, -40vw), var(--ly, 0)) scale(0.12); opacity: 0; animation: none; }
#slot-machine.leave { transition: background-color ${SLOT_LEAVE}s; background: rgba(5, 9, 24, 0); }
#slot-machine.leave .sm-rays { opacity: 0; transition: opacity 0.3s; }

#slot-machine .sm-crown { position: absolute; left: 50%; top: -0.89em; transform: translateX(-50%); width: 1.65em; height: 1.65em; display: grid; place-items: center; font: 700 1.65em/1 Georgia, serif; color: #fff0bd;
  border: 0.095em solid #ffd990; border-radius: 50%; background: radial-gradient(circle at 32% 24%, #628a75, #254f4c 57%, #122d32); box-shadow: 0 0.12em 0 #634127, 0 0.18em 0.26em #161009af; z-index: 3; }
#slot-machine .sm-sign { position: relative; z-index: 2; margin: 0 1.4em; padding: 1.35em 0 0.76em; text-align: center; border: 0.16em solid #cc9a5d; border-radius: 2.3em 2.3em 0.65em 0.65em;
  background: linear-gradient(152deg, #346662, #1d494b 56%, #173337); box-shadow: 0 0.24em 0.5em #15120d70, inset 0 0.06em #ffe4a88c; }
#slot-machine .sm-title { font-size: 2.14em; font-weight: 850; line-height: 1.14; letter-spacing: -0.045em; color: #fff3d8; text-shadow: 0 0.06em 0 #192d2b; }

#slot-machine .sm-body { position: relative; margin-top: -0.3em; padding: 1.2em 1em 0.88em; border: 0.22em solid #d0a36a; border-radius: 1.22em 1.22em 1.4em 1.4em;
  background: linear-gradient(145deg, #834d32eb, #513123df 54%, #3b261b), var(--wc-wood, none) center / 100% auto; box-shadow: 0 0.45em 0 #31221a, 0 1.2em 2.4em #051319b9, inset 0 0.06em #ffdfa0a0, inset 0 -0.18em #120f0a77; }
#slot-machine .sm-msg { display: grid; place-items: center; min-height: 2.5em; margin-bottom: 0.68em; padding: 0.35em 0.65em; border-radius: 0.48em; text-align: center; font-size: max(13px, 0.94em); font-weight: 750; line-height: 1.35; text-wrap: balance;
  color: #fbe8c0; background: #262d28; box-shadow: inset 0 0.10em 0.26em #110e0b96, 0 0.06em 0 #fff6e33c; }
#slot-machine .sm-jack { position: absolute; left: 50%; top: 42%; z-index: 6; transform: translate(-50%, -50%) rotate(-7deg) scale(0); white-space: nowrap; pointer-events: none; font-size: 4.3em; font-weight: 900; letter-spacing: 0.04em; color: #fff7c4;
  text-shadow: 0 0.05em 0 #ff3b6b, 0 0.1em 0 #b0123c, 0 0 0.35em #ffd24a, 0 0 0.8em #ff7ec0; }
#slot-machine.jackpot .sm-jack { animation: sm-jack 1.5s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
#slot-machine.jackpot .sm-sign { animation: sm-rainbow 0.7s linear infinite; }
#slot-machine.jackpot .sm-rays { background: repeating-conic-gradient(from 0deg, rgba(255, 126, 192, 0.3) 0deg 8deg, rgba(255, 221, 120, 0.28) 8deg 16deg, rgba(53, 214, 184, 0.24) 16deg 24deg, rgba(255, 255, 255, 0) 24deg 30deg); animation-duration: 3s; }
@keyframes sm-jack { 0% { transform: translate(-50%, -50%) rotate(-7deg) scale(0); } 30% { transform: translate(-50%, -50%) rotate(-7deg) scale(1.15); } 80% { transform: translate(-50%, -50%) rotate(-7deg) scale(1); opacity: 1; } 100% { transform: translate(-50%, -62%) rotate(-7deg) scale(1); opacity: 0; } }
@keyframes sm-rainbow { 0% { box-shadow: 0 0 1.4em 0.3em #ff7ec0; } 33% { box-shadow: 0 0 1.4em 0.3em #ffd24a; } 66% { box-shadow: 0 0 1.4em 0.3em #35d6b8; } 100% { box-shadow: 0 0 1.4em 0.3em #ff7ec0; } }
#slot-machine .sm-windows { position: relative; display: flex; gap: 0.68em; padding: 0.62em; border: 0.17em solid #bd8951; border-radius: 0.8em;
  background: linear-gradient(#291d18, #171d1a); box-shadow: inset 0 0.24em 0.5em #080907cc; }
#slot-machine .sm-reel { --gem: #ffcf5a; position: relative; display: block; flex: 1; min-width: 0; padding: 0; appearance: none; border: 0; font: inherit; color: inherit; opacity: 1; aspect-ratio: 1 / 1.34; overflow: hidden; border-radius: 0.47em; background: #f9eaca; box-shadow: 0 0 0 0.10em #8f6441; }
#slot-machine .sm-strip { position: absolute; left: 0; right: 0; top: 0; will-change: transform; }
#slot-machine .sm-reel.fast .sm-strip { filter: blur(0.13em); }
#slot-machine .sm-tile { position: relative; aspect-ratio: 1; display: flex; align-items: center; justify-content: center; }
#slot-machine .sm-face { position: relative; width: 84%; aspect-ratio: 1; border-radius: 20%; background: radial-gradient(circle at 50% 34%, #fff8df, #8edce9 88%); box-shadow: 0 0 0 0.14em #c98a2b, 0 0.14em 0.3em rgba(0, 0, 0, 0.35); }
#slot-machine .sm-pic { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; display: flex; align-items: flex-end; justify-content: center; }
/* 투명 배경 3D 토이 초상(packs/legend/slot/<동물>.webp) */
#slot-machine .sm-pic img { width: 92%; height: 92%; object-fit: contain; transform: translateY(3%); pointer-events: none; filter: drop-shadow(0 0.08em 0.14em rgba(20, 24, 32, 0.32)); }
#slot-machine .sm-glyph { position: absolute; right: -0.25em; bottom: -0.25em; width: 1.55em; height: 1.55em; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  font-size: 0.95em; line-height: 1; color: #fff; background: #2b1d10; box-shadow: 0 0 0 0.1em #ffcf5a; }
#slot-machine .sm-shade { position: absolute; inset: 0; pointer-events: none; border-radius: inherit;
  background: linear-gradient(rgba(30, 14, 0, 0.72), rgba(30, 14, 0, 0) 26%, rgba(255, 255, 255, 0.16) 50%, rgba(30, 14, 0, 0) 74%, rgba(30, 14, 0, 0.72)); box-shadow: inset 0 0 0 0.16em rgba(0, 0, 0, 0.25); }
#slot-machine .sm-reel.stopped { box-shadow: 0 0 0 0.16em var(--gem), 0 0 1.2em var(--gem); }
#slot-machine .sm-reel.stopped .sm-shade { animation: sm-flash 0.5s ease-out both; }
#slot-machine .sm-count { position: absolute; right: 0.18em; top: 0.1em; font-size: 2em; font-weight: 900; line-height: 1; color: #fff; opacity: 0; transform: scale(0.2);
  text-shadow: 0 0 0.12em #2b1d10, 0 0.06em 0 #2b1d10, 0 -0.06em 0 #2b1d10, 0.06em 0 0 #2b1d10, -0.06em 0 0 #2b1d10, 0 0 0.5em var(--gem); }
#slot-machine .sm-reel.stopped .sm-count { animation: sm-pop 0.45s cubic-bezier(0.2, 1.8, 0.4, 1) 0.08s both; }
#slot-machine .sm-line { position: absolute; left: 0.1em; right: 0.1em; top: 50%; height: 0; pointer-events: none; }
#slot-machine .sm-line::before, #slot-machine .sm-line::after { content: ''; position: absolute; top: -0.55em; border: 0.55em solid transparent; filter: drop-shadow(0 0 0.25em #ffd24a); }
#slot-machine .sm-line::before { left: -0.1em; border-left-color: #ffd24a; }
#slot-machine .sm-line::after { right: -0.1em; border-right-color: #ffd24a; }
#slot-machine .sm-plates { display: flex; gap: 0.7em; margin: 0.65em 0.94em 0; }
#slot-machine .sm-plate { flex: 1; padding: 0.36em 0; border-radius: 0.42em; text-align: center; font-size: max(12px, 0.88em); font-weight: 850; white-space: nowrap; color: #50381f;
  background: linear-gradient(#fce3ac, #d6aa70 64%, #b9824f); box-shadow: inset 0 0.1em 0 #fff3cd, 0 0.13em 0.2em #22150ed0; }
#slot-machine .sm-plate.on { color: #2b1d10; animation: sm-pop 0.4s cubic-bezier(0.2, 1.8, 0.4, 1) both; }
#slot-machine .sm-base { display: flex; justify-content: center; margin-top: 0.85em; }
#slot-machine .sm-pull { font: inherit; font-size: max(16px, 1.1em); font-weight: 850; min-height: 44px; padding: 0.55em 1.75em; border: 1px solid #ffebbc; border-radius: 0.72em; color: #37261b; cursor: pointer;
  background: linear-gradient(#ffe8b8, #e3af63); box-shadow: 0 0.2em 0 #8c5531, 0 0.4em 0.7em #17150db3; }
#slot-machine .sm-pull:active { transform: translateY(0.2em); box-shadow: 0 0.08em 0 #a3550c; }
#slot-machine:not(.wait) .sm-pull, #slot-machine:not(.spin) .sm-skip { display: none; }
#slot-machine .sm-base { min-height: 44px; }
#slot-machine .sm-skip { border: 1px solid #e0bc8366; border-radius: 0.72em; font: inherit; font-size: max(14px, 0.85em); font-weight: 750; padding: 0.48em 1.1em; color: #fff0ce; background: #242b27; cursor: pointer; }
#slot-machine .sm-skip:disabled { opacity: 0.6; cursor: default; }
#slot-machine .sm-choice { display: none; gap: 0.6em; }
#slot-machine.choice .sm-pull { display: none; }
#slot-machine.choice .sm-choice { display: flex; }
#slot-machine .sm-choice button { position: relative; overflow: hidden; font: inherit; font-size: max(13px, 0.92em); font-weight: 850; min-height: 44px; padding: 0.45em 0.85em; border: 1px solid #fff3c4; border-radius: 0.72em; color: #3f2b1b; cursor: pointer; box-shadow: 0 0.16em 0 #68432d; }
#slot-machine .sm-keep { background: #f5cf8d; }
#slot-machine .sm-respin { background: #d6e8d9; }
#slot-machine .sm-respin small { font-size: 0.78em; font-weight: 800; opacity: 0.8; }
#slot-machine .sm-keep-fill { position: absolute; inset: 0; background: rgba(255, 255, 255, 0.5); transform-origin: left center; pointer-events: none; }
#slot-machine .sm-keep span { position: relative; }
#slot-machine.choice .sm-reel { cursor: pointer; }
#slot-machine.choice .sm-reel.nolock { cursor: not-allowed; }
#slot-machine .sm-reel.locked { box-shadow: 0 0 0 0.24em #ffffff, 0 0 1.5em #ffffff; }
#slot-machine .sm-reel.locked::after { content: '🔒'; position: absolute; left: 0.12em; top: 0.08em; z-index: 3; font-size: 1.5em; filter: drop-shadow(0 0.06em 0.1em rgba(0, 0, 0, 0.6)); }
#slot-machine .sm-tray { position: relative; height: 1.15em; margin: 0.8em 3.2em 0; border-radius: 0.3em 0.3em 0.8em 0.8em; background: linear-gradient(#22090f, #5a1220); box-shadow: inset 0 0.25em 0.5em rgba(0, 0, 0, 0.85), 0 0.08em 0 rgba(255, 255, 255, 0.3); }

#slot-machine .sm-lever { position: absolute; right: -3.15em; top: 6.4em; width: 3.3em; height: 11em; padding: 0; border: 0; background: transparent; font: inherit; cursor: pointer; }
#slot-machine .sm-lever:disabled { cursor: default; }
#slot-machine .sm-socket { position: absolute; left: 0; bottom: 0; width: 2.6em; height: 2.9em; border-radius: 0 0.8em 0.8em 0; background: linear-gradient(90deg, #a36a14, #ffe08a 45%, #b9812a); box-shadow: 0 0.2em 0.5em rgba(0, 0, 0, 0.5); }
#slot-machine .sm-stick { position: absolute; left: 1.05em; bottom: 1.5em; width: 0.62em; height: 8.6em; border-radius: 0.3em; background: linear-gradient(90deg, #8c8c96, #fbfbff 45%, #7c7c88); box-shadow: 0 0.1em 0.3em rgba(0, 0, 0, 0.5); }
#slot-machine .sm-knob { position: absolute; left: 50%; top: -1.5em; width: 2.6em; height: 2.6em; margin-left: -1.3em; border-radius: 50%;
  background: radial-gradient(circle at 34% 30%, #ffc49a, #d66b54 40%, #73382c 80%); box-shadow: 0 0.25em 0.5em rgba(0, 0, 0, 0.5); }
#slot-machine.wait .sm-stick { animation: sm-nudge 1.1s ease-in-out infinite; }
#slot-machine .sm-lever.pulled .sm-stick { animation: sm-lever 0.62s cubic-bezier(0.3, 0, 0.3, 1) both; }
#slot-machine button:focus-visible { outline: 2px solid #fff1a2; outline-offset: 3px; }

#slot-machine .sm-fx { position: absolute; inset: 0; pointer-events: none; z-index: 5; }
#slot-machine .sm-coin { position: absolute; width: 1.5em; height: 1.5em; margin: -0.75em 0 0 -0.75em; animation: sm-coin-x var(--dur) linear both; }
#slot-machine .sm-coin i { display: block; width: 100%; height: 100%; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff6c8, #ffc233 45%, #c47a0c 80%); box-shadow: inset 0 0 0 0.14em #e39a17, 0 0.1em 0.2em rgba(0, 0, 0, 0.35);
  animation: sm-coin-y var(--dur) cubic-bezier(0.25, 0.6, 0.5, 1) both; }
#slot-machine .sm-spark { position: absolute; width: 0.5em; height: 0.5em; margin: -0.25em; border-radius: 50%; background: #fff; box-shadow: 0 0 0.5em 0.18em var(--c, #ffd24a); animation: sm-spark 0.55s ease-out both; }
#slot-machine .sm-burst { position: absolute; left: 50%; top: 45%; width: 4em; height: 4em; margin: -2em; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, 0.95), rgba(255, 220, 110, 0.5) 45%, rgba(255, 220, 110, 0) 70%); animation: sm-burst 0.6s ease-out both; }

@keyframes sm-drop { from { transform: translate(-1.5em, -70vh) rotate(-4deg); } to { transform: translate(-1.5em, 0); } }
@keyframes sm-shake { 0%, 100% { transform: translate(-1.5em, 0); } 12% { transform: translate(-2.1em, 0.35em) rotate(-1.2deg); } 28% { transform: translate(-0.9em, -0.3em) rotate(1.1deg); } 44% { transform: translate(-1.9em, 0.22em) rotate(-0.7deg); } 62% { transform: translate(-1.2em, -0.15em) rotate(0.5deg); } 80% { transform: translate(-1.65em, 0.08em); } }
@keyframes sm-flash { from { background-color: rgba(255, 255, 255, 0.95); } to { background-color: rgba(255, 255, 255, 0); } }
@keyframes sm-pop { from { opacity: 0; transform: scale(0.2); } to { opacity: 1; transform: scale(1); } }
@keyframes sm-nudge { 50% { height: 8em; } }
@keyframes sm-lever { 0% { height: 8.6em; } 38% { height: 2.3em; } 62% { height: 2.3em; } 100% { height: 8.6em; } }
@keyframes sm-coin-x { to { transform: translateX(var(--x)) rotate(var(--r)); } }
@keyframes sm-coin-y { 0% { transform: translateY(0) scale(0.5); } 38% { transform: translateY(var(--up)) scale(1); } 100% { transform: translateY(var(--down)) scale(1); opacity: 0.2; } }
@keyframes sm-spark { from { transform: rotate(var(--a)) translateX(0.5em) scale(1); opacity: 1; } to { transform: rotate(var(--a)) translateX(var(--d)) scale(0.2); opacity: 0; } }
@keyframes sm-burst { from { transform: scale(0.4); opacity: 1; } to { transform: scale(7); opacity: 0; } }
@media (max-aspect-ratio: 1/1) { #slot-machine .sm-cab { --w: min(540px, 82vw, 57svh); } }
@media (prefers-reduced-motion: reduce) {
  #slot-machine .sm-cab, #slot-machine.shake .sm-cab, #slot-machine .sm-stick,
  #slot-machine.jackpot .sm-sign, #slot-machine.jackpot .sm-jack,
  #slot-machine .sm-reel.stopped .sm-count, #slot-machine .sm-reel.stopped .sm-shade,
  #slot-machine .sm-plate.on { animation: none; }
  #slot-machine .sm-reel.stopped .sm-count { opacity: 1; transform: none; }
  #slot-machine.leave .sm-cab { transition: opacity ${SLOT_LEAVE}s; transform: translateX(-1.5em); }
}
`;

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

/**
 * `sound(name, pitch)` 는 소리(없어도 된다). `artBase` 는 카드 그림 폴더.
 * 돌려주는 것은 예전 소라 릴과 같은 모양(play · skip · update · active · revealing · state)에 pull · waiting · busy · cancel 을 더했다.
 */
export function createSlotMachine({ sound = () => {}, artBase = './packs/legend/slot/' } = {}) {
  if (!document.getElementById('slot-machine-css')) {
    const style = el('style');
    style.id = 'slot-machine-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const art = (type) => `${artBase}${ANIMALS[type]}.webp`;
  for (const type of SLOT_ORDER) { const img = new Image(); img.src = art(type); img.decode?.().catch(() => {}); }   // 미리 받아 풀어 둔다

  const root = el('div');
  root.id = 'slot-machine';
  root.tabIndex = -1;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'slot-title');
  const rays = el('div', 'sm-rays');
  rays.setAttribute('aria-hidden', 'true');
  const cab = el('div', 'sm-cab');
  const sign = el('div', 'sm-sign');
  const title = el('h2', 'sm-title', '왕관 슬롯');
  title.id = 'slot-title';
  sign.appendChild(title);
  const body = el('div', 'sm-body');
  const msg = el('div', 'sm-msg');
  msg.setAttribute('aria-live', 'polite');
  const windows = el('div', 'sm-windows');
  const reels = [0, 1, 2].map((index) => {
    const reel = el('button', 'sm-reel');
    reel.type = 'button';
    reel.disabled = true;
    reel.setAttribute('aria-label', `표적 ${index + 1}`);
    const strip = el('span', 'sm-strip');
    strip.setAttribute('aria-hidden', 'true');
    for (let j = 0; j < TILES; j++) {
      const type = SLOT_ORDER[(((CENTER - j) % 5) + 5) % 5];
      const tile = el('span', 'sm-tile');
      tile.dataset.animal = ANIMALS[type];
      const face = el('span', 'sm-face');
      // 배경 그림이 아니라 <img>: 흐림 필터를 켜고 끌 때 다시 그리면서 그림이 한 프레임 비는 일이 없다
      const pic = el('span', 'sm-pic');
      const img = el('img');
      img.decoding = 'sync';
      img.alt = '';
      img.draggable = false;
      img.src = art(type);
      pic.appendChild(img);
      face.append(pic, el('span', 'sm-glyph', GLYPHS[type]));
      tile.appendChild(face);
      strip.appendChild(tile);
    }
    const count = el('span', 'sm-count');
    count.setAttribute('aria-hidden', 'true');
    reel.append(strip, el('span', 'sm-shade'), count);
    windows.appendChild(reel);
    return { reel, strip, count, stopped: false, target: 40, last: -1, w: 0, h: 0 };
  });
  windows.appendChild(el('div', 'sm-line'));
  const plates = el('div', 'sm-plates');
  const plateEls = [0, 1, 2].map(() => { const p = el('div', 'sm-plate', '—'); plates.appendChild(p); return p; });
  const base = el('div', 'sm-base');
  const pullBtn = el('button', 'sm-pull', '레버 당기기');
  pullBtn.type = 'button';
  pullBtn.id = 'slot-pull';
  const skipBtn = el('button', 'sm-skip', '결과 바로 보기');
  skipBtn.type = 'button';
  // 잠그고 다시 돌리기(2단계): 멈춘 뒤에 뜨는 두 단추. 「이대로 시작」에는 줄어드는 띠가 깔린다.
  const choice = el('div', 'sm-choice');
  const keepBtn = el('button', 'sm-keep');
  keepBtn.type = 'button';
  keepBtn.id = 'slot-keep';
  const keepFill = el('i', 'sm-keep-fill');
  keepBtn.append(keepFill, el('span', '', '이대로 시작'));
  const respinBtn = el('button', 'sm-respin');
  respinBtn.type = 'button';
  respinBtn.id = 'slot-respin';
  choice.append(keepBtn, respinBtn);
  base.append(pullBtn, skipBtn, choice);
  const tray = el('div', 'sm-tray');
  body.append(msg, windows, plates, base, tray);
  const lever = el('button', 'sm-lever');
  lever.id = 'slot-lever';
  lever.type = 'button';
  lever.setAttribute('aria-label', '레버 당기기');
  const stick = el('span', 'sm-stick');
  stick.appendChild(el('span', 'sm-knob'));
  lever.append(el('span', 'sm-socket'), stick);
  const fx = el('div', 'sm-fx');
  const jack = el('div', 'sm-jack', 'JACKPOT!');
  const crown = el('span', 'sm-crown', '♛');
  crown.setAttribute('aria-hidden', 'true');
  cab.append(crown, sign, body, lever, fx, jack);
  root.append(rays, cab);
  document.body.appendChild(root);

  let phase = 'idle';      // idle · wait · spin · done(멈춘 뒤 보여 주는 중) · leave
  let t = 0;
  let goals = [];
  let onStop = null;
  let stops = [...SLOT_STOPS];
  let decel = [...SLOT_DECEL];
  let endAt = SLOT_STOPS[2] + SLOT_HOLD;
  let skipped = false;
  let jackpot = false;
  let joker = false;            // 조커 잭팟: 하나(둘째 칸)만 채우면 왕관 완성
  let plays = 0;
  let pulls = 0;
  let tickAt = 0;
  let srcGoals = [];            // 세트 순서 그대로의 목표(릴 순서는 다시 돌린 뒤 달라질 수 있다)
  let offer = null;             // { lockable: [참·거짓 ×3], pick(lock) → { set, order } | null }
  let choosing = false;         // 멈춘 뒤 고르는 중
  let held = false;             // 칸을 건드려 시계를 세웠다
  let lock = null;              // 잠근 릴 번호
  let respun = false;           // 이번 판에 이미 다시 돌렸다
  let previousFocus = null;
  const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const setPhase = (next) => {
    phase = next;
    root.classList.toggle('on', next !== 'idle');
    for (const name of ['wait', 'spin', 'done', 'leave']) root.classList.toggle(name, next === name);
    lever.disabled = next !== 'wait';
    skipBtn.disabled = skipped;
    if (next !== 'done') for (const { reel } of reels) reel.disabled = true;
    if (next === 'idle') {
      root.classList.remove('win', 'shake', 'jackpot', 'choice');
      choosing = false;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      previousFocus = null;
    }
  };

  function sparks(at, n, color, far) {
    const box = fx.getBoundingClientRect();
    const r = at.getBoundingClientRect();
    for (let k = 0; k < n; k++) {
      const s = el('i', 'sm-spark');
      s.style.left = `${r.left + r.width / 2 - box.left}px`;
      s.style.top = `${r.top + r.height / 2 - box.top}px`;
      s.style.setProperty('--a', `${(k / n) * 360 + Math.random() * 20}deg`);
      s.style.setProperty('--d', `${far * (0.7 + Math.random() * 0.6)}em`);
      s.style.setProperty('--c', color);
      fx.appendChild(s);
      setTimeout(() => s.remove(), 700);
    }
  }
  function coins(n) {
    const box = fx.getBoundingClientRect();
    const r = tray.getBoundingClientRect();
    for (let k = 0; k < n; k++) {
      const c = el('span', 'sm-coin');
      c.appendChild(el('i'));
      c.style.left = `${r.left + r.width * (0.2 + Math.random() * 0.6) - box.left}px`;
      c.style.top = `${r.top + r.height / 2 - box.top}px`;
      c.style.setProperty('--x', `${(Math.random() - 0.5) * 30}em`);
      c.style.setProperty('--up', `${-(7 + Math.random() * 13)}em`);
      c.style.setProperty('--down', `${6 + Math.random() * 10}em`);
      c.style.setProperty('--r', `${(Math.random() - 0.5) * 900}deg`);
      c.style.setProperty('--dur', `${0.9 + Math.random() * 0.7}s`);
      c.style.animationDelay = c.firstChild.style.animationDelay = `${Math.random() * 0.35}s`;
      fx.appendChild(c);
      setTimeout(() => c.remove(), 2200);
    }
  }

  // 창과 타일의 크기(소수점까지). 기계가 뜰 때와 화면 크기가 바뀔 때 다시 잰다.
  function measure() {
    for (const r of reels) {
      // 계산된 높이를 쓴다: getBoundingClientRect 는 내려오는 동안의 기울임(변형)에 부풀고, clientWidth 는 정수로 깎인다
      r.w = parseFloat(getComputedStyle(r.strip.firstChild).height) || r.reel.clientWidth;
      r.h = parseFloat(getComputedStyle(r.reel).height) || r.reel.clientHeight;
    }
  }
  window.addEventListener('resize', () => { if (phase !== 'idle') measure(); });

  function draw() {
    const reduced = still();
    for (const [i, r] of reels.entries()) {
      const left = slotRemaining(i, t, stops, decel);
      const pos = r.target - left + (left === 0 ? slotBounce(t - stops[i]) : 0);
      const q = reduced ? (left > 0 ? (i * 2 + 1) % 5 : r.target % 5) : ((pos % 5) + 5) % 5;
      r.strip.style.transform = `translateY(${(r.h - r.w) / 2 - (CENTER - q) * r.w}px)`;
      r.reel.classList.toggle('fast', !reduced && left > 1.4);
      if (phase !== 'spin') continue;
      // 느려지는 릴은 그림이 넘어갈 때마다 「딸깍」
      const step = Math.floor(pos);
      if (left > 0 && left < 7 && step !== r.last && t - tickAt > 0.05) { tickAt = t; sound('slotTick', 0.9 + Math.min(0.5, left * 0.07)); }
      r.last = step;
      if (left === 0 && !r.stopped) {
        r.stopped = true;
        const goal = goals[i];
        r.reel.style.setProperty('--gem', GEM_COLORS[goal.type] || '#ffcf5a');
        r.reel.classList.add('stopped');
        // 잭팟은 칸마다의 수량 대신 동물 이름만 — 「몇 마리 사냥」은 안내 띠가 말한다
        r.count.textContent = jackpot ? '' : `×${goal.count}`;
        plateEls[i].textContent = jackpot ? tName(goal.type) : `${tName(goal.type)} ×${goal.count}`;
        plateEls[i].classList.add('on');
        const spinning = reels.filter((x) => !x.stopped).length;
        if (!reduced) sparks(r.reel, spinning ? 6 : 14, GEM_COLORS[goal.type] || '#ffd24a', spinning ? 5 : 8);
        if (spinning === 1) msg.textContent = isEnDoc() ? (jackpot ? 'Two matching…?!' : 'Hold on… last one!') : (jackpot ? '같은 말이 둘…! 설마?!' : '두근두근… 마지막 하나!');
        if (onStop) onStop(i, goal);
        if (!spinning) win();
      }
    }
  }

  function win() {
    const en = isEnDoc();
    setPhase('done');
    root.classList.add('win');
    msg.textContent = en
      ? (jackpot ? `🎰 JACKPOT! Hunt ${joker ? srcGoals[1].count : srcGoals[0].count + srcGoals[1].count} ${tName(srcGoals[0].type)} — 2× prize` : '🎯 Targets set! Fill two first to forge your crown')
      : (jackpot ? `🎰 잭팟! ${tName(srcGoals[0].type)} ${joker ? srcGoals[1].count : srcGoals[0].count + srcGoals[1].count}마리 사냥 — 보상 2배` : '🎯 표적 확정! 먼저 둘을 잡으면 왕관 완성');
    // 잭팟이 아니고 아직 다시 돌리지 않았으면 고를 시간을 준다
    choosing = Boolean(offer && !respun && !jackpot);
    if (choosing) {
      held = false;
      lock = null;
      endAt = t + SLOT_CHOICE_SEC;
      msg.textContent = en ? '🎯 Targets set! Lock one reel & respin, or go!' : '🎯 표적 확정! 아쉬우면 한 칸 잠그고 한 번 더';
      root.classList.add('choice');
      showChoice();
      keepBtn.focus({ preventScroll: true });
    } else {
      root.focus({ preventScroll: true });
    }
    sound('slotCoins', 1);
    if (jackpot) { root.classList.add('jackpot'); sound('slotCoins', 1.26); endAt += 0.9; }
    if (still()) return;
    root.classList.add('shake');
    fx.appendChild(el('div', 'sm-burst'));
    setTimeout(() => fx.querySelector('.sm-burst')?.remove(), 700);
    coins(jackpot ? 45 : 18);
  }

  function showChoice() {
    const en = isEnDoc();
    for (const [i, r] of reels.entries()) {
      r.reel.classList.toggle('locked', lock === i);
      r.reel.classList.toggle('nolock', !offer?.lockable?.[i]);
      r.reel.disabled = false;
      r.reel.setAttribute('aria-label', `${plateEls[i].textContent} ${offer?.lockable?.[i] ? (en ? 'Lock' : '잠금') : (en ? 'Locked' : '잠금 불가')}`);
      r.reel.setAttribute('aria-pressed', String(lock === i));
    }
    respinBtn.innerHTML = '';
    respinBtn.append(en ? (lock == null ? '🔁 Respin all 3' : '🔁 Respin other 2') : (lock == null ? '🔁 셋 다 다시' : '🔁 나머지 둘 다시'), ' ', el('small', '', en ? 'Acorns −30%' : '도토리 −30%'));
    keepBtn.classList.toggle('held', held);
    keepFill.style.display = held ? 'none' : '';
  }
  /** 고르는 중에 릴을 누른다: 그 칸을 잠그거나 푼다(한 칸만). 잠가도 갈 세트가 없는 칸은 못 잠근다. */
  function lockReel(i) {
    if (!choosing || !reels[i]) return false;
    const en = isEnDoc();
    held = true;
    if (!offer.lockable?.[i]) { msg.textContent = en ? 'This reel has no alternate target set' : '이 칸은 잠가도 바꿀 표적이 없어요'; showChoice(); return false; }
    lock = lock === i ? null : i;
    msg.textContent = en
      ? (lock == null ? 'Unlocked — respin all three' : `🔒 ${tName(goals[i].type)} locked — respin the rest!`)
      : (lock == null ? '잠금을 풀었어요 — 셋 다 다시 돌릴 수 있어요' : `🔒 ${tName(goals[i].type)}는 그대로 — 나머지 둘을 다시!`);
    sound('slotTick', lock == null ? 0.8 : 1.3);
    showChoice();
    return true;
  }
  /** 이대로 시작한다. */
  function keep() {
    if (!choosing) return false;
    choosing = false;
    root.classList.remove('choice');
    endAt = t;
    leave();
    return true;
  }
  /** 한 번 더 돌린다. 잠근 칸은 서 있고 나머지만 돈다. 새 세트는 엔진이 정한다(`offer.pick`). */
  function respin() {
    if (!choosing) return false;
    const next = offer.pick(lock);
    if (!next?.set) { msg.textContent = isEnDoc() ? 'Cannot respin right now' : '지금은 다시 돌릴 수 없어요'; return false; }
    respun = true;
    choosing = false;
    root.classList.remove('choice', 'win', 'shake');
    fx.textContent = '';
    srcGoals = next.set.goals.slice(0, 3);
    goals = (next.order || [0, 1, 2]).map((gi) => ({ ...srcGoals[gi], index: gi }));
    jackpot = slotIsJackpot(goals);
    joker = jackpot && Boolean(next.set.joker);
    const free = [0, 1, 2].filter((i) => i !== lock);
    stops = [-1, -1, -1];
    decel = [...SLOT_DECEL];
    free.forEach((i, k) => {
      const slot = free.length === 3 ? k : k + 1;   // 둘만 돌면 「쿵 · … 쾅」
      stops[i] = SLOT_STOPS[slot] - (free.length === 3 ? 0 : 0.6);
      decel[i] = SLOT_DECEL[slot];
    });
    const lastReel = free[free.length - 1];
    if (jackpot) { stops[lastReel] += SLOT_JACKPOT_EXTRA; decel[lastReel] = SLOT_JACKPOT_DECEL; }
    endAt = Math.max(...stops) + SLOT_HOLD;
    skipped = false;
    t = 0;
    tickAt = 0;
    pulls += 1;
    for (const [i, r] of reels.entries()) {
      r.reel.classList.remove('nolock');
      if (i === lock) {
        // 잠근 칸: 그림은 그대로. 잭팟이 되면 수량 표시만 맞춘다
        r.count.textContent = jackpot ? '' : `×${goals[i].count}`;
        plateEls[i].textContent = jackpot ? NAMES[goals[i].type] : `${NAMES[goals[i].type]} ×${goals[i].count}`;
        continue;
      }
      r.stopped = false;
      r.last = -1;
      r.target = slotTarget(goals[i].type);
      r.reel.classList.remove('stopped', 'fast');
      r.count.textContent = '';
      plateEls[i].textContent = '?';
      plateEls[i].classList.remove('on');
    }
    lever.classList.remove('pulled');
    void lever.offsetWidth;
    lever.classList.add('pulled');
    msg.textContent = isEnDoc() ? 'Spinning again…!' : '한 번 더… 돌아간다!';
    sound('slotLever', 1.12);
    setPhase('spin');
    skipBtn.focus({ preventScroll: true });
    return true;
  }

  /**
   * 기계를 띄우고 레버를 기다린다. `set` 은 계약 세트, `stop(i, goal)` 은 릴이 멈출 때마다 불린다(`goal.index` 는 세트 안의 자리).
   * `opts.respin` = { lockable, pick } 을 주면 멈춘 뒤 「잠그고 다시 돌리기」를 고를 수 있다.
   */
  function play(set, stop = null, opts = {}) {
    const en = isEnDoc();
    title.textContent = en ? 'Crown Slot' : '왕관 슬롯';
    pullBtn.textContent = en ? 'Pull Lever' : '레버 당기기';
    skipBtn.textContent = en ? 'Skip' : '결과 바로 보기';
    keepBtn.lastChild.textContent = en ? 'Start Now' : '이대로 시작';
    lever.setAttribute('aria-label', en ? 'Pull lever' : '레버 당기기');
    if (phase === 'idle' && !root.contains(document.activeElement)) previousFocus = document.activeElement;
    srcGoals = set.goals.slice(0, 3);
    goals = srcGoals.map((g, index) => ({ ...g, index }));
    offer = opts.respin || null;
    choosing = false;
    held = false;
    lock = null;
    respun = false;
    onStop = stop;
    jackpot = slotIsJackpot(goals);
    joker = jackpot && Boolean(set.joker);
    stops = [...SLOT_STOPS];
    decel = [...SLOT_DECEL];
    if (jackpot) { stops[2] += SLOT_JACKPOT_EXTRA; decel[2] = SLOT_JACKPOT_DECEL; }
    endAt = stops[2] + SLOT_HOLD;
    skipped = false;
    t = 0;
    plays += 1;
    fx.textContent = '';
    cab.style.removeProperty('--lx');
    cab.style.removeProperty('--ly');
    lever.classList.remove('pulled');
    msg.textContent = opts.pot > 0
      ? (en ? `🌰 Carried pot ${opts.pot} — win to take it all!` : `🌰 쌓인 판돈 ${opts.pot} — 이번 판을 이기면 다 가져가요!`)
      : (en ? 'Pull the lever to spin three match targets!' : '레버를 당겨 이번 판에 잡을 말 셋을 뽑아요!');
    for (const [i, r] of reels.entries()) {
      r.stopped = false;
      r.last = -1;
      r.target = slotTarget(goals[i].type);
      r.reel.classList.remove('stopped', 'fast', 'locked', 'nolock');
      r.reel.removeAttribute('aria-pressed');
      r.reel.setAttribute('aria-label', en ? `Target ${i + 1}` : `표적 ${i + 1}`);
      r.count.textContent = '';
      plateEls[i].textContent = '—';
      plateEls[i].classList.remove('on');
    }
    root.classList.remove('win', 'shake', 'jackpot', 'choice');
    setPhase('wait');
    measure();
    // 기다리는 동안은 띠가 조금씩 어긋난 채 서 있다
    for (const [i, r] of reels.entries()) {
      r.strip.style.transform = `translateY(${(r.h - r.w) / 2 - (CENTER - ((i * 2 + 1) % 5)) * r.w}px)`;
    }
    try { pullBtn.focus({ preventScroll: true }); } catch (e) { /* 초점을 못 줘도 된다 */ }
    return true;
  }

  /** 레버를 당긴다 — 기다리는 중일 때만. */
  function pull() {
    if (phase !== 'wait') return false;
    pulls += 1;
    t = 0;
    tickAt = 0;
    lever.classList.remove('pulled');
    void lever.offsetWidth;
    lever.classList.add('pulled');
    msg.textContent = isEnDoc() ? 'Spinning…!' : '돌아간다…!';
    sound('slotLever', 1);
    setPhase('spin');
    skipBtn.focus({ preventScroll: true });
    return true;
  }

  /** 도는 중에 누르면: 아직 안 멈춘 릴을 짧은 차이로 지금 멈춘다. 결과는 같다. */
  function skip() {
    if (phase !== 'spin' || skipped) return false;
    skipped = true;
    skipBtn.disabled = true;
    root.focus({ preventScroll: true });
    let k = 0;
    for (const [i, r] of reels.entries()) {
      if (r.stopped) continue;
      decel[i] = 0.12;
      stops[i] = Math.min(stops[i], t + 0.14 + 0.13 * k);
      k += 1;
    }
    endAt = Math.max(...stops) + SLOT_HOLD_SKIPPED;
    return true;
  }

  function leave() {
    // HUD 가 있으면 그쪽으로 빨려 든다
    const hud = document.getElementById('contract-hud')?.getBoundingClientRect();
    const me = cab.getBoundingClientRect();
    if (hud && hud.width > 0) {
      cab.style.setProperty('--lx', `${hud.left + hud.width / 2 - (me.left + me.width / 2)}px`);
      cab.style.setProperty('--ly', `${hud.top + hud.height / 2 - (me.top + me.height / 2)}px`);
    }
    setPhase('leave');
  }

  /** 판이 바뀌었다: 아무 일 없이 치운다. */
  function cancel() {
    if (phase === 'idle') return false;
    fx.textContent = '';
    setPhase('idle');
    return true;
  }

  function update(dt) {
    if (phase === 'idle' || phase === 'wait') return;
    t += dt;
    if (phase === 'spin' || phase === 'done') draw();
    if (phase === 'done' && choosing) {
      if (held) return;                                   // 칸을 건드렸다 — 단추를 누를 때까지 기다린다
      keepFill.style.transform = `scaleX(${Math.max(0, Math.min(1, (endAt - t) / SLOT_CHOICE_SEC)).toFixed(3)})`;
      if (t >= endAt) keep();
      return;
    }
    if (phase === 'done' && t >= endAt) leave();
    else if (phase === 'leave' && t >= endAt + SLOT_LEAVE) { fx.textContent = ''; setPhase('idle'); }
  }

  const onPull = (e) => { e.preventDefault(); e.stopPropagation(); pull(); };
  pullBtn.addEventListener('click', onPull);
  lever.addEventListener('click', onPull);
  skipBtn.addEventListener('click', skip);
  root.addEventListener('pointerdown', (e) => { if (phase === 'spin' && !skipBtn.contains(e.target)) { e.preventDefault(); skip(); } });
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const choices = [...root.querySelectorAll('button:not(:disabled)')].filter((button) => button.getClientRects().length);
    const current = choices.indexOf(document.activeElement);
    if (current !== -1 && (e.shiftKey ? current > 0 : current < choices.length - 1)) return;
    e.preventDefault();
    (e.shiftKey ? choices.at(-1) : choices[0])?.focus();
  });
  keepBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); keep(); });
  respinBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); respin(); });
  for (const [i, r] of reels.entries()) r.reel.addEventListener('click', (e) => { if (!choosing) return; e.preventDefault(); e.stopPropagation(); lockReel(i); });

  function refreshLang() {
    const en = isEnDoc();
    title.textContent = en ? 'Crown Slot' : '왕관 슬롯';
    pullBtn.textContent = en ? 'Pull Lever' : '레버 당기기';
    skipBtn.textContent = en ? 'Skip' : '결과 바로 보기';
    if (keepBtn.lastChild) keepBtn.lastChild.textContent = en ? 'Start Now' : '이대로 시작';
    lever.setAttribute('aria-label', en ? 'Pull lever' : '레버 당기기');
    for (const [i, r] of reels.entries()) r.reel.setAttribute('aria-label', en ? `Target ${i + 1}` : `표적 ${i + 1}`);
    if (phase === 'wait') msg.textContent = en ? 'Pull the lever to spin three match targets!' : '레버를 당겨 이번 판에 잡을 말 셋을 뽑아요!';
    if (choosing) showChoice();
  }

  return {
    play, pull, skip, cancel, update, keep, respin, lockReel, refreshLang,
    /** 멈춘 뒤 「이대로 · 다시」를 고르는 중인가. */
    choosing: () => choosing,
    /** 레버를 당긴 뒤 기계가 다 빠질 때까지. */
    active: () => phase === 'spin' || phase === 'done' || phase === 'leave',
    waiting: () => phase === 'wait',
    /** 화면에 떠 있는가(기다리는 중 포함). */
    busy: () => phase !== 'idle',
    /** 아직 표적을 다 공개하지 않았는가(건너뛰기가 뜻이 있는 동안). */
    revealing: () => phase === 'spin',
    state: () => ({ active: phase === 'spin' || phase === 'done' || phase === 'leave', waiting: phase === 'wait', phase, t: phase === 'idle' || phase === 'wait' ? null : +t.toFixed(3), skipped, plays, pulls,
      jackpot, stopped: reels.map((r) => r.stopped), goals: goals.map((g) => `${g.type}${g.count}`), layout: 'machine',
      choosing, held, lock, respun, lockable: offer ? offer.lockable.slice() : null })
  };
}
