// 3대 3 소환전 화면(시험 스위치 ?lab=trio, 규칙 src/rules/trioGame.js). 전부 DOM 이라 드로우콜을 쓰지 않는다. 늦게 받는다.
// ① 판 시작: 화면 가운데에 세 칸 릴이 돌다 하나씩 멈춘다(이번 판의 말 셋).
// ② 점수판: 위쪽 단추 줄 **바로 아래**에 붙는다(줄이 두 줄로 접혀도 덮지 않게 자리를 잰다).
//    「나 ◆◆ | 말 셋 | ◆◆ 상대」 + 아랫줄(이기는 법 · 조커까지 남은 차례 → 조커가 떨어지면 버틴 횟수).
// ③ 알림: 점수판 바로 아래에 뜬다(판 가운데의 조커 칸을 가리지 않는다).
// ④ 무엇을 잡았나(사용자 지적 11-24 「뭘 먹었는지 확인이 안 된다」): 말 카드에 잡힌 쪽의 띠(백 = 흰 띠 · 흑 = 검은 띠)가 두르고
//    잡힌 순간 흑백으로 점멸한다. 보석 칸은 잡은 동물의 얼굴로 채운다. 잡힐 때마다 한 줄 알림.
// 릴은 정해진 결과를 보여 줄 뿐이다 — 결과를 바꾸는 아슬아슬 연출은 없다.

const ANIMALS = { p: 'meerkat', n: 'kangaroo', b: 'panda', r: 'rhino', q: 'tiger' };
const NAMES = { p: '미어캣', n: '캥거루', b: '판다', r: '코뿔소', q: '호랑이' };
const NAMES_EN = { p: 'Meerkat', n: 'Kangaroo', b: 'Panda', r: 'Rhino', q: 'Tiger' };
const isEnDoc = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';
const tName = (t) => (isEnDoc() ? NAMES_EN[t] : NAMES[t]) || '';
export const TRIO_REEL_MS = [700, 1050, 1400];   // 세 칸이 멈추는 때
export const TRIO_INTRO_MS = 2300;               // 릴이 화면에서 걷히는 때

const CSS = `
#trio-board { position: fixed; z-index: 44; left: 50%; top: 84px; transform: translateX(-50%); display: none; flex-direction: column; align-items: stretch; gap: 0; width: min(94vw, 440px);
  border-radius: 20px; border: 2px solid var(--wc-gold, #e9bd77); background: var(--wc-dark-panel, #183438); color: #fff2d7; font-family: system-ui, 'Malgun Gothic', sans-serif; font-weight: 900;
  box-shadow: 0 10px 26px rgba(8, 30, 34, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.14); pointer-events: none; overflow: hidden; }
#trio-board.on { display: flex; }
body.cinematic-ui-hidden #trio-board, body.cinematic-ui-hidden #trio-toast { display: none; }
#trio-board .tb-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; padding: 9px 12px 8px; }
#trio-board .tb-side { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 6px 4px 9px; border-radius: 14px; transition: background 0.25s, box-shadow 0.25s; background: rgba(255, 210, 74, 0.07); }
#trio-board .tb-side.them { background: rgba(255, 140, 120, 0.07); }
#trio-board .tb-side.turn { background: rgba(255, 210, 74, 0.22); box-shadow: inset 0 0 0 2px rgba(255, 210, 74, 0.85), 0 0 14px rgba(255, 210, 74, 0.35); }
#trio-board .tb-side.them.turn { background: rgba(255, 140, 120, 0.22); box-shadow: inset 0 0 0 2px rgba(255, 140, 120, 0.85), 0 0 14px rgba(255, 140, 120, 0.35); }
#trio-board .tb-name { font-size: 14px; letter-spacing: 0.02em; display: flex; align-items: center; gap: 5px; color: #ffe9a0; }
#trio-board .tb-side.them .tb-name { color: #ffc4b6; }
#trio-board .tb-name i { font-style: normal; font-size: 10px; font-weight: 800; padding: 1px 6px; border-radius: 999px; background: #ffd24a; color: #4a2a00; display: none; }
#trio-board .tb-side.them .tb-name i { background: #ff9d8a; color: #4a1208; }
#trio-board .tb-side.turn .tb-name i { display: inline-block; }
#trio-board .tb-gems { display: flex; gap: 7px; }
#trio-board .tb-gem { width: 24px; height: 24px; transform: rotate(45deg); border-radius: 5px; border: 2px solid rgba(255, 226, 150, 0.9); background: rgba(0, 0, 0, 0.38); box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.55); }
#trio-board .tb-side.them .tb-gem { border-color: rgba(255, 170, 150, 0.9); }
#trio-board .tb-gem.on { border-color: #fff6cf; background: linear-gradient(135deg, #fff3a8, #ffb72e 60%, #e98a00); box-shadow: 0 0 12px rgba(255, 196, 60, 0.95); }
#trio-board .tb-side.them .tb-gem.on { background: linear-gradient(135deg, #ffd0c4, #ff7a5c 60%, #d8452a); box-shadow: 0 0 12px rgba(255, 120, 90, 0.95); }
#trio-board .tb-gem.face { transform: none; border-radius: 50%; background-size: 92%; background-position: 50% 45%; background-color: #9fe3f0; border-width: 2.5px; }
#trio-board .tb-gem.pop { animation: tb-gem 0.5s cubic-bezier(0.2, 1.7, 0.4, 1) both; }
#trio-board .tb-side .tb-gem.on.face { background-color: #ffe9a8; background-size: 92%; background-position: 50% 45%; background-repeat: no-repeat; }
#trio-board .tb-gem.face.pop { animation: tb-face 0.5s cubic-bezier(0.2, 1.7, 0.4, 1) both; }
#trio-board .tb-side.point .tb-gem:not(.on) { animation: tb-want 0.9s ease-in-out infinite; }
#trio-board .tb-cards { display: flex; gap: 5px; align-items: center; }
#trio-board .tb-mid { display: flex; flex-direction: column; align-items: center; gap: 3px; }
#trio-board .tb-cap { font-size: 10px; font-weight: 800; color: #cfe0d8; letter-spacing: 0.02em; }
#trio-board .tb-foot { flex-wrap: wrap; row-gap: 2px; white-space: normal; text-align: center; line-height: 1.3; }
#trio-board .tb-joker { flex: 1 0 100%; }
#trio-board .tb-card { position: relative; width: 46px; height: 46px; border-radius: 10px; overflow: hidden; background: radial-gradient(circle at 50% 35%, #fff8e2, #8edce9 90%); border: 2px solid var(--wc-gold, #e9bd77); box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35); }
#trio-board .tb-card img { width: 92%; height: 92%; margin: 4% auto 0; object-fit: contain; display: block; transition: filter 0.3s; filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.25)); }
#trio-board .tb-card.lost-w.lost-b img { filter: grayscale(1) brightness(0.65); }
/* 잡힌 쪽의 띠: 위 = 흑, 아래 = 백. 잡힌 순간에는 카드 둘레가 흑백으로 점멸한다. */
#trio-board .tb-band { position: absolute; left: 0; right: 0; height: 34%; display: none; align-items: center; justify-content: center; font-size: 10px; font-weight: 900; letter-spacing: 0.02em; line-height: 1; }
#trio-board .tb-band.b { top: 0; background: rgba(20, 20, 24, 0.86); color: #fff; border-bottom: 1px solid #000; }
#trio-board .tb-band.w { bottom: 0; background: rgba(255, 255, 255, 0.92); color: #1a1a1a; border-top: 1px solid #c9c9c9; }
#trio-board .tb-card.lost-b .tb-band.b, #trio-board .tb-card.lost-w .tb-band.w { display: flex; }
#trio-board .tb-card.lost-w { border-color: #ffffff; }
#trio-board .tb-card.lost-b { border-color: #141418; }
#trio-board .tb-card.lost-w.lost-b { border-color: #8a8a8a; }
#trio-board .tb-card.flash { animation: tb-flash 0.3s steps(1, end) 8; }
#trio-board .tb-card.flash .tb-band { animation: tb-band 0.3s steps(1, end) 8; }
#trio-board .tb-foot { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 12px 7px; font-size: 12px; font-weight: 800; background: rgba(0, 0, 0, 0.26); border-top: 1px solid rgba(233, 189, 119, 0.35); white-space: nowrap; }
#trio-board .tb-rule { opacity: 0.95; }
#trio-board .tb-track { flex: 1; max-width: 120px; height: 7px; border-radius: 999px; background: rgba(255, 255, 255, 0.16); overflow: hidden; }
#trio-board .tb-track b { display: block; height: 100%; width: 0%; border-radius: 999px; background: linear-gradient(90deg, #ffe9a0, #ffb72e); transition: width 0.35s; }
#trio-board .tb-joker { color: #ffe9a0; }
#trio-board.joker { border-color: #fff2a8; box-shadow: 0 0 0 3px rgba(255, 242, 168, 0.35), 0 10px 26px rgba(8, 30, 34, 0.55); }
#trio-board.joker .tb-foot { background: linear-gradient(90deg, rgba(255, 210, 74, 0.34), rgba(255, 150, 60, 0.3)); color: #fffbe6; font-size: 13px; }
#trio-board.joker .tb-track { display: none; }
#trio-board.joker .tb-foot, #trio-board.over .tb-foot { white-space: normal; flex-wrap: wrap; row-gap: 1px; text-align: center; line-height: 1.25; }
#trio-board.over .tb-foot { font-size: 14px; color: #ffe9a0; }
#trio-toast { position: fixed; z-index: 45; left: 50%; top: 200px; transform: translateX(-50%); display: none; max-width: 92vw; padding: 9px 16px; border-radius: 16px; background: #fff8e4; color: #5a2d0c;
  border: 3px solid #ffcf5a; font-family: system-ui, 'Malgun Gothic', sans-serif; font-weight: 900; font-size: 17px; text-align: center; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.38); pointer-events: none; }
#trio-toast.on { display: block; animation: tb-toast 0.35s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
#trio-toast small { display: block; font-size: 12px; font-weight: 700; opacity: 0.82; margin-top: 2px; }
#trio-intro { position: fixed; z-index: 46; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(10, 34, 38, 0.72), rgba(10, 34, 38, 0.2) 62%, rgba(10, 34, 38, 0)); font-family: system-ui, 'Malgun Gothic', sans-serif; }
#trio-intro.on { display: flex; }
#trio-intro.out { animation: tb-out 0.4s ease-in both; }
#trio-intro .ti-title { font-size: 22px; font-weight: 900; color: #fff6dc; text-shadow: 0 2px 8px rgba(0, 0, 0, 0.6); }
#trio-intro .ti-machine { display: flex; gap: 10px; padding: 14px 16px; border-radius: 22px; border: 4px solid #e9bd77; background: linear-gradient(160deg, #7a2f1c, #4a160c); box-shadow: 0 16px 36px rgba(0, 0, 0, 0.55), inset 0 2px 0 rgba(255, 255, 255, 0.2); }
#trio-intro .ti-reel { width: min(24vw, 104px); height: min(24vw, 104px); border-radius: 14px; overflow: hidden; background: #fff4d6; border: 3px solid #fff0c0; box-shadow: inset 0 0 12px rgba(0, 0, 0, 0.25); }
#trio-intro .ti-reel img { width: 100%; height: 100%; object-fit: cover; display: block; }
#trio-intro .ti-reel.spin img { animation: tb-blur 0.09s linear infinite; }
#trio-intro .ti-reel.hit { animation: tb-hit 0.4s cubic-bezier(0.2, 1.7, 0.4, 1) both; border-color: #ffd24a; box-shadow: 0 0 18px rgba(255, 210, 74, 0.9); }
#trio-intro .ti-names { font-size: 17px; font-weight: 900; color: #ffe9a0; text-shadow: 0 2px 6px rgba(0, 0, 0, 0.6); min-height: 1.3em; }
#trio-intro .ti-rule { font-size: 14px; font-weight: 800; color: #fff2d7; padding: 6px 14px; border-radius: 999px; background: rgba(0, 0, 0, 0.42); }
@keyframes tb-gem { 0% { transform: rotate(45deg) scale(0.3); } 60% { transform: rotate(45deg) scale(1.45); } 100% { transform: rotate(45deg) scale(1); } }
@keyframes tb-face { 0% { transform: scale(0.3); } 60% { transform: scale(1.4); } 100% { transform: scale(1); } }
@keyframes tb-flash { 0% { box-shadow: 0 0 0 3px #ffffff, 0 0 14px 4px rgba(255, 255, 255, 0.9); } 50% { box-shadow: 0 0 0 3px #000000, 0 0 14px 4px rgba(0, 0, 0, 0.85); } }
@keyframes tb-band { 50% { opacity: 0.25; } }
@keyframes tb-want { 50% { border-color: #fff6cf; box-shadow: 0 0 10px rgba(255, 240, 180, 0.8); } }
@keyframes tb-toast { 0% { transform: translateX(-50%) translateY(-8px) scale(0.85); opacity: 0; } 100% { transform: translateX(-50%) scale(1); opacity: 1; } }
@keyframes tb-blur { 0% { transform: translateY(-34%); } 100% { transform: translateY(34%); } }
@keyframes tb-hit { 0% { transform: scale(0.82); } 100% { transform: scale(1); } }
@keyframes tb-out { 100% { opacity: 0; transform: scale(0.94); } }
@media (min-width: 900px) {
  #trio-board { width: 560px; }
  #trio-board .tb-row { padding: 11px 14px 10px; gap: 12px; }
  #trio-board .tb-card { width: 60px; height: 60px; border-radius: 12px; }
  #trio-board .tb-band { font-size: 12px; }
  #trio-board .tb-gem { width: 30px; height: 30px; border-radius: 6px; }
  #trio-board .tb-gems { gap: 10px; }
  #trio-board .tb-name { font-size: 16px; }
  #trio-board .tb-foot { font-size: 14px; padding: 8px 14px 9px; }
  #trio-board .tb-track { max-width: 170px; height: 9px; }
  #trio-toast { font-size: 19px; }
}
@media (max-width: 520px) {
  #trio-board .tb-card { width: 40px; height: 40px; }
  #trio-board .tb-band { font-size: 9px; }
  #trio-board .tb-gem { width: 20px; height: 20px; }
  #trio-board .tb-row { padding: 7px 8px 6px; gap: 5px; }
  #trio-board .tb-foot { font-size: 11px; gap: 6px; padding: 5px 8px 6px; }
  #trio-toast { font-size: 15px; }
}
@media (prefers-reduced-motion: reduce) { #trio-board .tb-card.flash, #trio-board .tb-card.flash .tb-band, #trio-board .tb-gem.pop, #trio-board .tb-side.point .tb-gem:not(.on), #trio-toast.on, #trio-intro .ti-reel.spin img, #trio-intro .ti-reel.hit, #trio-intro.out { animation: none; } }
`;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
import { josa } from '../shared/ko.js';
/** 말 셋을 사람 말로: 「호랑이 · 판다 · 미어캣」(뽑힌 순서 그대로) */
export const trioLabel = (types, en = isEnDoc()) => types.map((t) => (en ? NAMES_EN[t] : NAMES[t]) || '?').join(' · ');

export function createTrioHud({ artBase = './packs/legend/slot/', sound = () => {} } = {}) {
  const en = isEnDoc();
  const style = el('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const art = (type) => `${artBase}${ANIMALS[type] || 'meerkat'}.webp`;

  const board = el('div');
  board.id = 'trio-board';
  board.setAttribute('role', 'status');
  const row = el('div', 'tb-row');
  const side = (cls, label) => {
    const box = el('div', `tb-side ${cls}`);
    const name = el('div', 'tb-name');
    name.append(el('span', null, label), el('i', null, en ? 'Turn' : '차례'));
    const gems = el('div', 'tb-gems');
    box.append(name, gems);
    return { box, gems };
  };
  const mine = side('mine', en ? 'Me' : '나');
  const them = side('them', en ? 'Rival' : '상대');
  // 가운데 카드가 「상대의 말 목록」으로 읽혔다(LLM 대리 시험 11-26) — 양쪽이 같은 셋이라는 것을 적는다
  const cards = el('div', 'tb-cards');
  const mid = el('div', 'tb-mid');
  mid.append(el('span', 'tb-cap', en ? 'Both sides have' : '양쪽 모두 이 셋'), cards);
  row.append(mine.box, mid, them.box);
  const foot = el('div', 'tb-foot');
  const rule = el('span', 'tb-rule', en ? 'First to capture 2 wins' : '둘 먼저 잡으면 승리');
  const track = el('div', 'tb-track');
  const fill = el('b');
  track.append(fill);
  const joker = el('span', 'tb-joker', '');
  foot.append(rule, track, joker);
  board.append(row, foot);
  const toast = el('div');
  toast.id = 'trio-toast';
  const intro = el('div');
  intro.id = 'trio-intro';
  const introTitle = el('div', 'ti-title', en ? '🎰 This Round' : '🎰 이번 판의 말');
  const machine = el('div', 'ti-machine');
  const reels = [0, 1, 2].map(() => { const r = el('div', 'ti-reel'); const img = el('img'); img.alt = ''; img.src = art('p'); r.append(img); machine.append(r); return { r, img }; });
  const introNames = el('div', 'ti-names', '');
  const introRule = el('div', 'ti-rule', '');
  intro.append(introTitle, machine, introNames, introRule);
  document.body.append(board, toast, intro);

  let spinning = false;
  let run = 0;
  let toastTimer = 0;
  let last = { mineN: 0, theirsN: 0 };
  let cardTypes = [];          // 이번 판의 말 셋(카드 순서)
  let seenLost = { w: 0, b: 0 };   // 지금까지 띠를 두른 수 — 새로 잡힌 것만 점멸 · 알림
  const flashTimers = new Map();

  // 위쪽 단추 줄 바로 아래에 붙는다 — 줄이 두 줄로 접히는 폭에서도 단추를 덮지 않는다
  function place() {
    const top = document.getElementById('hud-top');
    const bottom = top ? top.getBoundingClientRect().bottom : 64;
    board.style.top = `${Math.round(Math.max(8, bottom) + 8)}px`;
    toast.style.top = `${Math.round(board.getBoundingClientRect().bottom + 8)}px`;
  }
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
  window.addEventListener('resize', place);

  /** faces = 잡은 동물들(순서대로). 있으면 그 칸을 얼굴로 채운다. */
  function gemsInto(box, n, need, was, faces = []) {
    while (box.children.length < need) box.append(el('span', 'tb-gem'));
    [...box.children].forEach((g, i) => {
      const on = i < n;
      const face = on && faces[i] ? art(faces[i]) : '';
      if (on && !g.classList.contains('on') && i >= was) { g.classList.remove('pop'); void g.offsetWidth; g.classList.add('pop'); }
      g.classList.toggle('on', on);
      g.classList.toggle('face', Boolean(face));
      g.style.backgroundImage = face ? `url("${face}")` : '';
      g.title = face ? tName(faces[i]) : '';
    });
  }
  /**
   * 잡힌 말을 카드에 맞춘다: 그 색에서 그 종류가 잡힌 n번째 = 그 종류 카드의 n번째. 같은 종류 카드가 모자라면(승급한 미어캣이 잡힘) 아직 띠가 없는 미어캣 카드.
   * 돌려주는 것: 카드마다 { w, b } 띠 여부.
   */
  function cardMarks(lost) {
    const marks = cardTypes.map(() => ({ w: false, b: false }));
    for (const color of ['w', 'b']) {
      for (const t of lost[color] || []) {
        let i = cardTypes.findIndex((ct, k) => ct === t && !marks[k][color]);
        if (i < 0) i = cardTypes.findIndex((ct, k) => ct === 'p' && !marks[k][color]);
        if (i < 0) i = marks.findIndex((m) => !m[color]);
        if (i >= 0) marks[i][color] = true;
      }
    }
    return marks;
  }
  function flash(card) {
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
    clearTimeout(flashTimers.get(card));
    flashTimers.set(card, setTimeout(() => card.classList.remove('flash'), 2500));
  }
  function showToast(text, sub = '', ms = 1600) {
    toast.textContent = text;
    if (sub) toast.append(el('small', null, sub));
    place();
    toast.classList.remove('on');
    void toast.offsetWidth;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
  }
  const api = {
    show() { board.classList.add('on'); place(); const top = document.getElementById('hud-top'); if (watch && top) watch.observe(top); },
    hide() { board.classList.remove('on'); toast.classList.remove('on'); intro.classList.remove('on'); watch?.disconnect(); },
    busy: () => spinning,
    update({ mineN = 0, theirsN = 0, need = 2, turn = null, toJoker = null, jokerAt = 25, hill = null, ended = '', lost = { w: [], b: [] }, me = 'w' } = {}) {
      const en = isEnDoc();
      const other = me === 'w' ? 'b' : 'w';
      mine.box.querySelector('.tb-name span').textContent = en ? 'Me' : '나';
      mine.box.querySelector('.tb-name i').textContent = en ? 'Turn' : '차례';
      them.box.querySelector('.tb-name span').textContent = en ? 'Rival' : '상대';
      them.box.querySelector('.tb-name i').textContent = en ? 'Turn' : '차례';
      gemsInto(mine.gems, mineN, need, last.mineN, lost[other] || []);
      gemsInto(them.gems, theirsN, need, last.theirsN, lost[me] || []);
      // 카드의 띠: 새로 잡힌 것만 점멸하고 한 줄 알림
      const marks = cardMarks(lost);
      const before = [...cards.children].map((c) => ({ w: c.classList.contains('lost-w'), b: c.classList.contains('lost-b') }));
      [...cards.children].forEach((c, i) => {
        const m = marks[i] || { w: false, b: false };
        c.classList.toggle('lost-w', m.w);
        c.classList.toggle('lost-b', m.b);
        if ((m.w && !before[i]?.w) || (m.b && !before[i]?.b)) flash(c);
        // 띠의 글자는 「백 · 흑」이 아니라 점수판과 같은 「나 · 상대」(LLM 대리 시험 2차 11-26: 내 말은 노란 받침인데 「백」이라 적혀 어린이 · 초보 역할이 몰랐다).
        const side = (col) => (col === me ? (en ? 'Me' : '나') : (en ? 'Rival' : '상대'));
        c.querySelector('.tb-band.w').textContent = `${side('w')} ✕`;
        c.querySelector('.tb-band.b').textContent = `${side('b')} ✕`;
        const who = [m.b && side('b'), m.w && side('w')].filter(Boolean).join(' · ');
        c.title = `${tName(cardTypes[i])}${who ? (en ? ` — ${who} captured` : ` — ${who} 잡힘`) : ''}`;
      });
      for (const color of ['w', 'b']) {
        const list = lost[color] || [];
        if (list.length > seenLost[color]) {
          const t = list[list.length - 1];
          const nm = tName(t) || (en ? 'Piece' : '말');
          if (en) {
            showToast(color === me ? `Your ${nm} captured` : `Captured rival ${nm}!`, `Card marked “${color === me ? 'Me' : 'Rival'} ✕”`, 1500);
          } else {
            showToast(color === me ? `내 ${nm}${josa(nm, '이', '가')} 잡혔어요` : `상대 ${nm}${josa(nm, '을', '를')} 잡았어요!`, `카드에 「${color === me ? '나' : '상대'} ✕」 띠`, 1500);
          }
        }
        seenLost[color] = list.length;
      }
      last = { mineN, theirsN };
      mine.box.classList.toggle('turn', turn === 'mine');
      them.box.classList.toggle('turn', turn === 'theirs');
      mine.box.classList.toggle('point', mineN === need - 1);
      them.box.classList.toggle('point', theirsN === need - 1);
      board.classList.toggle('over', turn == null);
      board.classList.toggle('joker', Boolean(hill));
      if (hill) {
        rule.textContent = en
          ? (!hill.held ? '★ Joker! Hold the glowing square twice to win' : hill.held.mine ? `★ Yours holds ${hill.held.count}/${hill.need}` : `★ Rival holds ${hill.held.count}/${hill.need}`)
          : (!hill.held ? '★ 조커! 빛나는 칸에서 두 번 버티면 승리' : hill.held.mine ? `★ 내 말이 조커 칸에! 버팀 ${hill.held.count}/${hill.need}` : `★ 상대가 조커 칸에! 버팀 ${hill.held.count}/${hill.need}`);
        joker.textContent = hill.left != null ? (en ? `${Math.ceil(hill.left / 2)} turns left` : `남은 ${Math.ceil(hill.left / 2)}차례`) : '';
      } else {
        rule.textContent = ended || (en ? 'First to capture 2 wins' : '둘 먼저 잡으면 승리');
        const left = toJoker == null ? null : Math.max(0, toJoker);
        track.style.display = left == null ? 'none' : '';
        fill.style.width = left == null ? '0%' : `${Math.round((1 - left / jokerAt) * 100)}%`;
        // 「조커까지 13차례」만으로는 무슨 일이 생기는지 아무도 몰랐다(LLM 대리 시험 11-26) — 그때 생기는 일과 이기는 법을 함께 적는다
        joker.textContent = left == null ? '' : (en ? `★ In ${Math.ceil(left / 2)} turns a joker square appears — hold it twice to win` : `★ ${Math.ceil(left / 2)}차례 뒤 가운데에 조커 칸 — 올라가 두 번 버티면 승리`);
      }
      board.setAttribute('aria-label', en ? `Me ${mineN} vs Rival ${theirsN}, first to ${need}` : `나 ${mineN} 대 상대 ${theirsN}, ${need}개 먼저 잡으면 승리`);
      place();
    },
    /** 판 시작: 세 칸 릴이 하나씩 멈춘다. types = 이번 판의 말 셋. sub = 이기는 법 한 줄. */
    async rollArmy(types, { sub = isEnDoc() ? 'First to capture 2 wins' : '둘을 먼저 잡으면 승리' } = {}) {
      const me = ++run;
      const en = isEnDoc();
      cardTypes = [...types];
      seenLost = { w: 0, b: 0 };
      introTitle.textContent = en ? '🎰 This Round' : '🎰 이번 판의 말';
      cards.replaceChildren(...types.map((t) => { const c = el('div', 'tb-card'); const img = el('img'); img.alt = tName(t); img.src = art(t); c.append(img, el('span', 'tb-band b', en ? 'B ✕' : '흑 ✕'), el('span', 'tb-band w', en ? 'W ✕' : '백 ✕')); c.title = tName(t); return c; }));
      place();
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { showToast(`🎰 ${trioLabel(types, en)}`, sub, 2200); return; }
      spinning = true;
      introNames.textContent = '';
      introRule.textContent = sub;
      intro.classList.remove('out');
      intro.classList.add('on');
      const pool = ['p', 'n', 'b', 'r', 'q'];
      reels.forEach((x) => { x.r.classList.remove('hit'); x.r.classList.add('spin'); });
      const t0 = performance.now();
      const stopped = [false, false, false];
      let tick = 0;
      while (run === me && performance.now() - t0 < TRIO_REEL_MS[2]) {
        const t = performance.now() - t0;
        reels.forEach((x, i) => {
          if (stopped[i]) return;
          if (t >= TRIO_REEL_MS[i]) {
            stopped[i] = true;
            x.r.classList.remove('spin');
            x.img.src = art(types[i]);
            void x.r.offsetWidth;
            x.r.classList.add('hit');
            sound('slotCoins', 1 + i * 0.12);
            introNames.textContent = trioLabel(types.slice(0, i + 1), en);
          } else x.img.src = art(pool[(tick + i * 2) % pool.length]);
        });
        sound('slotTick', 1 + (tick % 3) * 0.05);
        tick++;
        await sleep(70);
      }
      if (run !== me) return;   // 그 사이 새 판을 열었다 — 새 릴이 이어받는다
      reels.forEach((x, i) => { x.r.classList.remove('spin'); x.img.src = art(types[i]); x.r.classList.add('hit'); });
      introNames.textContent = trioLabel(types, en);
      await sleep(Math.max(0, TRIO_INTRO_MS - TRIO_REEL_MS[2] - 400));
      if (run !== me) return;
      intro.classList.add('out');
      await sleep(400);
      if (run !== me) return;
      intro.classList.remove('on', 'out');
      spinning = false;
    },
    note: showToast,
    /** 확인용: 지금 화면의 자리와 글자 */
    state: () => {
      const b = board.getBoundingClientRect();
      const top = document.getElementById('hud-top')?.getBoundingClientRect();
      return {
        on: board.classList.contains('on'), rect: { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) },
        hudBottom: top ? Math.round(top.bottom) : null, inside: b.left >= 0 && b.right <= window.innerWidth + 1,
        gems: [mine.gems, them.gems].map((g) => [...g.children].map((x) => (x.classList.contains('on') ? '◆' : '◇')).join('')),
        cards: cards.children.length, bands: [...cards.children].map((c) => (c.classList.contains('lost-b') ? 'B' : '-') + (c.classList.contains('lost-w') ? 'W' : '-')),
        faces: [mine.gems, them.gems].map((g) => [...g.children].filter((x) => x.classList.contains('face')).length), flashing: cards.querySelectorAll('.tb-card.flash').length, rule: rule.textContent, joker: joker.textContent, intro: intro.classList.contains('on'), toast: toast.classList.contains('on') ? toast.textContent : ''
      };
    }
  };
  return api;
}
