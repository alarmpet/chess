// Capture effects: star burst, shock ring, comic word, white flash, squash, camera shake.
// The stars are one InstancedMesh, so a burst costs one draw call however many fly.
import * as THREE from 'three';
import { IMPACT_TIERS, PIECE_SPARK } from './impactTier.js';
import { fxSettings } from './settings.js';
import { fxRand } from './fxRandom.js';

const MAX_SPARKS = 160;
const GRAVITY = 1.6;
const DIZZY_HEIGHT = 0.46;
// A sprite without size attenuation is drawn as if one unit away, where a 40 degree camera sees this many units top to bottom.
const SCREEN_HEIGHT = 2 * Math.tan((40 * Math.PI) / 360);

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.5;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false });
}

function wordTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const font = (px) => `900 ${px}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
  g.font = font(192);
  g.font = font(Math.min(192, Math.floor((192 * 448) / g.measureText(text).width)));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 32;
  g.strokeStyle = '#5a2d0c';
  g.strokeText(text, 256, 132);
  g.fillStyle = '#ffe14d';
  g.fillText(text, 256, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 흔들림 길이(초). */
const SHAKE_SEC = 0.24;

export function shakeAllowed() {
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    return fxSettings().shake;
  } catch (e) {
    return true;
  }
}

/** camera 가 있으면 글자를 화면 안쪽으로 내밀고(폰에서 잘리지 않게) 세로 화면에서 줄인다(TS-4, 11-30). */
export function createImpactFx(scene, camera = null) {
  const sparks = new THREE.InstancedMesh(starGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparks.frustumCulled = false;
  sparks.count = 0;
  scene.add(sparks);
  const pool = [];
  let nextSlot = 0;

  const rings = [];
  const wordTex = {};
  const words = [];
  const squashes = [];
  const flashes = [];
  const hops = [];
  const dizzies = [];
  // 어지러운 별: 잡힌 말마다 별 3개를 따로 그리면 3콜이라, 모든 별을 InstancedMesh 하나로 그린다(잡기 드로우콜 11-09).
  const DIZZY_STARS = 3;
  const DIZZY_CAP = 8 * DIZZY_STARS;
  const dizzyStars = new THREE.InstancedMesh(starGeometry(), new THREE.MeshBasicMaterial({ color: 0xffe14d }), DIZZY_CAP);
  dizzyStars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dizzyStars.frustumCulled = false;
  dizzyStars.count = 0;
  dizzyStars.visible = false;
  scene.add(dizzyStars);
  let shakeLeft = 0;
  let shakePower = 0;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  const shakeOffset = new THREE.Vector3();

  function burst(pos, type, tierId) {
    const tier = IMPACT_TIERS[tierId];
    const colors = PIECE_SPARK[type] || PIECE_SPARK.pawn;
    for (let i = 0; i < tier.particles; i++) {
      const slot = nextSlot;
      nextSlot = (nextSlot + 1) % MAX_SPARKS;
      const a = fxRand() * Math.PI * 2;
      const speed = 0.35 + fxRand() * 0.75;
      pool[slot] = {
        x: pos.x, y: pos.y + 0.12, z: pos.z,
        vx: Math.cos(a) * speed, vy: 0.5 + fxRand() * 1.1, vz: Math.sin(a) * speed,
        life: 0.45 + fxRand() * 0.35, total: 0.8,
        size: 0.03 + fxRand() * 0.03,
        spin: fxRand() * 8, angle: fxRand() * 6
      };
      sparks.setColorAt(slot, col.setHex(colors[i % colors.length]));
    }
    sparks.count = Math.max(sparks.count, Math.min(MAX_SPARKS, pool.length));
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
  }

  function ring(pos, tierId) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, pos.y + 0.012, pos.z);
    scene.add(mesh);
    rings.push({ mesh, age: 0, dur: 0.34, size: IMPACT_TIERS[tierId].ring });
  }

  function word(pos, tierId) {
    const tier = IMPACT_TIERS[tierId];
    label(pos, tier.word, tier.wordSize);
  }

  // 글자는 작게 나와 1.25배까지 부풀었다가 1배로 가라앉는다.
  function wordPop(u) {
    return u < 0.2 ? 0.4 + (u / 0.2) * 0.85 : 1.25 - Math.min(0.25, (u - 0.2) * 1.2);
  }
  function sizeWord(w, u) {
    const pop = wordPop(u);
    w.sprite.scale.set(w.size * 2 * pop, w.size * pop, 1);
  }

  // 사람 시험 A(잡기 연출 계획서 7절)는 글자 없이 동작만 보고 맞힌다. 녹화 때만 디버그 API 로 끈다.
  let wordsHidden = false;
  function setWordsHidden(on) { wordsHidden = Boolean(on); }

  function label(pos, text, size) {
    if (wordsHidden) return;
    wordTex[text] ||= wordTexture(text);
    // Pushed off to one side and tipped, so the word sits beside the blow rather than on top of it.
    // 11-30 블라인드 비평: 폰에서 「2연속!」과 「사악!」이 겹치고 오른쪽 끝에서 잘렸다.
    // ① 화면 안쪽으로 내민다 ② 아직 떠 있는 글자가 있으면 그 위로 쌓고 같은 쪽에 둔다 ③ 세로 화면이면 줄인다
    const live = words.filter((w) => w.age < w.dur * 0.7);
    let side = fxRand() < 0.5 ? -1 : 1;
    if (live.length) side = live[live.length - 1].side;
    else if (camera) {
      const x = p.copy(pos).project(camera).x;
      if (Math.abs(x) > 0.12) side = x > 0 ? -1 : 1;
    }
    const narrow = camera ? Math.max(0.6, Math.min(1, camera.aspect * 1.3)) : 1;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: wordTex[text], transparent: true, depthTest: false, sizeAttenuation: false, fog: false, rotation: -side * 0.12
    }));
    sprite.center.set(side > 0 ? 0.1 : 0.9, 0.5 - live.length * 1.05);
    sprite.position.set(pos.x, pos.y + 0.3, pos.z);
    sprite.renderOrder = 20;
    // 첫 크기를 바로 넣는다. 안 넣으면 다음 갱신 전 한 프레임 동안 기본 크기 1(화면 높이 전체)로 그려진다(PT 캡처 2026-11-07).
    const word = { sprite, side, age: 0, dur: 0.62, size: size * SCREEN_HEIGHT * narrow };
    sizeWord(word, 0);
    scene.add(sprite);
    words.push(word);
  }

  // Materials are shared between pieces of a role, so the flash works on this piece's own copies.
  function flash(root) {
    const mats = [];
    root.traverse((o) => {
      // Only lit materials have an emissive slot; the flat side ring under a piece does not.
      if (!o.isMesh || !o.material || !('emissive' in o.material)) return;
      o.material = o.material.clone();
      o.material.emissive = new THREE.Color(0xffffff);
      o.material.emissiveMap = null;
      o.material.emissiveIntensity = 1.4;
      mats.push(o.material);
    });
    flashes.push({ mats, age: 0, dur: 0.16 });
  }

  function squash(root, base, amount, dur) {
    squashes.push({ root, base, amount, age: 0, dur });
  }

  function hop(root, height, dur) {
    hops.push({ root, baseY: root.position.y, height, age: 0, dur });
  }

  // Stars circling the head of a bonked piece. The piece goes on bouncing away underneath them.
  function dizzy(root, dur) {
    if (dizzies.length * DIZZY_STARS >= DIZZY_CAP) dizzies.shift();
    dizzies.push({ root, age: 0, dur });
  }

  // 흔들림은 trauma²(threejs-gameplay-systems game-feel): 세기는 그대로, 끝으로 갈수록 빨리 잦아든다. 잡음은 시각의 함수(난수 아님).
  let shakeClock = 0;
  const wob = (t, k) => { const x = Math.sin(t * 12.9898 + k * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  function shake(power) {
    if (!power || !shakeAllowed()) return;
    shakePower = Math.max(shakePower, power);
    shakeLeft = SHAKE_SEC;
  }

  /** Real time: sparks, rings and words keep flying during the freeze, which is what sells the hit. */
  function update(dt) {
    for (let i = 0; i < pool.length; i++) {
      const b = pool[i];
      if (!b) continue;
      b.life -= dt;
      if (b.life <= 0) {
        sparks.setMatrixAt(i, m.makeScale(0, 0, 0));
        pool[i] = null;
        continue;
      }
      b.vy -= GRAVITY * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.79, b.y + b.vy * dt);
      b.z += b.vz * dt;
      b.angle += b.spin * dt;
      const k = Math.min(1, b.life / 0.2);
      e.set(b.angle, b.angle * 0.7, 0);
      sparks.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e), s.setScalar(b.size * k)));
    }
    sparks.instanceMatrix.needsUpdate = true;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      const u = Math.min(1, r.age / r.dur);
      r.mesh.scale.setScalar(r.size * (0.25 + 0.75 * (1 - (1 - u) ** 3)));
      r.mesh.material.opacity = 1 - u;
      if (u >= 1) {
        scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        rings.splice(i, 1);
      }
    }
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i];
      w.age += dt;
      const u = Math.min(1, w.age / w.dur);
      sizeWord(w, u);
      w.sprite.position.y += dt * 0.12;
      w.sprite.material.opacity = u > 0.7 ? (1 - u) / 0.3 : 1;
      if (u >= 1) {
        scene.remove(w.sprite);
        w.sprite.material.dispose();
        words.splice(i, 1);
      }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.age += dt;
      const k = Math.max(0, 1 - f.age / f.dur);
      for (const mat of f.mats) mat.emissiveIntensity = 1.4 * k;
      if (k <= 0) flashes.splice(i, 1);
    }
    shakeLeft = Math.max(0, shakeLeft - dt);
    shakeClock += dt;
    if (shakeLeft > 0) {
      const trauma = shakeLeft / SHAKE_SEC;
      const a = trauma * trauma * shakePower * 0.5;
      const f = Math.floor(shakeClock * 32);   // 초당 32번 바뀌는 계단 잡음 — 프레임 빠르기와 무관하게 같은 떨림
      shakeOffset.set(wob(f, 1) * a, wob(f, 2) * a, wob(f, 3) * a);
    } else {
      shakeOffset.set(0, 0, 0);
      shakePower = 0;
    }
  }

  /** Game time: the squash holds still during the freeze and springs back after it. */
  function updateGame(dt) {
    for (let i = squashes.length - 1; i >= 0; i--) {
      const q2 = squashes[i];
      q2.age += dt;
      const u = Math.min(1, q2.age / q2.dur);
      const wob = (1 - u) * Math.cos(u * Math.PI * 3) * q2.amount;
      q2.root.scale.set(q2.base * (1 + wob * 0.7), q2.base * (1 - wob), q2.base * (1 + wob * 0.7));
      if (u >= 1) squashes.splice(i, 1);
    }
    for (let i = hops.length - 1; i >= 0; i--) {
      const h = hops[i];
      h.age += dt;
      const u = Math.min(1, h.age / h.dur);
      h.root.position.y = h.baseY + Math.sin(u * Math.PI) * h.height;
      if (u >= 1) hops.splice(i, 1);
    }
    for (let i = dizzies.length - 1; i >= 0; i--) {
      dizzies[i].age += dt;
      if (dizzies[i].age >= dizzies[i].dur) dizzies.splice(i, 1);
    }
    let star = 0;
    for (const d of dizzies) {
      for (let n = 0; n < DIZZY_STARS; n++) {
        const a = d.age * 9 + (n / DIZZY_STARS) * Math.PI * 2;
        p.set(d.root.position.x + Math.cos(a) * 0.11, d.root.position.y + DIZZY_HEIGHT, d.root.position.z + Math.sin(a) * 0.11);
        q.setFromEuler(e.set(0, 0, a));
        s.setScalar(0.028);
        dizzyStars.setMatrixAt(star++, m.compose(p, q, s));
      }
    }
    dizzyStars.count = star;
    dizzyStars.visible = star > 0;
    if (star) dizzyStars.instanceMatrix.needsUpdate = true;
  }

  return { burst, ring, word, label, flash, squash, hop, dizzy, shake, update, updateGame, shakeOffset, setWordsHidden };
}
