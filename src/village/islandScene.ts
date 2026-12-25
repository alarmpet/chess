// The village as a tabletop diorama on water (docs/plans/2026-10-31-crown-island-plan.md §7). Everything three.js lives here;
// VillageView only passes saves in and hears about taps. Its own scene, so the chess engine stays untouched while this is open.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createUndersea, SEABED_Y, RIPPLE_GLSL } from './undersea';
import { BUILDINGS, stageForHearts, tenantAnimal, tenantRarity } from './economy.js';
import { villageTiles } from './roster.js';
import { ZONES, zoneOf } from './zones.js';
import { UPGRADE_PARTS, upgradePartsFor } from './upgrades.js';
import { deliveryRoute } from './routes.js';
import { YARD_PROPS, YARD_SPOT, DOOR_LOOK_AHEAD, doorViewAzimuth, yardPropsFor } from './yard.js';
import { FURNITURE, ROOMS, ROOM_CELL, ROOM_FLOOR, ROOM_N, buildCrew, cellXZ, favoriteIn, itemPose, roomItems, workSpot } from './rooms.js';
import { JOBS } from './workers.js';
import { BUILD_SECONDS, DUST_COUNT, DUST_END, dustPuff, heightCount, revealCount, revealOrder } from './buildReveal.js';
import { MODELS as LANDMARK_MODELS, landmarkProgress } from './landmarks.js';
import { stageOf, treeHelpers } from './orchard.js';
import { sfx } from '../audio/sfx.js';

const FILES = 'abcdefgh';
const SPECIES: Record<string, string> = { king: 'lion', queen: 'tiger', rook: 'rhino', bishop: 'panda', knight: 'kangaroo', pawn: 'meerkat' };
const ROLE_OF: Record<string, string> = { a: 'rook', b: 'knight', c: 'bishop', d: 'queen', e: 'king', f: 'bishop', g: 'knight', h: 'rook' };
export const slotRole = (slot: string) => (slot[3] === '2' || slot[3] === '7' ? 'pawn' : ROLE_OF[slot[2]]);
const squareXZ = (sq: string): [number, number] => [FILES.indexOf(sq[0]) - 3.5, 4.5 - Number(sq[1])];

const INK = [0.17, 0.1, 0.06];              // the outline colour joins the board to the comic ink cards
const NO_OUTLINE = { outlineParameters: { visible: false } };
const DOME_CUT = 0.36;                      // how far up the firefly station's height its brass base reaches
const TILE_TOP = 0.095;                     // the height things stand on
// 섬 꾸미기 한 귀퉁이 시험(2026-12-03, 대표 「그 방향으로 진행해」): `?isleslice=1` 이면 기본 카메라 쪽 앞 귀퉁이 네 칸을
// 목표 그림(docs/concepts/2026-12-03-worker-island/1-island-at-work.jpg) 수준의 새 키트(public/packs/legend/isle/)로 그린다. 저장은 건드리지 않는다.
const SLICE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('isleslice') === '1';
const SLICE_SQ = ['g1', 'h1', 'g2', 'h2'];

// Yaw turns each model's door towards the opening camera; size is the width it fills on its tile.
const FRONT = Math.PI;                      // TRELLIS leaves the door on the far side of the opening camera
const LOOKS: Record<string, { size: number; yaw: number; hub?: { angle: number; y: number; out: number } }> = {
  house: { size: 1.0, yaw: FRONT },
  bakery: { size: 1.04, yaw: FRONT },
  mill: { size: 0.86, yaw: FRONT, hub: { angle: 0.5, y: 0.8, out: 0.3 } },
  market: { size: 1.02, yaw: FRONT },
  shelter: { size: 1.0, yaw: FRONT },
  power: { size: 0.86, yaw: FRONT },
  spring: { size: 1.02, yaw: FRONT },
  stage: { size: 1.02, yaw: FRONT },
  gate: { size: 1.7, yaw: 0 },
  dock: { size: 1.5, yaw: 0 }
};

const PALETTES = {
  // Shade is lit by the sky part only, so a lavender sky gives shadows a colour of their own and the sunny side stays warm;
  // faces turned down catch the sand and grass under them (folio-2025 shadowColor and light bounce, done with the lights
  // so every material, the TRELLIS models too, gets it at no cost).
  // Under the dome (atlantis plan §3): light comes down through the water, so the sky part is a pale sea green and the sun a soft cyan-white.
  // 12-03 섬 꾸미기 B5(목표 그림 1번: 따뜻한 해 하나): 하늘빛을 청록 → 옅은 하늘색, 반사광을 줄이고(1.5 → 1.05) 해를 따뜻하고 세게(2.4 → 3.1).
  // 하늘빛이 그늘만 칠하므로 양지 · 음지의 대비가 선다.
  day: { hemiSky: 0xd4e8f0, hemiGround: 0xc8ad78, hemi: 1.05, sun: 0xffe4b8, sunPower: 3.1, exposure: 1, glow: 0 },
  night: { hemiSky: 0x3f5fa8, hemiGround: 0x24345a, hemi: 1.25, sun: 0x9db8ff, sunPower: 0.7, exposure: 1.15, glow: 1 }
};

// Stable per-square dither, so a tile keeps its pebbles from one opening to the next.
function seeded(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
}

const toon = (color: number, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
function mesh(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, toon(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// How bare each tile level is (villageTiles: grass, worn, path, meadow). It sets how much of the dirt shows through.
const WEAR = [0.06, 0.3, 1, 0];
const BLADES = [60, 20, 0, 45];                  // grass blades per tile at each level, in clumps of five

// Noise shared by the tile tops and the grass, so a blade never grows out of a bare patch.
const GROUND_NOISE = `
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y);
}
float gBare(vec2 p, float wear) {
  float earth = gNoise(p * 2.3 + 3.0) * 0.7 + gNoise(p * 6.1 + 11.0) * 0.3;
  return smoothstep(0.66 - wear * 0.5, 0.76 - wear * 0.5, earth);
}`;

// The tile tops after three-stylized's terrain and folio-2025's floor (docs/research/2026-11-03-village-detail-rea):
// soft light and dark patches in the grass, bare earth that grows with wear, and flagstones where the path is worn through.
// The noise runs in island space, so patches carry across tile edges and the checker colours still show under them.
function groundShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uWind = grassWind;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute float aWear;
varying float vWear;
varying float vUp;
varying vec2 vGround;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vWear = aWear;
vUp = normal.y;
vGround = (instanceMatrix * vec4(transformed, 1.0)).xz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
varying float vWear;
varying float vUp;
varying vec2 vGround;
uniform float uWind;
${GROUND_NOISE}
${RIPPLE_GLSL}
// Distance to the nearest edge between stones, and which stone this is.
vec2 gStones(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(x, y);
    vec2 o = c + 0.15 + 0.7 * vec2(gHash(i + c), gHash(i + c + 17.0)) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = gHash(i + c + 5.0); } else if (d < d2) d2 = d;
  }
  return vec2(sqrt(d2) - sqrt(d1), id);
}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  float top = smoothstep(0.6, 0.9, vUp);
  float mottle = gNoise(vGround * 1.7) * 0.65 + gNoise(vGround * 4.3 + 7.0) * 0.35;
  vec3 col = diffuseColor.rgb * (0.94 + 0.1 * mottle);   // 12-03: 얼룩 0.18 → 0.1 — 매끈한 잔디
  float bare = gBare(vGround, vWear);
  vec3 dirt = mix(vec3(0.40, 0.25, 0.10), vec3(0.58, 0.38, 0.16), gNoise(vGround * 9.0));
  col = mix(col, dirt, bare * 0.75 * top);
  if (vWear > 0.9) {
    vec2 s = gStones(vGround * 3.4);
    vec3 stone = diffuseColor.rgb * (0.86 + 0.2 * s.y);
    col = mix(col, stone, top * 0.9);
    col = mix(col, diffuseColor.rgb * 0.62, smoothstep(0.08, 0.02, s.x) * top);
  }
  diffuseColor.rgb = col;
}`)
    // Light through the dome glass ripples over the island (atlantis plan §3.2): this file's own noise, not the sea's caustic.
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(0.5, 0.85, 1.0) * uRipple(vGround * 0.9, uWind) * 0.07 * smoothstep(0.6, 0.9, vUp);`);   // 12-03: 0.16 → 0.07, 잔디가 청록으로 물들었다
}

// Grass blades after three-stylized (GrassLayer, shaders.ts): one instanced mesh, two crossing sines for wind with the
// tip moving most, light taken as if every blade faced up so they do not flicker, dark at the root and bright at the tip.
const grassWind = { value: 0 };
const GRASS_DARK = 0.72;
function grassShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uWind = grassWind;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
uniform float uWind;
attribute float aWear;
varying float vTip;
${GROUND_NOISE}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vTip = position.y;
vec2 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
// A blade standing in bare earth on the tile below is not drawn.
transformed *= step(gBare(root, aWear), 0.25);
float bend = position.y * position.y * length(instanceMatrix[1].xyz);
vec2 dir = vec2(0.85, 0.53);
float sway = sin(dot(root, dir) * 3.0 + uWind * 1.1) * 0.22 + sin(dot(root, vec2(-dir.y, dir.x)) * 5.1 + uWind * 0.8) * 0.12;`)
    // Wind pushes in island space, after the blade is placed and turned.
    .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
mvPosition.xz += dir * (sway + 0.035) * bend;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
varying float vTip;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= mix(${GRASS_DARK.toFixed(2)}, 1.12, smoothstep(0.05, 1.0, vTip));`);
}

function grassBlade() {
  const geo = new THREE.PlaneGeometry(1, 1, 1, 4).translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * Math.pow(1 - pos.getY(i), 1.2));
  const up = geo.attributes.normal;
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
  return geo;
}

// Wildflowers after three-stylized (Wildflowers.ts, flowerShapes.ts): crossed cards cut from a small drawn atlas whose
// channels are petal, centre and stem, so one texture gives every colour; the petal colour comes from the instance.
// Three shapes side by side: a daisy, a cluster of little bells and a cup.
function flowerAtlas() {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 64;
  const g = c.getContext('2d')!;
  const stem = (x: number, top: number) => {
    g.strokeStyle = '#0000ff';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, 64);
    g.quadraticCurveTo(x - 3, 44, x, top);
    g.stroke();
    g.fillStyle = '#0000ff';
    g.beginPath();
    g.ellipse(x + 7, 50, 7, 3, -0.6, 0, Math.PI * 2);
    g.fill();
  };
  const blob = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  // Big heads on short stems: the island camera looks down on them from far off.
  stem(32, 30);
  for (let k = 0; k < 6; k++) blob(32 + Math.cos(k * 1.047) * 13, 22 + Math.sin(k * 1.047) * 10, 10, '#ff0000');
  blob(32, 22, 7, '#00ff00');
  stem(96, 34);
  for (const [dx, dy, r] of [[-13, 28, 10], [12, 26, 10], [0, 14, 12], [-10, 6, 8], [12, 9, 8]]) blob(96 + dx, dy, r, '#ff0000');
  stem(160, 32);
  g.fillStyle = '#ff0000';
  g.beginPath();
  g.moveTo(141, 6);
  g.lineTo(149, 14);
  g.lineTo(160, 2);
  g.lineTo(171, 14);
  g.lineTo(179, 6);
  g.quadraticCurveTo(181, 36, 160, 38);
  g.quadraticCurveTo(139, 36, 141, 6);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const FLOWER_CENTRE = '0.95, 0.72, 0.12';
const FLOWER_STEM = '0.26, 0.5, 0.12';
function flowerShader(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uWind = grassWind;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
uniform float uWind;
attribute float aWear;
attribute float aShape;
${GROUND_NOISE}`)
    .replace('#include <uv_vertex>', `#include <uv_vertex>
vMapUv.x = (vMapUv.x + aShape) / 3.0;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vec2 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
transformed *= step(gBare(root, aWear), 0.25);
float bend = position.y * position.y * length(instanceMatrix[1].xyz);
vec2 dir = vec2(0.85, 0.53);
float sway = (sin(dot(root, dir) * 3.0 + uWind * 1.1) * 0.22 + sin(dot(root, vec2(-dir.y, dir.x)) * 5.1 + uWind * 0.8) * 0.12) * 0.45;`)
    .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
mvPosition.xz += dir * (sway + 0.02) * bend;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_fragment>', `vec4 petals = texture2D(map, vMapUv);
float cover = petals.r + petals.g + petals.b;
if (cover < 0.5) discard;
diffuseColor.rgb = (vColor * petals.r + vec3(${FLOWER_CENTRE}) * petals.g + vec3(${FLOWER_STEM}) * petals.b) / cover;`)
    .replace('#include <color_fragment>', '')
    // A little light of their own, so a head seen edge-on or in a building's shadow still shows its colour.
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * 0.4 * (petals.r + petals.g) / cover;`);
}

function flowerCard() {
  const a = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const b = a.clone().rotateY(Math.PI / 2);
  const geo = mergeGeometries([a, b]);
  const up = geo.attributes.normal;
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
  return geo;
}

// A bush as one soft blob: a few balls merged, then every normal bent 85% towards the middle so it shades as one
// rounded mass and not as a pile of balls (folio-2025 Foliage.js:72).
function bushGeometry() {
  const parts = [[0, 0.09, 0, 0.11], [0.09, 0.06, 0.03, 0.08], [-0.08, 0.06, -0.03, 0.085], [0.02, 0.06, -0.08, 0.075]].map(([x, y, z, r]) =>
    new THREE.IcosahedronGeometry(r, 2).translate(x, y, z));
  const geo = mergeGeometries(parts);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const n = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    out.set(pos.getX(i), pos.getY(i) - 0.05, pos.getZ(i)).normalize();
    n.set(nor.getX(i), nor.getY(i), nor.getZ(i)).lerp(out, 0.85).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}

// Wild corners grow in clumps (hexcastle NatureGenerator: a seed square, neighbours joining with less chance the
// further they are, and more when a neighbour already belongs). Bushes and stones keep to the tile edges so the
// middle of every square stays clear to build on and walk across, and a square that gets built on simply loses them.
const NATURE = { clumps: 3, size: 5, bushes: [1, 3], stones: [0, 3] };
export function natureSquares(free: Set<string>, seed: string) {
  const rnd = seeded(seed);
  const near = (sq: string) => {
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq[1]);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([df, dr]) => `${FILES[f + df] ?? ''}${r + dr}`).filter((n) => free.has(n));
  };
  const rim = [...free].filter((sq) => /[ah]/.test(sq[0]) || /[18]/.test(sq[1]));
  const picked = new Set<string>();
  for (let c = 0; c < NATURE.clumps; c++) {
    const pool = (rim.length ? rim : [...free]).filter((sq) => !picked.has(sq));
    if (!pool.length) break;
    const start = pool[Math.floor(rnd() * pool.length)];
    const clump = [start];
    picked.add(start);
    for (let tries = 0; tries < NATURE.size * 5 && clump.length < NATURE.size; tries++) {
      const from = clump[Math.floor(rnd() * clump.length)];
      const options = near(from).filter((n) => !picked.has(n));
      if (!options.length) continue;
      const weights = options.map((n) => 1 + 0.5 * near(n).filter((m) => picked.has(m)).length);
      let roll = rnd() * weights.reduce((a, b) => a + b, 0);
      const next = options.find((_, i) => (roll -= weights[i]) <= 0) ?? options[0];
      const away = Math.abs(FILES.indexOf(next[0]) - FILES.indexOf(start[0])) + Math.abs(Number(next[1]) - Number(start[1]));
      if (rnd() < Math.max(0.1, 1 - away / NATURE.size)) {
        clump.push(next);
        picked.add(next);
      }
    }
  }
  return [...picked];
}

// Leafy crowns after folio-2025 (Foliage.js:36-87): small leaf cards scattered through a ball, thicker towards the
// middle, each card's normal bent 85% outwards so the crown shades as one soft ball while its edge stays ragged.
// A plain ball inside fills the gaps so it never looks see-through. Only the trees earned in games use it (at most 24).
function leafTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  for (const [x, y, a, s] of [[22, 24, -0.6, 1], [42, 22, 0.5, 0.9], [32, 42, 0.1, 1.1], [16, 44, -1.1, 0.8], [48, 42, 1.0, 0.8]]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(s, s);
    g.beginPath();
    g.moveTo(0, -13);
    g.quadraticCurveTo(10, 0, 0, 13);
    g.quadraticCurveTo(-10, 0, 0, -13);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function crownGeometry(rnd: () => number, cards = 46) {
  const parts: THREE.BufferGeometry[] = [];
  const at = new THREE.Object3D();
  const out = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    const r = 1 - Math.pow(rnd(), 3) * 0.55;          // most cards near the surface, a few deeper in
    out.randomDirection();
    if (out.y < -0.4) out.y = -out.y * 0.5;          // few hang under the crown
    out.normalize();
    at.position.copy(out).multiplyScalar(r);
    at.lookAt(out.clone().multiplyScalar(2));
    at.rotateZ(rnd() * Math.PI * 2);
    at.scale.setScalar(0.55 + rnd() * 0.3);
    at.updateMatrix();
    const card = new THREE.PlaneGeometry(1, 1).applyMatrix4(at.matrix);
    const pos = card.attributes.position;
    const nor = card.attributes.normal;
    for (let k = 0; k < pos.count; k++) {
      n.set(nor.getX(k), nor.getY(k), nor.getZ(k)).lerp(out.set(pos.getX(k), pos.getY(k), pos.getZ(k)).normalize(), 0.85).normalize();
      nor.setXYZ(k, n.x, n.y, n.z);
    }
    parts.push(card);
  }
  return mergeGeometries(parts);
}

const leafSway = (shader: THREE.WebGLProgramParametersWithUniforms) => {
  shader.uniforms.uWind = grassWind;
  shader.vertexShader = `uniform float uWind;
${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
transformed += normal * sin(uWind * 2.1 + position.x * 7.0 + position.y * 5.0) * 0.035;`);
};

export type IslandEvents = {
  onTile: (sq: string) => void;
  onBuilding: (id: number) => void;
  onActor: (slot: string | null, animal: string) => void;
  onWorkshop?: () => void;
  /** 건물 안 꾸미기: 확대 · 축소로 방이 열리거나 닫혔다(id 는 건물, null 은 닫힘). */
  onRoom?: (id: number | null) => void;
  /** 방 안을 눌렀다: 가구(방 안 번호) 또는 빈 방 칸. */
  onRoomPick?: (hit: { index: number } | { cx: number; cz: number }) => void;
};

export function createIsland(host: HTMLElement, events: IslandEvents) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(host.clientWidth, host.clientHeight);
  // No shadow map under the dome (atlantis plan AT-5): light in water is soft, and the pass cost a draw per caster.
  // Soft dark spots under buildings, trees and animals stand in for it (contactSpots below).
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.NeutralToneMapping;   // AgX washed the toy colours out, this keeps them
  host.appendChild(renderer.domElement);
  const outline = new OutlineEffect(renderer, { defaultThickness: 0.0024, defaultColor: INK, defaultAlpha: 1, defaultKeepAlive: true });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, host.clientWidth / host.clientHeight, 1, 200);
  let fitFog = (_dist: number) => { /* set once the undersea exists */ };
  let azimuth = Math.PI / 4;
  let azimuthGoal = azimuth;
  // Zoom 1 shows the whole island; ZOOM_MIN brings two or three squares across the screen. Pan moves the point looked at
  // over the island, and the further out the camera is the less room it has, so at zoom 1 it is always centred.
  // 섬 꾸미기(12-03, 목표 그림 1번): 돔 전체(zoom 1)는 예전처럼 0.74 로 내려다보고, 마을을 보는 거리부터는 0.5 까지 낮춰
  // 흙 단면 · 건물 벽 · 지붕 비탈이 보이게 한다. 피치는 줌을 따라 움직인다(pitchFor).
  const PITCH = 0.74;
  const PITCH_VILLAGE = 0.5;
  const ZOOM_MIN = 0.3;
  // The usual view is the village up close; zoom 1 is the whole dome. Arriving shows the dome first, then closes in
  // (user, 2026-11-05: 「처음 연출만 돔, 그다음 확대해서 마을만 크게」 — grok named 1 building of 8 at zoom 1).
  // A tall phone screen is narrow: closing in as far as on a desktop cut off the island's sides.
  // 12-03: 낮춘 피치에서는 섬이 화면에서 덜 높아 더 당길 수 있다 — 0.84 · 0.74 → 0.8 · 0.6
  const villageZoom = () => (host.clientWidth / host.clientHeight < 0.8 ? 0.8 : 0.6);
  const pitchFor = (z: number) => {
    if (roomId != null) return ROOM_PITCH;   // 방: 인형의 집처럼 내려다본다 — 낮은 마을 피치에서는 앞 건물 지붕이 방을 가렸다(12-04 캡처)
    const v = villageZoom();
    const k = THREE.MathUtils.clamp((z - v) / (1 - v), 0, 1);
    return PITCH_VILLAGE + (PITCH - PITCH_VILLAGE) * k;
  };
  let zoom = villageZoom();
  let zoomGoal = zoom;
  let usualZoom = zoom;   // the usual view's zoom for the screen shape seen last
  // Pixels of panels over the top of the view (loop strip, note card). On a tall screen the picture is moved down by
  // half of it so the island's far side does not sit under them (AT-9 follow-up, phone).
  let topInset = 0;
  let closeInAt = 0;
  // The dive (atlantis plan AT-2) starts the camera high and steep over the island and lets it settle to the usual view.
  let pitch = PITCH;
  let ease = 10;
  // On arrival the camera first looks up at the chess board's underside above the dome, then tips down onto the island
  // (AT-9 LLM round: all three read "under the board" as 2/5 because the board never showed after the dive).
  let lift = 0;
  const pan = new THREE.Vector2();
  const panGoal = new THREE.Vector2();
  let doorBefore: { zoom: number; pan: THREE.Vector2; azimuth: number } | null = null;   // 문간 보기에 들어오기 전 구도
  let roomId: number | null = null;          // 방이 열린 건물(src/village/rooms.js) — 피치 · 부품 그리기가 읽는다
  let roomCandidate: number | null = null;   // 고른 건물(방이 있으면 확대로 열 수 있다)
  const ROOM_IN = 0.38;
  const ROOM_OUT = 0.45;
  const ROOM_PITCH = 0.95;
  const ROOM_AIM_TALL = -0.2;   // 폰: -0.3 이면 방 앞줄이 아래 패널에 걸렸다(390×844, 12-04)
  const ROOM_AIM = -0.3;   // 방 가운데가 화면 위쪽 ⅔ 가운데(아래 패널 위)에 오는 값 — 1024×768 에서 0.4 · -0.5 · -0.7 을 재어 고름(12-04)
  const ROOM_ZOOM = 0.2;
  const ROOM_ZOOM_TALL = 0.11;   // 폰(세로 화면): 0.2 에서 방 한 칸이 25px 이었다 — 손가락(약 44px)에 맞게 더 당긴다(12-04 R1 재기)   // 방은 마을의 가장 가까운 줌(0.3)보다 더 당긴다 — 0.3 에서는 방이 화면 위쪽에 작게 남았다(12-04 캡처)
  let openRoom = (_id: number | null) => { /* 아래에서 채운다 */ };
  const fitDistance = () => {
    const aspect = host.clientWidth / host.clientHeight;
    const halfH = THREE.MathUtils.degToRad(camera.fov / 2);
    return Math.max(6.7 / Math.tan(halfH), 7.2 / (Math.tan(halfH) * aspect));   // the whole island fits, whatever the window
  };
  const clampPan = (v: THREE.Vector2, z: number) => {
    const room = 4.2 * (1 - z) / (1 - ZOOM_MIN);
    return v.clampScalar(-room, room);
  };
  const placeCamera = () => {
    const dist = fitDistance() * zoom;
    camera.position.set(pan.x + Math.sin(azimuth) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, pan.y + Math.cos(azimuth) * Math.cos(pitch) * dist);
    camera.lookAt(pan.x, -0.85 + (PITCH - pitch) * 0.9 + lift, pan.y);   // 낮게 볼수록 섬 윗면 쪽을 본다
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (topInset > 0 && w / h < 1) camera.setViewOffset(w, h, 0, -topInset / 2, w, h);
    else camera.clearViewOffset();
    fitFog(dist);
  };
  placeCamera();

  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(-6, 11, 5);
  scene.add(hemi, sun);

  // The sea around the island is now the deep water around a glass dome (src/village/undersea.ts).
  const undersea = createUndersea(scene, seeded('sea'));
  fitFog = (dist: number) => undersea.fitFog(dist, host.clientHeight * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
  placeCamera();

  const island = new THREE.Group();
  scene.add(island);

  // Land: grass caps over soil blocks. One draw each, and instance colours carry the worn paths.
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const zoneTint = new THREE.Color();
  // 12-04 이어진 땅(레퍼런스 Islands & Trains · Garden In! 의 한 장 땅): 칸마다 둥글린 모서리(0.07)와 높낮이(±0.015)가
  // 칸 사이에 어두운 홈을 만들어 섬이 바둑판으로 보였다. 칸을 맞붙이고(1.0) 모서리를 거의 펴고(0.012) 높이를 하나로 둔다.
  const capGeo = new RoundedBoxGeometry(1.0, 0.2, 1.0, 2, 0.012);
  const capWear = new THREE.InstancedBufferAttribute(new Float32Array(64), 1);
  capGeo.setAttribute('aWear', capWear);
  const capMat = toon(0xffffff, 0.95);
  capMat.userData = NO_OUTLINE;
  capMat.onBeforeCompile = groundShader;
  const bladeGeo = grassBlade();
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  bladeMat.userData = NO_OUTLINE;
  bladeMat.onBeforeCompile = grassShader;
  const bushGeo = bushGeometry();
  const bushMat = toon(0xffffff, 0.9);
  bushMat.userData = NO_OUTLINE;
  const stoneGeo = new THREE.DodecahedronGeometry(1, 0);
  const stoneMat = toon(0xffffff, 1);
  stoneMat.userData = NO_OUTLINE;
  const flowerGeo = flowerCard();
  const flowerMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: flowerAtlas(), side: THREE.DoubleSide });
  flowerMat.userData = NO_OUTLINE;
  flowerMat.onBeforeCompile = flowerShader;
  const caps = new THREE.InstancedMesh(capGeo, capMat, 64);
  caps.receiveShadow = true;
  caps.castShadow = true;
  const soilGeo = new RoundedBoxGeometry(0.97, 0.8, 0.97, 2, 0.06);
  const soilColors: number[] = [];
  const soilPos = soilGeo.attributes.position;
  for (let i = 0; i < soilPos.count; i++) {
    const k = THREE.MathUtils.mapLinear(soilPos.getY(i), -0.4, 0.4, 0.5, 1);
    soilColors.push(k, k, k);
  }
  soilGeo.setAttribute('color', new THREE.Float32BufferAttribute(soilColors, 3));
  const soilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 });
  soilMat.userData = NO_OUTLINE;
  const soil = new THREE.InstancedMesh(soilGeo, soilMat, 64);
  const squares: string[] = [];
  for (let f = 0; f < 8; f++) {
    for (let r = 1; r <= 8; r++) {
      const sq = `${FILES[f]}${r}`;
      const i = squares.length;
      squares.push(sq);
      const rnd = seeded(sq);
      const [x, z] = squareXZ(sq);
      rnd();   // 예전 높낮이 몫 — 뒤의 흙 높이 · 색이 같은 난수를 받게 남긴다
      dummy.position.set(x, -0.005, z);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, -0.46 - rnd() * 0.05, z);
      dummy.updateMatrix();
      soil.setMatrixAt(i, dummy.matrix);
      soil.setColorAt(i, tint.setHex(0xa8703f).offsetHSL(0, 0, (rnd() - 0.5) * 0.05));
    }
  }
  island.add(soil, caps);

  // 12-04 섬 테두리 울타리(레퍼런스 Garden In! · Islands & Trains: 땅의 끝을 울타리 · 산울타리가 묶는다). 낮은 나무 울타리를
  // 네 변에 두르고 변마다 가운데 두 칸을 열어 둔다(문). 기둥 · 가로대를 정점 색 한 메시로 합친다(+1콜).
  {
    const parts: THREE.BufferGeometry[] = [];
    const wood = (geo: THREE.BufferGeometry, hex: number) => {
      geo.deleteAttribute('uv');
      const c = new THREE.Color(hex);
      const cols = new Float32Array(geo.attributes.position.count * 3);
      for (let j = 0; j < cols.length; j += 3) { cols[j] = c.r; cols[j + 1] = c.g; cols[j + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      return geo;
    };
    const EDGE = 3.93;
    const STEP = 0.5;
    for (let side = 0; side < 4; side++) {
      for (let k = 0; k < 16; k++) {
        const a = -4 + k * STEP;          // 이 칸 조각의 시작(변을 따라)
        if (a >= -1 && a < 1) continue;   // 가운데 두 칸은 문으로 비운다
        const place = (g: THREE.BufferGeometry, along: number, y: number) => {
          if (side < 2) g.translate(along, y, side === 0 ? EDGE : -EDGE);
          else { g.rotateY(Math.PI / 2); g.translate(side === 2 ? EDGE : -EDGE, y, along); }
          parts.push(g);
        };
        const lean = (seeded(`fence${side}${k}`)() - 0.5) * 0.04;
        place(wood(new THREE.BoxGeometry(0.06, 0.26, 0.06).rotateZ(lean), 0xb57f4c), a + 0.04, TILE_TOP + 0.12);
        if (k === 15 || a + STEP === -1) place(wood(new THREE.BoxGeometry(0.06, 0.26, 0.06), 0xb57f4c), a + STEP - 0.04, TILE_TOP + 0.12);
        place(wood(new THREE.BoxGeometry(STEP, 0.035, 0.03), 0xd9a066), a + STEP / 2, TILE_TOP + 0.17);
        place(wood(new THREE.BoxGeometry(STEP, 0.035, 0.03), 0xd9a066), a + STEP / 2, TILE_TOP + 0.08);
      }
    }
    const merged = mergeGeometries(parts);
    for (const g of parts) g.dispose();
    const fence = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
    fence.name = 'island-fence';
    island.add(fence);
  }

  // Stones and roots on the cut face sell the "slice of ground" look from the concept.
  const rimRnd = seeded('rim');
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  const rockMat = toon(0xffffff, 1);
  rockMat.userData = NO_OUTLINE;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 72);
  for (let i = 0; i < rocks.count; i++) {
    const side = i % 4;
    const along = rimRnd() * 7.8 - 3.9;
    const out = 4 - 0.02 + rimRnd() * 0.05;
    const low = i % 3 === 0;
    dummy.position.set(side === 0 ? along : side === 1 ? along : side === 2 ? out : -out, low ? -0.82 : -0.3 - rimRnd() * 0.4, side === 0 ? out : side === 1 ? -out : along);
    const s = low ? 0.1 + rimRnd() * 0.12 : 0.05 + rimRnd() * 0.07;
    dummy.scale.set(s * 1.3, s, s);
    dummy.rotation.set(rimRnd() * 3, rimRnd() * 3, 0);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    rocks.setColorAt(i, tint.setHex(low ? 0x8f8a80 : 0x6e4a2c).offsetHSL(0, 0, (rimRnd() - 0.5) * 0.08));
  }
  rocks.castShadow = true;
  island.add(rocks);
  // The roots that hung over the cut face were 16 draws (+16 outline) for a detail the island camera barely showed;
  // dropped in the draw-call cut (atlantis plan AT-1).

  // Everything the save decides lands in these groups and is redrawn together.
  const ground = new THREE.Group();
  const marks = new THREE.Group();
  island.add(ground, marks);
  const spinners: THREE.Object3D[] = [];
  const twirlers: THREE.Object3D[] = [];
  const puffs: { m: THREE.Mesh; base: THREE.Vector3; phase: number; rise: number }[] = [];
  const glows: THREE.Object3D[] = [];
  const hitBoxes: THREE.Object3D[] = [];

  const overlayGeo = new THREE.PlaneGeometry(0.92, 0.92);
  overlayGeo.rotateX(-Math.PI / 2);
  const overlayMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
  overlayMat.userData = NO_OUTLINE;
  const overlay = new THREE.InstancedMesh(overlayGeo, overlayMat, 64);
  overlay.setColorAt(63, tint.setHex(0xffffff));     // sizes the colour buffer: it is made once, from the count at this moment
  overlay.count = 0;
  overlay.renderOrder = 2;
  overlay.position.y = TILE_TOP + 0.03;
  island.add(overlay);
  // 방 칸 표시(R2): 놓을 수 있는 칸은 크림, 고른 가구가 덮는 칸은 금색 — 방이 열렸을 때만(16칸, 1콜)
  const roomCellGeo = new THREE.PlaneGeometry(ROOM_CELL * 0.9, ROOM_CELL * 0.9).rotateX(-Math.PI / 2);
  const roomCellMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  roomCellMat.userData = NO_OUTLINE;
  const roomCells = new THREE.InstancedMesh(roomCellGeo, roomCellMat, ROOM_N * ROOM_N);
  roomCells.setColorAt(ROOM_N * ROOM_N - 1, tint.setHex(0xffffff));
  roomCells.count = 0;
  roomCells.renderOrder = 3;
  roomCells.frustumCulled = false;   // 처음 경계 구가 원점의 빈 메시라 다른 칸의 방에서는 잘려 안 보였다(12-04)
  island.add(roomCells);
  let roomCellsAt: { x: number; z: number } | null = null;

  const loader = new GLTFLoader();
  const gltfs = new Map<string, Promise<any>>();
  let pendingModels = 0;
  const loadGltf = (url: string) => {
    if (!gltfs.has(url)) {
      pendingModels += 1;
      const p = new Promise((ok, no) => loader.load(url, ok, undefined, no));
      p.finally(() => { pendingModels -= 1; }).catch(() => { /* reported by the caller */ });
      gltfs.set(url, p);
    }
    return gltfs.get(url)!;
  };
  // 섬 꾸미기 A1(2026-12-03): 산호는 섬 전용 저폴리 사본(`*_isle.glb`)을 읽는다 — 판은 원래 GLB 그대로. 돔 둘레 산호가 섬 삼각형의 65% 였다.
  const ISLE_CORALS = new Set(['brain', 'staghorn', 'fan', 'tube']);
  undersea.populate((name: string) => loadGltf(`./packs/legend/sea/${ISLE_CORALS.has(name) ? `${name}_isle` : name}.glb`)).catch(() => { /* the reef is scenery */ });

  // 섬 꾸미기 C1(2026-12-03, 목표 그림 1번): 섬 둘레 32면에 흙 단면 키트(잔디 턱 · 흙 세 겹 · 큰 돌 받침, tools/make_isle_kit.py rim)를
  // 인스턴스 하나로 두른다(콜 +1). 읽히면 예전의 단면 돌멩이(rocks)를 걷는다 — 못 읽으면 그대로 남는다.
  loadGltf('./packs/legend/isle/rim.glb').then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    let found: any = null;
    gltf.scene.traverse((o: any) => { if (o.isMesh && !found) found = o; });
    if (!found) return;
    const mat = found.material.clone();
    mat.metalness = 0;
    mat.roughness = 0.9;
    mat.userData = NO_OUTLINE;
    const rim = new THREE.InstancedMesh(found.geometry.clone().applyMatrix4(found.matrixWorld), mat, 32);
    const EDGE = 3.985;
    let n = 0;
    for (let f = 0; f < 8; f++) {
      const along = f - 3.5;
      for (const [x, z, yaw] of [[along, EDGE, 0], [along, -EDGE, Math.PI], [EDGE, along, Math.PI / 2], [-EDGE, along, -Math.PI / 2]]) {
        dummy.position.set(x, TILE_TOP - 0.06, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        rim.setMatrixAt(n, dummy.matrix);
        n += 1;
      }
    }
    rim.name = 'isle-rim';
    island.remove(rocks);
    island.add(rim);
  }).catch(() => { /* 키트가 없으면 예전 단면 돌멩이가 남는다 */ });

  // Contact spots in place of the shadow map (atlantis plan AT-5): one soft dark disc under every building, tree and animal, one draw.
  const spotCanvas = document.createElement('canvas');
  spotCanvas.width = spotCanvas.height = 64;
  {
    const g = spotCanvas.getContext('2d')!;
    const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    fade.addColorStop(0, 'rgba(255,255,255,1)');
    fade.addColorStop(0.6, 'rgba(255,255,255,0.6)');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  }
  const spotMat = new THREE.MeshBasicMaterial({ alphaMap: new THREE.CanvasTexture(spotCanvas), color: 0x1c2a30, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  spotMat.userData = NO_OUTLINE;
  const SPOT_MAX = 128;
  const spotMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), spotMat, SPOT_MAX);
  spotMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spotMesh.frustumCulled = false;
  spotMesh.renderOrder = 1;
  spotMesh.count = 0;
  island.add(spotMesh);
  const staticSpots: [number, number, number][] = [];
  const spotM = new THREE.Matrix4();
  function layContactSpots() {
    let n = 0;
    const put = (x: number, z: number, size: number) => {
      if (n >= SPOT_MAX) return;
      spotM.makeScale(size, 1, size).setPosition(x, TILE_TOP + 0.004, z);
      spotMesh.setMatrixAt(n, spotM);
      n += 1;
    };
    for (const [x, z, size] of staticSpots) put(x, z, size);
    for (const a of actors) put(a.root.position.x, a.root.position.z, 0.42);
    spotMesh.count = n;
    spotMesh.instanceMatrix.needsUpdate = true;
  }

  // 섬 건물 화풍(2026-12-03, 목표 그림 1번): 여덟 종은 tools/make_isle_buildings.py 의 새 모델(isle/b-*.glb, 정점 색 · 재질 하나 · 문 +z)을
  // 먼저 읽고, 없으면 예전 TRELLIS 모델(town/*.glb)로 돌아간다. 새 모델은 잉크 윤곽선 없이(목표 그림 · 드로우콜), 유리 돔 자르기도 없다.
  const ISLE_BUILDINGS = new Set(['house', 'bakery', 'mill', 'market', 'shelter', 'power', 'spring', 'stage']);
  // 짓기 연출(2026-12-03, MengTo animate-3d-construction): 이 장면에서 새로 놓인 건물은 삼각형을 아래에서 위로 드러낸다
  // (src/village/buildReveal.js). 하나의 정규화 시계라 debugBuild(p) 로 어느 진행이든 멈춰 볼 수 있고, 1 이면 평소 모델과 같다.
  // 줄인 동작이면 곧바로 완성.
  const builds: { geo: THREE.BufferGeometry; total: number; start: number }[] = [];
  let buildOverride: number | null = null;
  const stillMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // 흙먼지 한 번: 짓는 건물마다 DUST_COUNT 개, 인스턴스 메시 하나(쉴 때는 숨겨 드로우콜 0).
  const DUST_MAX = DUST_COUNT * 8;   // 한 번에 여덟 채까지(섬을 처음 채울 때 · 확인용 다시 짓기)
  const dusts: { x: number; z: number; start: number }[] = [];
  const dustMat = new THREE.MeshLambertMaterial({ color: 0xf4e9d4, emissive: 0x4a3d2a, transparent: true, opacity: 0.82, depthWrite: false });
  dustMat.userData = NO_OUTLINE;
  const dustMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), dustMat, DUST_MAX);
  dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dustMesh.frustumCulled = false;
  dustMesh.visible = false;
  island.add(dustMesh);
  const dustM = new THREE.Matrix4();
  function stepDust(t: number) {
    let n = 0;
    for (let d = dusts.length - 1; d >= 0; d--) {
      const p = buildOverride ?? (t - dusts[d].start) / BUILD_SECONDS;
      // 기록은 짓기가 끝날 때(p 1)까지 둔다 — 그사이 debugBuild(p) 로 앞으로 돌려 멈춰도 먼지가 다시 보이게(하나의 시계)
      if (p >= 1 && buildOverride === null) { dusts.splice(d, 1); continue; }
      if (p >= DUST_END) continue;
      for (let i = 0; i < DUST_COUNT && n < DUST_MAX; i++) {
        const q = dustPuff(p, i);
        if (!q) continue;
        dustM.makeScale(q.s, q.s * 0.8, q.s).setPosition(dusts[d].x + q.x, TILE_TOP + q.y, dusts[d].z + q.z);
        dustMesh.setMatrixAt(n++, dustM);
      }
    }
    dustMesh.count = n;
    dustMesh.visible = n > 0;
    if (n) dustMesh.instanceMatrix.needsUpdate = true;
  }
  // 명소(12-07 4단계): 판마다 한 단계씩 — 짓기 연출의 「아래에서 위로」를 단계의 높이(landmarks.js STAGE_CUTS)에서 멈춘다. 단계가 오른 뒤 섬을 열면
  // 지난 단계에서 새 단계까지만 이어서 올라간다(BUILD_SECONDS). 처음 보는 명소는 그 단계로 바로 선다.
  const landmarkGrows: { geo: THREE.BufferGeometry; from: number; to: number; start: number }[] = [];
  let landmarkSeen: { key: string; stage: number } | null = null;
  function stepLandmark(t: number) {
    for (let i = landmarkGrows.length - 1; i >= 0; i--) {
      const g = landmarkGrows[i];
      const k = buildOverride ?? Math.min(1, (t - g.start) / BUILD_SECONDS);
      // 지난 높이 → 새 높이를 삼각형 단위로 고르게(처음 짓기의 가속은 쓰지 않는다 — 단계 하나가 짧은 오르기다)
      g.geo.setDrawRange(0, Math.round((g.from + (g.to - g.from) * k) / 3) * 3);
      if (k >= 1 && buildOverride === null) landmarkGrows.splice(i, 1);
    }
  }
  function placeLandmark(v: any) {
    const m = v.landmark;
    const file = m ? LANDMARK_MODELS[m.animal as keyof typeof LANDMARK_MODELS] : null;
    if (!m || !file) { landmarkSeen = null; return; }
    const key = `${m.animal}@${m.sq}`;
    // 이 장면이 본 단계가 먼저, 없으면 저장의 seen(지난 열림에서 본 단계) — 장면은 열 때마다 새로 만들어진다(12-07 이어받기)
    const prev = landmarkSeen && landmarkSeen.key === key ? Math.min(landmarkSeen.stage, m.stage) : Math.min(Number.isFinite(m.seen) ? m.seen : m.stage, m.stage);
    landmarkSeen = { key, stage: m.stage };
    const [x, z] = squareXZ(m.sq);
    const at = new THREE.Group();
    at.position.set(x, TILE_TOP, z);
    marks.add(at);
    staticSpots.push([x, z, 1.15]);
    // 짓는 동안: 네 귀퉁이 나무 말뚝(인스턴스 하나 = 1콜). 다 지으면 치운다
    if (m.stage < 3) {
      const stakeMat = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.9, metalness: 0 });
      stakeMat.userData = NO_OUTLINE;
      const stake = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 1, 0.045), stakeMat, 4);
      const h = 0.22 + 0.5 * landmarkProgress(m.stage);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
        dummy.position.set(sx * 0.4, h / 2, sz * 0.4);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        stake.setMatrixAt(i, dummy.matrix);
      });
      at.add(stake);
    }
    if (m.stage <= 0) return;
    const grow = m.stage > prev && !stillMotion();
    if (grow) {
      sfx.play('build');
      dusts.push({ x, z, start: clock.elapsedTime });
    }
    loadGltf(`./packs/legend/isle/${file}.glb`).then((gltf: any) => {
      const model = gltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const s = 0.92 / Math.max(size.x, size.z);
      model.scale.setScalar(s);
      model.position.y = -box.min.y * s;
      model.traverse((o: any) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone();   // 같은 GLB 를 쓰는 다른 곳의 기하는 건드리지 않는다
        const order = revealOrder(geo.attributes.position.array, geo.index ? geo.index.array : null);
        geo.setIndex(new THREE.BufferAttribute(order, 1));
        const pos = geo.attributes.position.array;
        const to = heightCount(pos, order, landmarkProgress(m.stage));
        const from = grow ? heightCount(pos, order, landmarkProgress(prev)) : to;
        geo.setDrawRange(0, from);
        o.geometry = geo;
        if (from !== to) landmarkGrows.push({ geo, from, to, start: clock.elapsedTime });
        o.material = o.material.clone();
        o.material.metalness = 0;
        o.material.roughness = 0.9;
        o.material.userData = NO_OUTLINE;
      });
      at.add(model);
    }).catch(() => { /* 모델이 없으면 말뚝만 남는다 */ });
  }
  function stepBuilds(t: number) {
    stepDust(t);
    stepLandmark(t);
    for (let i = builds.length - 1; i >= 0; i--) {
      const b = builds[i];
      const p = buildOverride ?? (t - b.start) / BUILD_SECONDS;
      if (p >= 1 && buildOverride === null) {
        b.geo.setDrawRange(0, Infinity);
        builds.splice(i, 1);
        continue;
      }
      b.geo.setDrawRange(0, revealCount(b.total, p));
    }
  }
  function addBuildingModel(kind: string, at: THREE.Group, ghost: boolean, grown = 0, animate = false) {
    const look = LOOKS[kind];
    const isle = ISLE_BUILDINGS.has(kind);
    const town = `./packs/legend/town/${kind}.glb`;
    (isle ? loadGltf(`./packs/legend/isle/b-${kind}.glb`).catch(() => { throw Object.assign(new Error('isle'), { fallback: true }); }) : loadGltf(town))
      .then((gltf: any) => ({ gltf, isle }))
      .catch((e: any) => (e?.fallback ? loadGltf(town).then((gltf: any) => ({ gltf, isle: false })) : Promise.reject(e)))
      .then(({ gltf, isle: fresh }: { gltf: any; isle: boolean }) => {
      const model = gltf.scene.clone(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      // 새 모델은 단계가 올라도 크기 · 문 자리를 그대로 두고 부품이 붙는다(drawUpgradeParts). 예전 모델만 단계마다 5% 커진다
      const s = (look.size * (1 + (fresh ? 0 : grown * 0.05))) / Math.max(size.x, size.z);
      const dome = kind === 'power' && !fresh ? (size.y * s * DOME_CUT) : 0;
      if (dome) at.add(makeGlassDome(dome));
      model.scale.setScalar(s);
      model.position.y = -box.min.y * s;
      model.rotation.y = fresh ? 0 : look.yaw;
      if (fresh && animate) {
        sfx.play('build');   // 쿵(기초) · 똑딱 셋(벽 · 지붕) · 반짝(끝) — 1.6초 짓기에 맞춘 합성음, 동작 줄이기여도 소리는 난다
        if (!stillMotion() && !ghost) dusts.push({ x: at.position.x, z: at.position.z, start: clock.elapsedTime });
      }
      model.traverse((o: any) => {
        if (!o.isMesh) return;
        if (fresh) {
          if (animate && !stillMotion()) {
            const geo = o.geometry.clone();   // 같은 GLB 를 쓰는 다른 건물의 기하는 건드리지 않는다
            const order = revealOrder(geo.attributes.position.array, geo.index ? geo.index.array : null);
            geo.setIndex(new THREE.BufferAttribute(order, 1));
            geo.setDrawRange(0, 0);
            o.geometry = geo;
            builds.push({ geo, total: order.length, start: clock.elapsedTime });
          }
          o.material = o.material.clone();
          o.material.metalness = 0;
          o.material.roughness = 0.9;
          o.material.userData = NO_OUTLINE;
          if (ghost) {
            o.material.transparent = true;
            o.material.opacity = 0.5;
          }
          return;
        }
        o.castShadow = true;
        o.receiveShadow = true;
        o.material = o.material.clone();
        o.material.metalness = 0;
        o.material.roughness = 0.82;
        if (dome) {
          // Cut at the brass rim in the shader, not with three's clipping planes: with the shadow pass gone (atlantis AT-5)
          // the clipping uniform was uploaded before it was set on the first frame and threw once per opening.
          const cutY = { value: TILE_TOP + dome };
          o.material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
            shader.uniforms.uCutY = cutY;
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', `#include <common>\nvarying float vCutY;`)
              .replace('#include <begin_vertex>', `#include <begin_vertex>\nvCutY = (modelMatrix * vec4(transformed, 1.0)).y;`);
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', `#include <common>\nuniform float uCutY;\nvarying float vCutY;`)
              .replace('void main() {', `void main() {\n  if (vCutY > uCutY) discard;`);
          };
          o.material.customProgramCacheKey = () => 'dome-cut';
          o.material.userData = NO_OUTLINE;
        }
        if (ghost) {
          o.material.transparent = true;
          o.material.opacity = 0.5;
        }
      });
      at.add(model);
    }).catch(() => { /* a missing model only leaves the plot marker */ });
  }

  // TRELLIS cannot make glass: it baked the station's dome solid brown. The model is cut at the brass rim and the dome is drawn here.
  function makeGlassDome(rim: number) {
    const g = new THREE.Group();
    g.position.y = rim;
    const glass = new THREE.MeshStandardMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
    glass.userData = { outlineParameters: { thickness: 0.0012 } };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), glass);
    dome.position.y = 0.16;
    dome.renderOrder = 3;
    g.add(dome, mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 10), 0xb5763a, 0, 0.5, 0));
    const jar = new THREE.CapsuleGeometry(0.05, 0.07, 4, 10);
    const lit = new THREE.MeshBasicMaterial({ color: 0xd9ff5c, toneMapped: false });
    lit.userData = NO_OUTLINE;
    for (const [x, z] of [[0, 0], [0.13, 0.07], [-0.13, 0.07], [0.07, -0.13], [-0.07, -0.13]]) {
      const m = new THREE.Mesh(jar, lit);
      m.position.set(x, 0.08, z);
      g.add(m);
    }
    return g;
  }

  // The field as three instanced draws (beds, stems, tips) instead of 21 meshes drawn twice (atlantis plan AT-1).
  // The plants carry no ink outline: at that size the line swallowed the cone anyway.
  const fieldBedGeo = new RoundedBoxGeometry(0.26, 0.09, 0.8, 2, 0.035);
  const fieldStemGeo = new THREE.ConeGeometry(0.035, 0.2, 5);
  const fieldTipGeo = new THREE.SphereGeometry(0.05, 6, 5);
  const fieldBedMat = toon(0x7a4a29);
  const fieldPlantMat = toon(0xffffff);
  fieldPlantMat.userData = NO_OUTLINE;
  function makeField(level: number, grain: number) {
    const g = new THREE.Group();
    const beds = new THREE.InstancedMesh(fieldBedGeo, fieldBedMat, 3);
    const stems = new THREE.InstancedMesh(fieldStemGeo, fieldPlantMat, 9);
    const tips = new THREE.InstancedMesh(fieldTipGeo, fieldPlantMat, 9);
    const rnd = seeded(`field${level}`);
    const ripe = grain > 0;
    let n = 0;
    [-0.29, 0, 0.29].forEach((x, i) => {
      dummy.position.set(x, 0.045, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      beds.setMatrixAt(i, dummy.matrix);
      for (const z of [-0.27, 0, 0.27]) {
        const h = 0.75 + rnd() * 0.4 + level * 0.15;
        dummy.position.set(x, 0.15 * h + 0.06, z);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        stems.setMatrixAt(n, dummy.matrix);
        stems.setColorAt(n, tint.setHex(ripe ? 0xe6bb45 : 0x79b84a));
        dummy.position.set(x, 0.26 * h + 0.08, z);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        tips.setMatrixAt(n, dummy.matrix);
        tips.setColorAt(n, tint.setHex(ripe ? 0xf2d060 : 0x8fce5a));
        n += 1;
      }
    });
    for (const m of [beds, stems, tips]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    g.add(beds, stems, tips);
    return g;
  }

  function makeSails() {
    const g = new THREE.Group();
    const wood = new THREE.BoxGeometry(0.05, 0.62, 0.025);
    const cloth = new THREE.BoxGeometry(0.15, 0.46, 0.012);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      arm.add(mesh(wood, 0x8a5a33, 0, 0.31, 0), mesh(cloth, 0xfff0d2, 0.09, 0.36, 0));
      g.add(arm);
    }
    g.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), 0x6e4524));
    return g;
  }

  // Every tree on the island is drawn in five instanced batches: trunks (with ink), crown cores and the three crown shapes
  // (atlantis plan AT-1: 24 trees were 64 draws plus outline). Leaf colour rides on the instance, so both kingdoms share them.
  const crowns = [0, 1, 2].map((i) => crownGeometry(seeded(`crown${i}`)));
  const crownCore = new THREE.IcosahedronGeometry(0.78, 2);
  const leafMap = leafTexture();
  const cardMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: leafMap, alphaTest: 0.5, side: THREE.DoubleSide });
  cardMat.userData = NO_OUTLINE;
  cardMat.onBeforeCompile = leafSway;
  const coreMat = new THREE.MeshLambertMaterial({ color: 0xd9d9d9 });
  coreMat.userData = NO_OUTLINE;
  const trunkGeo = new THREE.CylinderGeometry(0.035, 0.06, 1, 7).translate(0, 0.5, 0);
  const trunkMat = toon(0x8a5a33);
  const TREE_MAX = 24;
  const treeM = new THREE.Matrix4();
  const partM = new THREE.Matrix4();
  type TreeSpec = { rnd: () => number; leaf: number; x: number; z: number; scale: number };
  function makeTrees(specs: TreeSpec[]) {
    const g = new THREE.Group();
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, TREE_MAX);
    const cores = new THREE.InstancedMesh(crownCore, coreMat, TREE_MAX);
    const cards = crowns.map((geo) => new THREE.InstancedMesh(geo, cardMat, TREE_MAX));
    const cardCount = [0, 0, 0];
    specs.slice(0, TREE_MAX).forEach((t, i) => {
      const h = 0.2 + t.rnd() * 0.08;
      treeM.makeScale(t.scale, t.scale, t.scale).setPosition(t.x, TILE_TOP, t.z);
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, partM.multiplyMatrices(treeM, dummy.matrix));
      dummy.position.set(0, h + 0.17, 0);
      dummy.scale.set(0.28, 0.25, 0.28).multiplyScalar(0.92 + t.rnd() * 0.2);
      dummy.rotation.set(0, t.rnd() * Math.PI * 2, 0);
      dummy.updateMatrix();
      partM.multiplyMatrices(treeM, dummy.matrix);
      cores.setMatrixAt(i, partM);
      cores.setColorAt(i, tint.setHex(t.leaf));
      const shape = Math.floor(t.rnd() * crowns.length);
      cards[shape].setMatrixAt(cardCount[shape], partM);
      cards[shape].setColorAt(cardCount[shape], tint.setHex(t.leaf));
      cardCount[shape] += 1;
    });
    trunks.count = cores.count = Math.min(specs.length, TREE_MAX);
    cards.forEach((c, k) => { c.count = cardCount[k]; });
    for (const m of [trunks, cores, ...cards]) {
      m.castShadow = true;
      m.receiveShadow = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      g.add(m);
    }
    return g;
  }

  // Mate flags, batched the same way: poles with ink, cloths coloured per game.
  const FLAG_MAX = 12;
  const poleGeo = new THREE.CylinderGeometry(0.014, 0.018, 0.58, 6).translate(0, 0.29, 0);
  const poleMat = toon(0x8a5a33);
  const clothShape = new THREE.Shape();
  clothShape.moveTo(0, 0);
  clothShape.lineTo(0.24, -0.07);
  clothShape.lineTo(0, -0.15);
  const clothGeo = new THREE.ShapeGeometry(clothShape).translate(0.012, 0.56, 0);
  const clothMat = toon(0xffffff);
  clothMat.side = THREE.DoubleSide;
  function makeFlags(flags: { x: number; z: number; game: number }[]) {
    const g = new THREE.Group();
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, FLAG_MAX);
    const cloths = new THREE.InstancedMesh(clothGeo, clothMat, FLAG_MAX);
    flags.slice(0, FLAG_MAX).forEach((f, i) => {
      dummy.position.set(f.x, TILE_TOP, f.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      cloths.setMatrixAt(i, dummy.matrix);
      cloths.setColorAt(i, tint.setHex(f.game % 2 ? 0xffc23d : 0xf0606a));
    });
    poles.count = cloths.count = Math.min(flags.length, FLAG_MAX);
    for (const m of [poles, cloths]) {
      m.castShadow = true;
      m.receiveShadow = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      g.add(m);
    }
    return g;
  }

  // Decorations left over from the first village, still standing on old saves.
  // 기념물의 받침: 칸 가장자리의 얇은 금빛 고리. 기하 · 재질은 하나를 나눠 쓴다.
  const KEEP_PROP: Record<string, string> = { p: 'flowerbed', n: 'signpost', b: 'lantern', r: 'arch', q: 'statue' };
  let keepRingGeo: THREE.BufferGeometry | null = null;
  let keepRingMat: THREE.Material | null = null;
  const keepRingGeometry = () => (keepRingGeo ||= new THREE.RingGeometry(0.4, 0.47, 28).rotateX(-Math.PI / 2));
  const keepRingMaterial = () => (keepRingMat ||= new THREE.MeshBasicMaterial({ color: 0xf5c542, transparent: true, opacity: 0.85, depthWrite: false }));
  // 섬 소품 여덟을 Polyfork 모델(CC BY 4.0, tools/import_polyfork.py — 칸 단위 · 정점 색 · 재질 하나)로(12-07 대표 「최대한 적극 활용」).
  // 예전 기본 도형(makeOldDecor)보다 또렷하고, 소품 하나가 메시 하나라 드로우콜도 준다(벤치 4 → 1). 못 읽으면 예전 도형으로 돌아간다.
  const PF_PROPS = new Set(['bench', 'fountain', 'flowerbed', 'signpost', 'lantern', 'birdhouse', 'arch', 'statue']);
  function placePfProp(kind: string, at: THREE.Group) {
    roomModel(`pf/prop-${kind}`).then((m) => {
      if (!at.parent) return;   // 그 사이 다시 그렸으면 버린다
      if (!m) { at.add(makeOldDecor(kind)); return; }
      const mesh = new THREE.Mesh(m.geo, m.mat);
      mesh.name = `pf-${kind}`;
      at.add(mesh);
    });
    if (kind === 'lantern') addGlow(at, 0.8, 0xffb35c, 1.2);   // 등불 빛은 예전처럼(모델 높이 0.9)
  }

  // 과수원 나무(ME-2): Polyfork 나무 넷(CC BY 4.0). 지금 섬에 심은 것만, 단계(묘목 → 새싹 → 꽃 → 열매)마다 커진다. 못 읽으면 작은 기본 나무.
  const orchardTrees = (v: any) => (v.orchard && (v.orchard.island ?? v.island) === v.island ? v.orchard.trees || [] : []);
  const TREE_STAGE_SCALE = [0.38, 0.58, 0.8, 1];
  function placeOrchardTree(v: any, t: any) {
    const at = new THREE.Group();
    const [x, z] = squareXZ(t.sq);
    at.position.set(x, TILE_TOP, z);
    const st = stageOf(t, v.games || 0, treeHelpers(v, t.sq).gardener ? 1 : 0);
    at.scale.setScalar(TREE_STAGE_SCALE[st]);
    at.name = `orchard-${t.kind}`;
    at.userData.stage = st;
    roomModel(`pf/tree-${t.kind}`).then((m) => {
      if (!at.parent) return;
      if (!m) { at.add(mesh(new THREE.ConeGeometry(0.3, 0.6, 7), 0x6aa84f, 0, 0.45, 0), mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.2, 6), 0x8a5a33, 0, 0.1, 0)); return; }
      at.add(new THREE.Mesh(m.geo, m.mat));
    });
    marks.add(at);
    staticSpots.push([x, z, 0.5]);
  }

  function makeOldDecor(kind: string) {
    const g = new THREE.Group();
    if (kind === 'bench') {
      g.add(mesh(new THREE.BoxGeometry(0.62, 0.06, 0.2), 0xc98f58, 0, 0.2, 0), mesh(new THREE.BoxGeometry(0.62, 0.2, 0.05), 0xc98f58, 0, 0.33, -0.09));
      for (const x of [-0.24, 0.24]) g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), 0x8a5a33, x, 0.1, 0));
    } else if (kind === 'fountain') {
      g.add(mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.16, 20), 0xd8dee8, 0, 0.08, 0), mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 20), 0x8fd3f4, 0, 0.17, 0), mesh(new THREE.SphereGeometry(0.13, 16, 12), 0xbfe8fb, 0, 0.32, 0));
    } else if (kind === 'flowerbed') {
      // Shelf props (garden-short G4): small shapes in the island's own style, no new models.
      g.add(mesh(new RoundedBoxGeometry(0.66, 0.1, 0.66, 2, 0.04), 0x8a5a3a, 0, 0.05, 0));
      const rnd = seeded('flowerbed');
      const petals = [0xff8fb1, 0xffd35c, 0xffffff, 0xc49bff];
      for (let i = 0; i < 9; i++) {
        const x = ((i % 3) - 1) * 0.19 + (rnd() - 0.5) * 0.06;
        const z = (Math.floor(i / 3) - 1) * 0.19 + (rnd() - 0.5) * 0.06;
        g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 5), 0x5f9e3c, x, 0.16, z), mesh(new THREE.SphereGeometry(0.06, 8, 6), petals[i % petals.length], x, 0.24, z));
      }
    } else if (kind === 'signpost') {
      g.add(mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.6, 8), 0x8a5a33, 0, 0.3, 0), mesh(new RoundedBoxGeometry(0.4, 0.16, 0.04, 2, 0.02), 0xd9a066, 0.08, 0.5, 0), mesh(new RoundedBoxGeometry(0.32, 0.13, 0.04, 2, 0.02), 0xc98f58, -0.06, 0.32, 0.01));
    } else if (kind === 'lantern') {
      const lamp = mesh(new RoundedBoxGeometry(0.16, 0.2, 0.16, 2, 0.03), 0xffc56b, 0, 0.66, 0);
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.56, 8), 0x3f4652, 0, 0.28, 0), lamp, mesh(new THREE.ConeGeometry(0.14, 0.1, 4), 0x3f4652, 0, 0.81, 0));
      addGlow(g, 0.66, 0xffb35c, 1.2);
    } else if (kind === 'birdhouse') {
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), 0x8a5a33, 0, 0.25, 0), mesh(new RoundedBoxGeometry(0.22, 0.2, 0.2, 2, 0.03), 0x6fb3d9, 0, 0.6, 0), mesh(new THREE.ConeGeometry(0.19, 0.14, 4), 0xe0645a, 0, 0.77, 0), mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), 0x2b2b33, 0, 0.62, 0.105));
      g.children[g.children.length - 1].rotation.x = Math.PI / 2;
      g.children[g.children.length - 2].rotation.y = Math.PI / 4;
    } else if (kind === 'arch') {
      const arc = mesh(new THREE.TorusGeometry(0.3, 0.04, 8, 24, Math.PI), 0x6aa84f, 0, 0.42, 0);
      g.add(arc);
      for (const x of [-0.3, 0.3]) g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8), 0x6aa84f, x, 0.21, 0));
      for (let i = 0; i <= 6; i++) {
        const a = (Math.PI * i) / 6;
        g.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), i % 2 ? 0xff8fb1 : 0xffffff, Math.cos(a) * 0.3, 0.42 + Math.sin(a) * 0.3, 0.02));
      }
    } else if (kind === 'statue') {
      g.add(mesh(new RoundedBoxGeometry(0.42, 0.18, 0.42, 2, 0.04), 0xd8dee8, 0, 0.09, 0), mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.36, 12), 0xe8c25a, 0, 0.36, 0));
      const crown = new THREE.Group();
      crown.position.y = 0.58;
      crown.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16, 1, true), 0xf2d064, 0, 0, 0));
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5;
        crown.add(mesh(new THREE.ConeGeometry(0.04, 0.1, 6), 0xf2d064, Math.cos(a) * 0.14, 0.08, Math.sin(a) * 0.14));
      }
      g.add(crown);
      twirlers.push(crown);
    }
    return g;
  }

  function addPuffs(parent: THREE.Group, x: number, y: number, z: number, color: number, n: number) {
    const geo = new THREE.SphereGeometry(0.05, 8, 6);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
      mat.userData = NO_OUTLINE;
      const m = new THREE.Mesh(geo, mat);
      parent.add(m);
      puffs.push({ m, base: new THREE.Vector3(x, y, z), phase: i / n, rise: 0.6 });
    }
  }

  function addGlow(parent: THREE.Group, y: number, color: number, power: number) {
    const light = new THREE.PointLight(color, power, 3.2, 1.8);
    light.position.y = y;
    parent.add(light);
    glows.push(light);
  }

  // 업그레이드 부품(src/village/upgrades.js): 섬 전체에서 부품 종류마다 InstancedMesh 하나(콜 최대 +3).
  // 새 모델(ISLE_BUILDINGS)이 선 지은 건물에만 붙는다 — 예전 모델 · 밭은 예전 방식 그대로.
  const upgradeGeo = new Map<string, Promise<{ geo: THREE.BufferGeometry; mat: THREE.Material } | null>>();
  function upgradeModel(id: string) {
    if (!upgradeGeo.has(id)) {
      upgradeGeo.set(id, loadGltf(`./packs/legend/isle/up-${id}.glb`).then((gltf: any) => {
        gltf.scene.updateMatrixWorld(true);
        let found: any = null;
        gltf.scene.traverse((o: any) => { if (o.isMesh && !found) found = o; });
        if (!found) return null;
        const mat = found.material.clone();
        mat.metalness = 0;
        mat.roughness = 0.9;
        mat.userData = NO_OUTLINE;
        return { geo: found.geometry.clone().applyMatrix4(found.matrixWorld), mat };
      }).catch(() => null));
    }
    return upgradeGeo.get(id)!;
  }
  function drawUpgradeParts(built: any[]) {
    const byPart = new Map<string, [number, number, number, number][]>();
    for (const b of built) {
      if (!b.ready || !ISLE_BUILDINGS.has(b.kind) || b.id === roomId) continue;   // 방이 열린 건물은 바깥 부품을 걷는다
      const [bx, bz] = squareXZ(b.sq);
      for (const p of upgradePartsFor(b.level || 0)) {
        if (!byPart.has(p.id)) byPart.set(p.id, []);
        byPart.get(p.id)!.push([bx + p.x, bz + p.z, p.yaw, p.s]);
      }
    }
    const holder = new THREE.Group();
    holder.name = 'upgrade-parts';
    marks.add(holder);
    for (const part of UPGRADE_PARTS) {
      const places = byPart.get(part.id);
      if (!places) continue;
      upgradeModel(part.id).then((m) => {
        if (!m || holder.parent !== marks) return;   // 그 사이 다시 그렸으면 버린다
        const inst = new THREE.InstancedMesh(m.geo, m.mat, places.length);
        places.forEach(([x, z, yaw, sc], i) => {
          dummy.position.set(x, TILE_TOP, z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.setScalar(sc);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        inst.name = `up-${part.id}`;
        holder.add(inst);
      });
    }
  }

  // 건물 안 꾸미기 R1(src/village/rooms.js · docs/plans/2026-12-04-building-interiors-plan.md): 한 번에 한 채만 방으로 연다.
  // 바깥 모델은 위로 걷혀 사라지고(0.45초), 같은 칸에 방 껍데기와 가구가 선다. 입주자는 일터 가구 앞에서 일한다.
  // 방 · 가구 모델은 처음 열 때 받는다(첫 화면 번들 · 섬 첫 그림에 안 든다). 모두 정점 색 한 메시 — 방 껍데기 +1, 가구 하나 +1.
  let roomLift: { group: THREE.Object3D; start: number } | null = null;
  const ROOM_LIFT_S = 0.45;
  const roomModels = new Map<string, Promise<{ geo: THREE.BufferGeometry; mat: THREE.Material } | null>>();
  function roomModel(name: string) {
    if (!roomModels.has(name)) {
      roomModels.set(name, loadGltf(`./packs/legend/isle/${name}.glb`).then((gltf: any) => {
        gltf.scene.updateMatrixWorld(true);
        let found: any = null;
        gltf.scene.traverse((o: any) => { if (o.isMesh && !found) found = o; });
        if (!found) return null;
        const mat = found.material.clone();
        mat.metalness = 0;
        mat.roughness = 0.9;
        mat.userData = NO_OUTLINE;
        return { geo: found.geometry.clone().applyMatrix4(found.matrixWorld), mat };
      }).catch(() => null));
    }
    return roomModels.get(name)!;
  }
  /** 지금 그린 섬(lastDrawn)에 방을 세운다. 바깥 건물 묶음은 animate 면 걷히는 연출, 아니면 바로 숨긴다. */
  function buildRoom(v: any, animate: boolean) {
    const b = v.built.find((x: any) => x.id === roomId);
    const spec = b && (ROOMS as any)[b.kind];
    if (!b || !b.ready || !spec) { roomId = null; return; }
    const outside = marks.children.find((o) => o.userData.buildingId === b.id);
    if (roomAnimateNext) { animate = true; roomAnimateNext = false; }
    if (outside) {
      if (animate) roomLift = { group: outside, start: clock.elapsedTime };
      else outside.visible = false;
    }
    const [x, z] = squareXZ(b.sq);
    const room = new THREE.Group();
    room.name = 'room';
    room.position.set(x, TILE_TOP, z);
    marks.add(room);
    const items = roomItems(b);
    const put = (name: string, px: number, py: number, pz: number, yaw: number, index: number) => roomModel(name).then((m) => {
      if (!m || room.parent !== marks) return;   // 그 사이 닫혔거나 다시 그렸으면 버린다
      const mesh = new THREE.Mesh(m.geo, m.mat);
      mesh.position.set(px, py, pz);
      mesh.rotation.y = yaw;
      mesh.name = name;
      mesh.userData.roomIndex = index;
      room.add(mesh);
    });
    put(spec.model, 0, 0, 0, 0, -1);
    items.forEach((it: any, i: number) => {
      const f = (FURNITURE as any)[it.id];
      const pose = itemPose(it);
      put(f.model, pose.x, ROOM_FLOOR, pose.z, pose.yaw, i);
    });
    roomCellsAt = { x, z };
    staticSpots.push([x, z, 0.9]);
    // 입주자는 일터(화덕) 앞에서 일한다 — 걷기를 멈추고 그 자리에 선다(연출만, 생산은 그대로)
    const spot = workSpot(items, night ? 'rest' : 'work');
    const key = `b${b.id}:${b.tenant}`;
    const job = b.tenant ? (JOBS as any)[tenantAnimal(b.tenant)]?.id : null;
    roomWorker = b.tenant ? { key, x: x + spot.x, z: z + spot.z, yaw: spot.yaw, clip: spot.clip, fav: Boolean(job && favoriteIn(items, job) >= 0) } : null;
  }
  let roomWorker: { key: string; x: number; z: number; yaw: number; clip: string; fav: boolean } | null = null;
  let roomAnimateNext = false;
  openRoom = (id: number | null) => {
    if (id === roomId) return;
    const v = lastDrawn;
    if (!v) return;
    const b = id != null ? v.built.find((x: any) => x.id === id) : null;
    if (id != null && !(b && b.ready && (ROOMS as any)[b.kind])) return;
    roomLift = null;
    roomWorker = null;
    roomId = id;
    roomCells.count = 0;
    roomCellsAt = null;
    closeInAt = 0;
    if (b) {
      if (!doorBefore) doorBefore = { zoom: zoomGoal, pan: panGoal.clone(), azimuth: azimuthGoal };
      const [x, z] = squareXZ(b.sq);
      const tall = host.clientWidth / host.clientHeight < 0.8;
      zoomGoal = tall ? ROOM_ZOOM_TALL : ROOM_ZOOM;
      azimuthGoal = doorViewAzimuth(azimuthGoal - Math.PI / 4) + Math.PI / 4;   // 뒤 · 왼쪽 벽이 보이는 비스듬한 구도
      const aim = tall ? ROOM_AIM_TALL : ROOM_AIM;
      panGoal.set(x + aim, z + aim);   // 방 조금 뒤를 본다 — 시선이 땅 아래(lookAt y < 0)를 향해 방 한가운데를 보면 방이 화면 위로 붙었다
      clampPan(panGoal, zoomGoal);
      roomAnimateNext = true;
    } else if (doorBefore) {
      zoomGoal = Math.max(doorBefore.zoom, ROOM_OUT + 0.02);
      panGoal.copy(doorBefore.pan);
      azimuthGoal = doorBefore.azimuth;
      doorBefore = null;
    }
    draw(v);
  };
  function stepRoomLift(t: number) {
    if (!roomLift) return;
    const k = Math.min(1, (t - roomLift.start) / ROOM_LIFT_S);
    const e = k * k;
    roomLift.group.position.y = TILE_TOP + e * 1.4;
    roomLift.group.scale.setScalar(1 - 0.45 * e);
    if (k >= 1) { roomLift.group.visible = false; roomLift = null; }
  }

  // 마당 소품(src/village/yard.js): 입주자의 직업을 말하는 작은 소품. 섬의 소품을 모두 정점 색 한 메시로 합친다(+1콜).
  function yardPartGeo(p: any) {
    const [a, b, c] = p.size;
    const g = p.shape === 'box' ? new THREE.BoxGeometry(a, b, c)
      : p.shape === 'cyl' ? new THREE.CylinderGeometry(a, b, c, 10)
      : p.shape === 'cone' ? new THREE.ConeGeometry(a, b, 10)
      : new THREE.SphereGeometry(a, 10, 8);
    g.deleteAttribute('uv');
    if (p.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p.rot[0], p.rot[1], p.rot[2])));
    g.translate(p.at[0], p.at[1], p.at[2]);
    const col = new THREE.Color(p.color);
    const cols = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < cols.length; j += 3) { cols[j] = col.r; cols[j + 1] = col.g; cols[j + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }
  let yardCount = 0;
  function drawYardProps(v: any) {
    const parts: THREE.BufferGeometry[] = [];
    const roomSq = roomId != null ? v.built.find((b: any) => b.id === roomId)?.sq : null;
    const list = yardPropsFor(v).filter((y: any) => y.sq !== roomSq);
    for (const y of list) {
      const [bx, bz] = squareXZ(y.sq);
      for (const p of (YARD_PROPS as any)[y.job].parts) {
        const g = yardPartGeo(p);
        g.translate(bx + YARD_SPOT.x, TILE_TOP, bz + YARD_SPOT.z);
        parts.push(g);
      }
      staticSpots.push([bx + YARD_SPOT.x, bz + YARD_SPOT.z, 0.2]);
    }
    yardCount = list.length;
    if (!parts.length) return;
    const merged = mergeGeometries(parts);
    for (const g of parts) g.dispose();
    if (!merged) return;
    const props = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
    props.name = 'yard-props';
    marks.add(props);
  }

  function placeBuilding(b: any, v: any, animate = false) {
    const at = new THREE.Group();
    at.userData.buildingId = b.id;
    const [x, z] = squareXZ(b.sq);
    at.position.set(x, TILE_TOP, z);
    if (b.kind === 'field') {
      at.add(makeField(b.level || 0, v.grain));
    } else {
      addBuildingModel(b.kind, at, !b.ready, b.level || 0, animate);
    }
    if (b.ready && b.tenant && tenantRarity(b.tenant) === 3) {
      const star = mesh(new THREE.OctahedronGeometry(0.1), 0xffd24a, 0, 1.05, 0);
      (star.material as THREE.MeshStandardMaterial).emissive.setHex(0xb07a10);
      at.add(star);
      twirlers.push(star);
    }
    if (!b.ready) {
      const post = new THREE.CylinderGeometry(0.02, 0.02, 0.8, 6);
      for (const [px, pz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) at.add(mesh(post, 0xc99a5c, px, 0.4, pz));
      at.add(mesh(new THREE.BoxGeometry(0.92, 0.03, 0.03), 0xc99a5c, 0, 0.72, 0.42), mesh(new THREE.BoxGeometry(0.92, 0.03, 0.03), 0xc99a5c, 0, 0.72, -0.42));
    } else {
      // The Atlantis water mill (AT-7) has its wheel in the model; a worked mill lets a thin stream of bubbles rise beside it.
      if (b.kind === 'mill' && b.tenant) addPuffs(at, 0.32, 0.3, 0.1, 0xd8f6ff, 5);
      if (b.kind === 'bakery') {
        addPuffs(at, 0.13, 0.86, -0.05, 0xfff4e4, 4);
        addGlow(at, 0.4, 0xffb45a, 2.4);
      }
      if (b.kind === 'spring') addPuffs(at, 0, 0.26, 0, 0xffffff, 6);
      if (b.kind === 'power') addGlow(at, 0.5, 0xc8ff5a, 5);
      if (b.kind === 'house' || b.kind === 'shelter' || b.kind === 'market' || b.kind === 'stage') addGlow(at, 0.4, 0xffb45a, 1.6);
    }
    // A plain invisible box: the tap should land on the building, not on whichever triangle TRELLIS made there.
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.9, 0.92), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.45;
    hit.userData.buildingId = b.id;
    at.add(hit);
    hitBoxes.push(hit);
    marks.add(at);
  }

  // 공방(WS-1, 2026-11-16): 전용 모델이 아직 없어 집 모델을 작게 쓰고, 앞마당에 모루·작업대와 불똥을 코드로 놓는다.
  // 부품이 쌓이면 작업대 위 상자가 그만큼 높아진다(0 ~ 4단). 누르면 공방 창이 열린다.
  function placeWorkshop(w: any) {
    const at = new THREE.Group();
    const [x, z] = squareXZ(w.sq);
    at.position.set(x, TILE_TOP, z);
    const house = new THREE.Group();
    house.position.set(0.08, 0, -0.12);
    house.scale.setScalar(0.78);
    addBuildingModel('house', house, false);
    at.add(house);
    // 모루: 받침 기둥 + 위가 넓은 몸통 + 뿔
    at.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 8), 0x6b4a2e, -0.26, 0.06, 0.26));
    at.add(mesh(new THREE.BoxGeometry(0.22, 0.07, 0.11), 0x55606e, -0.26, 0.155, 0.26));
    const horn = mesh(new THREE.ConeGeometry(0.035, 0.12, 8), 0x55606e, -0.42, 0.155, 0.26);
    horn.rotation.z = Math.PI / 2;
    at.add(horn);
    // 작업대와 부품 상자
    at.add(mesh(new THREE.BoxGeometry(0.3, 0.04, 0.16), 0xb07a45, 0.26, 0.16, 0.3));
    for (const [px, pz] of [[0.13, 0.24], [0.39, 0.24], [0.13, 0.36], [0.39, 0.36]]) at.add(mesh(new THREE.BoxGeometry(0.03, 0.16, 0.03), 0x8a5a33, px, 0.08, pz));
    const stack = Math.min(4, Math.ceil((w.parts || 0) / 6));
    for (let i = 0; i < stack; i++) at.add(mesh(new THREE.BoxGeometry(0.1, 0.06, 0.08), i % 2 ? 0xe8b04a : 0xd99a3a, 0.26 + (i % 2 ? 0.03 : -0.03), 0.21 + i * 0.065, 0.3));
    addPuffs(at, -0.26, 0.22, 0.26, 0xffb44a, 4);
    addGlow(at, 0.3, 0xff9a3a, 1.8);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.9, 0.92), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.45;
    hit.userData.workshop = true;
    at.add(hit);
    hitBoxes.push(hit);
    at.name = 'workshop';
    marks.add(at);
  }

  // Building badges (AT follow-up, 11-05): the three models told the teal-roofed bakery, coral hut, stage and hot spring
  // apart in 11 of 24 tries. Each building gets the round icon the build menu already shows, all in one Points draw.
  // The badges keep one size on screen, so they stay readable zoomed out and small zoomed in.
  // A phone shows the island small, so a desktop-sized badge hid the building under it: 4% of the short side, 18-30px.
  const badgeSize = () => Math.min(30, Math.max(18, Math.min(host.clientWidth, host.clientHeight) * 0.04)) * renderer.getPixelRatio();
  const badgeMat = new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: null }, uCells: { value: 1 }, uSize: { value: badgeSize() }, uShow: { value: 1 } },
    vertexShader: `attribute float aCell; varying float vCell; uniform float uSize;
      void main() { vCell = aCell; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize; }`,
    fragmentShader: `uniform sampler2D uAtlas; uniform float uCells; uniform float uShow; varying float vCell;
      void main() { vec2 uv = vec2((vCell + gl_PointCoord.x) / uCells, 1.0 - gl_PointCoord.y);
        vec4 c = texture2D(uAtlas, uv); if (c.a < 0.05) discard; gl_FragColor = vec4(c.rgb, c.a * uShow); }`,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  badgeMat.userData = NO_OUTLINE;
  function makeBadges(built: any[]) {
    const kinds = [...new Set(built.map((b) => b.kind))].filter((k) => (BUILDINGS as any)[k]);
    if (!kinds.length) return null;
    const C = 64;
    const canvas = document.createElement('canvas');
    canvas.width = C * kinds.length;
    canvas.height = C;
    const ctx = canvas.getContext('2d')!;
    kinds.forEach((k, i) => {
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.strokeStyle = '#2b5f7a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(i * C + C / 2, C / 2, C / 2 - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '36px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((BUILDINGS as any)[k].icon, i * C + C / 2, C / 2 + 2);
    });
    const atlas = new THREE.CanvasTexture(canvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    (badgeMat.uniforms.uAtlas.value as THREE.Texture | null)?.dispose();
    badgeMat.uniforms.uAtlas.value = atlas;
    badgeMat.uniforms.uCells.value = kinds.length;
    const pos: number[] = [];
    const cell: number[] = [];
    for (const b of built) {
      const i = kinds.indexOf(b.kind);
      if (i < 0) continue;
      const [x, z] = squareXZ(b.sq);
      pos.push(x, TILE_TOP + (b.kind === 'field' ? 0.5 : 1.2), z);
      cell.push(i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 1));
    const pts = new THREE.Points(geo, badgeMat);
    pts.renderOrder = 10;
    pts.frustumCulled = false;
    return pts;
  }

  // DR-3 (2026-11-11): a guest waiting with its gift stands over its prop as an icon until 「모아 받기」. One Points draw.
  const giftMat = badgeMat.clone();
  giftMat.userData = NO_OUTLINE;
  let giftPts: THREE.Points | null = null;
  function setGifts(gifts: { sq: string; icon: string }[]) {
    if (giftPts) {
      scene.remove(giftPts);
      giftPts.geometry.dispose();
      giftPts = null;
    }
    const list = (gifts || []).slice(0, 24);
    if (!list.length) return;
    const icons = [...new Set(list.map((g) => g.icon))];
    const C = 64;
    const canvas = document.createElement('canvas');
    canvas.width = C * icons.length;
    canvas.height = C;
    const ctx = canvas.getContext('2d')!;
    icons.forEach((icon, i) => {
      ctx.fillStyle = 'rgba(255,246,214,0.96)';
      ctx.strokeStyle = '#e0a83a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(i * C + C / 2, C / 2, C / 2 - 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '34px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, i * C + C / 2, C / 2 + 2);
    });
    const atlas = new THREE.CanvasTexture(canvas);
    atlas.colorSpace = THREE.SRGBColorSpace;
    (giftMat.uniforms.uAtlas.value as THREE.Texture | null)?.dispose();
    giftMat.uniforms.uAtlas.value = atlas;
    giftMat.uniforms.uCells.value = icons.length;
    giftMat.uniforms.uSize.value = badgeSize();
    const pos: number[] = [];
    const cell: number[] = [];
    const seen: Record<string, number> = {};
    for (const g of list) {
      const [x, z] = squareXZ(g.sq);
      const k = (seen[g.sq] = (seen[g.sq] || 0) + 1) - 1;   // two guests on one prop stand side by side
      pos.push(x + k * 0.28, TILE_TOP + 0.75, z);
      cell.push(icons.indexOf(g.icon));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 1));
    giftPts = new THREE.Points(geo, giftMat);
    giftPts.renderOrder = 11;
    giftPts.frustumCulled = false;
    scene.add(giftPts);
  }

  // 배달 길(12-04, src/village/routes.js): 일하는 밭 → 물레방아 → 빵집 → 시장의 문을 잇는 칸. 땅은 길로 칠하고, 배달부 한 명이 그 길을 오간다.
  let routeSquares = new Set<string>();
  let courierLoop: string[] = [];
  let courierKey: string | null = null;
  function drawGround(v: any) {
    ground.clear();
    const tiles = villageTiles(v.map) as Record<string, number>;
    const occupied = new Set([...v.built.map((b: any) => b.sq), ...v.decor.map((d: any) => d.sq), ...(v.keep || []).map((k: any) => k.sq), ...(v.workshop ? [v.workshop.sq] : []), ...(v.landmark ? [v.landmark.sq] : []), ...orchardTrees(v).map((t: any) => t.sq)]);
    if (SLICE) for (const s of SLICE_SQ) occupied.add(s);   // 한 귀퉁이 시험: 흩어진 풀잎 · 자갈 · 꽃 카드 대신 키트의 덤불 · 꽃 무리만
    const pebbleGeo = new THREE.SphereGeometry(1, 8, 6);
    const pebbleMat = toon(0xffffff, 0.9);
    pebbleMat.userData = NO_OUTLINE;
    const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, 64 * 22);
    pebbles.castShadow = false;
    pebbles.receiveShadow = true;
    let nP = 0;
    const flowers = new THREE.InstancedMesh(flowerGeo.clone(), flowerMat, 64 * 10);
    flowers.frustumCulled = false;
    flowers.receiveShadow = true;
    const flowerWear = new THREE.InstancedBufferAttribute(new Float32Array(flowers.count), 1);
    const flowerShape = new THREE.InstancedBufferAttribute(new Float32Array(flowers.count), 1);
    flowers.geometry.setAttribute('aWear', flowerWear);
    flowers.geometry.setAttribute('aShape', flowerShape);
    let nF = 0;
    const FLOWER = [0xff8fb0, 0xffd34d, 0xc79bff, 0xffffff, 0xff7a5c];
    const tufts = new THREE.InstancedMesh(bladeGeo, bladeMat, 64 * BLADES[0]);
    tufts.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    tufts.frustumCulled = false;
    tufts.receiveShadow = true;
    const tuftWear = new THREE.InstancedBufferAttribute(new Float32Array(tufts.count), 1);
    tufts.geometry = bladeGeo.clone();
    tufts.geometry.setAttribute('aWear', tuftWear);
    let nT = 0;

    squares.forEach((sq, i) => {
      const level = routeSquares.has(sq) ? 2 : tiles[sq] || 0;   // 배달 길(12-04)은 늘 길 단계로 — 꽃밭이 된 칸도
      const rnd = seeded(sq);
      const [x, z] = squareXZ(sq);
      const f = FILES.indexOf(sq[0]);
      const r = Number(sq[1]);
      const dark = (f + r) % 2 === 0;       // the board stays readable under the grass
      // 12-03 잔디 색(목표 그림 1번): 옅은 올리브 → 채도 높은 초록. 밟힌 칸(1)도 초록 쪽으로. 판이 읽히도록 체크 명암은 남긴다.
      // 12-04: 체크 명암을 ⅓ 로 — 판은 가까이서 읽히고, 멀리서는 한 장의 들판으로 보이게(레퍼런스 비교).
      const base = level === 0 ? (dark ? 0x76b841 : 0x7bbd44) : level === 1 ? (dark ? 0x97b84f : 0x9cbd52) : level === 2 ? (dark ? 0xbfb585 : 0xc2b888) : (dark ? 0x80c048 : 0x84c44a);
      caps.setColorAt(i, tint.setHex(base).offsetHSL((rnd() - 0.5) * 0.01, 0, (rnd() - 0.5) * 0.02));
      // The four quarters of the dome read by a faint tint, and the plaza under the light shafts by pale stone (atlantis AT-6).
      const zone = ZONES[zoneOf(sq) as keyof typeof ZONES];
      // 구역 색은 광장만 그대로, 나머지는 ⅓ 로 — 시장의 청록 · 공방의 주황이 잔디를 탁하게 했다(12-03)
      if (zone) caps.setColorAt(i, tint.lerp(zoneTint.setHex(zone.tint), zone === ZONES.plaza ? zone.mix : zone.mix * 0.35));
      capWear.setX(i, WEAR[level] ?? 0);
      if (occupied.has(sq)) return;
      const count = level === 0 ? 0 : level === 1 ? 7 : 20;
      for (let k = 0; k < count && nP < pebbles.count; k++) {
        const s = 0.04 + rnd() * 0.035;
        const a = rnd() * Math.PI * 2;
        dummy.position.set(x + (rnd() - 0.5) * 0.8, TILE_TOP + 0.012, z + (rnd() - 0.5) * 0.8);
        dummy.rotation.set(0, a, 0);
        dummy.scale.set(s * 1.25, s * 0.42, s);
        dummy.updateMatrix();
        pebbles.setMatrixAt(nP, dummy.matrix);
        pebbles.setColorAt(nP, tint.setHex(rnd() < 0.5 ? 0xd9c7a3 : 0xbfae90).offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
        nP += 1;
      }
      // Flowers come in patches of one kind and colour, as they grow (folio-2025 Flowers.js: 3 to 10 around a point).
      const patches = level === 3 ? 2 : level === 0 && rnd() < 0.35 ? 1 : level === 1 && rnd() < 0.12 ? 1 : 0;
      for (let p = 0; p < patches; p++) {
        const cx = x + (rnd() - 0.5) * 0.6;
        const cz = z + (rnd() - 0.5) * 0.6;
        const kind = Math.floor(rnd() * 3);
        const hue = FLOWER[Math.floor(rnd() * FLOWER.length)];
        const many = level === 3 ? 5 + Math.floor(rnd() * 5) : 3 + Math.floor(rnd() * 3);
        for (let k = 0; k < many && nF < flowers.count; k++) {
          dummy.position.set(cx + (rnd() - 0.5) * 0.3, TILE_TOP - 0.01, cz + (rnd() - 0.5) * 0.3);
          dummy.rotation.set(0, rnd() * Math.PI, 0);
          const tall = 0.24 + rnd() * 0.1;
          dummy.scale.set(tall * 0.75, tall, tall * 0.75);
          dummy.updateMatrix();
          flowers.setMatrixAt(nF, dummy.matrix);
          flowers.setColorAt(nF, tint.setHex(hue).offsetHSL((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.08));
          flowerWear.setX(nF, WEAR[level] ?? 0);
          flowerShape.setX(nF, kind);
          nF += 1;
        }
      }
      // Clumps fan out from one root, which reads as grass from the island camera where single blades read as hatching.
      let cx = 0;
      let cz = 0;
      for (let k = 0; k < BLADES[level] && nT < tufts.count; k++) {
        if (k % 5 === 0) {
          cx = x + (rnd() - 0.5) * 0.86;
          cz = z + (rnd() - 0.5) * 0.86;
        }
        const turn = rnd() * Math.PI * 2;
        dummy.position.set(cx + Math.cos(turn) * 0.02, TILE_TOP - 0.01, cz + Math.sin(turn) * 0.02);
        dummy.rotation.set(0, 0, 0);
        dummy.rotateY(turn);
        dummy.rotateZ(-(0.15 + rnd() * 0.35));
        const tall = 0.1 + rnd() * 0.1;
        dummy.scale.set(0.05 + rnd() * 0.04, tall, 1);
        dummy.updateMatrix();
        tufts.setMatrixAt(nT, dummy.matrix);
        tufts.setColorAt(nT, tint.setHex(base).offsetHSL(0.01 + (rnd() - 0.5) * 0.03, 0.08, 0.04 + (rnd() - 0.5) * 0.06));
        tuftWear.setX(nT, WEAR[level] ?? 0);
        nT += 1;
      }
    });
    caps.instanceColor!.needsUpdate = true;
    capWear.needsUpdate = true;
    pebbles.count = nP;
    flowers.count = nF;
    flowerWear.needsUpdate = true;
    flowerShape.needsUpdate = true;
    tufts.count = nT;
    tuftWear.needsUpdate = true;
    for (const inst of [pebbles, flowers, tufts]) if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    ground.add(pebbles, flowers, tufts);
  }

  function drawNature(v: any, occupied: Set<string>) {
    const tiles = villageTiles(v.map) as Record<string, number>;
    const busy = new Set([...occupied, ...v.map.trees.map((t: any) => t.sq), ...v.flags.map((f: any) => f.sq)]);
    const free = new Set(squares.filter((sq) => !busy.has(sq) && tiles[sq] !== 2));
    const wild = natureSquares(free, `wild${v.island}`);
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, wild.length * NATURE.bushes[1]);
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, wild.length * NATURE.stones[1]);
    bushes.castShadow = stones.castShadow = true;
    bushes.receiveShadow = stones.receiveShadow = true;
    let nb = 0;
    let ns = 0;
    // A spot along the tile's edge band, never in its middle.
    const edgeSpot = (rnd: () => number, x: number, z: number) => {
      const side = Math.floor(rnd() * 4);
      const along = (rnd() - 0.5) * 0.8;
      const out = 0.3 + rnd() * 0.12;
      return [x + (side < 2 ? along : side === 2 ? out : -out), z + (side < 2 ? (side === 0 ? out : -out) : along)];
    };
    for (const sq of wild) {
      const rnd = seeded(`wild${sq}${v.island}`);
      const [x, z] = squareXZ(sq);
      const nBush = NATURE.bushes[0] + Math.floor(rnd() * (NATURE.bushes[1] - NATURE.bushes[0] + 1));
      for (let k = 0; k < nBush; k++) {
        const [bx, bz] = edgeSpot(rnd, x, z);
        dummy.position.set(bx, TILE_TOP - 0.02, bz);
        dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
        dummy.scale.setScalar(0.8 + rnd() * 0.7);
        dummy.updateMatrix();
        bushes.setMatrixAt(nb, dummy.matrix);
        bushes.setColorAt(nb, tint.setHex(rnd() < 0.5 ? 0x6fa83f : 0x83b84a).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.06));
        nb += 1;
      }
      const nStone = NATURE.stones[0] + Math.floor(rnd() * (NATURE.stones[1] - NATURE.stones[0] + 1));
      for (let k = 0; k < nStone; k++) {
        const [sx, sz] = edgeSpot(rnd, x, z);
        const size = 0.04 + rnd() * 0.05;
        dummy.position.set(sx, TILE_TOP + size * 0.3, sz);
        dummy.rotation.set(rnd() * 3, rnd() * 3, 0);
        dummy.scale.set(size * 1.3, size * 0.8, size);
        dummy.updateMatrix();
        stones.setMatrixAt(ns, dummy.matrix);
        stones.setColorAt(ns, tint.setHex(0x9a958a).offsetHSL(0, 0, (rnd() - 0.5) * 0.12));
        ns += 1;
      }
    }
    bushes.count = nb;
    stones.count = ns;
    for (const inst of [bushes, stones]) if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    marks.add(bushes, stones);
  }

  // 이 장면이 앞서 그린 건물 id. 처음 그릴 때는 null 이라 연출하지 않는다 — 섬을 열 때마다 다시 지어지지 않게.
  let seenBuilt: Set<number> | null = null;
  let lastDrawn: any = null;
  function draw(v: any) {
    lastDrawn = v;
    const fresh = new Set<number>(seenBuilt ? v.built.filter((b: any) => !seenBuilt!.has(b.id)).map((b: any) => b.id) : []);
    seenBuilt = new Set(v.built.map((b: any) => b.id));
    builds.length = 0;
    dusts.length = 0;
    marks.clear();
    spinners.length = 0;
    twirlers.length = 0;
    puffs.length = 0;
    glows.length = 0;
    hitBoxes.length = 0;
    staticSpots.length = 0;
    const route = deliveryRoute(v);
    routeSquares = new Set(route ? route.squares : []);
    courierLoop = route ? route.squares : [];
    drawGround(v);
    const occupied = new Set([...v.built.map((b: any) => b.sq), ...v.decor.map((d: any) => d.sq), ...(v.keep || []).map((k: any) => k.sq), ...(v.workshop ? [v.workshop.sq] : []), ...(v.landmark ? [v.landmark.sq] : []), ...orchardTrees(v).map((t: any) => t.sq)]);
    if (SLICE) for (const s of SLICE_SQ) occupied.add(s);   // 한 귀퉁이 시험: 그 네 칸은 시험 키트만 그린다
    const LEAVES: Record<string, number> = { w: 0x7fb648, b: 0x6aa84f };
    const treeSpecs: TreeSpec[] = v.map.trees.slice(-TREE_MAX).filter((tree: any) => !(SLICE && SLICE_SQ.includes(tree.sq))).map((tree: any) => {
      const rnd = seeded(`${tree.sq}${tree.slot}${tree.game}`);
      // The same draws from the seed as before the batching, so every tree keeps its height, crown and side of the square.
      const h = rnd();
      const k = rnd();
      const turn = rnd();
      const shape = rnd();
      const [x, z] = squareXZ(tree.sq);
      const inset = occupied.has(tree.sq) ? 0.44 : 0.26;
      // 12-04(레퍼런스 Islands & Trains: 숲은 섬 가장자리에 무리 지어 서고 가운데는 비어 있다): 칸 안에서 섬 바깥쪽 모서리로 민다.
      // 난수 둘은 예전처럼 뽑아 버린다 — 뒤의 키 · 수관 모양이 그대로이게.
      rnd();
      rnd();
      const px = x + (x >= 0 ? inset : -inset);
      const pz = z + (z >= 0 ? inset : -inset);
      const replay = [h, k, turn, shape];
      let at = 0;
      return { rnd: () => replay[at++ % replay.length], leaf: LEAVES[tree.slot[0]] ?? 0x7fb648, x: px, z: pz, scale: occupied.has(tree.sq) ? 0.6 : 1 };
    });
    if (treeSpecs.length) marks.add(makeTrees(treeSpecs));
    for (const t of treeSpecs) staticSpots.push([t.x, t.z, 0.42 * t.scale]);
    drawNature(v, occupied);
    for (const b of v.built) {
      placeBuilding(b, v, fresh.has(b.id));
      const [bx, bz] = squareXZ(b.sq);
      staticSpots.push([bx, bz, 1.15]);
    }
    drawUpgradeParts(v.built);
    drawYardProps(v);
    landmarkGrows.length = 0;
    placeLandmark(v);
    if (v.workshop) {
      placeWorkshop(v.workshop);
      const [wx, wz] = squareXZ(v.workshop.sq);
      staticSpots.push([wx, wz, 1.0]);
    }
    const badges = makeBadges(v.built);
    if (badges) marks.add(badges);
    for (const d of v.decor) {
      const at = new THREE.Group();
      const [x, z] = squareXZ(d.sq);
      at.position.set(x, TILE_TOP, z);
      if (LOOKS[d.kind]) addBuildingModel(d.kind, at, false);
      else if (PF_PROPS.has(d.kind)) placePfProp(d.kind, at);
      else at.add(makeOldDecor(d.kind));
      marks.add(at);
      staticSpots.push([x, z, LOOKS[d.kind] ? 1.1 : 0.8]);
    }
    for (const t of orchardTrees(v)) placeOrchardTree(v, t);
    // 기념물(11-30): 잡은 칸에 선 소품. 산 소품과 갈리게 금빛 받침 고리를 깐다. 같은 칸에서 또 잡을수록 커진다(keepsakes.js keepStage).
    // 소품 하나가 메시 3~6개라 따로 그리면 기념물 39개에 섬이 109 → 587콜이 됐다(11-30 실측, 상한 150).
    // 그래서 모든 기념물을 정점 색 한 메시로 합치고(재질 하나), 받침 고리는 인스턴스 하나로 그린다 — 몇 개든 2콜(+외곽선).
    const keeps = (v.keep || []).filter((k: any) => KEEP_PROP[k.kind]);
    if (keeps.length) {
      const parts: THREE.BufferGeometry[] = [];
      const ringMesh = new THREE.InstancedMesh(keepRingGeometry(), keepRingMaterial(), keeps.length);
      keeps.forEach((k: any, i: number) => {
        const [x, z] = squareXZ(k.sq);
        const body = makeOldDecor(KEEP_PROP[k.kind]);
        body.scale.setScalar(1 + 0.18 * (Math.max(1, Math.min(3, k.n || 1)) - 1));
        body.position.set(x, TILE_TOP, z);
        body.updateMatrixWorld(true);
        body.traverse((o: any) => {
          if (!o.isMesh) return;
          const g = (o.geometry as THREE.BufferGeometry).index ? (o.geometry as THREE.BufferGeometry).toNonIndexed() : (o.geometry as THREE.BufferGeometry).clone();
          for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
          g.applyMatrix4(o.matrixWorld);
          const c = (o.material as THREE.MeshStandardMaterial).color || new THREE.Color(0xffffff);
          const cols = new Float32Array(g.attributes.position.count * 3);
          for (let j = 0; j < cols.length; j += 3) { cols[j] = c.r; cols[j + 1] = c.g; cols[j + 2] = c.b; }
          g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
          parts.push(g);
          (o.material as THREE.Material).dispose();
        });
        dummy.position.set(x, TILE_TOP + 0.012, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        ringMesh.setMatrixAt(i, dummy.matrix);
        staticSpots.push([x, z, 0.8]);
      });
      const merged = parts.length ? mergeGeometries(parts) : null;
      for (const g of parts) g.dispose();
      if (merged) {
        const bodies = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
        bodies.name = 'keepsakes';
        marks.add(bodies);
      }
      ringMesh.renderOrder = 2;
      ringMesh.instanceMatrix.needsUpdate = true;
      marks.add(ringMesh);
    }
    const flagSpecs = v.flags.slice(-FLAG_MAX).map((f: any) => {
      const [x, z] = squareXZ(f.sq);
      return { x: x - 0.3, z: z + 0.3, game: f.game };
    });
    if (flagSpecs.length) marks.add(makeFlags(flagSpecs));
    // Promotions earn a house on the far rank of their file, castling a gate at the back of the island.
    for (const h of v.map.houses.slice(-8)) {
      const sq = `${h.slot[2]}8`;
      if (occupied.has(sq)) continue;
      occupied.add(sq);
      const at = new THREE.Group();
      const [x, z] = squareXZ(sq);
      at.position.set(x, TILE_TOP, z);
      addBuildingModel('house', at, false);
      marks.add(at);
      staticSpots.push([x, z, 1.1]);
    }
    if (v.map.gates.length) {
      const at = new THREE.Group();
      at.position.set(4.95, -0.74, -2);
      at.rotation.y = Math.PI / 2;
      at.add(mesh(new RoundedBoxGeometry(1.5, 0.36, 0.7, 2, 0.08), 0x8f8a80, 0, -0.04, 0));
      const top = new THREE.Group();
      top.position.y = 0.2;
      addBuildingModel('gate', top, false);
      at.add(top);
      marks.add(at);
    }
    // The dock stood in the sea; under the dome the way up is the bubble tube to the board (undersea.ts), so it is gone.
    if (roomId != null) buildRoom(v, false);
    confetti.visible = Boolean(v.festival);
    applyPalette(night ? 'night' : 'day');
  }

  // Residents and the hero of the last game walk tile to tile. Only free squares near home are stepped on.
  const mixers: THREE.AnimationMixer[] = [];
  const actors: any[] = [];
  const actorRoots = new THREE.Group();
  island.add(actorRoots);
  let freeSquare = (sq: string) => Boolean(sq);

  function neighbours(sq: string) {
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq[1]);
    const out: string[] = [];
    for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nf = f + df;
      const nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) out.push(`${FILES[nf]}${nr}`);
    }
    return out;
  }

  function addActor(key: string, url: string, slot: string | null, animal: string, home: string, height: number, route: string[]) {
    const started = key;
    loadGltf(url).then((gltf) => {
      if (!actorKeys.has(started)) return;
      const model = cloneSkeleton(gltf.scene) as THREE.Object3D;
      const box = new THREE.Box3().setFromObject(model);
      const s = height / (box.max.y - box.min.y);
      model.scale.setScalar(s);
      model.position.y = -box.min.y * s;
      const root = new THREE.Group();
      root.add(model);
      const start = route[0] || home;
      const [x, z] = squareXZ(start);
      root.position.set(x, TILE_TOP, z);
      model.traverse((o: any) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.userData.actorKey = started;
        o.material.userData = { outlineParameters: { thickness: 0.0016 } };
      });
      actorRoots.add(root);
      const mixer = new THREE.AnimationMixer(model);
      mixers.push(mixer);
      const play = (name: string) => {
        const clip = gltf.animations.find((c: any) => c.name === name);
        if (!clip) return;
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
      };
      play('Idle');
      const a = { key: started, slot, animal, home, at: start, root, play, path: route.slice(1).map(squareXZ), wait: 1 + Math.random() * 4, target: null as string | null, cheerUntil: 0 };
      if (a.path.length) play('Walk');
      actors.push(a);
    }).catch(() => { /* a missing stage model just leaves the square empty */ });
  }

  const actorKeys = new Set<string>();
  const STAGE_SUFFIX = ['', '_s2', '_s3', '_s4'];
  function syncActors(v: any) {
    const taken = new Set([...v.built.map((b: any) => b.sq), ...v.decor.map((d: any) => d.sq), ...(v.keep || []).map((k: any) => k.sq)]);
    freeSquare = (sq) => !taken.has(sq);
    const wanted = new Map<string, any>();
    for (const b of v.built) {
      if (!b.tenant || !b.ready) continue;
      const animal = tenantAnimal(b.tenant);
      const door = neighbours(b.sq).find(freeSquare) || b.sq;
      wanted.set(`b${b.id}:${b.tenant}`, { url: `./packs/legend/${animal}${STAGE_SUFFIX[tenantRarity(b.tenant)]}_w.glb`, slot: null, animal, home: door, height: 0.56, route: [] });
    }
    // 배달부: 길에 들르는 건물의 입주자 중 캥거루(일꾼 계획의 배달부) 먼저, 없으면 첫 건물의 입주자
    courierKey = null;
    if (courierLoop.length > 1) {
      const stops = v.built.filter((b: any) => b.ready && b.tenant && ['field', 'mill', 'bakery', 'market'].includes(b.kind));
      const pick = stops.find((b: any) => tenantAnimal(b.tenant) === 'kangaroo') || stops[0];
      if (pick) courierKey = `b${pick.id}:${pick.tenant}`;
    }
    const hero = v.walk?.slot;
    if (hero) {
      const sp = SPECIES[slotRole(hero)];
      const st = stageForHearts(v.hearts[hero] || 0);
      const suffix = st === 'grown' ? '_s2' : st === 'adult' ? '_s3' : st === 'starlit' ? '_s4' : '';
      wanted.set(`hero:${hero}`, { url: `./packs/legend/${sp}${suffix}_${hero[0]}.glb`, slot: hero, animal: sp, home: v.walk.route[v.walk.route.length - 1], height: 0.66, route: v.walk.route });
    } else {
      wanted.set('hero:w_e2', { url: './packs/legend/meerkat_w.glb', slot: 'w_e2', animal: 'meerkat', home: 'e4', height: 0.6, route: [] });
    }
    for (let i = actors.length - 1; i >= 0; i--) {
      if (wanted.has(actors[i].key)) continue;
      actorRoots.remove(actors[i].root);
      actorKeys.delete(actors[i].key);
      actors.splice(i, 1);
    }
    for (const [key, w] of wanted) {
      if (actorKeys.has(key)) continue;
      actorKeys.add(key);
      addActor(key, w.url, w.slot, w.animal, w.home, w.height, w.route);
    }
    // R4 일꾼의 하루: 짓는 중인 건물마다 입주자 하나가 가서 망치질한다(코뿔소 먼저, 배달부 빼고). 짓기 시간은 그대로 — 연출만.
    crew.clear();
    const hands = [...wanted.entries()].filter(([k]) => k.startsWith('b') && k !== courierKey).map(([key, w]) => ({ key, animal: w.animal }));
    for (const c of buildCrew(v, hands)) {
      const b = v.built.find((x: any) => x.id === c.buildingId);
      const [bx, bz] = squareXZ(b.sq);
      crew.set(c.key, { x: bx + 0.22, z: bz + 0.5, yaw: Math.PI + 0.35, bx, bz });
    }
  }
  const crew = new Map<string, { x: number; z: number; yaw: number; bx: number; bz: number }>();
  // 망치: 손잡이 + 머리. 짓는 일꾼이 쥔다(주민 몸에 붙인다)
  function makeHammer() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), 0x8a5a32, 0, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.035, 0.035), 0x6f7378, 0, 0.08, 0));
    g.position.set(0.16, 0.3, 0.12);
    g.rotation.z = -0.6;
    g.scale.setScalar(1.8);   // 1 배는 마을 줌에서 보이지 않았다(12-04 캡처)
    return g;
  }
  // 단골 가구 하트: 하나를 돌려 쓴다(방 주민이 단골 가구 앞에서 환호할 때 머리 위로 떠오른다)
  // 공 하나는 「빨간 공」으로 읽혔다(12-04 캡처) — 공 둘 + 거꾸로 선 원뿔로 하트 모양을 만든다
  const heart = mesh(mergeGeometries([
    new THREE.SphereGeometry(0.03, 10, 8).translate(-0.024, 0.012, 0),
    new THREE.SphereGeometry(0.03, 10, 8).translate(0.024, 0.012, 0),
    new THREE.ConeGeometry(0.05, 0.07, 12).rotateZ(Math.PI).translate(0, -0.03, 0)
  ])!, 0xff5a7a, 0, 0, 0);
  heart.scale.set(1, 1, 0.5);
  (heart.material as THREE.MeshStandardMaterial).emissive.setHex(0x8a1a30);
  heart.visible = false;
  island.add(heart);
  let heartStart = -1;

  function stepActor(a: any, dt: number, now: number) {
    if (roomWorker && a.key === roomWorker.key) {
      // 방이 열린 건물의 입주자: 일터 앞에 서서 일한다(무릎 꿇고 반죽 · 불 보기)
      if (a.inRoom !== roomWorker.clip && !(a.cheerUntil > now)) { a.inRoom = roomWorker.clip; a.path = []; a.play(roomWorker.clip); }
      a.root.position.set(roomWorker.x, TILE_TOP + ROOM_FLOOR, roomWorker.z);
      a.root.rotation.y = roomWorker.yaw;
      // 단골 가구가 이 방에 있으면 몇 초마다 환호하고 하트가 떠오른다(점수는 없다 — 대표 결정 전)
      if (roomWorker.fav && now >= (a.favNext || 0)) {
        a.favNext = now + 5.5;
        a.cheerUntil = now + 1.6;
        a.inRoom = 'Cheer';
        a.play('Cheer');
        heartStart = now;
        heart.position.set(roomWorker.x, TILE_TOP + ROOM_FLOOR + 0.7, roomWorker.z);
      }
      return;
    }
    const job = crew.get(a.key);
    if (job) {
      // 짓는 일꾼: 짓는 칸 앞까지 걸어가 망치질(무릎 클립), 가끔 흙먼지
      if (!a.hammer) { a.hammer = makeHammer(); a.root.add(a.hammer); }
      const d = Math.hypot(job.x - a.root.position.x, job.z - a.root.position.z);
      if (d > 0.05) {
        if (!a.path.length || a.building !== job) { a.building = job; a.target = null; a.path = [[job.x, job.z]]; a.play('Walk'); }
      } else if (a.building !== 'at') {
        a.building = 'at';
        a.path = [];
        a.root.rotation.y = job.yaw;
        a.play('Kneel');
        a.knockNext = now;
      }
      if (a.building === 'at') {
        if (now >= a.knockNext) { a.knockNext = now + 1.4; if (!stillMotion()) dusts.push({ x: job.bx, z: job.bz + 0.35, start: now }); }
        return;
      }
    } else if (a.hammer) {
      a.root.remove(a.hammer);
      a.hammer = null;
      a.building = null;
      a.play('Idle');
      a.wait = 0.5;
    }
    if (a.inRoom) {
      a.inRoom = false;
      const [hx, hz] = squareXZ(a.at);
      a.root.position.set(hx, TILE_TOP, hz);
      a.play('Idle');
      a.wait = 1;
    }
    if (a.path.length) {
      const [x, z] = a.path[0];
      const dx = x - a.root.position.x;
      const dz = z - a.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.04) {
        a.path.shift();
        if (!a.path.length) {
          a.at = a.target || a.at;
          a.target = null;
          a.play('Idle');
          a.wait = 2 + Math.random() * 5;
        }
        return;
      }
      const step = Math.min(d, dt * 0.62);
      a.root.position.x += (dx / d) * step;
      a.root.position.z += (dz / d) * step;
      const face = Math.atan2(dx, dz);
      let turn = face - a.root.rotation.y;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      a.root.rotation.y += turn * Math.min(1, dt * 8);
      return;
    }
    if (now < a.cheerUntil) return;
    a.wait -= dt;
    if (a.wait > 0) return;
    if (a.sack && a.key !== courierKey) { a.root.remove(a.sack); a.sack = null; }
    if (a.key === courierKey && courierLoop.length > 1) {
      // 배달부: 길 끝에서 끝까지 칸 중심을 따라 걷고, 끝에서 잠깐 쉬었다 돌아온다(짐은 이미 난 수확의 구경 — 생산은 바꾸지 않는다)
      if (!a.sack) {
        // 등에 진 자루 하나(정점 색 없는 작은 덩어리, 윤곽선 없음) — 배달부만
        a.sack = mesh(new RoundedBoxGeometry(0.15, 0.13, 0.11, 2, 0.04), 0xc8a06a, 0, 0.34, -0.11);
        (a.sack.material as THREE.Material).userData = NO_OUTLINE;
        a.root.add(a.sack);
      }
      const i = courierLoop.indexOf(a.at);
      const back = a.dir === -1;
      const rest = i < 0 ? courierLoop : back ? courierLoop.slice(0, i).reverse() : courierLoop.slice(i + 1);
      if (!rest.length) { a.dir = back ? 1 : -1; a.wait = 1.5; return; }
      a.target = rest[rest.length - 1];
      a.path = rest.map(squareXZ);
      a.play('Walk');
      return;
    }
    // 밤(발전소가 있는 섬)에는 주민이 집 앞에서 앉아 쉰다 — 가끔만 거닌다
    if (night && a.key.startsWith('b') && Math.random() < 0.75) { a.play('Sit'); a.wait = 6 + Math.random() * 6; return; }
    const homeF = FILES.indexOf(a.home[0]);
    const homeR = Number(a.home[1]);
    const near = neighbours(a.at).filter((sq) => freeSquare(sq) && Math.abs(FILES.indexOf(sq[0]) - homeF) + Math.abs(Number(sq[1]) - homeR) <= 3);
    if (!near.length) { a.wait = 4; return; }
    const next = near[Math.floor(Math.random() * near.length)];
    a.target = next;
    const [x, z] = squareXZ(next);
    a.path = [[x + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3]];
    a.play('Walk');
  }

  // Cards the player chose stand on a scallop shell on the sea floor beside the island, turned to face whoever is looking.
  const raft = new THREE.Group();
  raft.position.set(5.0, SEABED_Y + 0.08, 2.4);
  const shell = mesh(new THREE.CylinderGeometry(0.98, 1.08, 0.16, 14), 0xf2cdb8);
  const lip = mesh(new THREE.TorusGeometry(1.02, 0.07, 6, 14), 0xe8a98f, 0, 0.08, 0);
  lip.rotation.x = Math.PI / 2;
  raft.add(shell, lip);
  scene.add(raft);
  const easels: THREE.Mesh[] = [];
  function drawShelf(shelf: string[]) {
    for (const e of easels) raft.remove(e);
    easels.length = 0;
    raft.visible = shelf.length > 0;
    shelf.slice(0, 6).forEach((id, i) => {
      const [animal, rarity] = id.split('_');
      const texture = new THREE.TextureLoader().load(`./packs/legend/cards/${animal}_${rarity}.webp`);
      texture.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.05, toneMapped: false });
      mat.userData = NO_OUTLINE;
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.73), mat);
      card.position.set(i % 2 ? 0.28 : -0.28, 0.42, 0.5 - Math.floor(i / 2) * 0.5);
      raft.add(card);
      easels.push(card);
      // Rare and hero cards stand in a glowing frame, blue and gold as in the pouch reveal (desire plan D6).
      const glow = Number(rarity) >= 3 ? 0xffc23d : Number(rarity) === 2 ? 0x5aa9ff : null;
      if (glow !== null) {
        const frameMat = new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.85, toneMapped: false });
        frameMat.userData = NO_OUTLINE;
        const frame = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.81), frameMat);
        frame.position.z = -0.006;   // a child of the card, so it turns with it towards the camera
        card.add(frame);
      }
    });
  }

  // Fireflies appear with the station, so the night has something moving in it.
  const flyCount = 70;
  const flyGeo = new THREE.BufferGeometry();
  const flyPos = new Float32Array(flyCount * 3);
  const flySeed: number[] = [];
  const flyRnd = seeded('flies');
  for (let i = 0; i < flyCount; i++) flySeed.push(flyRnd() * 8 - 4, 0.25 + flyRnd() * 0.9, flyRnd() * 8 - 4, flyRnd() * 6.28);
  flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flyMat = new THREE.PointsMaterial({ color: 0xe6ff7a, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  flyMat.userData = NO_OUTLINE;
  const flies = new THREE.Points(flyGeo, flyMat);
  flies.visible = false;
  island.add(flies);

  // Overnight dew (garden-short G2): drops twinkle over the fields that the first game of the day will water.
  const dewCount = 22;
  const dewGeo = new THREE.BufferGeometry();
  const dewPos = new Float32Array(dewCount * 8 * 3);
  const dewSeed: number[] = [];
  const dewRnd = seeded('dew');
  for (let i = 0; i < dewCount * 8; i++) dewSeed.push(dewRnd() - 0.5, dewRnd() - 0.5, dewRnd() * 6.28);
  dewGeo.setAttribute('position', new THREE.BufferAttribute(dewPos, 3));
  const dewMat = new THREE.PointsMaterial({ color: 0x9fe8ff, size: 0.15, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  dewMat.userData = NO_OUTLINE;
  const dewDrops = new THREE.Points(dewGeo, dewMat);
  dewDrops.visible = false;
  island.add(dewDrops);
  function setDew(squares: string[]) {
    const fields = squares.slice(0, 8);
    dewDrops.visible = fields.length > 0;
    fields.forEach((sq, f) => {
      const [x, z] = squareXZ(sq);
      for (let i = 0; i < dewCount; i++) {
        const k = (f * dewCount + i) * 3;
        dewPos[k] = x + dewSeed[k] * 0.9;
        dewPos[k + 1] = TILE_TOP + 0.08 + (dewSeed[k + 2] / 6.28) * 0.12;
        dewPos[k + 2] = z + dewSeed[k + 1] * 0.9;
      }
    });
    dewGeo.setDrawRange(0, fields.length * dewCount);
    dewGeo.attributes.position.needsUpdate = true;
  }

  // A kept request with the festival stage open: paper rains over the island until the next game.
  const confettiCount = 90;
  const confGeo = new THREE.BufferGeometry();
  const confPos = new Float32Array(confettiCount * 3);
  const confCol = new Float32Array(confettiCount * 3);
  const confSeed: number[] = [];
  const confRnd = seeded('confetti');
  for (let i = 0; i < confettiCount; i++) {
    confSeed.push(confRnd() * 8 - 4, confRnd() * 2.4, confRnd() * 8 - 4);
    tint.setHSL(confRnd(), 0.8, 0.62).toArray(confCol, i * 3);
  }
  confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
  confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
  const confMat = new THREE.PointsMaterial({ size: 0.2, vertexColors: true, toneMapped: false });
  confMat.userData = NO_OUTLINE;
  const confetti = new THREE.Points(confGeo, confMat);
  confetti.visible = false;
  island.add(confetti);

  let night = false;
  function applyPalette(name: 'day' | 'night') {
    const p = PALETTES[name];
    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemi;
    sun.color.setHex(p.sun);
    sun.intensity = p.sunPower;
    undersea.setPalette(name);
    renderer.toneMappingExposure = p.exposure;
    flies.visible = name === 'night';
    for (const g of glows) g.visible = name === 'night';
  }

  // A tapped animal lets out a little burst of bubbles (atlantis AT-8): twelve spheres from one instanced mesh, gone in 1.4 s.
  const BURST = 12;
  const burstMat = new THREE.MeshStandardMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.55, roughness: 0.05, emissive: 0x6fd8ff, emissiveIntensity: 0.4, depthWrite: false });
  burstMat.userData = { outlineParameters: { thickness: 0.0014, color: [0.2, 0.45, 0.6] } };
  const burstMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 8), burstMat, BURST);
  burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  burstMesh.frustumCulled = false;
  burstMesh.visible = false;
  island.add(burstMesh);
  const burstSeeds = Array.from({ length: BURST }, (_, i) => [Math.cos(i * 2.4) * (0.08 + (i % 3) * 0.06), Math.sin(i * 2.4) * (0.08 + (i % 3) * 0.06), 0.7 + (i % 4) * 0.25, 0.6 + (i % 5) * 0.2]);
  const burstAt = new THREE.Vector3();
  let burstStart = -10;
  function burstBubbles(at: THREE.Vector3) {
    burstAt.copy(at);
    burstStart = clock.elapsedTime;
    burstMesh.visible = true;
  }
  function stepBurst(t: number) {
    if (!burstMesh.visible) return;
    const k = (t - burstStart) / 1.4;
    if (k >= 1) {
      burstMesh.visible = false;
      return;
    }
    burstSeeds.forEach(([dx, dz, rise, size], i) => {
      const lag = Math.max(0, k - i * 0.03);
      dummy.position.set(burstAt.x + dx * (1 + lag * 2) + Math.sin(t * 6 + i) * 0.02, burstAt.y + 0.45 + lag * rise * 1.4, burstAt.z + dz * (1 + lag * 2));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(size * (0.4 + lag) * (lag > 0.85 ? (1 - lag) / 0.15 : 1));
      dummy.updateMatrix();
      burstMesh.setMatrixAt(i, dummy.matrix);
    });
    burstMesh.instanceMatrix.needsUpdate = true;
  }

  const ray = new THREE.Raycaster();
  const roomFloor = new THREE.Plane();
  const ptr = new THREE.Vector2();
  const aim = (e: MouseEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
  };
  let picking = false;
  const onClick = (e: MouseEvent) => {
    if (dragged) {
      dragged = false;
      return;
    }
    aim(e);
    if (!picking) {
      const body = ray.intersectObject(actorRoots, true)[0];
      const key = body?.object.userData.actorKey;
      const a = key && actors.find((x) => x.key === key);
      if (a) {
        a.path = [];
        a.play('Cheer');
        burstBubbles(a.root.position);
        a.cheerUntil = clock.elapsedTime + 1.6;
        a.wait = 1.8;
        setTimeout(() => { if (a.cheerUntil && clock.elapsedTime >= a.cheerUntil - 0.05) a.play('Idle'); }, 1600);
        events.onActor(a.slot, a.animal);
        return;
      }
      if (roomId != null && roomCellsAt) {
        const room = marks.children.find((o) => o.name === 'room');
        const furn = room && ray.intersectObjects(room.children.filter((o) => o.userData.roomIndex >= 0), false)[0];
        if (furn) { events.onRoomPick?.({ index: furn.object.userData.roomIndex }); return; }
        const p = ray.ray.intersectPlane(roomFloor.set(new THREE.Vector3(0, 1, 0), -(TILE_TOP + ROOM_FLOOR)), new THREE.Vector3());
        if (p) {
          const half = (ROOM_N * ROOM_CELL) / 2;
          const cx = Math.floor((p.x - roomCellsAt.x + half) / ROOM_CELL);
          const cz = Math.floor((p.z - roomCellsAt.z + half) / ROOM_CELL);
          if (cx >= 0 && cz >= 0 && cx < ROOM_N && cz < ROOM_N) { events.onRoomPick?.({ cx, cz }); return; }
        }
      }
      const hit = ray.intersectObjects(hitBoxes)[0];
      if (hit) {
        if (hit.object.userData.workshop) events.onWorkshop?.();
        else events.onBuilding(hit.object.userData.buildingId);
        return;
      }
    }
    const tile = ray.intersectObject(caps)[0];
    if (tile?.instanceId !== undefined) events.onTile(squares[tile.instanceId]);
  };
  renderer.domElement.addEventListener('click', onClick);

  // Wheel and pinch zoom, drag to look around once zoomed in. A drag never counts as a tap on a square.
  const zoomTo = (next: number, x?: number, y?: number) => {
    next = THREE.MathUtils.clamp(next, ZOOM_MIN, 1);
    if (x !== undefined && y !== undefined && next < zoomGoal) {
      // Close in on the point under the finger or cursor, not on the middle of the screen.
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.ray.intersectPlane(groundPlane, new THREE.Vector3());
      if (hit) panGoal.add(new THREE.Vector2(hit.x - panGoal.x, hit.z - panGoal.y).multiplyScalar(1 - next / zoomGoal));
    }
    zoomGoal = next;
    clampPan(panGoal, zoomGoal);
    // 건물 안 꾸미기: 방이 있는 건물을 고른 채로 더 당기면 방이 열리고, 다시 밀면 닫힌다(문턱 둘 — 깜빡이지 않게)
    if (roomId == null && roomCandidate != null && next <= ROOM_IN) { openRoom(roomCandidate); events.onRoom?.(roomCandidate); }
    else if (roomId != null && next >= ROOM_OUT) { openRoom(null); events.onRoom?.(null); }
  };
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    zoomTo(zoomGoal * Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY);
  };
  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = false;
  let travel = 0;
  let pinchFrom = 0;
  let pinchZoom = 1;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const onDown = (e: PointerEvent) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragged = false;
      travel = 0;
    }
    if (pointers.size === 2) {
      pinchFrom = spread();
      pinchZoom = zoomGoal;
    }
  };
  const onMove = (e: PointerEvent) => {
    const was = pointers.get(e.pointerId);
    if (!was) return;
    const dx = e.clientX - was.x;
    const dy = e.clientY - was.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    travel += Math.hypot(dx, dy);
    if (travel > 6) dragged = true;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      if (pinchFrom > 0) zoomTo(pinchZoom * (pinchFrom / spread()), (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    if (!dragged || zoomGoal >= 0.999) return;
    // One screen pixel in island units at the distance looked at; the ground is foreshortened by the pitch.
    const unit = (2 * fitDistance() * zoom * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / host.clientHeight;
    const right = new THREE.Vector2(Math.cos(azimuth), -Math.sin(azimuth));
    const away = new THREE.Vector2(-Math.sin(azimuth), -Math.cos(azimuth));
    panGoal.addScaledVector(right, -dx * unit).addScaledVector(away, (dy * unit) / Math.sin(pitch));
    clampPan(panGoal, zoomGoal);
  };
  const onUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    pinchFrom = 0;
  };
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onUp);

  // 드로우콜 갈고리 (아틀란티스 계획서 §4.3 AT-0): OutlineEffect 는 renderer.render 를 두 번 부르므로 자동 리셋을 끄고
  // 프레임마다 손으로 지운다. 그래야 외곽선 패스까지 합친 수가 나온다. tools/drawcall_gate.mjs 가 DRAWCALL_SCENE=village 로 읽는다.
  renderer.info.autoReset = false;
  // ── 한 귀퉁이 시험(SLICE): 오두막 · 당근 밭 · 덤불 · 울타리 · 흙길과 징검돌 · 일꾼 둘(코뿔소 반장 · 미어캣 농부).
  // 저장과 무관한 고정 배치다 — 같은 구도로 찍어 목표 그림과 견주는 것이 목적.
  if (SLICE) {
    const slice = new THREE.Group();
    slice.name = 'isle-slice';
    island.add(slice);
    // 같은 모델은 한 InstancedMesh 로(드로우콜 하나). 목표 그림에는 잉크 윤곽선이 없다 — 키트는 윤곽선을 그리지 않는다(그리면 콜이 두 배).
    const kit = (name: string, places: [number, number, number, number, number?][]) => {
      loadGltf(`./packs/legend/isle/${name}.glb`).then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        let found: any = null;
        gltf.scene.traverse((o: any) => { if (o.isMesh && !found) found = o; });
        if (!found) return;
        const geo = found.geometry.clone().applyMatrix4(found.matrixWorld);
        const mat = found.material.clone();
        mat.metalness = 0;
        mat.roughness = 0.9;
        mat.userData = NO_OUTLINE;
        const inst = new THREE.InstancedMesh(geo, mat, places.length);
        places.forEach(([x, z, yaw, s, y], i) => {
          dummy.position.set(x, y ?? TILE_TOP, z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        inst.name = `isle-${name}`;
        slice.add(inst);
      }).catch(() => { /* 시험 키트가 없으면 그 자리는 빈다 */ });
    };
    const [gx, g1z] = squareXZ('g1');
    const [hx] = squareXZ('h1');
    const [, g2z] = squareXZ('g2');
    // 흙 단면은 12-03 부터 섬 둘레 전체에 기본으로 두른다(위 isle-rim)
    kit('veg', [[gx, g1z, 0, 0.98]]);
    // 12-03 문 높이: 섬 건물과 같은 모델 · 같은 배율(LOOKS.house / 바닥 폭 = 1.22)로 — 문이 주민 키보다 높다(test/isle-doors.test.mjs)
    kit('b-house', [[hx, g2z, 0, 1.22]]);   // 문(+z)을 기본 카메라(+x · +z 대각) 쪽으로
    kit('bush', [[hx + 0.32, g1z + 0.3, 0.3, 1.5], [gx - 0.34, g2z - 0.32, 1.4, 1.35], [hx + 0.38, g2z + 0.36, 2.2, 1.1], [gx - 0.36, g1z - 0.36, 0.8, 1.15], [gx + 0.36, g2z - 0.4, 2.9, 1.0]]);
    kit('flowers', [[gx - 0.3, g2z + 0.3, 0, 1.2], [hx + 0.34, g1z - 0.3, 1.1, 1.0], [hx - 0.4, g2z - 0.4, 2.0, 0.9]]);
    kit('fence', [[gx, g1z - 0.47, 0, 0.98], [gx + 0.47, g1z, Math.PI / 2, 0.98]]);
    // 흙길: g2 → h1 로 휘어 지나가는 흙판 셋(한 기하로 합쳐 콜 하나) + 징검돌
    const dirtParts: THREE.BufferGeometry[] = [];
    for (const [x, z, w, d, r] of [[gx + 0.1, g2z + 0.05, 0.44, 1.0, 0.15], [hx - 0.15, g1z - 0.05, 0.44, 1.0, -0.35], [(gx + hx) / 2, (g1z + g2z) / 2, 0.5, 0.55, -0.1]] as number[][]) {
      dirtParts.push(new RoundedBoxGeometry(w, 0.03, d, 2, 0.012).rotateY(r).translate(x, TILE_TOP + 0.002, z));
    }
    const dirt = new THREE.Mesh(mergeGeometries(dirtParts), new THREE.MeshStandardMaterial({ color: 0xc08e55, roughness: 1 }));
    (dirt.material as THREE.Material).userData = NO_OUTLINE;
    slice.add(dirt);
    const stepGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.035, 7);
    const stepMat = toon(0xa9a49a, 1);
    stepMat.userData = NO_OUTLINE;
    const steps = new THREE.InstancedMesh(stepGeo, stepMat, 6);
    [[gx + 0.05, g2z - 0.2], [gx + 0.2, g2z + 0.15], [(gx + hx) / 2 + 0.05, (g1z + g2z) / 2 + 0.05], [hx - 0.22, g1z - 0.2], [hx - 0.08, g1z + 0.12], [hx - 0.2, g1z + 0.38]].forEach(([x, z], i) => {
      dummy.position.set(x, TILE_TOP + 0.012, z);
      dummy.rotation.set(0, i * 0.9, 0);
      dummy.scale.set(1 + (i % 2) * 0.25, 1, 0.85);
      dummy.updateMatrix();
      steps.setMatrixAt(i, dummy.matrix);
    });
    slice.add(steps);
    // 일꾼 둘: 오두막 앞 코뿔소(반장 = 희귀 카드 외형 _s3), 밭의 미어캣(일손)
    const worker = (url: string, x: number, z: number, yaw: number, height: number) => {
      loadGltf(url).then((gltf) => {
        const model = cloneSkeleton(gltf.scene) as THREE.Object3D;
        const box = new THREE.Box3().setFromObject(model);
        const s = height / (box.max.y - box.min.y);
        model.scale.setScalar(s);
        model.position.set(x, TILE_TOP - box.min.y * s, z);
        model.rotation.y = yaw;
        model.traverse((o: any) => { if (o.isMesh) o.material.userData = { outlineParameters: { thickness: 0.0016 } }; });
        slice.add(model);
        const mixer = new THREE.AnimationMixer(model);
        mixers.push(mixer);
        const clip = gltf.animations.find((c: any) => c.name === 'Idle');
        if (clip) mixer.clipAction(clip).play();
      }).catch(() => { /* 일꾼 모델이 없으면 빈다 */ });
    };
    // 일꾼은 입주 주민과 같은 키(0.56)로 — 「먼저 캐릭터 키」. 코뿔소는 문 바로 앞에 세워 문 높이를 그림으로 증명한다
    worker('./packs/legend/rhino_s3_w.glb', hx + 0.15, g2z + 0.5, 0, 0.56);
    worker('./packs/legend/meerkat_w.glb', gx + 0.18, g1z + 0.05, Math.PI / 3, 0.56);
  }

  (window as any).wildcrownIsland = {
    renderCalls: () => renderer.info.render.calls,
    triangles: () => renderer.info.render.triangles,
    /** How many building models are still loading; the gate waits for zero. */
    pending: () => pendingModels,
    /** Read-only, for debugging in the browser console. */
    debugScene: () => scene,
    debugRenderer: () => renderer,
    debugCamera: () => camera,
    /** 점수표 캡처(SCORE_ISLAND_FOCUS)용: 한 칸으로 다가간다 — 장면 손잡이의 focus 와 같은 계산. */
    /** 짓기 연출 확인용: 섬의 건물을 모두 「방금 놓인」 것으로 다시 그린다. */
    debugReplayBuilds: () => {
      if (!lastDrawn) return false;
      seenBuilt = new Set();
      draw(lastDrawn);
      return true;
    },
    /** 짓기 진행을 p(0~1)에 멈춘다. null 이면 시계대로(끝나면 평소 모델). */
    debugBuild: (p: number | null) => { buildOverride = p; return builds.length; },
    /** 방 확인용: 열린 방 · 걷히는 중인가 · 방 안 모델 수 · 일하는 주민 열쇠. */
    debugHeart: () => heart.visible,
    /** 바깥 에셋 견주기(12-07 Polyfork 시험): 아무 GLB 를 한 칸에 높이(칸 단위)를 맞춰 세운다. 섬을 다시 그리면 사라진다. */
    debugPlaceGlb: (url: string, sq: string, height = 0.5, yaw = 0) => loadGltf(url).then((gltf: any) => {
      const o = gltf.scene.clone(true);
      o.traverse((m: any) => { if (m.isMesh && /icosphere/i.test(m.name)) m.visible = false; });
      const box = new THREE.Box3().setFromObject(o);
      const s = height / Math.max(1e-6, box.max.y - box.min.y);
      o.scale.setScalar(s);
      const [x, z] = squareXZ(sq);
      o.position.set(x - ((box.min.x + box.max.x) / 2) * s, TILE_TOP - box.min.y * s, z - ((box.min.z + box.max.z) / 2) * s);
      o.rotation.y = yaw;
      o.name = `trial:${url}`;
      marks.add(o);
      return true;
    }),
    /** 명소 확인용: 이 장면이 기억한 단계 · 지금 오르는 연출 수(12-07 4단계). */
    debugLandmark: () => ({ seen: landmarkSeen, grows: landmarkGrows.length }),
    /** 밤 확인용: 장면만 밤으로(저장 · 발전소 조건은 그대로) — 화면의 setNight 와 같은 일. */
    debugNight: (on: boolean) => { const changed = night !== on; night = on; applyPalette(on ? 'night' : 'day'); if (changed && roomId != null && lastDrawn) draw(lastDrawn); return night; },
    debugCrew: () => [...crew.entries()].map(([k, j]) => { const a = actors.find((x) => x.key === k); return { key: k, at: a?.building === 'at', hammer: Boolean(a?.hammer), d: a ? +Math.hypot(j.x - a.root.position.x, j.z - a.root.position.z).toFixed(3) : null, path: a?.path.length ?? null, wait: a ? +a.wait.toFixed(2) : null, loaded: Boolean(a) }; }),
    debugRoom: () => { const r = marks.children.find((o) => o.name === 'room'); return { id: roomId, lifting: Boolean(roomLift), parts: r ? r.children.length : 0, worker: roomWorker?.key ?? null }; },
    /** 마당 소품 확인용: 저장을 건드리지 않고 이 마을로 다시 그린다(입주자를 바꿔 보기) · 주민을 숨긴다(직업 맞히기 대리 시험). */
    debugDraw: (v: any) => { draw(v); syncActors(v); return true; },
    debugHideActors: (hide: boolean) => { actorRoots.visible = !hide; return actorRoots.visible; },
    /** 마당 소품 확인용: 지금 그린 소품 수 · 문간 보기 중인가. */
    debugYard: () => ({ props: yardCount, door: Boolean(doorBefore), azimuth: +azimuth.toFixed(3), zoom: +zoom.toFixed(3) }),
    /** 배달 길 확인용: 길 칸 · 배달부 열쇠 · 배달부 위치 · 걷고 있나 · 자루. */
    debugRoute: () => {
      const a = actors.find((x) => x.key === courierKey);
      return { squares: courierLoop, courier: courierKey, at: a?.at ?? null, walking: Boolean(a?.path.length), sack: Boolean(a?.sack), pos: a ? [+a.root.position.x.toFixed(2), +a.root.position.z.toFixed(2)] : null };
    },
    /** 놓을 칸 표시 확인용: 지금 칠한 칸 수(12-04 D1). */
    debugOverlay: () => overlay.count,
    /** 흙먼지 확인용: 지금 그리는 먼지 수와 첫 먼지의 섬 좌표. */
    debugDust: () => { const m = new THREE.Matrix4(); if (dustMesh.count) dustMesh.getMatrixAt(0, m); const e = m.elements; return { records: dusts.length, count: dustMesh.count, visible: dustMesh.visible, first: dustMesh.count ? [e[12], e[13], e[14], e[0]].map((x) => +x.toFixed(3)) : null }; },
    debugFocus: (sq: string, z = 0.5) => {
      const [x, zz] = squareXZ(sq);
      closeInAt = 0;
      zoomGoal = Math.max(ZOOM_MIN, Math.min(zoomGoal, z));
      panGoal.set(x, zz);
      clampPan(panGoal, zoomGoal);
      return true;
    }
  };

  const clock = new THREE.Clock();
  let raf = 0;
  let frame = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    renderer.info.reset();
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    undersea.tick(t);
    grassWind.value = t;
    if (closeInAt && t >= closeInAt) {
      closeInAt = 0;
      zoomGoal = villageZoom();
      ease = 3.2;
    }
    if (Math.abs(azimuthGoal - azimuth) > 0.001 || Math.abs(zoomGoal - zoom) > 0.0005 || Math.abs(pitchFor(zoom) - pitch) > 0.0005 || lift > 0.001 || pan.distanceToSquared(panGoal) > 1e-6) {
      const k = Math.min(1, dt * 6);
      azimuth += (azimuthGoal - azimuth) * k;
      zoom += (zoomGoal - zoom) * Math.min(1, dt * ease);
      pitch += (pitchFor(zoom) - pitch) * Math.min(1, dt * ease);
      lift -= lift * Math.min(1, dt * ease);
      pan.lerp(panGoal, Math.min(1, dt * 10));
      if (Math.abs(zoomGoal - zoom) < 0.001 && Math.abs(pitchFor(zoom) - pitch) < 0.001 && lift < 0.001) {
        ease = 10;
        lift = 0;
      }
      placeCamera();
    }
    undersea.setCloseness((0.95 - zoom) / (0.95 - villageZoom()));
    stepBuilds(t);
    mixers.forEach((m) => m.update(dt));
    for (const a of actors) stepActor(a, dt, t);
    stepRoomLift(t);
    if (heartStart >= 0) {
      const k = (t - heartStart) / 1.4;
      heart.visible = k < 1;
      if (k >= 1) heartStart = -1;
      else { heart.scale.setScalar(0.6 + 0.6 * Math.sin(Math.min(1, k * 3) * Math.PI / 2)); heart.position.y += dt * 0.25; heart.quaternion.copy(camera.quaternion); }   // 늘 화면을 본다
    }
    for (const s of spinners) s.rotation.z -= dt * 0.8;
    for (const s of twirlers) s.rotation.y += dt * 1.4;
    if (confetti.visible) {
      for (let i = 0; i < confettiCount; i++) {
        const j = i * 3;
        confPos[j] = confSeed[j] + Math.sin(t * 2 + i) * 0.1;
        confPos[j + 1] = 2.4 - ((t * 0.5 + confSeed[j + 1]) % 2.4);
        confPos[j + 2] = confSeed[j + 2] + Math.cos(t * 1.6 + i) * 0.1;
      }
      confGeo.attributes.position.needsUpdate = true;
    }
    for (const p of puffs) {
      const k = (t * 0.28 + p.phase) % 1;
      p.m.position.set(p.base.x + Math.sin(k * 5 + p.phase * 6) * 0.05, p.base.y + k * p.rise, p.base.z);
      p.m.scale.setScalar(0.6 + k * 1.6);
      (p.m.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.55;
    }
    if (flies.visible) {
      for (let i = 0; i < flyCount; i++) {
        const j = i * 4;
        flyPos[i * 3] = flySeed[j] + Math.sin(t * 0.5 + flySeed[j + 3]) * 0.3;
        flyPos[i * 3 + 1] = flySeed[j + 1] + Math.sin(t * 0.9 + flySeed[j + 3]) * 0.12;
        flyPos[i * 3 + 2] = flySeed[j + 2] + Math.cos(t * 0.4 + flySeed[j + 3]) * 0.3;
      }
      flyGeo.attributes.position.needsUpdate = true;
    }
    for (const c of easels) c.rotation.y = azimuth;
    overlayMat.opacity = (picking ? 0.6 : 0.34) + Math.sin(t * 3.2) * 0.1;   // 칸 고르기는 더 진하게(12-04 자리 읽기 — 밝은 잔디 위)
    if (dewDrops.visible) dewMat.opacity = 0.55 + Math.sin(t * 2.4) * 0.35;
    frame += 1;
    stepBurst(t);
    layContactSpots();
    outline.render(scene, camera);
  };
  loop();

  const onResize = () => {
    // Turning a phone sideways: the usual view follows the new shape unless the player had zoomed themself.
    camera.aspect = host.clientWidth / host.clientHeight;
    if (Math.abs(zoomGoal - usualZoom) < 1e-3) zoomGoal = villageZoom();
    badgeMat.uniforms.uSize.value = badgeSize();
    usualZoom = villageZoom();
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
    placeCamera();
  };
  window.addEventListener('resize', onResize);

  // Rival flags (desire plan D4): one tall flag per rival beaten at least once, on the island's corners, its cloth
  // showing the wins. A gold ball tops the pole once every trinket of that rival is won.
  const rivalFlags = new THREE.Group();
  island.add(rivalFlags);
  const CORNERS: [number, number][] = [[-3.82, 3.82], [3.82, 3.82], [-3.82, -3.82], [3.82, -3.82]];
  function drawRivalFlags(rivals: { id: string; wins: number; complete: boolean; flag?: string }[]) {
    rivalFlags.traverse((o: any) => {
      o.geometry?.dispose?.();
      o.material?.map?.dispose?.();
      o.material?.dispose?.();
    });
    rivalFlags.clear();
    rivals.forEach((r, i) => {
      if (!r.wins || i >= CORNERS.length) return;
      const g = new THREE.Group();
      g.name = `rival-flag-${r.id}`;
      g.add(mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.95, 8), 0x8a5a33, 0, 0.475, 0));
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 80;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = r.flag || '#f0606a';
        ctx.fillRect(0, 0, 128, 80);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 54px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(r.wins), 64, 44);
      }
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const clothMat = new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide });
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), clothMat);
      cloth.position.set(0.21, 0.8, 0);
      cloth.castShadow = true;
      g.add(cloth);
      if (r.complete) g.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), 0xffc23d, 0, 0.97, 0));
      const [x, z] = CORNERS[i];
      g.position.set(x, TILE_TOP, z);
      g.rotation.y = x < 0 ? 0 : Math.PI;
      g.scale.setScalar(1.8);   // taller than the mate flags, so it reads from the opening camera
      rivalFlags.add(g);
    });
  }

  return {
    draw(v: any) {
      draw(v);
      syncActors(v);
    },
    /** 확인용: 공방이 그려졌는가, 화면 어디인가(누르기 시험에 쓴다). */
    debugWorkshop() {
      const w = marks.getObjectByName('workshop');
      if (!w) return { shown: false };
      const p = new THREE.Vector3();
      w.getWorldPosition(p);
      p.y += 0.35;
      p.project(camera);
      const r = renderer.domElement.getBoundingClientRect();
      return { shown: true, x: Math.round(r.left + ((p.x + 1) / 2) * r.width), y: Math.round(r.top + ((1 - p.y) / 2) * r.height), children: w.children.length };
    },
    drawShelf,
    drawRivalFlags,
    /** Dew drops over these field squares; an empty list clears them. */
    setDew,
    setGifts,
    /** Tints squares: `cover` for reach, `strong` for reach that lands on a building, `origin` for the source. */
    // pick: 놓을 칸 고르기(12-04 자리 읽기) — 잔디가 초록이라(12-03) 민트 「좋은 칸」이 묻혔다. 빈 칸은 옅은 크림, 좋은 칸은 진한 금색
    setOverlay(cover: string[], strong: string[] = [], origin: string | null = null, pick = false) {
      overlay.count = 0;
      const put = (sq: string, color: number) => {
        const i = overlay.count;
        if (i >= 64) return;
        const [x, z] = squareXZ(sq);
        dummy.position.set(x, 0, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        overlay.setMatrixAt(i, dummy.matrix);
        overlay.setColorAt(i, tint.setHex(color));
        overlay.count = i + 1;
      };
      for (const sq of cover) if (!strong.includes(sq)) put(sq, pick ? 0xfff4dc : 0xffe27a);
      for (const sq of strong) put(sq, pick ? 0xffa21f : 0x7dffb0);
      if (origin) put(origin, 0xffffff);
      overlay.instanceMatrix.needsUpdate = true;
      if (overlay.instanceColor) overlay.instanceColor.needsUpdate = true;
    },
    setPicking(on: boolean) {
      picking = on;
    },
    rotate(dir: number) {
      azimuthGoal += (dir * Math.PI) / 2;
    },
    /** Arrive low, looking up at the board's underside above the dome, and tip down onto the island over about a second. */
    enter() {
      pitch = 0.32;
      zoom = 1.15;
      zoomGoal = 1;
      lift = 9;
      ease = 2.6;
      closeInAt = clock.elapsedTime + 1.15;
      placeCamera();
    },
    /** How far down the panels over the scene reach, in pixels; the scene keeps its middle below them on a tall screen. */
    setTopInset(px: number) {
      topInset = Math.max(0, px);
      placeCamera();
    },
    /** 기념물(11-30): 한 칸으로 다가가 가운데에 둔다 — 방금 선 기념물이 섬 가장자리에 있어도 보이게. 도착 연출 뒤에 부른다. */
    focus(sq: string, z = 0.5) {
      const [x, zz] = squareXZ(sq);
      closeInAt = 0;
      zoomGoal = Math.max(ZOOM_MIN, Math.min(zoomGoal, z));
      panGoal.set(x, zz);
      clampPan(panGoal, zoomGoal);
    },
    /**
     * 문간 보기(재해석 3단계): 그 건물의 문 앞으로 다가가 문이 정면에 오게 돈다. null 이면 들어오기 전 구도로 돌아간다.
     * 들어올 때의 줌 · 시선 · 방위를 한 번만 적어 두므로, 문간에서 다른 건물로 바로 옮겨도 돌아오는 곳은 처음 구도다.
     */
    doorView(sq: string | null) {
      closeInAt = 0;
      if (!sq) {
        if (!doorBefore) return false;
        zoomGoal = doorBefore.zoom;
        panGoal.copy(doorBefore.pan);
        azimuthGoal = doorBefore.azimuth;
        doorBefore = null;
        return true;
      }
      if (!doorBefore) doorBefore = { zoom: zoomGoal, pan: panGoal.clone(), azimuth: azimuthGoal };
      const [x, z] = squareXZ(sq);
      zoomGoal = ZOOM_MIN;
      azimuthGoal = doorViewAzimuth(azimuthGoal);
      panGoal.set(x, z + DOOR_LOOK_AHEAD);
      clampPan(panGoal, zoomGoal);
      return true;
    },
    /** 건물 안 꾸미기: 고른 건물(방이 있는 종류면 확대로 열린다). 패널이 닫히면 null. */
    setRoomCandidate(id: number | null) {
      const b = lastDrawn?.built.find((x: any) => x.id === id);
      roomCandidate = b && b.ready && (ROOMS as any)[b.kind] ? id : null;
      return roomCandidate != null;
    },
    /** 방 칸 표시: free = 놓을 수 있는 칸(크림), strong = 고른 가구가 덮는 칸(금색). 빈 목록이면 끈다. */
    setRoomCells(free: number[][], strong: number[][] = []) {
      let n = 0;
      if (roomCellsAt) {
        const put = ([cx, cz]: number[], hex: number) => {
          const [x, z] = cellXZ(cx, cz);
          dummy.position.set(roomCellsAt!.x + x, TILE_TOP + ROOM_FLOOR + 0.006, roomCellsAt!.z + z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          roomCells.setMatrixAt(n, dummy.matrix);
          roomCells.setColorAt(n, tint.setHex(hex));
          n += 1;
        };
        const gold = new Set(strong.map(([a, b]) => `${a},${b}`));
        for (const c of free) if (!gold.has(`${c[0]},${c[1]}`) && n < ROOM_N * ROOM_N) put(c, 0xfff4dc);
        for (const c of strong) if (n < ROOM_N * ROOM_N) put(c, 0xffa21f);
      }
      roomCells.count = n;
      roomCells.instanceMatrix.needsUpdate = true;
      if (roomCells.instanceColor) roomCells.instanceColor.needsUpdate = true;
      return n;
    },
    /** 방을 연다(건물 id) · 닫는다(null). 열 때 문이 왼쪽 앞에 오는 비스듬한 구도(뒤 · 왼쪽 벽이 보인다)로 다가간다. */
    room(id: number | null) {
      openRoom(id);
      return roomId;
    },
    /** ➕ / ➖ buttons: the same steps as a few wheel notches, centred on the middle of the screen. */
    zoomStep(dir: number) {
      closeInAt = 0;
      zoomTo(zoomGoal * (dir > 0 ? 0.8 : 1.25));
    },
    setNight(on: boolean) {
      const changed = night !== on;
      night = on;
      if (changed && roomId != null && lastDrawn) draw(lastDrawn);   // 방 주민: 밤이면 쉼 가구로
      applyPalette(on ? 'night' : 'day');
    },
    /** A small picture of the island for the album. */
    photo(w = 480) {
      // Always the whole island, however far the player has zoomed in.
      const [z, px, pz] = [zoom, pan.x, pan.y];
      zoom = 1;
      pan.set(0, 0);
      placeCamera();
      undersea.setCloseness(0);
      outline.render(scene, camera);
      zoom = z;
      pan.set(px, pz);
      placeCamera();
      undersea.setCloseness((0.95 - zoom) / (0.95 - villageZoom()));
      const small = document.createElement('canvas');
      small.width = w;
      small.height = Math.round((w * host.clientHeight) / host.clientWidth);
      small.getContext('2d')!.drawImage(renderer.domElement, 0, 0, small.width, small.height);
      return small.toDataURL('image/jpeg', 0.72);
    },
    dispose() {
      cancelAnimationFrame(raf);
      delete (window as any).wildcrownIsland;
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('click', onClick);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onUp);
      scene.traverse((o: any) => {
        o.geometry?.dispose?.();
        for (const m of [o.material].flat()) m?.dispose?.();
      });
      renderer.dispose();
      host.innerHTML = '';
    }
  };
}
