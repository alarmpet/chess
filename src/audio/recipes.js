// Every sound in the game is synthesised from these recipes, so there are no audio files to license or download.
// A tone is { at, dur, wave, f, gain } plus optional filter, vib (pitch wobble) and am (volume wobble).
// `f` lists frequencies swept evenly across the tone. Numbers are starting values to tune by ear.

const tone = (at, dur, wave, f, gain, extra = {}) => ({ at, dur, wave, f, gain, ...extra });
const chirp = (at, a, b, dur = 0.055, gain = 0.2) => tone(at, dur, 'triangle', [a, b], gain);
const thud = (at, a, b, dur, gain) => tone(at, dur, 'sine', [a, b], gain);
const puff = (at, dur, cutoff, gain) => tone(at, dur, 'noise', [0], gain, { filter: { type: 'lowpass', f: [cutoff], q: 0.7 } });
const notes = (list, wave, dur, gain, gap) => list.map((f, i) => tone(i * gap, dur, wave, [f, f * 1.01], gain));

// Cute voices, not real animals: a real roar does not fit these characters and frightens small children.
// Each animal has several takes because one sound repeated forty times a game wears out fast.
export const VOICES = {
  pawn: [
    [chirp(0, 1900, 2700), chirp(0.085, 2100, 2900)],
    [chirp(0, 2400, 1800, 0.075)],
    [chirp(0, 1800, 2500, 0.04), chirp(0.06, 2000, 2700, 0.04), chirp(0.12, 2300, 3000, 0.05)]
  ],
  knight: [
    [tone(0, 0.14, 'sine', [260, 780], 0.3)],
    [tone(0, 0.12, 'sine', [320, 900], 0.28), tone(0.13, 0.09, 'sine', [420, 980], 0.18)],
    [tone(0, 0.17, 'sine', [220, 640], 0.32)]
  ],
  bishop: [
    [tone(0, 0.32, 'triangle', [175, 215, 150], 0.36, { filter: { type: 'lowpass', f: [720], q: 1 }, vib: { rate: 6, depth: 7 } })],
    [tone(0, 0.26, 'triangle', [205, 165], 0.34, { filter: { type: 'lowpass', f: [680], q: 1 }, vib: { rate: 7, depth: 6 } })],
    [
      tone(0, 0.2, 'triangle', [160, 190], 0.3, { filter: { type: 'lowpass', f: [700], q: 1 } }),
      tone(0.2, 0.2, 'triangle', [190, 150], 0.3, { filter: { type: 'lowpass', f: [700], q: 1 } })
    ]
  ],
  rook: [
    [thud(0, 125, 46, 0.34, 0.55), puff(0, 0.12, 260, 0.2)],
    [thud(0, 150, 54, 0.28, 0.5), puff(0, 0.1, 320, 0.2)],
    [thud(0, 110, 42, 0.4, 0.55), puff(0.02, 0.14, 220, 0.22)]
  ],
  queen: [
    [tone(0, 0.24, 'sawtooth', [520, 880, 620], 0.8, { filter: { type: 'bandpass', f: [900, 1500, 1000], q: 2.2 }, vib: { rate: 8, depth: 12 } })],
    [tone(0, 0.2, 'sawtooth', [600, 960, 720], 0.75, { filter: { type: 'bandpass', f: [1000, 1650, 1150], q: 2.2 } })],
    [tone(0, 0.3, 'sawtooth', [480, 820, 540], 0.8, { filter: { type: 'bandpass', f: [850, 1400, 900], q: 2.2 }, vib: { rate: 7, depth: 14 } })]
  ],
  king: [
    [tone(0, 0.42, 'sawtooth', [210, 340, 190], 0.3, { filter: { type: 'lowpass', f: [700, 1300, 620], q: 1.4 }, am: { rate: 27, depth: 0.45 } })],
    [
      tone(0, 0.14, 'sawtooth', [240, 300], 0.22, { filter: { type: 'lowpass', f: [900], q: 1.2 } }),
      tone(0.16, 0.34, 'sawtooth', [300, 200], 0.3, { filter: { type: 'lowpass', f: [1200, 640], q: 1.4 }, am: { rate: 25, depth: 0.4 } })
    ],
    [tone(0, 0.36, 'sawtooth', [240, 370, 220], 0.28, { filter: { type: 'lowpass', f: [760, 1400, 680], q: 1.4 }, am: { rate: 30, depth: 0.5 } })]
  ]
};

// `pace` is seconds between footsteps; null means one sound for the whole move (a leap, a roll).
export const STEPS = {
  pawn: { pace: 0.13, tones: [tone(0, 0.03, 'triangle', [1400, 900], 0.07)] },
  knight: { pace: null, tones: [tone(0, 0.22, 'sine', [180, 540, 250], 0.18, { vib: { rate: 18, depth: 26 } })] },
  bishop: { pace: null, tones: [tone(0, 0.48, 'noise', [0], 0.45, { filter: { type: 'lowpass', f: [320, 540, 300], q: 1 }, am: { rate: 9, depth: 0.7 } })] },
  rook: { pace: 0.26, tones: [thud(0, 92, 50, 0.11, 0.3), puff(0, 0.05, 240, 0.1)] },
  queen: { pace: 0.22, tones: [tone(0, 0.05, 'sine', [430, 300], 0.07)] },
  king: { pace: 0.34, tones: [tone(0, 0.09, 'triangle', [150, 92], 0.2)] }
};

export const IMPACT_SOUNDS = {
  small: [thud(0, 920, 300, 0.09, 0.42), puff(0, 0.03, 3200, 0.2)],
  medium: [thud(0, 520, 150, 0.15, 0.55), puff(0, 0.06, 2200, 0.3), chirp(0.03, 1400, 1900, 0.07, 0.1)],
  big: [
    thud(0, 150, 40, 0.5, 0.8),
    puff(0, 0.32, 1500, 0.42),
    ...notes([1320, 1760, 2349], 'triangle', 0.16, 0.1, 0.07).map((t) => ({ ...t, at: t.at + 0.08 }))
  ]
};

// 타점에서 먼저 들리는 종별 음색. 공통 충격음 위에서 짧게 들리고 동물 목소리는 그 뒤에서 시작한다.
export const SIGNATURE_SOUNDS = {
  pawn: [chirp(0, 1320, 720, 0.036, 0.15), chirp(0.047, 1240, 1710, 0.047, 0.12)],
  knight: [thud(0, 320, 132, 0.072, 0.23), puff(0, 0.034, 2300, 0.19), thud(0.059, 257, 102, 0.092, 0.21), chirp(0.093, 1950, 970, 0.066, 0.085)],
  bishop: [thud(0, 150, 77, 0.23, 0.30), tone(0.054, 0.21, 'noise', [0], 0.16, { filter: { type: 'bandpass', f: [1600, 760], q: 1.1 } }), chirp(0.114, 530, 810, 0.11, 0.07)],
  rook: [thud(0, 92, 43, 0.31, 0.40), puff(0, 0.035, 3950, 0.24), puff(0.075, 0.19, 530, 0.21), chirp(0.115, 680, 270, 0.062, 0.11)],
  queen: [tone(0, 0.135, 'noise', [0], 0.28, { filter: { type: 'bandpass', f: [4600, 1650], q: 1.55 } }),
    tone(0.069, 0.115, 'noise', [0], 0.16, { filter: { type: 'bandpass', f: [5700, 2800], q: 1.9 } }), chirp(0.101, 2800, 1250, 0.086, 0.08)],
  king: [tone(0, 0.33, 'sawtooth', [130, 179, 95], 0.18, { filter: { type: 'lowpass', f: [780, 540], q: 1.1 }, am: { rate: 29, depth: 0.44 } }),
    thud(0.045, 137, 58, 0.22, 0.26), puff(0.083, 0.23, 580, 0.12)]
};

export const SOUNDS = {
  place: [tone(0, 0.055, 'triangle', [640, 300], 0.16), puff(0, 0.02, 1800, 0.07)],
  check: [chirp(0, 930, 1050, 0.079, 0.22), chirp(0.094, 1420, 1180, 0.115, 0.16), thud(0, 279, 156, 0.115, 0.10)],
  gemLand: [chirp(0, 1550, 2080, 0.083, 0.16), chirp(0.047, 2020, 2640, 0.125, 0.095)],
  promote: [thud(0, 440, 174, 0.17, 0.15), ...notes([659, 882, 1109, 1568, 2093], 'triangle', 0.14, 0.13, 0.07), chirp(0.30, 1920, 2700, 0.18, 0.07)],
  mate: [thud(0, 147, 66, 0.27, 0.18), ...notes([392, 523, 659, 784, 1047, 1319], 'triangle', 0.24, 0.15, 0.078),
    thud(0.32, 261, 196, 0.41, 0.11), chirp(0.41, 1568, 1397, 0.28, 0.06)],
  lose: notes([659, 554, 440, 370], 'triangle', 0.28, 0.14, 0.16),
  draw: notes([587, 587, 659], 'triangle', 0.22, 0.13, 0.15),
  button: [tone(0, 0.03, 'sine', [1250, 900], 0.07)],
  clap: [puff(0, 0.03, 3800, 0.42), puff(0.06, 0.04, 3200, 0.36), chirp(0.1, 1500, 2100, 0.08, 0.1)],
  // 소라 릴(PP-1): 솟는 물기둥 · 멈춤 「쿵」 · 마지막 「쾅」과 반짝임. 합성 대역 — 고른 ElevenLabs 음원이 들어오면 바꾼다
  // (계획서 2026-11-11 slot-chess §9-2: 음원이 없으면 합성으로 돈다).
  reelRise: [puff(0, 0.3, 2600, 0.22), tone(0, 0.28, 'sine', [180, 520], 0.1), chirp(0.2, 900, 1700, 0.08, 0.08)],
  reelStop: [thud(0, 190, 70, 0.16, 0.42), puff(0, 0.05, 1400, 0.2), chirp(0.03, 700, 520, 0.06, 0.08)],
  reelFinal: [thud(0, 170, 55, 0.24, 0.5), puff(0, 0.09, 2200, 0.3), ...notes([1047, 1319, 1568, 2093], 'triangle', 0.16, 0.13, 0.05).map((n) => ({ ...n, at: n.at + 0.05 }))],
  // 매치 포인트 무대(PP-1 ⑤): 낮고 여린 심장 박자 한 번(쿵-쿵). 되풀이 타이머가 아니라 수가 놓일 때마다 한 번만 친다.
  heartBeat: [thud(0, 82, 46, 0.16, 0.2), thud(0.19, 74, 42, 0.2, 0.15)],
  // 왕관 슬롯머신(11-18): 레버 「철컥-윙」 · 느려지는 릴의 「딸깍」 · 마지막의 동전 쏟아짐. 전부 합성.
  slotLever: [thud(0, 150, 60, 0.09, 0.4), puff(0, 0.04, 1800, 0.25), tone(0.08, 0.5, 'sawtooth', [90, 420], 0.07), chirp(0.1, 500, 1500, 0.4, 0.06)],
  slotTick: [tone(0, 0.03, 'square', [1500, 900], 0.07), puff(0, 0.015, 3000, 0.1)],
  // 결정타 스펙터클(11-23, src/fx/spectacleFx.js): 기 모으기 0.55초 + 원소마다 약 1.1초. 귀로 맞출 출발값이다 — 들어 보지 못했다.
  specCharge: [tone(0, 0.55, 'sine', [150, 620], 0.1), tone(0.1, 0.45, 'triangle', [300, 1240], 0.06), tone(0, 0.55, 'noise', [0], 0.1, { filter: { type: 'bandpass', f: [300, 2600], q: 1.2 } }),
    chirp(0.2, 900, 1500, 0.06, 0.05), chirp(0.34, 1200, 1900, 0.06, 0.06), chirp(0.45, 1500, 2400, 0.07, 0.07)],
  specPawn: [thud(0, 220, 110, 0.18, 0.2), ...notes([1047, 1319, 1568, 2093, 2637, 3136, 2637, 3136], 'triangle', 0.16, 0.1, 0.085), tone(0.1, 0.8, 'noise', [0], 0.05, { filter: { type: 'bandpass', f: [4200, 6200], q: 2 }, am: { rate: 14, depth: 0.7 } })],
  specKnight: [...[0, 0.3, 0.6].flatMap((at, i) => [tone(at, 0.09, 'noise', [0], 0.25 + 0.06 * i, { filter: { type: 'bandpass', f: [5200, 1400], q: 0.8 } }), thud(at + 0.015, 190 - 20 * i, 48, 0.22 + 0.06 * i, 0.21 + 0.05 * i),
    tone(at, 0.07, 'sawtooth', [2400, 300], 0.07)]), tone(0.64, 0.7, 'noise', [0], 0.16, { filter: { type: 'lowpass', f: [900, 160], q: 0.7 } })],
  specBishop: [tone(0, 1.2, 'sine', [98, 104], 0.2, { am: { rate: 5, depth: 0.3 } }), ...notes([523, 659, 784, 1047, 1319], 'triangle', 0.7, 0.085, 0.11), tone(0.5, 0.6, 'sine', [1568, 1580], 0.06, { vib: { rate: 6, depth: 10 } }),
    tone(0.05, 0.9, 'noise', [0], 0.05, { filter: { type: 'bandpass', f: [2400, 3600], q: 3 } })],
  specRook: [tone(0, 1.15, 'noise', [0], 0.42, { filter: { type: 'lowpass', f: [240, 1500, 380], q: 0.8 }, am: { rate: 7, depth: 0.35 } }), thud(0, 96, 40, 0.6, 0.34), tone(0.55, 0.6, 'noise', [0], 0.2, { filter: { type: 'bandpass', f: [2600, 5200], q: 0.9 } }),
    thud(0.6, 70, 36, 0.5, 0.22)],
  specQueen: [...[0, 0.13, 0.26].flatMap((at, i) => [tone(at, 0.2, 'noise', [0], 0.26, { filter: { type: 'bandpass', f: [900 + 300 * i, 4200], q: 1.6 } }), tone(at, 0.18, 'sawtooth', [640 + 120 * i, 1500], 0.06)]),
    thud(0.3, 170, 60, 0.3, 0.26), ...notes([1568, 1319, 1760, 1397, 1976, 1568], 'triangle', 0.1, 0.06, 0.09).map((t) => ({ ...t, at: t.at + 0.42 }))],
  specKing: [tone(0, 0.9, 'sawtooth', [150, 330, 170], 0.2, { filter: { type: 'lowpass', f: [500, 1500, 560], q: 1.3 }, am: { rate: 24, depth: 0.45 } }), thud(0, 110, 44, 0.5, 0.25),
    tone(0.1, 0.8, 'noise', [0], 0.14, { filter: { type: 'lowpass', f: [400, 1800, 300], q: 0.8 } }), ...notes([392, 523, 659, 784], 'triangle', 0.3, 0.07, 0.12).map((t) => ({ ...t, at: t.at + 0.35 }))],
  // 섬 짓기(12-04, src/village/buildReveal.js BUILD_SECONDS 1.6): 기초 「쿵」과 흙먼지 · 나무 「똑딱」 셋 · 지붕이 덮일 때 작은 반짝. 귀로 맞출 출발값 — 들어 보지 못했다.
  build: [thud(0, 170, 62, 0.18, 0.4), puff(0, 0.22, 700, 0.2), ...[0.3, 0.55, 0.85].map((at, i) => tone(at, 0.045, 'triangle', [880 - 60 * i, 470], 0.12)),
    puff(0.85, 0.03, 2400, 0.06), chirp(1.35, 1320, 1760, 0.12, 0.07), chirp(1.45, 1760, 2349, 0.13, 0.05)],
  slotCoins: [...notes([1319, 1568, 1760, 2093, 2349, 2637, 2093, 2637, 3136], 'triangle', 0.09, 0.13, 0.07), ...[0, 0.11, 0.2, 0.31, 0.43, 0.52, 0.66, 0.8].map((at) => tone(at + 0.03, 0.05, 'square', [2600 + (at * 900) % 700, 2100], 0.05)), puff(0, 0.5, 5200, 0.12)]
};

/** The latest moment any tone in a recipe is still ringing. */
export function recipeLength(tones) {
  return Math.max(0, ...tones.map((t) => t.at + t.dur));
}

/** A random take, never the one just played. `last` is the index used last time, or -1. */
export function pickTake(count, last, rng = Math.random) {
  if (count <= 1) return 0;
  if (last < 0) return Math.floor(rng() * count);
  const i = Math.floor(rng() * (count - 1));
  return i >= last ? i + 1 : i;
}

/** Footstep start times for a move lasting `seconds`. */
export function stepTimes(type, seconds) {
  const pace = STEPS[type]?.pace;
  if (!pace) return [0];
  const times = [];
  for (let t = 0; t < seconds - 0.04 && times.length < 10; t += pace) times.push(Number(t.toFixed(3)));
  return times;
}

const SOUND_SETTINGS_KEY = 'wildcrown.sound.v1';

export function readMuted(storage) {
  try {
    return JSON.parse(storage.getItem(SOUND_SETTINGS_KEY) || '{}').muted === true;
  } catch (e) {
    return false;
  }
}

export function writeMuted(storage, muted) {
  try {
    storage.setItem(SOUND_SETTINGS_KEY, JSON.stringify({ muted }));
  } catch (e) {}
}
