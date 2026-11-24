// 슬롯 소환전 화면(시험 스위치 ?lab=summon, src/rules/summonGame.js 의 화면). 전부 DOM 이라 드로우콜을 쓰지 않는다.
// 위쪽 가운데: 「나 ●●○ · 릴 창 · 상대 ●○○」. 오른쪽: 레버 단추(차면 빛난다). 판 시작에는 군단 릴이 돌고 멈춘다.
// 릴은 정해진 결과를 보여 줄 뿐이고, 결과를 바꾸는 아슬아슬 연출은 넣지 않는다.

const ANIMALS = { p: 'meerkat', n: 'kangaroo', b: 'panda', r: 'rhino', q: 'tiger', k: 'lion' };
const NAMES = { p: '미어캣', n: '캥거루', b: '판다', r: '코뿔소', q: '호랑이' };
export const SUMMON_SPIN_MS = 1000;     // 레버 릴이 도는 시간
export const SUMMON_ARMY_MS = 1500;     // 판 시작 군단 릴

const CSS = `
#summon-bar { position: fixed; z-index: 44; left: 50%; top: 78px; transform: translateX(-50%); display: none; align-items: center; gap: 10px; padding: 6px 14px;
  border: 1px solid var(--wc-brass, #ac8050); border-radius: 15px; background: var(--wc-dark-panel, #183438); color: #fff2d7; font-weight: 900; box-shadow: 0 6px 18px #17333765; pointer-events: none; white-space: nowrap; }
#summon-bar.on { display: flex; }
#summon-bar .sb-side { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 11px; opacity: 0.9; min-width: 4.4em; }
#summon-bar .sb-gems { font-size: 18px; letter-spacing: 2px; color: #ffd24a; }
#summon-bar .sb-side.them .sb-gems { color: #ff9d8a; }
#summon-bar .sb-reel { position: relative; width: 58px; height: 58px; border-radius: 9px; overflow: hidden; background: #fff4d6; border: 2px solid var(--wc-gold, #e9bd77); }
#summon-bar .sb-reel img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
#summon-bar .sb-reel .sb-star { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; font-size: 34px; color: #ff9d3c; background: rgba(255, 244, 214, 0.85); }
#summon-bar .sb-reel.star .sb-star { display: flex; }
#summon-bar .sb-reel.spin img { animation: sb-blur 0.09s linear infinite; }
#summon-bar .sb-reel.hit { animation: sb-pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
#summon-bar .sb-army { font-size: 11px; font-weight: 700; opacity: 0.85; max-width: 9em; white-space: normal; line-height: 1.25; text-align: center; }
#summon-lever { position: fixed; z-index: 44; right: 14px; top: 50%; transform: translateY(-50%); display: none; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  width: 84px; height: 84px; border-radius: 50%; border: 4px solid #8a5a00; background: #c9b9a0; color: #5a2d0c; font: inherit; font-weight: 900; font-size: 12px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35); cursor: default; pointer-events: auto; }
#summon-lever.on { display: flex; }
#summon-lever .sl-icon { font-size: 30px; line-height: 1; filter: grayscale(0.8); }
#summon-lever.ready { background: radial-gradient(circle at 35% 30%, #fff3c8, #e9b569); cursor: pointer; animation: sl-glow 0.9s ease-in-out infinite; }
#summon-lever.ready .sl-icon { filter: none; }
#summon-lever:disabled { opacity: 0.85; }
#summon-toast { position: fixed; z-index: 45; left: 50%; top: 42%; transform: translate(-50%, -50%); display: none; padding: 12px 20px; border-radius: 18px; background: #fff8e4; color: #5a2d0c;
  border: 3px solid #ffcf5a; font-weight: 900; font-size: 20px; text-align: center; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4); pointer-events: none; }
#summon-toast.on { display: block; animation: sb-pop 0.4s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
#summon-toast .st-sub { display: block; font-size: 13px; font-weight: 700; opacity: 0.8; margin-top: 4px; }
@keyframes sb-blur { 0% { transform: translateY(-30%); } 100% { transform: translateY(30%); } }
@keyframes sb-pop { 0% { transform: translate(var(--tx, 0), var(--ty, 0)) scale(0.6); } 100% { transform: translate(var(--tx, 0), var(--ty, 0)) scale(1); } }
@keyframes sl-glow { 50% { box-shadow: 0 0 0 8px rgba(255, 210, 74, 0.45), 0 6px 16px rgba(0, 0, 0, 0.35); } }
#summon-toast.on { --tx: -50%; --ty: -50%; }
@media (max-width: 520px) { #summon-bar { top: 104px; } #summon-bar .sb-army { display: none; } #summon-lever { top: auto; bottom: 150px; width: 76px; height: 76px; } }
@media (prefers-reduced-motion: reduce) { #summon-bar .sb-reel.spin img, #summon-lever.ready, #summon-toast.on, #summon-bar .sb-reel.hit { animation: none; } }
`;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** 군단을 사람 말로: 「코뿔소 · 캥거루 · 판다 · 미어캣 2」 */
export function armyLabel(types) {
  const n = {};
  for (const t of types) n[t] = (n[t] || 0) + 1;
  return ['q', 'r', 'b', 'n', 'p'].filter((t) => n[t]).map((t) => (n[t] > 1 ? `${NAMES[t]} ${n[t]}` : NAMES[t])).join(' · ');
}

export function createSummonHud({ artBase = './packs/legend/cards/', onLever = () => {}, sound = () => {} } = {}) {
  const style = el('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const bar = el('div');
  bar.id = 'summon-bar';
  const mine = el('div', 'sb-side mine');
  const mineGems = el('span', 'sb-gems');
  mine.append(el('span', null, '나'), mineGems);
  const reel = el('div', 'sb-reel');
  const img = el('img');
  img.alt = '';
  const star = el('div', 'sb-star', '★');
  reel.append(img, star);
  const them = el('div', 'sb-side them');
  const themGems = el('span', 'sb-gems');
  them.append(el('span', null, '상대'), themGems);
  const army = el('div', 'sb-army');
  bar.append(mine, reel, them, army);
  const lever = el('button');
  lever.id = 'summon-lever';
  lever.type = 'button';
  const leverIcon = el('span', 'sl-icon', '🎰');
  const leverText = el('span', 'sl-text', '');
  lever.append(leverIcon, leverText);
  lever.addEventListener('click', () => { if (lever.classList.contains('ready')) onLever(); });
  const toast = el('div');
  toast.id = 'summon-toast';
  document.body.append(bar, lever, toast);
  const art = (type) => `${artBase}${ANIMALS[type] || 'meerkat'}_0.webp`;
  img.src = art('p');
  let spinning = false;
  let lastArgs = {};
  let api = null;
  let toastTimer = 0;

  const gems = (n, need) => '●'.repeat(Math.min(n, need)) + '○'.repeat(Math.max(0, need - n));
  function showToast(text, sub = '', ms = 1400) {
    toast.textContent = text;
    if (sub) toast.append(el('span', 'st-sub', sub));
    toast.classList.remove('on');
    void toast.offsetWidth;
    toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('on'), ms);
  }
  /** 릴을 돌리다 result(종류 배열)에서 멈춘다. pool 은 도는 동안 지나가는 그림들. */
  async function roll(result, { ms = SUMMON_SPIN_MS, pool = ['p', 'n', 'b', 'r'], isStar = false } = {}) {
    spinning = true;
    reel.classList.remove('hit', 'star');
    reel.classList.add('spin');
    const t0 = performance.now();
    let i = 0;
    while (performance.now() - t0 < ms) {
      img.src = art(pool[i++ % pool.length]);
      sound('slotTick', 1 + (i % 3) * 0.05);
      await sleep(Math.min(160, 50 + ((performance.now() - t0) / ms) * 110));   // 점점 느려진다
    }
    reel.classList.remove('spin');
    img.src = art(result[0]);
    if (isStar) reel.classList.add('star');
    void reel.offsetWidth;
    reel.classList.add('hit');
    sound('slotCoins', isStar ? 1.26 : 1);
    spinning = false;
    api.update(lastArgs);   // 도는 동안 막아 둔 단추를 지금 판에 맞춘다
  }
  api = {
    show() { bar.classList.add('on'); lever.classList.add('on'); },
    hide() { bar.classList.remove('on'); lever.classList.remove('on'); toast.classList.remove('on'); },
    busy: () => spinning,
    /** captures = { mine, theirs }, need, ready = 레버를 당길 수 있다, why = 못 당기는 까닭 한 마디 */
    update(args = {}) {
      lastArgs = args;
      const { mineN = 0, theirsN = 0, need = 3, ready = false, why = '' } = args;
      mineGems.textContent = gems(mineN, need);
      themGems.textContent = gems(theirsN, need);
      lever.classList.toggle('ready', ready && !spinning);
      lever.disabled = !ready || spinning;
      leverText.textContent = ready && !spinning ? '레버!' : spinning ? '도는 중' : why || '잡으면 충전';
      lever.setAttribute('aria-label', ready ? '레버를 당겨 증원 한 마리' : `레버: ${why || '말을 잡으면 찬다'}`);
    },
    /** 판 시작: 군단 릴. types = 군단의 말 종류 */
    async rollArmy(types) {
      army.textContent = armyLabel(types);
      await roll([types[0]], { ms: SUMMON_ARMY_MS, pool: types });
      showToast('🎰 이번 판 군단', `${armyLabel(types)} — 셋을 먼저 잡으면 왕관`, 2200);
    },
    /** 레버 한 번. who = 'mine' | 'theirs', types = 나온 말, isStar = ★ */
    async rollLever(types, { who = 'mine', isStar = false } = {}) {
      await roll(types, { isStar });
      const names = types.map((t) => NAMES[t]).join(' + ');
      showToast(isStar ? `★ 두 마리! ${names}` : `${names} 소환!`, who === 'mine' ? '뒷줄에 떨어졌어요' : '상대가 레버를 당겼어요', 1300);
    },
    note: showToast
  };
  return api;
}
