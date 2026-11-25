import * as THREE_NS from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getCurrentLang, getTranslations, subscribeLanguage } from './i18n';
import { fetchPackManifest, resolveClipName, toAttackProfile, normalizePromotion, modelNameFor, REQUIRED_CLIP_ROLES, OPTIONAL_CLIP_ROLES, ITEM_SLOTS, stageIds, stageModelFor, slotsFor, sanitizeCosmetics, capStage, sanitizeRivalProgress, nextRivalReward, trophyRole, rivalShowcase, rivalWearer } from './packs/packManifest.js';
import { Referee, TYPE_FROM_LETTER, squareRC } from './rules/referee.js';
import { chooseMove, positionKey } from './rules/ai.js';
import { DAILY_KEY, addDailyResult, dailyDone, dailyMoveSeed, dailyRecord, dailySet, dailyShareText, dayKey, sanitizeDailyStore } from './rules/dailyContract.js';
import { RESUME_KEY, replayResume, resumeRecord, sanitizeResume, takebackEntry } from './rules/resume.js';
import { sfx } from './audio/sfx.js';
import { createImpactFx, shakeAllowed } from './fx/impactFx.js';
import { SIGNATURE_WORD, createSignatureFx } from './fx/signatureFx.js';
import { FIRST_GAMES, canWager, contractById, contractProgress, contractStage, isJackpot, openGoals, pickContract, respinLayout, respinPick, respinPool, wagerNeed } from './rules/contractSets.js';
import { CONTRACT_PLY_LIMIT, CONTRACT_STORE_KEY, HILL_HOLD, HILL_OVERTIME, RUNG_FULL, RUNG_NAMES, addContractResult, contractAiState, contractCoins, contractVerdict, sanitizeContractStore } from './rules/contractGame.js';
import { dangerSquares, finishersAt, oopsCheck } from './rules/contractGuard.js';
import { captureStreak, contractMoveCue, plainLadder, summonLadder } from './fx/fxLadder.js';
import { SUMMON_KEY, SUMMON_NEED, pickArmy, SUMMON_ARMIES, sanitizeSummonStore, spinSummonReel, summonAiContract, summonDrops, summonFinished, summonLeverReady, summonSetup, summonStarted, summonVerdict } from './rules/summonGame.js';
import { TRIO_HILL_AT, TRIO_KEY, TRIO_NEED, dealTrio, sanitizeTrioStore, trioAiContract, trioFinished, trioStarted, trioVerdict } from './rules/trioGame.js';
import { buildSeaBiome, daylightEnvironment } from './fx/seaBiome.js';
import { ISLAND_LOOKS, ISLAND_SKY, PALETTES, coastProfile, islandHeightmap } from './village/islandNoise.js';
import { createHorizonIsland } from './fx/horizonIsland.js';
import { createContactShadows } from './fx/contactShadows.js';
import { createLayeredRender, createGpuTimer } from './fx/layeredRender.js';
import { createPostFx } from './fx/postFx.js';
import { approach, dayLook, dayPhase, tideLevel } from './fx/dayCycle.js';
import { fxSettings } from './fx/settings.js';
import { kindAllows, lockKind } from './cards/teamPlay.js';
import { LANDING_SQUASH, moveStyle } from './fx/moveStyle.js';
import { attackStyle } from './fx/attackStyle.js';
import { ROAR_REACH, ROAR_SEC, countPawnTrades, isMirror, mirrorPose, momentumSteps, pawnComboPitch, roarSway } from './fx/captureSpecial.js';
import { REACTION_TOTAL, REACT_SEC, reactionPose } from './fx/captureReaction.js';
import { CAMERA_LEAN, EVENT_FX, GLOW_COLOR, IMPACT_TIERS, SLOW_FACTOR, UPSET_WORD, impactTier, isUpset, screenFlash } from './fx/impactTier.js';

/** @type {any} */
const THREE = THREE_NS;
const SkeletonUtils = { clone: cloneSkeleton };

export function initWizardChess() {
    // =========================================================================
    // Constants & Board Coordinates
    // =========================================================================
    const PIECE_TYPES = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
    const PIECE_VALUES = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000 };
    const BOARD_SQ_SIZE = 0.34;
    const BOARD_SURFACE_Y = 0.775;

    function boardToWorld(r, c) {
      return new THREE.Vector3(
        (c - 3.5) * BOARD_SQ_SIZE,
        BOARD_SURFACE_Y,
        (r - 3.5) * BOARD_SQ_SIZE
      );
    }

    function easeInOutCubic(x) {
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }

    function easeOutCubic(x) {
      return 1 - Math.pow(1 - x, 3);
    }

    // =========================================================================
    // Scene, Camera, Renderer, and Cathedral Lighting
    // =========================================================================
    const container = document.getElementById('canvas-container') || document.getElementById('viewport-container');
    if (container) container.innerHTML = '';
    const isAutomatedTest = Boolean(
      navigator.webdriver || new URLSearchParams(window.location.search).get('autotest') === '1'
    );
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: isAutomatedTest
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a12);
    scene.fog = new THREE.FogExp2(0x080b14, 0.015);

    // Self-contained Cathedral PMREM Environment (inspired by three-gpu-pathtracer & realism-effects)
    function createCathedralPMREMEnvironment(glRenderer) {
      const pmremGen = new THREE.PMREMGenerator(glRenderer);
      pmremGen.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x161412);
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const addPanel = (colorHex, intensity, pos, scl) => {
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(colorHex).multiplyScalar(intensity)
        });
        const m = new THREE.Mesh(boxGeo, mat);
        m.position.fromArray(pos);
        m.scale.fromArray(scl);
        envScene.add(m);
      };
      // Upper Gothic clerestory & Rose Window light panels
      addPanel(0xdce6f7, 2.4, [0, 9.5, -12.0], [10.0, 2.0, 1.5]);
      addPanel(0xffe0b5, 2.2, [0, 9.5, 12.0], [10.0, 2.0, 1.5]);
      addPanel(0xd4deee, 1.8, [-9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
      addPanel(0xd4deee, 1.8, [9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
      // Warm twin fire cauldron & limestone floor bounce panels
      addPanel(0xff9438, 3.2, [-4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
      addPanel(0xff9438, 3.2, [4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
      addPanel(0x6e5c49, 0.9, [0, -4.0, 0.0], [16.0, 1.0, 24.0]);
      const envTex = pmremGen.fromScene(envScene, 0.04).texture;
      boxGeo.dispose();
      pmremGen.dispose();
      return envTex;
    }

    scene.environment = createCathedralPMREMEnvironment(renderer);
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = 0.24;
    }

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.22, 65);
    camera.position.set(0, 3.0, 3.1);

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.16;
    orbitControls.maxPolarAngle = Math.PI * 0.88;
    orbitControls.minPolarAngle = 0.05;
    orbitControls.minDistance = 0.95;
    orbitControls.maxDistance = 36.0;
    orbitControls.target.set(0, 0.85, -0.15);
    orbitControls.update();

    // 계층 렌더 실험(①)과 GPU 시간 탐침 — src/fx/layeredRender.js. 기본은 꺼짐, `?layers=1&hz=12` 또는 wizardChess.setLayered 로 켠다.
    const layered = createLayeredRender(renderer, scene, camera, { staticRoots: () => [biomeGroup, boardGroup, scene.getObjectByName('cathedral')] });
    const gpuTimer = createGpuTimer(renderer);
    // 화면 보정 한 장(WG-P1, 11-19) — src/fx/postFx.js. 설정 「화면 보정」(기본 켬). 시험: ?post=0|1 · ?postaa=4(FXAA 대신 MSAA 4배).
    // 계단 지우기는 FXAA 가 기본이다: 내장 그래픽(Intel UHD)에서 MSAA 렌더 타깃은 데스크 GPU 21.7 → 38.0ms, FXAA 는 20.3ms(docs/qa/2026-11-19-post-fx).
    const postFx = createPostFx(renderer, scene, camera, { msaa: 0 });
    {
      const q = new URLSearchParams(window.location.search);
      if (q.get('layers') === '1') layered.setEnabled(true, Number(q.get('hz') ?? 12));
      postFx.setEnabled(q.get('post') === '0' ? false : q.get('post') === '1' ? true : fxSettings().post !== false);
      if (q.get('postaa')) postFx.setSamples(Number(q.get('postaa')));
    }
    /** 한 프레임을 화면에 그린다. 계층 렌더 실험이 켜져 있으면 그쪽(보정 없음), 아니면 화면 보정을 거친다. */
    function drawFrame(time = clock.elapsedTime) {
      if (layered.isEnabled()) layered.render();
      else postFx.render(time);
    }

    // =========================================================================
    // Feature 5: Hold Shift + Mouse Drag (Left=Rotate, Right=Pan) Axis Lock (X or Y)
    // =========================================================================
    let isShiftKeyDown = false;
    const shiftDragState = {
      active: false,
      startX: 0,
      startY: 0,
      lockedAxis: null // 'x' | 'y' | null
    };

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') isShiftKeyDown = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') {
        isShiftKeyDown = false;
        shiftDragState.lockedAxis = null;
      }
    });

    // Capture pointerdown BEFORE OrbitControls so Shift+LeftClick stays ROTATE (instead of OrbitControls' default Shift->PAN swap)
    renderer.domElement.addEventListener(
      'pointerdown',
      (e) => {
        shiftDragState.active = true;
        shiftDragState.startX = e.clientX;
        shiftDragState.startY = e.clientY;
        shiftDragState.lockedAxis = null;
        if (e.shiftKey) {
          isShiftKeyDown = true;
          if (e.button === 0) {
            try {
              Object.defineProperty(e, 'shiftKey', {
                get: () => false,
                configurable: true
              });
            } catch (err) {}
          }
        }
      },
      { capture: true }
    );

    window.addEventListener('pointerup', () => {
      shiftDragState.active = false;
      shiftDragState.lockedAxis = null;
    });

    const origHandleMouseMoveRotate = orbitControls._handleMouseMoveRotate.bind(orbitControls);
    orbitControls._handleMouseMoveRotate = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMoveRotate({
            clientX: event.clientX,
            clientY: this._rotateStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMoveRotate({
            clientX: this._rotateStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMoveRotate(event);
    };

    const origHandleMouseMovePan = orbitControls._handleMouseMovePan.bind(orbitControls);
    orbitControls._handleMouseMovePan = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMovePan({
            clientX: event.clientX,
            clientY: this._panStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMovePan({
            clientX: this._panStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMovePan(event);
    };

    // Dramatic Chiaroscuro Cathedral & Board Lighting (restoring original-example 3D stone relief & warm firelight contrast)
    const hemiLight = new THREE.HemisphereLight(0xd8ccb8, 0x261d14, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.55);
    keyLight.position.set(3.8, 8.5, 4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 22.0;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    // Subtle directional rim/fill (kept low so opposing directional lights never cancel normal-map mortar shadows)
    const rimLight = new THREE.DirectionalLight(0xd8cbb8, 0.72);
    rimLight.position.set(-4.5, 6.0, -6.5);
    scene.add(rimLight);

    const southFillLight = new THREE.DirectionalLight(0xffe4c0, 0.52);
    southFillLight.position.set(4.2, 5.8, 7.5);
    scene.add(southFillLight);

    // Twin Flickering Brazier Point Lights (centered at x = +/-3.65, z = 0.00; flanking column bounce is evaluated in shader)
    const brazierCoords = [
      { pos: [-3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 },
      { pos: [3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 }
    ];
    const brazierLights = [];
    for (const cfg of brazierCoords) {
      const pLight = new THREE.PointLight(0xff8e32, cfg.baseIntensity, cfg.dist, 1.40);
      pLight.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      pLight.userData.baseIntensity = cfg.baseIntensity;
      scene.add(pLight);
      brazierLights.push(pLight);
    }

    // Realistic Gaseous GLSL Brazier Flames & Soft Warm Firelight Glow (zero bouncing shapes)
    const brazierFireUniforms = [];
    const brazierGlowSprites = [];

    function createSoftGlowTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
      grad.addColorStop(0.0, 'rgba(255, 226, 155, 0.88)');
      grad.addColorStop(0.18, 'rgba(255, 154, 52, 0.50)');
      grad.addColorStop(0.45, 'rgba(255, 92, 16, 0.18)');
      grad.addColorStop(0.75, 'rgba(210, 48, 4, 0.04)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Strip the 14 tiny static icosphere spark balls baked above Opt8_Brazier_Flame_Mid (y > 1.26, height < 0.10)
    // while preserving 100% of the sculpted flame tongues (which start at y = 0.59..0.61)
    function stripIcosphereSparksFromFlameGeometry(geometry) {
      if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
      const pos = geometry.attributes.position;
      if (geometry.index) {
        const idx = geometry.index.array;
        for (let i = 0; i < idx.length; i += 3) {
          const i0 = idx[i];
          const i1 = idx[i + 1];
          const i2 = idx[i + 2];
          const y0 = pos.getY(i0);
          const y1 = pos.getY(i1);
          const y2 = pos.getY(i2);
          const minY = Math.min(y0, y1, y2);
          if (minY > 1.25) {
            idx[i] = 0;
            idx[i + 1] = 0;
            idx[i + 2] = 0;
          }
        }
        geometry.index.needsUpdate = true;
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          const y0 = pos.getY(i);
          const y1 = pos.getY(i + 1);
          const y2 = pos.getY(i + 2);
          if (Math.min(y0, y1, y2) > 1.25) {
            pos.setXYZ(i, 0, 0, 0);
            pos.setXYZ(i + 1, 0, 0, 0);
            pos.setXYZ(i + 2, 0, 0, 0);
          }
        }
        pos.needsUpdate = true;
      }
    }

    // =========================================================================
    // Cathedral Room Boundary Clamping (Floor, Ceiling, Side & End Walls)
    // & Solid Cylindrical Column Collision / Circumferential Sliding Solver
    // =========================================================================
    const CATHEDRAL_BOUNDS = {
      minX: -6.65,
      maxX: 6.65,
      minY: 0.34,
      maxY: 8.85,
      minZ: -18.10,
      maxZ: 18.10
    };

    // 12 freestanding columns spread wider across the nave; the 4 columns closest to the chessboard (z = +/-2.20)
    // have been removed to create a grand 13.70m open Atrium around the altar and centered fire braziers
    const CATHEDRAL_COLUMN_ROWS = [
      { z: -16.65, xAbs: 4.25 },
      { z: -11.85, xAbs: 4.25 },
      { z: -6.85,  xAbs: 4.65 },
      { z: 6.85,   xAbs: 4.65 },
      { z: 11.85,  xAbs: 4.25 },
      { z: 16.65,  xAbs: 4.25 }
    ];
    const CATHEDRAL_SOLID_PILLARS = [
      ...CATHEDRAL_COLUMN_ROWS.flatMap(({ z, xAbs }) => [
        { x: -xAbs, z, r: 0.86, maxY: 9.65, isColumn: true },
        { x: xAbs,  z, r: 0.86, maxY: 9.65, isColumn: true }
      ]),
      { x: -3.65, z: 0.00, r: 0.68, maxY: 1.95, isColumn: false },
      { x: 3.65,  z: 0.00, r: 0.68, maxY: 1.95, isColumn: false }
    ];

    function clampPointToCathedralRoom(pt, isTarget = false) {
      const margin = isTarget ? 0.15 : 0.0;
      pt.x = Math.max(CATHEDRAL_BOUNDS.minX - margin, Math.min(CATHEDRAL_BOUNDS.maxX + margin, pt.x));
      pt.z = Math.max(CATHEDRAL_BOUNDS.minZ - margin, Math.min(CATHEDRAL_BOUNDS.maxZ + margin, pt.z));
      // Account for the sloped side-aisle ceiling vault outside x = +/-4.15
      const aisleDrop = Math.max(0, Math.abs(pt.x) - 4.15) * 0.55;
      const localMaxY = Math.min(CATHEDRAL_BOUNDS.maxY, 9.05 - aisleDrop);
      const localMinY = isTarget ? 0.20 : CATHEDRAL_BOUNDS.minY;
      pt.y = Math.max(localMinY, Math.min(localMaxY, pt.y));
    }

    function enforceCathedralBoundsAndSolidColumns(prevPos, curPos, targetPos) {
      clampPointToCathedralRoom(targetPos, true);
      clampPointToCathedralRoom(curPos, false);

      if (isAnimatingMove) {
        if (Math.abs(curPos.x) < 2.48 && Math.abs(curPos.z) < 2.38) {
          curPos.y = Math.max(curPos.y, BOARD_SURFACE_Y + 0.30);
        }
        return;
      }

      const x0 = prevPos ? prevPos.x : curPos.x;
      const z0 = prevPos ? prevPos.z : curPos.z;
      let x1 = curPos.x;
      let z1 = curPos.z;
      const moveDx = x1 - x0;
      const moveDz = z1 - z0;
      const moveLenSq = moveDx * moveDx + moveDz * moveDz;
      const moveLen = Math.sqrt(moveLenSq);
      const isContinuousStep = Boolean(prevPos) && moveLen > 1e-5 && moveLen < 8.0;

      for (const p of CATHEDRAL_SOLID_PILLARS) {
        if (curPos.y > p.maxY) continue;

        let tClosest = 1.0;
        if (isContinuousStep) {
          tClosest = ((p.x - x0) * moveDx + (p.z - z0) * moveDz) / moveLenSq;
          tClosest = Math.max(0.0, Math.min(1.0, tClosest));
        }
        const cxSeg = x0 + moveDx * tClosest;
        const czSeg = z0 + moveDz * tClosest;
        const dSeg = isContinuousStep ? Math.hypot(cxSeg - p.x, czSeg - p.z) : Infinity;
        const dEnd = Math.hypot(x1 - p.x, z1 - p.z);

        if (dSeg < p.r || dEnd < p.r) {
          if (typeof window.__wizardChessTelemetry === 'object' && window.__wizardChessTelemetry && p.isColumn) {
            window.__wizardChessTelemetry.columnDeflections = (window.__wizardChessTelemetry.columnDeflections || 0) + 1;
          }

          if (isContinuousStep) {
            // Smooth tangential circumferential slide around the column
            const startAng = Math.atan2(z0 - p.z, x0 - p.x);
            const endAng = Math.atan2(z1 - p.z, x1 - p.x);
            let deltaAng = endAng - startAng;
            while (deltaAng > Math.PI) deltaAng -= Math.PI * 2;
            while (deltaAng < -Math.PI) deltaAng += Math.PI * 2;

            // Project step onto unit tangent at startAng; if pushing dead-on into column center, bias toward center aisle
            const tanX = -Math.sin(startAng);
            const tanZ = Math.cos(startAng);
            let tangMove = moveDx * tanX + moveDz * tanZ;
            if (Math.abs(tangMove) < moveLen * 0.18) {
              const aisleSign = (p.x >= 0 ? -1 : 1) * Math.sign(moveDz || 1);
              tangMove = (tangMove >= 0 ? 1 : aisleSign || 1) * moveLen * 0.65;
            }
            const arcStep = Math.sign(deltaAng || tangMove || 1) * Math.max(Math.abs(deltaAng), Math.min(Math.PI * 0.35, Math.abs(tangMove) / p.r));
            const newAng = startAng + arcStep;
            x1 = p.x + Math.cos(newAng) * p.r;
            z1 = p.z + Math.sin(newAng) * p.r;
          } else {
            const radX = x1 - p.x;
            const radZ = z1 - p.z;
            const radLen = Math.hypot(radX, radZ);
            if (radLen > 1e-4) {
              x1 = p.x + (radX / radLen) * p.r;
              z1 = p.z + (radZ / radLen) * p.r;
            } else {
              x1 = p.x + (p.x >= 0 ? -p.r : p.r);
              z1 = p.z;
            }
          }
        }
      }

      // Solid Black Marble Altar (4.40m x 4.20m slab + pedestal) & Chessboard collision
      // Prevents the camera from passing down through either the chessboard OR the surrounding black marble altar rim
      const ALTAR_TOP_Y = 0.722;
      const ALTAR_HALF_X = 2.48; // 2.22m black marble slab half-width + 0.26m camera frustum near-clip margin
      const ALTAR_HALF_Z = 2.38; // 2.12m black marble slab half-depth + 0.26m camera frustum near-clip margin
      const BOARD_HALF_XZ = 1.66;
      if (Math.abs(targetPos.x) < 2.36 && Math.abs(targetPos.z) < 2.26) {
        const minTargetY =
          Math.abs(targetPos.x) < 1.56 && Math.abs(targetPos.z) < 1.56
            ? BOARD_SURFACE_Y + 0.05
            : ALTAR_TOP_Y + 0.05;
        if (targetPos.y < minTargetY) {
          targetPos.y = minTargetY;
        }
      }
      if (Math.abs(x1) < ALTAR_HALF_X && Math.abs(z1) < ALTAR_HALF_Z) {
        const isOverChessboard = Math.abs(x1) < BOARD_HALF_XZ && Math.abs(z1) < BOARD_HALF_XZ;
        const solidAltarTopY = isOverChessboard ? (BOARD_SURFACE_Y + 0.25) : (ALTAR_TOP_Y + 0.28); // 1.035m on board, 1.002m on black marble altar
        if (curPos.y < solidAltarTopY) {
          const wasInsideAltarFootprint =
            Boolean(prevPos) &&
            Math.abs(x0) < ALTAR_HALF_X - 0.005 &&
            Math.abs(z0) < ALTAR_HALF_Z - 0.005;
          const wasAboveAltarSlab =
            wasInsideAltarFootprint ||
            (Boolean(prevPos) && prevPos.y >= ALTAR_TOP_Y - 0.04) ||
            curPos.y >= ALTAR_TOP_Y - 0.10;
          if (wasAboveAltarSlab) {
            curPos.y = Math.max(curPos.y, solidAltarTopY);
          } else {
            const penX = ALTAR_HALF_X - Math.abs(x1);
            const penZ = ALTAR_HALF_Z - Math.abs(z1);
            if (penX < penZ) {
              x1 = (x1 >= 0 ? 1 : -1) * ALTAR_HALF_X;
            } else {
              z1 = (z1 >= 0 ? 1 : -1) * ALTAR_HALF_Z;
            }
          }
        }
      }

      // Solid Marble & Obsidian Chess Pieces collision during manual camera movement
      // (Bypassed when isAnimatingMove is true so automated duel/attack camera choreography never gets pinned between statues)
      if (
        !isAnimatingMove &&
        curPos.y < BOARD_SURFACE_Y + 0.85 &&
        typeof boardState === 'object' &&
        Array.isArray(boardState)
      ) {
        const pieceRad = 0.185;
        for (let r = 0; r < 8; r++) {
          const row = boardState[r];
          if (!row) continue;
          for (let c = 0; c < 8; c++) {
            const pc = row[c];
            if (!pc || !pc.mesh || !pc.mesh.parent) continue;
            const px = pc.mesh.position.x;
            const pz = pc.mesh.position.z;
            const pieceH = (typeof PIECE_HEIGHTS === 'object' && PIECE_HEIGHTS[pc.type]) ? PIECE_HEIGHTS[pc.type] : 0.42;
            const pieceTopY = pc.mesh.position.y + pieceH + 0.10;
            if (curPos.y >= pieceTopY) continue;

            let tPiece = 1.0;
            if (isContinuousStep) {
              tPiece = ((px - x0) * moveDx + (pz - z0) * moveDz) / moveLenSq;
              tPiece = Math.max(0.0, Math.min(1.0, tPiece));
            }
            const cxP = x0 + moveDx * tPiece;
            const czP = z0 + moveDz * tPiece;
            const dSegP = isContinuousStep ? Math.hypot(cxP - px, czP - pz) : Infinity;
            const dEndP = Math.hypot(x1 - px, z1 - pz);

            if (dSegP < pieceRad || dEndP < pieceRad) {
              if (
                prevPos &&
                prevPos.y >= pieceTopY - 0.08 &&
                Math.hypot(x0 - px, z0 - pz) < pieceRad * 0.85
              ) {
                curPos.y = Math.max(curPos.y, pieceTopY);
              } else {
                const radX = x1 - px;
                const radZ = z1 - pz;
                const radLen = Math.hypot(radX, radZ);
                if (radLen > 1e-4) {
                  x1 = px + (radX / radLen) * pieceRad;
                  z1 = pz + (radZ / radLen) * pieceRad;
                } else {
                  x1 = px + pieceRad;
                }
              }
            }
          }
        }
      }

      curPos.x = x1;
      curPos.z = z1;
      clampPointToCathedralRoom(curPos, false);

      // Update minimum column clearance telemetry across all 12 freestanding columns
      if (typeof window.__wizardChessTelemetry === 'object' && window.__wizardChessTelemetry) {
        let minClear = Infinity;
        for (const p of CATHEDRAL_SOLID_PILLARS) {
          if (!p.isColumn) continue;
          const d = Math.hypot(curPos.x - p.x, curPos.z - p.z);
          if (d < minClear) minClear = d;
        }
        window.__wizardChessTelemetry.lastColumnClearance = Number(minClear.toFixed(3));
        if (
          window.__wizardChessTelemetry.minColumnClearance === undefined ||
          minClear < window.__wizardChessTelemetry.minColumnClearance
        ) {
          window.__wizardChessTelemetry.minColumnClearance = Number(minClear.toFixed(3));
        }
      }
    }

    function createSculptedFlameTongueShader(cfg) {
      const uniforms = {
        uTime: { value: 0 },
        uZMin: { value: cfg.zMin },
        uZMax: { value: cfg.zMax },
        uLayerSeed: { value: cfg.layerSeed },
        uStrength: { value: cfg.strength },
        uOpacity: { value: cfg.opacity },
        uBaseColor: { value: new THREE.Color(...cfg.baseColor) },
        uMidColor: { value: new THREE.Color(...cfg.midColor) },
        uTipColor: { value: new THREE.Color(...cfg.tipColor) }
      };
      brazierFireUniforms.push(uniforms);

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          uniform float uTime;
          uniform float uZMin;
          uniform float uZMax;
          uniform float uLayerSeed;
          varying vec3 vLocalPos;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vHeightNorm;

          void main() {
            vec3 pos = position;
            float h = clamp((pos.y - uZMin) / max(0.01, uZMax - uZMin), 0.0, 1.0);
            vHeightNorm = h;

            // Each brazier is centered at X = +/- 3.65, Z = 0.65 in local mesh space (world Z = 0.00)
            vec2 bCenter = vec2(sign(pos.x) * 3.65, 0.65);
            vec2 relXZ = vec2(pos.x, pos.z) - bCenter;

            // Distinct phase per sculpted tongue & fire layer so all 27 tongues dance independently
            float tonguePhase = relXZ.x * 14.0 + relXZ.y * 12.0 + uLayerSeed * 1.9;
            float sway = pow(h, 1.05);

            // Multi-frequency upward-propagating lateral flame wave (pinned at h = 0 in the logs)
            float waveX = sin(pos.y * 4.6 - uTime * 6.4 + tonguePhase) * 0.088
                        + cos(pos.y * 8.2 - uTime * 9.8 + tonguePhase * 1.35) * 0.048;
            float waveZ = cos(pos.y * 4.3 - uTime * 5.9 + tonguePhase * 1.15) * 0.088
                        + sin(pos.y * 7.8 - uTime * 9.1 + tonguePhase * 0.85) * 0.048;

            // Swirling thermal vortex twist + radial breathing around each brazier bowl
            float twistAngle = sin(uTime * 4.2 + pos.y * 4.5 + uLayerSeed) * 0.30 * sway;
            float cA = cos(twistAngle);
            float sA = sin(twistAngle);
            vec2 twistedXZ = vec2(relXZ.x * cA - relXZ.y * sA, relXZ.x * sA + relXZ.y * cA);
            float radialPulse = 1.0 + sin(uTime * 5.2 - h * 4.0 + tonguePhase) * 0.14 * sway;

            pos.x = bCenter.x + twistedXZ.x * radialPulse + waveX * sway;
            pos.z = bCenter.y + twistedXZ.y * radialPulse + waveZ * sway;

            // Active vertical flame-tongue licking (base h = 0 stays strictly anchored at uZMin)
            float lickStretch = 1.0 + (
              sin(uTime * 5.8 + tonguePhase * 1.3) * 0.22 +
              cos(uTime * 9.2 - tonguePhase * 0.9) * 0.12
            ) * smoothstep(0.05, 0.85, h);
            pos.y = uZMin + (pos.y - uZMin) * lickStretch;

            vLocalPos = pos;
            vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
            vWorldPos = worldPosition.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uZMin;
          uniform float uZMax;
          uniform float uLayerSeed;
          uniform float uStrength;
          uniform float uOpacity;
          uniform vec3 uBaseColor;
          uniform vec3 uMidColor;
          uniform vec3 uTipColor;
          varying vec3 vLocalPos;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vHeightNorm;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
                f.y
              ),
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
                f.y
              ),
              f.z
            );
          }

          void main() {
            float h = clamp(vHeightNorm, 0.0, 1.0);
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 N = normalize(vWorldNormal);

            // Real-time port of Cycles LayerWeight.Facing^2.4 gaseous feathering
            float facing = clamp(abs(dot(N, V)), 0.0, 1.0);
            float powFacing = pow(facing, 2.25);

            // Fast upward-convecting 3D flame turbulence that actively carves the flame tips
            float n1 = noise3(vec3(vLocalPos.x * 5.4, vLocalPos.y * 4.8 - uTime * 6.8, vLocalPos.z * 5.4 + uLayerSeed));
            float n2 = noise3(vec3(vLocalPos.x * 10.2 + 1.9, vLocalPos.y * 8.5 - uTime * 10.5, vLocalPos.z * 10.2 - uLayerSeed));
            float shimmer = mix(n1, n2, 0.45);

            // Dynamic tip erosion so flame tongues visibly lick up and recede
            float erodedH = clamp(h + (shimmer - 0.48) * 0.42 * smoothstep(0.08, 0.85, h), 0.0, 1.0);

            // Combine eroded height and (1.0 - facing) so grazing edges shift toward fiery orange-crimson
            float heatCoord = clamp(erodedH + (1.0 - facing) * 0.36 + (shimmer - 0.5) * 0.22, 0.0, 1.0);
            vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.45, heatCoord));
            col = mix(col, uTipColor, smoothstep(0.45, 0.90, heatCoord));

            float zAlpha = mix(0.96, 0.72, smoothstep(0.0, 0.68, erodedH)) * (1.0 - smoothstep(0.64, 0.98, erodedH));
            float baseSoft = smoothstep(0.0, 0.06, h);
            float flickerPulse = 0.76 + 0.48 * shimmer;
            float alpha = clamp(zAlpha * baseSoft * powFacing * uOpacity * flickerPulse, 0.0, 1.0);
            if (alpha < 0.004) discard;

            gl_FragColor = vec4(col * uStrength, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
    }

    function createCharredEmberLogsShader() {
      const uniforms = {
        uTime: { value: 0 }
      };
      brazierFireUniforms.push(uniforms);

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          varying vec3 vLocalPos;
          varying vec3 vWorldNormal;
          void main() {
            vLocalPos = position;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vLocalPos;
          varying vec3 vWorldNormal;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
                f.y
              ),
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
                f.y
              ),
              f.z
            );
          }

          void main() {
            // Dark charred timber bark (#0B0807) fissured with glowing incandescent 2200K orange cracks & glowing coal bed base
            float nCrack = noise3(vLocalPos * 18.0);
            float nFine = noise3(vLocalPos * 38.0 + vec3(0.0, uTime * 0.25, 0.0));
            float pulse = 0.88 + 0.12 * sin(uTime * 2.3 + vLocalPos.x * 4.0 + vLocalPos.z * 4.0);

            // Lower coal cone (y < 0.59) vs upper charred logs (y >= 0.59)
            float isCoalBed = 1.0 - smoothstep(0.56, 0.61, vLocalPos.y);
            float crackMask = smoothstep(0.68, 0.88, nCrack * 0.7 + nFine * 0.3);
            float underGlow = clamp(-vWorldNormal.y * 0.45 + 0.35, 0.0, 1.0) * smoothstep(0.72, 0.56, vLocalPos.y);

            vec3 charBark = vec3(0.035, 0.025, 0.020);
            vec3 emberOrange = vec3(1.0, 0.36, 0.04) * 1.45 * pulse;
            vec3 hotCoal = vec3(1.0, 0.58, 0.12) * 1.65 * pulse;

            float emberWeight = clamp(isCoalBed * (0.45 + 0.55 * nFine) + crackMask * 0.85 + underGlow * 0.45, 0.0, 1.0);
            vec3 col = mix(charBark, emberOrange, emberWeight);
            col = mix(col, hotCoal, smoothstep(0.72, 0.96, emberWeight));

            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    function createBrazierWarmGlowHalos() {
      const glowTex = createSoftGlowTexture();
      const brazierCenters = [
        { x: -3.65, y: 0.56, z: 0.00, seed: 1.3 },
        { x: 3.65, y: 0.56, z: 0.00, seed: 5.8 }
      ];

      for (const b of brazierCenters) {
        // Layer 1: Inner warm hearth core glow halo centered in the flame body
        const coreGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffb866,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const coreSprite = new THREE.Sprite(coreGlowMat);
        coreSprite.position.set(b.x, b.y + 0.28, b.z);
        coreSprite.scale.set(1.15, 1.25, 1.0);
        coreSprite.userData = { baseOpacity: 0.42, seed: b.seed };
        scene.add(coreSprite);
        brazierGlowSprites.push(coreSprite);

        // Layer 2: Wide, soft atmospheric warm glow halo bathing the surrounding air & ironwork
        const haloGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xff8524,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const haloSprite = new THREE.Sprite(haloGlowMat);
        haloSprite.position.set(b.x, b.y + 0.38, b.z);
        haloSprite.scale.set(2.45, 2.30, 1.0);
        haloSprite.userData = { baseOpacity: 0.28, seed: b.seed + 2.1 };
        scene.add(haloSprite);
        brazierGlowSprites.push(haloSprite);
      }
    }

    createBrazierWarmGlowHalos();

    // Consolidated Window Point Lights (4 side-aisle + 2 end-wall lights instead of 22 separate PointLights;
    // fine local window & column raking relief is evaluated analytically in applyCathedralStoneRealismShader)
    for (const wz of [-8.8, 8.2]) {
      for (const sideSign of [-1, 1]) {
        const winLight = new THREE.PointLight(0x90beff, 4.2, 16.5, 1.35);
        winLight.position.set(sideSign * 5.3, 4.1, wz);
        scene.add(winLight);
      }
    }
    const northWinLight = new THREE.PointLight(0x9bc4ff, 6.4, 20.0, 1.30);
    northWinLight.position.set(0, 5.2, -18.2);
    scene.add(northWinLight);

    const southWinLight = new THREE.PointLight(0xffb85c, 6.4, 20.0, 1.30);
    southWinLight.position.set(0, 5.2, 18.2);
    scene.add(southWinLight);

    // Impact Flash Light (kept visible=true with intensity=0 when idle so Three.js never recompiles shaders mid-attack!)
    const impactFlashLight = new THREE.PointLight(0xffb74d, 0, 6.0, 1.5);
    impactFlashLight.visible = true;
    scene.add(impactFlashLight);

    // =========================================================================
    // Materials for White & Black Sculpted Stone Chess Pieces
    // =========================================================================
    const whitePieceMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      roughness: 0.34,
      metalness: 0.06
    });

    const blackPieceMat = new THREE.MeshStandardMaterial({
      color: 0x222630,
      roughness: 0.28,
      metalness: 0.24
    });

    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.26,
      metalness: 0.86
    });

    const forgedSteelMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.20,
      metalness: 0.88,
      emissive: 0x222832,
      emissiveIntensity: 0.25
    });

    // =========================================================================
    // Asset Loading (Cathedral GLB + 12 Rigged Piece GLBs)
    // =========================================================================
    const gltfLoader = new GLTFLoader();
    const pieceTemplates = {};
    // Active pack manifest (PLAN §4.3). Loaded in loadAllAssets(); `?pack=<id>` selects one.
    let activePack = null;
    // Default pack. The cathedral statues stay available via `?pack=cathedral`.
    const DEFAULT_PACK_ID = 'legend';
    const FALLBACK_PACK_ID = 'cathedral';
    function resolvePackId() {
      try {
        const q = new URLSearchParams(window.location.search).get('pack');
        if (q && /^[a-z0-9_-]+$/i.test(q)) return q;
      } catch (e) {}
      return DEFAULT_PACK_ID;
    }
    const activeMixers = [];
    // Appearance (PLAN §14.2 · §14.3, 2026-10-29): a stage per side and role, plus non-weapon trinkets on bone
    // sockets. Looks only — the referee never sees any of it. Saved per browser; loaded lazily per stage.
    const COSMETICS_KEY = 'wildcrown.cosmetics.v1';
    let cosmetics = { w: {}, b: {} };
    let assetApi = null;            // { buildTemplate, loadGltfModel, base } — set once the pack has loaded
    const itemTemplates = {};
    function loadSavedCosmetics() {
      try { return JSON.parse(window.localStorage.getItem(COSMETICS_KEY) || 'null'); } catch (e) { return null; }
    }
    function saveCosmetics() {
      try { window.localStorage.setItem(COSMETICS_KEY, JSON.stringify(cosmetics)); } catch (e) {}
    }

    // Rivals (prototype, 2026-10-30): AI opponents dressed in trinkets. A checkmate over one earns its next trinket and
    // nobody loses anything. Progress is local only — it proves the loop, it is not a ranked reward (PLAN §12.6).
    const RIVALS_KEY = 'wildcrown.rivals.v1';
    let rivalProgress = { unlocked: [], wins: {} };
    let activeRivalId = null;
    let rivalPaid = false;          // one reward per game
    let entranceDrops = [];         // pieces still falling in a rival's entrance (desire plan D4)
    let entranceT = 0;
    let lastTrophy = null;
    let lastMoverType = null;
    let gameReported = false;       // the village is paid once per finished game
    let gameId = Date.now() >>> 0;  // changes with every new game; cards use it to seed their rolls
    let renderPaused = false;       // the village screen draws its own scene on top
    let divePose = null;            // where the camera was before the dive to the village
    let slotStages = {};            // start square → look stage earned in the village, e.g. { w_e2: 'grown' }
    function slotRole(id) {
      if (id[3] === '2' || id[3] === '7') return 'pawn';
      return { a: 'rook', b: 'knight', c: 'bishop', d: 'queen', e: 'king', f: 'bishop', g: 'knight', h: 'rook' }[id[2]];
    }
    function loadRivalProgress() {
      try { return JSON.parse(window.localStorage.getItem(RIVALS_KEY) || 'null'); } catch (e) { return null; }
    }
    function saveRivalProgress() {
      try { window.localStorage.setItem(RIVALS_KEY, JSON.stringify(rivalProgress)); } catch (e) {}
    }
    // A piece standing on its own start square at set-up is that individual. Promotions never land on one of these
    // for their own side, so a promoted piece keeps the role look.
    function slotAt(color, type, r, c) {
      const rank = 8 - r;
      if (color === 'w' ? rank > 2 : rank < 7) return null;
      if ((rank === 2 || rank === 7) !== (type === 'pawn')) return null;
      return `${color}_${'abcdefgh'[c]}${rank}`;
    }
    function reportGameEnd(result, extra = {}) {
      if (puzzle) { if (result === 'win') puzzleSolved(); return; }   // 연습: 기록·사다리·정산에 닿지 않는다
      if (slotLab) return;   // 소환전(시험): 실력 점수 · 마을 정산에 섞지 않는다. 기록은 wildcrown.summon.v1 에만
      saveResume();
      if (gameReported || gameMode !== 'single' || scriptedGameActive || playerColor === 'spectator') return;
      gameReported = true;
      if (contract) {
        // 계약전(SC-1): 결과를 전용 기록에만 남긴다. 일반 판의 실력 점수·마을 정산(gamefinished)에는 섞지 않는다(§3.1).
        // 카드 주머니는 준다(11-18): 카드 층이 contractfinished 를 듣고 도감에 넣는다. 판 수는 올리지 않는다.
        const reason = extra.reason || (extra.resigned ? 'resign' : 'other');
        const plies = referee.history().length;
        const rungBefore = contractStore.rung;
        const lossRunBefore = contractStore.lossRun;
        const mineWager = Boolean(contractWager[playerColor]);
        const potBefore = contractStore.pot || 0;   // 비긴 판들이 쌓아 둔 판돈 — 이기면 받는다
        contractStore = addContractResult(contractStore, { set: contract.id, result, reason, plies, offered: contractOffered, respun: contractRespun, wagerSeen, wager: mineWager });
        // 오늘의 계약은 사다리를 움직이지 않는다(상대가 사다리 칸이 아니다). 그날의 첫 판만 기록에 남는다.
        let daily = null;
        if (dailyKey) {
          contractStore = { ...contractStore, rung: rungBefore, lossRun: lossRunBefore };
          const r = addDailyResult(dailyStore, dailyRecord(dailyKey, contract, referee.history(), playerColor, { result, reason }));
          dailyStore = r.store;
          try { window.localStorage.setItem(DAILY_KEY, JSON.stringify(dailyStore)); } catch (e) { /* 저장이 막히면 기록만 잃는다 */ }
          const kept = dailyStore.days[dailyKey];
          daily = { key: dailyKey, first: r.first, streak: r.streak, best: dailyStore.best, cells: kept.cells, text: dailyShareText(kept, r.streak) };
        }
        rungNote = contractStore.rung > rungBefore ? `다음 상대는 한 단계 위 「${RUNG_NAMES[contractStore.rung]}」이에요.` : contractStore.rung < rungBefore ? `다음 상대는 「${RUNG_NAMES[contractStore.rung]}」로 내려와요.` : '';
        try { window.localStorage.setItem(CONTRACT_STORE_KEY, JSON.stringify(contractStore)); } catch (e) { /* 저장이 막히면 기록만 잃는다 */ }
        lastContractEnd = { gameId, set: contract.id, result, reason, plies, coins: contractCoins(result, reason, contract.id, { respun: contractRespun, wager: mineWager, pot: potBefore }), jackpot: isJackpot(contract), respun: contractRespun, wager: mineWager,
          pot: result === 'win' ? potBefore : 0, carried: result === 'draw' ? contractStore.pot : 0, lostPot: result === 'loss' ? potBefore : 0, daily };
        sfx.play(result === 'win' ? 'stingWin' : result === 'loss' ? 'stingLose' : 'draw', 0.25);
        // 놓친 왕관(IR-3): 진 판에서 실제로 지나친 결정타가 있을 때만 다시 보기를 권한다.
        try { missedOffer = result === 'loss' && puzzleLib ? puzzleLib.missedCrown(contract.id, referee.history(), playerColor) : null; } catch (e) { missedOffer = null; }
        // 받는 쪽(App)이 마을을 정산하며 reply 에 공방 진도를 적어 준다(WS-1) — 결과 상자에 한 줄로 쓴다.
        const reply = {};
        try { window.dispatchEvent(new CustomEvent('contractfinished', { detail: { ...lastContractEnd, color: playerColor, w: contractState?.w, b: contractState?.b, reply } })); } catch (e) {}
        lastContractEnd.work = reply.work || 0;
        return;
      }
      const detail = { moves: referee.history(), color: playerColor, result, rivalId: activeRivalId, gameId, ...extra };
      try { window.dispatchEvent(new CustomEvent('gamefinished', { detail })); } catch (e) {}
    }
    // 자유 대국(라이벌 없음)의 AI 세기. 화면 쪽(RivalLadder.tsx)이 판 수에 따라 정한다 — 판 중에는 바뀌지 않는다.
    // DR-M1: 7단계(src/rules/strength.js) — 탐색 깊이 · 실수 · 사람 같은 못 보기(blind).
    let freePlay = { search: 'normal', mistake: undefined, stage: 'normal', blind: 0, step: null };
    function setFreePlay(next) {
      if (!next || !['easy', 'normal', 'hard'].includes(next.search)) return false;
      freePlay = {
        search: next.search, mistake: typeof next.mistake === 'number' ? next.mistake : undefined, stage: next.stage || next.search,
        blind: typeof next.blind === 'number' ? Math.max(0, Math.min(1, next.blind)) : 0, step: Number.isFinite(next.step) ? next.step : null
      };
      return true;
    }
    function activeRival() {
      return activeRivalId ? (activePack?.rivals || []).find((r) => r.id === activeRivalId) || null : null;
    }
    function rivalColor() {
      return playerColor === 'b' ? 'w' : 'b';
    }
    // Packs without rivals keep every item open.
    function unlockedItems() {
      return activePack?.rivals?.length ? rivalProgress.unlocked : null;
    }
    // What a piece wears right now: the rival's outfit on its side, the player's saved look otherwise.
    function lookFor(color, type) {
      const rival = activeRival();
      if (rival && color === rivalColor()) {
        return { stage: stageIds(activePack)[0], ...(rival.wear?.[type] || {}) };
      }
      const look = cosmetics?.[color]?.[type];
      return look && { ...look, stage: capStage(stageIds(activePack), look.stage, stageCaps()[color]?.[type]) };
    }
    // How far the appearance panel opens for each side and role: the most grown piece of that role (desire plan D1).
    function stageCaps() {
      const ids = stageIds(activePack);
      const caps = { w: {}, b: {} };
      for (const [slot, stage] of Object.entries(slotStages)) {
        const role = slotRole(slot);
        if (!caps[slot[0]] || !role) continue;
        if (ids.indexOf(stage) > ids.indexOf(caps[slot[0]][role])) caps[slot[0]][role] = stage;
      }
      return caps;
    }
    const shatterDebris = [];
    let islandCoastKey = '';      // 절차적 섬(PI-3): 지금 판 둘레가 따르는 섬
    // 해안선을 그 섬으로. 같은 섬이면 아무것도 안 한다. 바다 생물이 이미 놓였으면 새 해안을 따라 다시 놓는다.
    function publicApiCoast(theme, seed = 0) {
      const key = `${theme}:${seed}`;
      if (key === islandCoastKey || !seaBiome?.ocean?.setCoast) return islandCoastKey;
      islandCoastKey = key;
      const map = theme ? islandHeightmap(theme, { size: 48, playerSeed: seed }) : null;
      seaBiome.ocean.setCoast(map ? coastProfile(map) : null);
      // 모래와 얕은 바다도 그 섬의 색표 쪽으로(60%). 해안선만 바꿨을 때 플레이어 카메라에서는 섬이 구별되지 않았다
      // (Sonnet 블라인드 짝짓기 0/7, 2026-11-17) — 판 둘레는 얇은 띠로만 보인다.
      const f = seaBiome.ocean.floor;
      const wv = seaBiome.ocean.water;
      const sk = seaBiome.ocean.sky;
      coastBaseColors ||= { sand: f.uSand.value.clone(), lagoon: f.uLagoon.value.clone(), shallow: wv.uShallow.value.clone(), deep: wv.uDeep.value.clone(), floor: f.uDeep.value.clone(), horizon: wv.uHorizon.value.clone(), zenith: sk ? sk.uZenith.value.clone() : null };
      const pal = PALETTES[ISLAND_LOOKS[theme]?.palette];
      const tone = (base, hex, k = 0.6) => (hex ? base.clone().lerp(new THREE.Color(hex), k) : base.clone());
      f.uSand.value.copy(tone(coastBaseColors.sand, pal?.[2]));
      f.uLagoon.value.copy(tone(coastBaseColors.lagoon, pal?.[1]));
      wv.uShallow.value.copy(tone(coastBaseColors.shallow, pal?.[1]));
      // 하늘 빛(손질 2차): 하늘 꼭대기 45%, 수평선 25% — 판 화면에서 가장 넓게 보이는 면이다. 해초 섬은 처음 모습 그대로.
      const skyHex = ISLAND_SKY[theme] || null;
      wv.uHorizon.value.copy(tone(coastBaseColors.horizon, skyHex, 0.25));   // 하늘 구의 수평선과 같은 색 객체다
      // 깊은 바다도 그 빛 쪽으로 35% — 플레이어 카메라에서는 하늘이 안 보이고 화면 위쪽 띠와 양옆이 거의 다 바다다.
      wv.uDeep.value.copy(tone(coastBaseColors.deep, skyHex, 0.35));
      f.uDeep.value.copy(tone(coastBaseColors.floor, skyHex, 0.35));
      if (sk && coastBaseColors.zenith) sk.uZenith.value.copy(tone(coastBaseColors.zenith, skyHex, 0.45));
      // 수평선의 섬(손질 1차): 그 섬의 높이 지도를 판 너머 바다 건너에 세운다.
      horizonIsland ||= createHorizonIsland(biomeGroup, { waterY: seaBiome.ocean.waterY });
      horizonIsland.set(map, ISLAND_LOOKS[theme]?.palette);
      stageBase = null;     // 매치 포인트 무대가 새 색에서 한 톤 낮추게(옛 색을 붙들고 있으면 섬 색을 덮어쓴다)
      // 바다 생물이 이미 놓였으면(게임 중에 섬을 옮김) 새 해안을 따라 다시 놓는다
      seaBiome.repopulate?.().then((did) => { if (did) { renderer.shadowMap.needsUpdate = true; layered.markDirty(); } });
      layered.markDirty();
      return islandCoastKey;
    }
    let horizonIsland = null;
    let coastBaseColors = null;
    const impactFx = createImpactFx(scene);
    // 겹친 타격 불빛(GX-3): 늦게 받는다 — 받기 전의 잡기는 예전 효과만 난다.
    let hitGlow = null;
    import('./fx/hitGlow.js').then((m) => { hitGlow = m.createHitGlow(scene, { square: BOARD_SQ_SIZE }); }).catch(() => {});
    // 필살기 · 도파민 사다리(docs/plans/2026-11-22-skill-fx-plan.md PR 1): 늦게 받는다 — 받기 전의 판은 예전 효과만 난다.
    let finisherFx = null;
    import('./fx/finisherFx.js').then((m) => { finisherFx = m.createFinisherFx(scene, camera, { square: BOARD_SQ_SIZE, surfaceY: BOARD_SURFACE_Y }); finisherTiming = m.FINISHER_TIMING; }).catch(() => {});
    let finisherTiming = null;
    // 결정타 스펙터클(2026-11-23): 판 전체를 덮는 원소 연출. 늦게 받는다. 시간의 순수 함수라 scrub 으로 어느 시각이든 다시 그린다.
    let spectacleFx = null;
    let spectacleTiming = null;
    let spectacleLeadTimer = 0;
    const SPECTACLE_TALL_PULL = 0.86;   // 세로 화면에서 물러나는 거리의 배수(작을수록 판이 크다 — 네 귀퉁이가 잘리지 않는 값으로 맞춘다)
    let spectaclePre = 0;   // 타격 전에 기를 모은 수의 번호(0 = 없음)
    let spectacleCamTimer = 0;
    let spectacleShakeTimer = 0;
    let spectacleFrozen = false;   // 확인용: scrub 으로 세운 시각에 멈춰 둔다
    import('./fx/spectacleFx.js').then((m) => { spectacleFx = m.createSpectacleFx(scene, camera, { square: BOARD_SQ_SIZE, surfaceY: BOARD_SURFACE_Y }); spectacleTiming = m.SPECTACLE; }).catch(() => {});
    let ladderLast = null;          // 마지막으로 고른 계단(확인용)
    const ladderLog = [];           // 최근 계단들(확인용 — AI 의 답수가 마지막을 덮어써도 남는다)
    const ladderCount = [0, 0, 0, 0, 0];
    let fxHoldTimer = 0;
    let pendingFinishSound = null;
    // 사다리를 그려도 되는가: 흔들림을 끄거나(흔들림 줄이기 포함) 화면 보정을 끄면 예전 효과만.
    let ladderFxForcedOff = false;   // 확인용: 같은 장면을 연출만 빼고 견줄 때(setLadderFx(false))
    const ladderFxOn = () => {
      const fx = fxSettings();
      return Boolean(finisherFx) && !ladderFxForcedOff && shakeAllowed() && fx.post && !fx.quick && !teamGame;
    };
    /** 월드 자리 → 화면(client) 좌표. 화면 밖이면 null. */
    const screenOf = (v) => {
      const p = v.clone().project(camera);
      if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) return null;
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
    };
    let tideKick = null;   // 매치 포인트에서 밀물이 한 번 출렁인다 { t, amp }
    const crownAbove = (color) => { const k = kingOf(color); if (!k?.mesh) return null; const v = k.mesh.position.clone(); v.y = BOARD_SURFACE_Y + BOARD_SQ_SIZE * 1.35; return v; };
    function releaseFinisherHold(playSound = false) {
      clearTimeout(fxHoldTimer);
      fxHoldTimer = 0;
      document.body.classList.remove('fx-hold');
      if (playSound && pendingFinishSound) sfx.play(pendingFinishSound);
      pendingFinishSound = null;
    }
    function clearFinisherFx() {
      clearTimeout(spectacleLeadTimer);
      clearTimeout(spectacleCamTimer);
      clearTimeout(spectacleShakeTimer);
      spectacleFx?.clear();
      spectaclePre = 0;
      spectacleFrozen = false;
      finisherFx?.clear();
      releaseFinisherHold();
      tideKick = null;
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearFinisherFx(); });

    function showLadderGem(ground, color, piece, count, { final = false, onLand } = {}) {
      const mine = color === playerColor;
      const target = trioLab ? document.querySelector(`#trio-board .tb-side.${mine ? 'mine' : 'them'} .tb-gems`)
        : summonLab ? document.querySelector(`#summon-bar .sb-side.${mine ? 'mine' : 'them'} .sb-gems`)
        : document.querySelector(`#contract-hud .ch-crown${mine ? ':not(.theirs)' : '.theirs'}`);
      const source = ground.clone().setY(BOARD_SURFACE_Y + BOARD_SQ_SIZE * 0.4);
      const screen = screenOf(source);
      if (screen && finisherFx.flyToHud(screen, target, piece, `+${count}`, { final, onLand })) return;
      const crown = crownAbove(color);
      if (!crown) { onLand?.(); return; }
      if (final) finisherFx.carryToCrown(source, crown, piece, onLand);
      else finisherFx.gem(source, crown, piece, onLand);
    }
    /** 한 수의 계단을 고르고(fxLadder.js) 그 계단의 연출을 낸다. ground = 맞은 칸(판 위), attackerType = 엔진의 말 이름. */
    // 방금 둔 수의 계단을 센다(기록 · 횟수를 건드리지 않는다 — 타격 전에 미리 볼 때도 쓴다)
    function ladderPeek(capture, moverColor) {
      const history = referee.history();
      const last = history.at(-1);
      if (!last) return null;
      let step;
      let gems = 0;
      const mate = /#$/.test(last.san || '');
      if (summonLab && summonState === 'playing') {
        gems = Number(capture);
        step = summonLadder(capture, summonCaptures()[moverColor] + gems, SUMMON_NEED, mate);
      } else if (trioLab && trioState === 'playing') {
        gems = Number(capture);
        step = summonLadder(capture, summonCaptures()[moverColor] + gems, TRIO_NEED, false);
      } else if (contract) {
        ({ step, gems } = contractMoveCue(contract, history, wagerNeed(contractWager)));
      } else step = plainLadder(history);
      return { history, last, step, gems, mate };
    }
    function playSpectacleSounds(attackerType) {
      // 소리: 기 모으기 → 터지는 순간 원소 소리(음원 public/audio/spec-*.ogg, 못 읽으면 합성 recipes.js spec*)
      sfx.play('specCharge');
      sfx.play(`spec${attackerType[0].toUpperCase()}${attackerType.slice(1)}`, spectacleTiming.burst / hitFxSlow);
    }
    // 타격 전 기 모으기: 잡기 안무가 타격 0.55초 전에 부른다. 이 수가 결정타(계단 4)면 스펙터클을 먼저 시작해
    // 터지는 순간이 타격과 겹치게 한다. 아니면 아무 일도 없다(그때는 playLadder 가 타격 뒤에 처음부터 튼다).
    function preChargeSpectacle(attackerType, moverColor, at, from, { capture = true } = {}) {
      if (!ladderFxOn() || !spectacleFx || !spectacleTiming || spectacleFx.busy()) return false;
      const peek = ladderPeek(capture, moverColor);
      if (!peek || peek.step !== 4) return false;
      if (!capture && !peek.mate) return false;   // 잡지 않는 수는 체크메이트일 때만 결정타 연출이 있다(playMoveOutcome)
      spectacleFx.play({ kind: attackerType, at: at.clone().setY(BOARD_SURFACE_Y), from: from.clone().setY(BOARD_SURFACE_Y) });
      playSpectacleSounds(attackerType);
      spectaclePre = peek.history.length;
      return true;
    }
    function playLadder(ground, attackerType, moverColor, { capture = true, from = null } = {}) {
      const peek = ladderPeek(capture, moverColor);
      if (!peek) return null;
      const { history, last, step, gems, mate } = peek;
      if (step == null) return null;
      ladderCount[step] += 1;
      ladderLast = { step, ply: history.length, attacker: attackerType, mover: moverColor, drawn: false };
      ladderLog.push(ladderLast);
      if (ladderLog.length > 12) ladderLog.shift();
      if (!ladderFxOn()) return step;
      if (step === 1 || step === 3) {
        const stageOnLand = () => {
          if (referee.history().length !== history.length) return;
          finisherFx.stage(new THREE.Vector3(0, BOARD_SURFACE_Y, 0), BOARD_SQ_SIZE * 4, attackerType);
          tideKick = { t: 0, amp: 0.35 };
        };
        if (gems) {
          showLadderGem(ground, moverColor, attackerType, gems, { onLand: step === 3 ? stageOnLand : undefined });
        } else if (step === 3) {
          stageOnLand();
        }
        ladderLast.drawn = true;
      } else if (step === 2) {
        const n = captureStreak(history, moverColor);
        finisherFx.streak(ground.clone().setY(BOARD_SURFACE_Y), attackerType, n);
        impactFx.label(ground.clone().setY(BOARD_SURFACE_Y + BOARD_SQ_SIZE * 1.1), `${n}연속!`, 0.11);
        ladderLast.drawn = true;
        ladderLast.n = n;
      } else if (step === 4) {
        const loser = kingOf(moverColor === 'w' ? 'b' : 'w');
        const mated = mate && loser?.mesh ? new THREE.Vector3(loser.mesh.position.x, BOARD_SURFACE_Y, loser.mesh.position.z) : null;
        const king = kingOf(moverColor)?.mesh ? kingOf(moverColor).mesh.position.clone().setY(BOARD_SURFACE_Y) : null;
        const wordAt = ground.clone().setY(BOARD_SURFACE_Y + BOARD_SQ_SIZE * 1.2);
        const start = squareRC(last.from);
        // 스펙터클: 판 전체를 덮는 원소가 먼저 터지고(약 1.5초), 그 꼬리에서 보석 · 포효가 이어진다
        // 타격 전에 이미 기를 모았으면(preChargeSpectacle) 지금이 터지는 순간이다 — 다시 틀지 않는다
        const pre = spectaclePre === history.length && Boolean(spectacleFx?.busy());
        spectaclePre = 0;
        const lead = spectacleFx && spectacleTiming ? (pre ? 0 : spectacleTiming.burst) + 0.95 : 0;
        if (lead) {
          if (!pre) {
            spectacleFx.play({ kind: attackerType, at: ground.clone().setY(BOARD_SURFACE_Y), from: from || boardToWorld(start.r, start.c) });
            playSpectacleSounds(attackerType);
          }
          // 터지는 순간 판이 한 번 흔들린다(흔들림 설정을 따른다)
          clearTimeout(spectacleShakeTimer);
          spectacleShakeTimer = setTimeout(() => { if (spectacleFx?.busy()) impactFx.shake(0.034); }, (pre ? 0 : spectacleTiming.burst) * 1000 / hitFxSlow);
          // 카메라: 판 전체가 보이는 비스듬한 자리로 물러난다(판은 끝났다 — 입력을 막지 않는다)
          const zSign = playerCamSide === 'b' ? -1 : 1;
          const xSign = ground.x >= 0 ? -1 : 1;
          clearTimeout(spectacleCamTimer);
          spectacleCamTimer = setTimeout(() => { if (spectacleFx?.busy()) {
            // 세로 화면은 가로 시야가 좁다 — 판 양옆이 잘리지 않게 같은 방향으로 더 물러난다(가로 1.6 에서 맞춘 거리 기준)
            const far = THREE.MathUtils.clamp(1.45 / camera.aspect, 1, 2.3);
            const tall = camera.aspect < 1;   // 세로 화면: 더 위에서 내려다보면 판이 화면에서 덜 눕는다 — 같은 폭에 더 가까이 갈 수 있다
            const spot = tall ? new THREE.Vector3(xSign * 0.3, 4.5 * far * SPECTACLE_TALL_PULL, zSign * 2.5 * far * SPECTACLE_TALL_PULL) : new THREE.Vector3(xSign * 1.0 * (far > 1 ? 0.4 : 1), 3.9 * far, zSign * 3.4 * far);
            smoothCameraTo(spot, new THREE.Vector3(0, BOARD_SURFACE_Y, 0), 0.55);
          } }, 380 / hitFxSlow);
        }
        const finisherGame = gameId;
        const runFinisher = () => { if (gameId !== finisherGame || !ladderFxOn()) return; finisherFx.finisher(ground.clone().setY(BOARD_SURFACE_Y + BOARD_SQ_SIZE * 0.2), attackerType, king, mated, {
          from: from || boardToWorld(start.r, start.c),
          word: (i) => { if (i === 2) impactFx.label(wordAt, '쾅!', 0.16); },
          onProof: !mate && gems ? (done) => showLadderGem(ground, moverColor, attackerType, gems, { final: true, onLand: () => {
            sfx.play('gemLand');
            done();
          } }) : undefined,
          onRoar: !mate ? () => {
            playFlourish(kingOf(moverColor), 'roar');
            if (mineOf(moverColor)) sfx.voice('king');
          } : undefined
        }); };
        clearTimeout(spectacleLeadTimer);
        if (lead) spectacleLeadTimer = setTimeout(runFinisher, lead * 1000 / hitFxSlow); else runFinisher();
        ladderLast.drawn = true;
        ladderLast.spectacle = Boolean(lead);
        ladderLast.pre = pre;
        // 결과 창은 필살기가 끝난 뒤에 — 판정 · 기록은 그대로, 창만 잠깐 가린다
        const hold = ((finisherTiming?.hold || 1.9) + lead) * 1000 / hitFxSlow;
        document.body.classList.add('fx-hold');
        clearTimeout(fxHoldTimer);
        fxHoldTimer = setTimeout(() => releaseFinisherHold(true), hold);
      }
      return step;
    }
    // 화면 가장자리 번쩍임(GX-2): 사건의 색으로 한 번 물든다. CSS 한 겹이라 드로우콜이 없다. 「화면 흔들림」을 끄면 같이 꺼진다.
    const hitFlashEl = document.createElement('div');
    hitFlashEl.id = 'hit-flash';
    document.getElementById('canvas-container')?.appendChild(hitFlashEl);
    let lastFlash = null;
    let flashCount = 0;
    let hitFxSlow = 1;      // 확인용: 불빛·번쩍임을 느리게 돌려 캡처로 모양을 본다(debugHitFx({ slow }))
    function flashScreen(kind, opts) {
      const f = screenFlash(kind, opts);
      if (!f || !shakeAllowed()) return;
      flashCount += 1;
      lastFlash = { kind, ...f, n: flashCount };
      hitFlashEl.style.setProperty('--hit-rgb', f.rgb);
      hitFlashEl.animate?.([{ opacity: f.alpha }, { opacity: 0 }], { duration: f.ms / hitFxSlow, easing: 'ease-out' });
    }
    // 내게 좋은 일인가: 한 사람이 AI 와 둘 때만 편이 있다(구경·둘이 두기는 null).
    const mineOf = (sideColor) => (gameMode === 'single' && (playerColor === 'w' || playerColor === 'b') ? sideColor === playerColor : null);
    const quietMarks = () => fxSettings().quick || teamGame || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    // 사건 꾸러미(GX-1): 표(EVENT_FX) 한 줄이 별 뭉치·고리·낱말·번쩍임·겹친 불빛을 정한다.
    function playEvent(kind, ground, sideColor, role) {
      const e = EVENT_FX[kind];
      if (!e) return;
      const still = quietMarks();
      const mine = mineOf(sideColor);
      const color = kind === 'mate' && mine !== false ? GLOW_COLOR[sideColor] : undefined;
      signatureFx.outcome(kind, ground, { role, still, color });
      impactFx.label(ground, e.word, e.wordSize * (window.innerWidth < 600 ? 0.73 : 1));
      if (!still) {
        if (e.burst) impactFx.burst(ground, e.burst[0], e.burst[1]);
        if (e.ring) impactFx.ring(ground, e.ring);
        if (e.glow) hitGlow?.hit(ground, null, e.glow, GLOW_COLOR[sideColor] || GLOW_COLOR.w);
        flashScreen(kind, { mine });
      }
    }
    const signatureFx = createSignatureFx(scene, { surfaceY: BOARD_SURFACE_Y, square: BOARD_SQ_SIZE });
    // 소라 릴 (슬롯 체스 PP-1): 판 시작에 이번 판 계약 목표 셋을 공개한다. 시험 스위치(?lab=contract) 뒤에서만 돈다 —
    // 계약으로 판을 끝내는 규칙과 계약을 아는 AI 가 아직 없다(SC-1).
    // 릴 모듈은 첫 화면 묶음에 넣지 않는다(번들 상한) — 시험 스위치가 켜질 때 받아 온다.
    let reelLib = null;           // src/fx/shellReel.js — 파도타기 곡선만 쓴다
    let shellReel = null;         // 왕관 슬롯머신(src/fx/slotMachine.js, 11-18). 이름은 예전 소라 릴에서 왔다
    let aiHeldBySlot = false;     // 슬롯머신이 떠 있어 미뤄 둔 AI 의 첫 수
    function loadShellReel() {
      if (shellReel) return Promise.resolve(shellReel);
      return Promise.all([import('./fx/shellReel.js'), import('./fx/bountyTags.js'), import('./fx/contractHud.js'), import('./fx/crownGems.js'), import('./rules/crownPuzzles.js'), import('./rules/crownPuzzleData.js'), import('./fx/puzzleBar.js'), import('./fx/slotMachine.js'), import('./rules/crownRush.js'), import('./rules/crownRushData.js'), import('./fx/rushBar.js')]).then(([lib, tagLib, hudLib, gemsLib, pzLib, pzData, barLib, slotLib, rushRules, rushSet, rushBarLib]) => {
        rushLib = rushRules;
        rushData = rushSet.CROWN_RUSH;
        rushBar = rushBar || rushBarLib.createRushBar({ onAgain: () => startRush(), onClose: () => closeRush() });
        puzzleLib = pzLib;
        puzzleData = pzData.CROWN_PUZZLES;
        puzzleBar = puzzleBar || barLib.createPuzzleBar({ onStart: () => startPractice(0), onDismiss: () => setPracticeDone(), onNext: () => nextPuzzle(), onQuit: () => quitPuzzle() });
        gemLib = gemsLib;
        crownGems = crownGems || gemsLib.createCrownGems(scene, { square: BOARD_SQ_SIZE });
        reelLib = lib;
        shellReel = shellReel || slotLib.createSlotMachine({ sound: (name, pitch = 1) => sfx.play(name, 0, pitch) });
        bountyTags = bountyTags || tagLib.createBountyTags(scene, { square: BOARD_SQ_SIZE });
        if (!contractHud) { contractHud = hudLib.createContractHud(); contractHud.onWager(() => declareWager()); }
        return shellReel;
      });
    }
    // 왕관 계약전이 기본이다(HK-2, 2026-11-18). 메뉴에서 끄면(저장 on=false) 보통 체스. 주소의 ?lab=contract 는 늘 켜고 ?lab=classic 은 이 접속만 끈다(시험용).
    const contractSavedOn = () => { try { return JSON.parse(window.localStorage.getItem(CONTRACT_STORE_KEY) || 'null')?.on !== false; } catch (e) { return true; } };
    const labSwitch = new URLSearchParams(window.location.search).get('lab');
    // 슬롯 소환전 1단계(시험 스위치 ?lab=summon, docs/plans/2026-11-20-slot-summon-plan.md): 계약전 · 릴 대신 소환전 규칙으로 둔다.
    const summonLab = labSwitch === 'summon';
    // 3대 3 소환전(시험 스위치 ?lab=trio, 계획서 2026-11-24 §7): 빈 판에 같은 말 셋씩, 킹 · 증원 없음, 둘 먼저 잡으면 승리, 25반수 뒤 조커 낙하.
    const trioLab = labSwitch === 'trio';
    const slotLab = summonLab || trioLab;   // 둘 다: 계약전 끔 · 이어 하기 · 되돌리기 · 정산 없음, 위쪽 막대는 summonHud
    let trioDeal = null;              // 이번 판에 뽑힌 것 { types, cells, fen }
    let trioState = 'none';           // 'playing' | 'finished'
    let trioLast = null;              // 마지막 판정(확인용)
    let trioStore = sanitizeTrioStore((() => { try { return JSON.parse(window.localStorage.getItem(TRIO_KEY) || 'null'); } catch (e) { return null; } })());
    const saveTrioStore = () => { try { window.localStorage.setItem(TRIO_KEY, JSON.stringify(trioStore)); } catch (e) { /* 막히면 기록만 잃는다 */ } };
    let contractLab = !slotLab && (labSwitch === 'contract' || (labSwitch !== 'classic' && contractSavedOn()));
    let summonHud = null;             // src/fx/summonHud.js(늦게 받는다)
    let summonArmy = null;            // 이번 판 군단 id
    let summonState = 'none';         // 'playing' | 'finished' — 기록이 「한 판 더」를 가르는 데 쓴다
    let summonAtPull = { w: 0, b: 0 };   // 마지막으로 당겼을 때까지 잡은 수
    let summonPulls = { w: 0, b: 0 };
    let summonBusy = false;           // 릴이 돌고 말이 떨어지는 중 — 판을 누를 수 없다
    let summonStore = sanitizeSummonStore((() => { try { return JSON.parse(window.localStorage.getItem(SUMMON_KEY) || 'null'); } catch (e) { return null; } })());
    const saveSummonStore = () => { try { window.localStorage.setItem(SUMMON_KEY, JSON.stringify(summonStore)); } catch (e) { /* 막히면 기록만 잃는다 */ } };
    const summonCaptures = () => ({ w: capturedByWhite, b: capturedByBlack });
    if (slotLab) {
      sfx.preload?.();
      // 3대 3 은 전용 화면(src/fx/trioHud.js: 세 칸 릴 · 점수판), 옛 소환전은 summonHud. 둘 다 같은 이름의 함수를 낸다.
      (trioLab ? import('./fx/trioHud.js').then((m) => m.createTrioHud({ sound: (name, pitch = 1) => sfx.play(name, 0, pitch) }))
        : import('./fx/summonHud.js').then((m) => m.createSummonHud({ onLever: () => pullSummonLever(playerColor), sound: (name, pitch = 1) => sfx.play(name, 0, pitch) }))).then((hud) => {
        summonHud = hud;
        summonHud.show();
        refreshSummon();
        if (summonArmy && summonState === 'playing' && !moveHistory.length) summonHud.rollArmy(SUMMON_ARMIES[summonArmy]);
        if (trioDeal && trioState === 'playing' && !moveHistory.length) rollTrioReel();
      });
    }
    const TRIO_INTRO = '양쪽 같은 말 셋 · 둘을 먼저 잡으면 승리';
    const rollTrioReel = () => summonHud?.rollArmy(trioDeal.types, { sub: TRIO_INTRO });
    /** 3대 3 판을 차린다: 슬롯이 뽑은 말 셋을 두 진영에 같은 종류로. resetChessBoard 가 32칸 대신 부른다. */
    function setupTrioBoard() {
      trioStore = trioStarted(trioStore, trioState === 'none' ? null : trioState);
      saveTrioStore();
      trioState = 'playing';
      trioLast = null;
      trioDeal = dealTrio(Math.random);
      for (const p of trioDeal.cells) {
        const { r, c } = squareRC(p.sq);
        boardState[r][c] = instantiatePiece(TYPE_FROM_LETTER[p.type], p.color, r, c);
      }
      syncRefereeFromBoard('w');
      rollTrioReel();
    }
    function finishTrio(result, reason) {
      if (trioState !== 'playing') return;
      trioState = 'finished';
      trioStore = trioFinished(trioStore, { result, reason, plies: moveHistory.length, types: trioDeal?.types });
      saveTrioStore();
    }
    // 조커 낙하를 말로 알린다(3대 3): 떨어진 순간, 누가 올라섰는지. 상태가 바뀔 때만.
    function noteTrioHill() {
      const h = hillNow;
      const key = !h ? '' : `${gameId}:${h.sq}:${h.held ? h.held.color + h.held.count : '-'}:${h.winner || ''}`;
      if (key === hillNote) return;
      const first = !hillNote && Boolean(h);
      hillNote = key;
      if (!h || h.winner || !summonHud) return;
      const mine = h.held && h.held.color === playerColor;
      if (first) { sfx.play('reelFinal', 0, 0.8); summonHud.note('★ 조커 낙하!', `빛나는 칸에 말을 올리고 상대 차례를 ${HILL_HOLD}번 버티면 승리`, 2600); }
      else if (!h.held) summonHud.note('★ 조커 칸이 비었어요', '먼저 올라가세요', 1500);
      else { sfx.play('reelStop', 0, mine ? 1.3 : 0.75); summonHud.note(mine ? `★ 내 말이 조커 칸에! ${h.held.count}/${HILL_HOLD}` : `★ 상대가 조커 칸에! ${h.held.count}/${HILL_HOLD}`, mine ? '버티면 이겨요' : '잡거나 쫓아내세요', 1800); }
    }
    /** 소환전 판을 차린다: 두 진영에 같은 군단. resetChessBoard 가 32칸 대신 부른다. */
    function setupSummonBoard() {
      summonStore = summonStarted(summonStore, (summonArmy = pickArmy(Math.random())), summonState === 'none' ? null : summonState);
      saveSummonStore();
      summonState = 'playing';
      summonAtPull = { w: 0, b: 0 };
      summonPulls = { w: 0, b: 0 };
      summonBusy = false;
      for (const p of summonSetup(summonArmy)) {
        const { r, c } = squareRC(p.sq);
        boardState[r][c] = instantiatePiece(TYPE_FROM_LETTER[p.type], p.color, r, c);
      }
      syncRefereeFromBoard('w');
      summonHud?.rollArmy(SUMMON_ARMIES[summonArmy]);
    }
    /** 레버 단추와 보석 줄을 지금 판에 맞춘다. */
    function summonCanPull(color) {
      if (!summonLab || summonState !== 'playing' || gameOver || summonBusy || isAnimatingMove || currentTurn !== color) return false;
      if (referee.inCheck(color)) return false;
      return summonLeverReady(summonCaptures()[color], summonAtPull[color]);
    }
    function refreshSummon() {
      if (!summonHud) return;
      const cap = summonCaptures();
      const me = playerColor === 'b' ? 'b' : 'w';
      const them = me === 'w' ? 'b' : 'w';
      if (trioLab) {
        const playing = trioState === 'playing' && !gameOver;
        summonHud.update({
          mineN: cap[me], theirsN: cap[them], need: TRIO_NEED, turn: !playing ? null : currentTurn === me ? 'mine' : 'theirs',
          toJoker: playing && !hillNow ? TRIO_HILL_AT - moveHistory.length : null, jokerAt: TRIO_HILL_AT,
          hill: playing && hillNow && !hillNow.winner ? { held: hillNow.held ? { mine: hillNow.held.color === me, count: hillNow.held.count } : null, need: HILL_HOLD, left: hillLeft } : null,
          lost: (() => { const out = { w: [], b: [] }; for (const m of referee.history()) if (m.captured) out[m.color === 'w' ? 'b' : 'w'].push(m.captured); return out; })(), me,
          ended: trioState === 'finished' && trioLast ? (!trioLast.winner ? `무승부 ${cap[me]} 대 ${cap[them]}` : `${trioLast.winner === me ? '내 승리' : '상대 승리'}${trioLast.reason === 'hill' ? ' — 조커 칸을 지켰어요' : ` ${cap[me]} 대 ${cap[them]}`}`) : ''
        });
        return;
      }
      const ready = summonCanPull(me);
      const charged = summonState === 'playing' && summonLeverReady(cap[me], summonAtPull[me]);
      const why = gameOver ? '판 끝' : charged && currentTurn !== me ? '내 차례에' : charged && referee.inCheck(me) ? '체크 중' : '잡으면 충전';
      summonHud.update({ mineN: cap[me], theirsN: cap[them], need: SUMMON_NEED, ready, why });
    }
    /** 레버: 릴을 돌려 나온 말을 뒷줄에 떨어뜨린다. 공짜다 — 당긴 쪽이 이어서 수를 둔다. */
    async function pullSummonLever(color) {
      if (!summonCanPull(color)) return false;
      summonBusy = true;
      summonAtPull[color] = summonCaptures()[color];
      summonPulls[color] += 1;
      refreshSummon();
      const spin = spinSummonReel(Math.random);
      sfx.play('slotLever', 0, 1);
      if (summonHud) await summonHud.rollLever(spin.types, { who: color === playerColor ? 'mine' : 'theirs', isStar: spin.star });
      if (summonState !== 'playing' || gameOver) { summonBusy = false; return false; }   // 그 사이 새 판을 열었다
      const drops = summonDrops(referee.fen(), color, spin.types);
      for (const d of drops) {
        const { r, c } = squareRC(d.sq);
        const piece = instantiatePiece(TYPE_FROM_LETTER[d.type], color, r, c);
        piece.hasMoved = true;
        boardState[r][c] = piece;
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && piece.mesh) {
          entranceDrops.push({ mesh: piece.mesh, y: piece.mesh.position.y, delay: entranceDrops.length * 0.12 });
          piece.mesh.position.y += ENTRANCE_DROP;
          piece.mesh.visible = false;
          entranceT = 0;
        }
      }
      syncRefereeFromBoard(currentTurn);
      renderer.shadowMap.needsUpdate = true;
      summonBusy = false;
      lastSummonDrop = { color, types: spin.types, star: spin.star, squares: drops.map((d) => d.sq) };
      updateTurnUI();
      return true;
    }
    let lastSummonDrop = null;
    function finishSummon(result, plies) {
      if (summonState !== 'playing') return;
      summonState = 'finished';
      const ai = playerColor === 'w' ? 'b' : 'w';
      summonStore = summonFinished(summonStore, { result, plies, pulls: summonPulls[playerColor] || 0, aiPulls: summonPulls[ai] || 0 });
      saveSummonStore();
    }
    if (contractLab) { loadShellReel(); sfx.preload?.(); }
    let contract = null;          // 이번 판의 계약 세트(시험 중에만)
    let contractGames = 0;        // 이 접속에서 시작한 계약 판 수 — 첫 두 판은 고정 세트
    let reelPendingFor = 0;       // 릴을 틀 판 번호(0 이면 없음). 이어 하기가 수를 되살리면 틀지 않는다
    let reelPendingAge = 0;
    // 현상 딱지 · 매치 포인트 무대(PP-1 ②·⑤). 진도는 늘 기보에서 다시 센다(되돌리기에도 맞는다).
    let bountyTags = null;            // src/fx/bountyTags.js
    // 왕관 보석(IR-2): 채운 목표가 보석이 되어 왕 머리 위 자리에 박힌다. 목록은 늘 기보에서 다시 센다.
    let gemLib = null;                // src/fx/crownGems.js
    let crownGems = null;
    let contractGems = null;          // crownGemList(contract, 기보) — 모듈을 받기 전이면 null
    const crownKings = { w: null, b: null };
    const crownSpot = { w: { x: 0, y: 0, z: 0 }, b: { x: 0, y: 0, z: 0 } };
    let contractState = null;         // contractProgress(contract, 기보)
    let contractStageNow = 'open';    // 'open' | 'matchPoint' | 'finalPoint' | 'done'
    let contractRevealed = [false, false, false];   // 릴이 공개한 목표에만 딱지가 붙는다
    // 2단계: 잠그고 다시 돌리기 · 걸기. 둘 다 판마다 처음으로 돌아가고, 이어 하기 기록에 실린다.
    let contractRespun = false;       // 이 판의 계약을 다시 돌렸다(도토리 0.7배)
    let contractOffered = false;      // 이 판에 다시 돌리기를 고를 수 있었다(비율을 재려고 센다)
    let contractWager = { w: false, b: false };   // 「셋 다 채우기」를 건 쪽
    let wagerSeen = false;            // 이 판에 걸 기회가 한 번이라도 있었다
    // 조커 낙하(연장): 차례 상한에서 보석이 같으면 가운데 칸에 조커가 떨어진다. 상태는 늘 기보에서 다시 센다(contractVerdict 의 hill).
    let hillNow = null;               // { sq, held: { color, count } | null, winner, plies } — 연장이 아니면 null
    let hillLeft = 0;                 // 연장의 남은 반수
    let hillNote = '';                // 마지막으로 알린 상태(같은 말을 두 번 하지 않는다)
    let hillMark = null;              // 판 위 조커 표시(고리 + 별)
    let hillSpin = 0;
    const contractHot = new Set();    // 내 말이 지금 실제로 공격하고 있는 상대 말
    let contractSig = '';
    let contractWasAnimating = false;
    let finalPointShown = false;      // 「결승점」 글자는 한 판에 한 번
    let stageMix = 0;                 // 매치 포인트 무대 0~1
    let stageBase = null;             // 무대가 손대기 전의 하늘·바다 색
    let seaTime = 0;                  // 바다 시계 — 매치 포인트에서는 느리게 간다(잔잔해진다)
    const tagItems = [];
    let crownWas = false;
    // 계약 규칙(SC-1): 판정 · HUD · 전용 기록
    let contractHud = null;           // src/fx/contractHud.js
    let hudGame = 0;                  // HUD 가 지금 보여 주는 판(0 이면 숨김)
    let hudSet = null;
    let hudShown = [false, false, false];
    let hudDirty = false;
    let contractPliesLeft = CONTRACT_PLY_LIMIT;
    let lastContractEnd = null;
    // 오늘의 계약(4단계): 하루에 하나, 모두 같은 세트 · 같은 상대. `dailyKey` 가 있으면 이 판이 그 날의 판이다.
    let dailyKey = null;
    let dailyPending = null;       // startDaily 가 적어 두면 다음 판 초기화가 가져간다
    let dailyStore = (() => { try { return sanitizeDailyStore(JSON.parse(window.localStorage.getItem(DAILY_KEY) || 'null')); } catch (e) { return sanitizeDailyStore(null); } })();
    let hudWide = null;
    let hudEnded = false;
    // IR-1 「지기 전에 보인다」: 상대가 계약을 아는 정도(사다리), 금빛 결정타·위험 방패가 붙을 말, 아차 방지의 마지막 경고.
    let contractRung = RUNG_FULL;
    let rungNote = '';
    const contractGold = new Set();     // 지금 내가 잡으면 계약이 완성되는 상대 말
    const contractDanger = new Set();   // 상대가 한 수로 계약을 완성할 수 있는 내 말
    let oopsKey = '';                   // 한 번 경고한 수 — 같은 수를 다시 누르면 그대로 둔다
    const oopsStats = { warned: 0, played: 0, last: null, game: 0, inGame: 0 };
    const sqName = (r, c) => 'abcdefgh'[c] + (8 - r);
    // 한 방 퍼즐(IR-3): 「한 수로 왕관 완성」 국면을 기보로 되살려 연다. 연습이라 기록·사다리·이어 하기에 닿지 않는다.
    let puzzleLib = null;             // src/rules/crownPuzzles.js
    let puzzleData = null;            // src/rules/crownPuzzleData.js
    let puzzleBar = null;             // src/fx/puzzleBar.js
    let puzzle = null;                // { kind: 'practice' | 'missed', index, total, tries, hint, solved, at, ms }
    let missedOffer = null;           // 방금 진 판에서 지나친 결정타(missedCrown) — 결과 화면의 단추가 연다
    let offerOn = false;
    let autoPracticeTries = 0;
    let autoPractice = false;         // 이 접속에서 첫 연습을 스스로 열었는가(HK-2) — 한 번만
    const puzzleStats = { started: 0, solved: 0, wrong: 0, last: null };
    function setPracticeDone() {
      contractStore = { ...contractStore, practice: 1 };
      try { window.localStorage.setItem(CONTRACT_STORE_KEY, JSON.stringify(contractStore)); } catch (e) { /* 저장이 막히면 권유가 다시 뜰 뿐이다 */ }
    }
    async function startPuzzle(def, meta) {
      const steps = puzzleLib?.parseMoves(def?.moves);
      if (!steps || !contractLab || isAnimatingMove) return false;
      const next = { ...meta, tries: 0, hint: false, solved: false, at: performance.now(), ms: null };
      const ok = await resumeGame({ v: 1, gameId: (gameId + 1) >>> 0, color: def.color, rivalId: null, moves: steps, contract: def.set }, next);
      if (!ok) return false;
      playerCamSide = def.color;
      setCameraForSide(def.color, false);
      updateTurnUI();
      puzzleStats.started += 1;
      puzzleBar?.show(next);
      return true;
    }
    function startPractice(index = 0, auto = false) {
      const list = puzzleLib && puzzleData ? puzzleLib.practiceSet(puzzleData) : [];
      if (!list[index]) return Promise.resolve(false);
      return startPuzzle(list[index], { kind: 'practice', index, total: list.length, id: list[index].id, auto: auto || Boolean(puzzle?.auto) });
    }
    function startMissed() {
      if (!missedOffer) return Promise.resolve(false);
      return startPuzzle(missedOffer, { kind: 'missed', index: 0, total: 1, ply: missedOffer.ply });
    }
    function nextPuzzle() {
      if (puzzle?.kind === 'practice' && puzzle.solved && puzzle.index + 1 < puzzle.total) return startPractice(puzzle.index + 1);
      return quitPuzzle();
    }
    // 연습을 닫고 전체 말로 새 판을 연다.
    function quitPuzzle() {
      if (!puzzle || isAnimatingMove) return false;
      if (puzzle.auto) setPracticeDone();   // 스스로 열린 연습을 닫았으면 다시 권하지 않는다
      resetChessBoard(true);
      return true;
    }
    function puzzleSolved() {
      if (!puzzle || puzzle.solved) return;
      puzzle.solved = true;
      puzzle.ms = Math.round(performance.now() - puzzle.at);
      puzzleStats.solved += 1;
      puzzleStats.last = { kind: puzzle.kind, index: puzzle.index, tries: puzzle.tries, ms: puzzle.ms };
      if (puzzle.kind === 'practice' && puzzle.index + 1 >= puzzle.total) setPracticeDone();
      if (puzzle.kind === 'rush' && rush) { rush = rushLib.rushSolved(rush); rushBar?.solved(); }
      puzzleBar?.solved();
      try { window.dispatchEvent(new CustomEvent('puzzlesolved', { detail: { ...puzzleStats.last } })); } catch (e) {}
    }
    // ── 왕관 러시(냉정 평가 1단계, 11-19): 한 수 왕관 문제를 60초 동안 연달아. 규칙은 src/rules/crownRush.js, 화면은 src/fx/rushBar.js.
    let rushLib = null;
    let rushData = null;
    let rushBar = null;
    let rush = null;            // crownRush.js 의 상태. null 이면 러시 아님
    let rushLoading = false;    // 다음 문제를 여는 중 — 시계가 선다
    let rushStore = (() => { try { return JSON.parse(window.localStorage.getItem('wildcrown.rush.v1') || 'null'); } catch (e) { return null; } })();
    async function loadRushPuzzle() {
      rushLoading = true;
      const def = rushData[rushLib.rushPuzzleAt(rush)];
      const ok = await startPuzzle(def, { kind: 'rush', index: rush.i, total: 0, id: def.id });
      puzzleBar?.hide();
      rushLoading = false;
      return ok;
    }
    async function startRush() {
      await loadShellReel();
      if (!rushLib || !rushData?.length || !contractLab || gameMode !== 'single' || isAnimatingMove || rushLoading) return false;
      shellReel?.cancel();
      rush = rushLib.newRush(rushLib.rushOrder(rushData.length));
      rushBar.show(rushLib.RUSH_SEC);
      const ok = await loadRushPuzzle();
      if (!ok) { rush = null; rushBar.hide(); }
      return ok;
    }
    /** 오늘의 계약을 연다: 백으로, 그날의 세트로, 누구에게나 같은 상대와. 그날 첫 판만 기록에 남는다. */
    function startDaily(force = false) {
      if (!contractLab || gameMode !== 'single' || isAnimatingMove || rushLoading || scriptedGameActive) return false;
      if (!force && askToQuit('daily')) return false;   // 두던 판이 있으면 먼저 묻는다(QuitDialog → quitNow('daily'))
      if (rush) closeRush();
      puzzle = null;
      puzzleBar?.hide();
      playerColor = 'w';
      dailyPending = dayKey();
      resetChessBoard(true, false);
      return dailyKey;
    }
    /** 오늘의 기록을 글자로 내보낸다: 공유 창이 있으면 그것, 없으면 복사. 사용자가 단추를 눌렀을 때만 부른다. */
    async function shareDaily() {
      const key = lastContractEnd?.daily?.key || dayKey();
      const rec = dailyStore.days[key];
      if (!rec) return { ok: false, how: 'none', text: '' };
      const text = dailyShareText(rec, dailyStore.last === key ? dailyStore.streak : 0);
      if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
        try { await navigator.share({ text }); return { ok: true, how: 'share', text }; } catch (e) { if (e?.name === 'AbortError') return { ok: false, how: 'share', text }; }
      }
      try { await navigator.clipboard.writeText(text); return { ok: true, how: 'copy', text }; } catch (e) { /* 아래 옛 방식으로 */ }
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.cssText = 'position:fixed;left:-999px;top:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return { ok, how: 'copy', text };
      } catch (e) { return { ok: false, how: 'copy', text }; }
    }
    function endRush() {
      const prev = rushLib.sanitizeRushStore(rushStore).best;
      const r = rushLib.addRushResult(rushStore, rush.score);
      rushStore = r.store;
      try { window.localStorage.setItem(rushLib.RUSH_KEY, JSON.stringify(rushStore)); } catch (e) { /* 저장이 막히면 최고 기록만 잃는다 */ }
      rushBar.finish({ score: rush.score, best: { now: r.store.best, prev }, fresh: r.fresh, wrong: rush.wrong });
      sfx.play(r.fresh ? 'stingWin' : 'promote', 0.05);
      try { window.dispatchEvent(new CustomEvent('rushfinished', { detail: { score: rush.score, wrong: rush.wrong, best: r.store.best, fresh: r.fresh } })); } catch (e) {}
    }
    /** 러시를 닫고 보통 새 판으로 돌아간다. */
    function closeRush() {
      if (!rush) return false;
      rush = null;
      rushBar?.hide();
      if (puzzle) quitPuzzle();
      return true;
    }
    function stepRush(dt) {
      if (!rush || rush.over || rushLoading) return;
      if (puzzle?.kind !== 'rush') { rush = null; rushBar?.hide(); return; }   // 다른 길로 판이 바뀌었다
      if (puzzle.solved) {
        rush.nextIn = (rush.nextIn ?? 0) - dt;
        if (rush.nextIn <= 0 && !isAnimatingMove) { rush = { ...rush, i: rush.i + 1, nextIn: null }; loadRushPuzzle(); }
      } else if (!isAnimatingMove) {
        rush = rushLib.rushTick(rush, dt);
        if (rush.over) endRush();
      }
      rushBar.update(rush.left, rushLib.RUSH_SEC, rush.score);
    }
    let contractStore = (() => {
      try { return sanitizeContractStore(JSON.parse(window.localStorage.getItem(CONTRACT_STORE_KEY) || 'null')); } catch (e) { return sanitizeContractStore(null); }
    })();
    const clock = new THREE.Clock();

    const boardGroup = new THREE.Group(); boardGroup.name = 'board';
    scene.add(boardGroup);
    const squareHighlightsGroup = new THREE.Group(); squareHighlightsGroup.name = 'highlights';
    scene.add(squareHighlightsGroup);
    // DR-2a 미리 두기: AI 차례·연출 중에 고른 말과 다음 수는 보라색으로, 수가 시작될 때 지워지는 선택 표시와 따로 둔다.
    const premoveGroup = new THREE.Group(); premoveGroup.name = 'premove';
    scene.add(premoveGroup);
    // FN-3 직전 수 표시: 방금 둔 수의 출발·도착 칸을 옅은 노란 칸으로(인스턴스 2개 = 그리기 1번). 첫 국면에는 숨어 있어
    // 드로우콜 게이트(초기 국면)는 그대로다. 되감기·이어 하기·새 판에서 심판 기록의 마지막 수로 다시 맞춘다.
    const lastMoveMark = (() => {
      const geo = new THREE.PlaneGeometry(BOARD_SQ_SIZE * 0.94, BOARD_SQ_SIZE * 0.94);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      mat.userData = { outlineParameters: { visible: false } };
      const mesh = new THREE.InstancedMesh(geo, mat, 2);
      mesh.name = 'last-move';
      mesh.visible = false;
      mesh.renderOrder = 1;
      scene.add(mesh);
      return mesh;
    })();
    let lastMoveMarksOn = true;
    function syncLastMoveMark() {
      const last = gameMode === 'single' && lastMoveMarksOn ? referee.history().at(-1) : null;
      if (!last) { lastMoveMark.visible = false; return; }
      const m = new THREE.Matrix4();
      [last.from, last.to].forEach((sq, i) => {
        const p = boardToWorld(8 - Number(sq[1]), sq.charCodeAt(0) - 97);
        m.makeTranslation(p.x, BOARD_SURFACE_Y + 0.006, p.z);
        lastMoveMark.setMatrixAt(i, m);
      });
      lastMoveMark.instanceMatrix.needsUpdate = true;
      lastMoveMark.visible = true;
    }
    function setLastMoveMarks(on) { lastMoveMarksOn = Boolean(on); syncLastMoveMark(); return lastMoveMarksOn; }
    const boardSquareMeshes = [];
    const boardRimMat = goldTrimMat.clone();

    function buildChessBoardGrid() {
      const tileH = 0.05;
      const sqGeo = new RoundedBoxGeometry(BOARD_SQ_SIZE * 0.985, tileH, BOARD_SQ_SIZE * 0.985, 2, 0.012);
      const lightSqMat = new THREE.MeshStandardMaterial({
        color: 0xdcd3c2,
        roughness: 0.38,
        metalness: 0.06
      });
      const darkSqMat = new THREE.MeshStandardMaterial({
        color: 0x14171f,
        roughness: 0.28,
        metalness: 0.18
      });

      // 칸의 결(플레이 화면 개편 2차, 2026-11-13): 납작한 단색이던 칸에 도톰한 타일 느낌을 준다 — 가장자리는 어둡게, 위·왼쪽 모서리는 밝게,
      // 안쪽에는 잔 알갱이. 색에 곱해지는 밝기 그림 하나를 두 재질이 같이 쓴다(드로우콜·메시는 그대로).
      const tileTex = (() => {
        const n = 128;
        const cv = document.createElement('canvas');
        cv.width = cv.height = n;
        const g = cv.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n);
        const rnd = mulberry32(64);
        for (let i = 0; i < 520; i++) {   // 잔 알갱이
          const v = 228 + Math.floor(rnd() * 27);
          g.fillStyle = `rgba(${v}, ${v}, ${v}, 0.55)`;
          g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2.2, 1 + rnd() * 2.2);
        }
        const edge = 13;
        for (const [x0, y0, x1, y1, a] of [[0, 0, 0, edge, 0.0], [0, n, 0, n - edge, 0.3], [0, 0, edge, 0, 0.0], [n, 0, n - edge, 0, 0.26]]) {   // 아래·오른쪽 가장자리 그늘
          if (!a) continue;
          const grad = g.createLinearGradient(x0, y0, x1, y1);
          grad.addColorStop(0, `rgba(40, 30, 10, ${a})`); grad.addColorStop(1, 'rgba(40, 30, 10, 0)');
          g.fillStyle = grad; g.fillRect(0, 0, n, n);
        }
        g.strokeStyle = 'rgba(255, 255, 255, 0.9)'; g.lineWidth = 5;   // 위·왼쪽 모서리 빛
        g.beginPath(); g.moveTo(3, n - 6); g.lineTo(3, 3); g.lineTo(n - 6, 3); g.stroke();
        g.strokeStyle = 'rgba(40, 30, 10, 0.16)'; g.lineWidth = 2; g.strokeRect(1, 1, n - 2, n - 2);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        return tex;
      })();
      lightSqMat.map = tileTex;
      darkSqMat.map = tileTex;

      // 타일 64개를 밝은 칸·어두운 칸 InstancedMesh 둘로(엔진 선택 계획서 §5 2~3일차: 드로우콜 68 → 6).
      // 재질은 그대로 둘이라 화면이 같다. 피킹은 instanceId → userData.squares[instanceId] 로 칸을 찾는다.
      const lightSq = new THREE.InstancedMesh(sqGeo, lightSqMat, 32);
      const darkSq = new THREE.InstancedMesh(sqGeo, darkSqMat, 32);
      lightSq.userData = { isSquare: true, squares: [] };
      darkSq.userData = { isSquare: true, squares: [] };
      const tileMatrix = new THREE.Matrix4();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const im = (r + c) % 2 === 0 ? lightSq : darkSq;
          const pos = boardToWorld(r, c);
          tileMatrix.makeTranslation(pos.x, BOARD_SURFACE_Y - tileH * 0.5, pos.z);
          im.setMatrixAt(im.userData.squares.length, tileMatrix);
          im.userData.squares.push({ r, c });
        }
      }
      for (const im of [lightSq, darkSq]) {
        im.instanceMatrix.needsUpdate = true;
        im.receiveShadow = true;
        im.computeBoundingSphere();
        boardGroup.add(im);
        boardSquareMeshes.push(im);
      }

      // Sculpted Golden Border Frame around the 8x8 tiles on top of the Obsidian Altar
      const halfB = 4.0 * BOARD_SQ_SIZE;
      const rimW = 0.06;
      const rimH = 0.064;
      const railWidth = halfB * 2 + rimW;
      const railGeometry = new RoundedBoxGeometry(railWidth, rimH, rimW, 2, 0.013);
      for (const s of [-1, 1]) {
        const hBar = new THREE.Mesh(railGeometry, boardRimMat);
        hBar.position.set(0, BOARD_SURFACE_Y - rimH / 2, s * (halfB + rimW * 0.5));
        hBar.receiveShadow = true;
        boardGroup.add(hBar);

        const vBar = new THREE.Mesh(railGeometry, boardRimMat);
        vBar.rotation.y = Math.PI / 2;
        vBar.position.set(s * (halfB + rimW * 0.5), BOARD_SURFACE_Y - rimH / 2, 0);
        vBar.receiveShadow = true;
        boardGroup.add(vBar);
      }
    }

    buildChessBoardGrid();

    // Pack-driven board palette (PLAN §4.3 `board`): recolours the shared square/rim materials.
    function applyBoardPalette(board, woodUrl) {
      if (!board) return;
      layered.markDirty();
      for (const sq of boardSquareMeshes) {
        const first = sq.userData.squares?.[0];
        const hex = first && ((first.r + first.c) % 2 === 0) ? board.light : board.dark;
        if (hex) sq.material.color.set(hex);
      }
      if (board.rim) boardRimMat.color.set(board.rim);
      if (woodUrl) {
        new THREE.TextureLoader().load(woodUrl, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
          boardRimMat.map = texture;
          boardRimMat.roughness = 0.48;
          boardRimMat.metalness = 0.02;
          boardRimMat.needsUpdate = true;
          layered.markDirty();
        });
      }
      if (board.matte) {
        for (const sq of boardSquareMeshes) {
          sq.material.roughness = 0.62;
          sq.material.metalness = 0;
        }
      }
    }

    // Procedural biome (PLAN §4.3 `environment.type = "procedural"`): sky, fog, ground, low-poly trees and rocks.
    // Used by animal packs until a modelled biome exists; the cathedral GLB is skipped entirely.
    const biomeGroup = new THREE.Group(); biomeGroup.name = 'biome';
    scene.add(biomeGroup);
    let seaBiome = null;
    function buildProceduralEnvironment(env) {
      if (env.background) scene.background = new THREE.Color(env.background);
      if (env.fog) scene.fog = new THREE.FogExp2(new THREE.Color(env.fog.color).getHex(), env.fog.density);
      if (env.hemi) {
        hemiLight.color.set(env.hemi.sky);
        hemiLight.groundColor.set(env.hemi.ground);
        if (typeof env.hemi.intensity === 'number') hemiLight.intensity = env.hemi.intensity;
      }
      if (env.sun) {
        keyLight.color.set(env.sun.color);
        if (typeof env.sun.intensity === 'number') keyLight.intensity = env.sun.intensity;
      }
      // Cathedral-only light rigs off (window/brazier point lights, flame halos).
      scene.traverse((o) => {
        if (o.isPointLight && o !== impactFlashLight) o.visible = false;
      });
      brazierLights.length = 0;
      for (const sp of brazierGlowSprites) sp.visible = false;

      const rand = mulberry32(1234);
      if (env.sea) {
        const cathedral = scene.environment;
        scene.environment = daylightEnvironment(renderer, env);
        cathedral?.dispose();
        scene.environmentIntensity = env.sea.ambient ?? 0.6;
        renderer.toneMapping = THREE.NeutralToneMapping;
        renderer.toneMappingExposure = env.sea.exposure ?? 1;
        seaBiome = buildSeaBiome(biomeGroup, env, { halfBoard: 4 * BOARD_SQ_SIZE, surfaceY: BOARD_SURFACE_Y, rand });
        // 절차적 섬(PI-3): 저장된 군도의 지금 섬 해안선을 바다 생물을 놓기 전에 입힌다(산호가 해안을 따라 놓이게).
        try {
          const arch = JSON.parse(window.localStorage.getItem('wildcrown.village.v1') || 'null')?.arch;
          if (arch && typeof arch.current === 'string') publicApiCoast(arch.current, Number(arch.seed) || 0);
        } catch (e) { /* 저장이 없거나 깨졌으면 예전 해안선 */ }
        layered.markDirty();
        return;
      }
      const groundR = env.ground?.radius || 40;
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(groundR, 48),
        new THREE.MeshStandardMaterial({ color: env.ground?.color || '#4f7a3a', roughness: 0.95, metalness: 0 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = BOARD_SURFACE_Y - 0.06;
      ground.receiveShadow = true;
      biomeGroup.add(ground);

      // Raised earth plinth under the board so it reads as a clearing, not a floating slab.
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(BOARD_SQ_SIZE * 4.9, BOARD_SQ_SIZE * 5.4, 0.08, 40),
        new THREE.MeshStandardMaterial({ color: '#6b5236', roughness: 1.0 })
      );
      plinth.position.y = BOARD_SURFACE_Y - 0.045;
      plinth.receiveShadow = true;
      biomeGroup.add(plinth);

      const trees = env.trees || {};
      const canopyColors = (trees.canopy || ['#2f7a3a', '#3f8f45']).map((c) => new THREE.Color(c));
      const trunkMat = new THREE.MeshStandardMaterial({ color: trees.trunk || '#5a3b23', roughness: 0.9 });
      const canopyMats = canopyColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }));
      const trunkGeo = new THREE.CylinderGeometry(0.06, 0.09, 1, 7);
      const coneGeo = new THREE.ConeGeometry(0.5, 1, 7);
      const blobGeo = new THREE.IcosahedronGeometry(0.5, 1);
      const nTrees = trees.count || 60;
      const rIn = trees.innerRadius || 3.4;
      const rOut = trees.outerRadius || 16;
      for (let i = 0; i < nTrees; i++) {
        const a = rand() * Math.PI * 2;
        const rr = rIn + Math.sqrt(rand()) * (rOut - rIn);
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        const h = 1.2 + rand() * 2.6;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.scale.set(1 + rand() * 0.8, h * 0.45, 1 + rand() * 0.8);
        trunk.position.y = h * 0.225;
        trunk.castShadow = true;
        tree.add(trunk);
        const layers = 1 + Math.floor(rand() * 3);
        for (let l = 0; l < layers; l++) {
          const canopy = new THREE.Mesh(rand() < 0.6 ? blobGeo : coneGeo, canopyMats[Math.floor(rand() * canopyMats.length)]);
          const w = (0.9 + rand() * 1.4) * (1 - l * 0.22);
          canopy.scale.set(w, (0.8 + rand() * 1.1) * (1 - l * 0.15), w);
          canopy.position.set((rand() - 0.5) * 0.3, h * 0.45 + l * 0.55 + 0.3, (rand() - 0.5) * 0.3);
          canopy.castShadow = true;
          tree.add(canopy);
        }
        tree.position.set(x, BOARD_SURFACE_Y - 0.06, z);
        tree.rotation.y = rand() * Math.PI * 2;
        biomeGroup.add(tree);
      }
      const rocks = env.rocks || {};
      const rockMat = new THREE.MeshStandardMaterial({ color: rocks.color || '#8a8578', roughness: 0.95, flatShading: true });
      const rockGeo = new THREE.DodecahedronGeometry(0.25, 0);
      for (let i = 0; i < (rocks.count || 20); i++) {
        const a = rand() * Math.PI * 2;
        const rr = rIn * 0.8 + rand() * (rOut - rIn * 0.8);
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.scale.set(0.5 + rand() * 1.6, 0.35 + rand() * 0.9, 0.5 + rand() * 1.6);
        rock.position.set(Math.cos(a) * rr, BOARD_SURFACE_Y - 0.08, Math.sin(a) * rr);
        rock.rotation.set(rand(), rand() * Math.PI, rand());
        rock.castShadow = true;
        rock.receiveShadow = true;
        biomeGroup.add(rock);
      }
    }
    function mulberry32(seed) {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    // =========================================================================
    // Native Baked Wall/Column Stone (Original Ashlar) & Floor Stone (Abbey Flagstone)
    // =========================================================================
    const WALL_STONE_LOOKS = [
      {
        name: 'Original Ashlar',
        fullName: 'Original Ashlar',
        useOriginalBaked: true,
        roughness: 0.78,
        normalScale: 1.18,
        colNormalScale: 1.06
      }
    ];

    const FLOOR_STONE_LOOKS = [
      {
        name: 'Abbey Flagstone',
        fullName: 'Abbey Flagstone',
        useOriginalBaked: true,
        roughness: 0.80,
        metalness: 0.02,
        normalScale: 1.18
      }
    ];

    let currentWallStoneLookIdx = 0;
    let currentFloorStoneLookIdx = 0;
    const cathedralWallMats = [];
    const cathedralColumnMats = [];
    const cathedralFloorMats = [];

    // Precomputed 128x128 tileable micro-chisel grain DataTexture (replaces 32 per-pixel 3D hashes every frame)
    const stoneMicroGrainTex = (() => {
      const size = 128;
      const data = new Uint8Array(size * size * 4);
      const fract = (v) => v - Math.floor(v);
      const hash2 = (x, y, s) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
      const smoothNoise = (u, v, period, seed) => {
        const gx = u * period;
        const gy = v * period;
        const x0 = Math.floor(gx) % period;
        const y0 = Math.floor(gy) % period;
        const x1 = (x0 + 1) % period;
        const y1 = (y0 + 1) % period;
        const fx = gx - Math.floor(gx);
        const fy = gy - Math.floor(gy);
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const n00 = hash2(x0, y0, seed);
        const n10 = hash2(x1, y0, seed);
        const n01 = hash2(x0, y1, seed);
        const n11 = hash2(x1, y1, seed);
        return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
      };
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const mG1 = smoothNoise(u, v, 24, 1.7);
          const mG2 = smoothNoise(u, v, 64, 7.3);
          const idx = (y * size + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round(mG1 * 255)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(mG2 * 255)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round((0.5 + (mG1 - mG2) * 0.7) * 255)));
          data[idx + 3] = 255;
        }
      }
      const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      return tex;
    })();

    // =========================================================================
    // Realism Stone Shader Enhancement (inspired by 0beqz/realism-effects HBAO/HBIL
    // & gkjohnson/three-gpu-pathtracer Cavity Micro-Occlusion + Specular Occlusion)
    // =========================================================================
    function applyCathedralStoneRealismShader(mat, isFloor = false) {
      if (!mat || mat.userData.hasRealismStoneShader) return;
      mat.userData.hasRealismStoneShader = true;
      mat.customProgramCacheKey = () => (isFloor ? 'cathedral-floor-realism-v3' : 'cathedral-stone-realism-v3');

      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uCavityStrength = { value: isFloor ? 0.58 : 0.72 };
        shader.uniforms.uMicroDetailStrength = { value: isFloor ? 0.14 : 0.18 };
        shader.uniforms.uFireBounceStrength = { value: isFloor ? 0.16 : 0.24 };
        shader.uniforms.uMicroGrainMap = { value: stoneMicroGrainTex };

        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vStoneWorldPos;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vStoneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vStoneWorldPos;
          uniform float uCavityStrength;
          uniform float uMicroDetailStrength;
          uniform float uFireBounceStrength;
          uniform sampler2D uMicroGrainMap;`
        );

        // Extract normal-map slope magnitude for Mortar/Crevice Cavity AO & Specular Micro-Occlusion,
        // plus precomputed tileable micro-chisel grain lookup (zero per-pixel 3D hash loops!).
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `float stoneCavityAO = 1.0;
          #include <normal_fragment_maps>
          #ifdef USE_NORMALMAP_TANGENTSPACE
            vec2 rawNrmXY = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
            float slopeSq = dot(rawNrmXY, rawNrmXY);
            stoneCavityAO = clamp(1.0 - slopeSq * uCavityStrength, 0.36, 1.0);
          #endif
          vec2 microUv = (vStoneWorldPos.xz + vStoneWorldPos.xy * 0.618) * 0.85;
          vec3 mgSample = texture2D(uMicroGrainMap, microUv).rgb - 0.5;
          float mG1 = mgSample.r;
          float mG2 = mgSample.g;
          vec3 microPerturb = vec3(mG1, mG2, mgSample.b) * uMicroDetailStrength;
          normal = normalize(normal + microPerturb * 0.22);
          diffuseColor.rgb *= mix(0.92, 1.07, clamp(0.5 + (mG1 * 0.65 + mG2 * 0.35), 0.0, 1.0));
          diffuseColor.rgb *= mix(1.0, stoneCavityAO, 0.68);
          roughnessFactor = clamp(roughnessFactor + (1.0 - stoneCavityAO) * 0.34 - mG1 * 0.06, 0.14, 0.99);`
        );

        // Add Horizon-Based Indirect Bounce (HBIL) from the twin fire cauldrons & upper lancet windows,
        // and apply Specular Micro-Occlusion in mortar crevices so grooves never have plastic shine.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          reflectedLight.directDiffuse *= mix(1.0, stoneCavityAO, 0.45);
          reflectedLight.indirectDiffuse *= stoneCavityAO;
          reflectedLight.directSpecular *= stoneCavityAO * stoneCavityAO;
          reflectedLight.indirectSpecular *= stoneCavityAO * stoneCavityAO;

          // Physical multi-bounce warm firelight GI from the twin atrium braziers & flanking columns
          vec3 toBrazierL = vec3(-3.65, 1.35, 0.0) - vStoneWorldPos;
          vec3 toBrazierR = vec3(3.65, 1.35, 0.0) - vStoneWorldPos;
          float distSqL = dot(toBrazierL, toBrazierL) + 2.6;
          float distSqR = dot(toBrazierR, toBrazierR) + 2.6;
          vec3 wNormal = inverseTransformDirection(normal, viewMatrix);
          float bounceL = max(0.0, dot(wNormal, normalize(toBrazierL)) * 0.65 + 0.35) / distSqL;
          float bounceR = max(0.0, dot(wNormal, normalize(toBrazierR)) * 0.65 + 0.35) / distSqR;
          vec3 fireBounceGI = vec3(1.0, 0.54, 0.20) * (bounceL + bounceR) * 5.2 * uFireBounceStrength * stoneCavityAO;

          // Analytic raking window-sill & end-wall grazing light (replaces 14 static PointLights at zero BRDF cost)
          vec3 toSideWin = vec3(sign(vStoneWorldPos.x) * 6.8, 3.8, vStoneWorldPos.z) - vStoneWorldPos;
          float sideWinDistSq = dot(toSideWin, toSideWin) + 3.2;
          float sideWinGraze = max(0.0, dot(wNormal, normalize(toSideWin)) * 0.75 + 0.25) / sideWinDistSq;
          vec3 windowGrazeGI = vec3(0.84, 0.89, 0.96) * sideWinGraze * 0.95 * stoneCavityAO;
          reflectedLight.indirectDiffuse += (fireBounceGI + windowGrazeGI) * diffuseColor.rgb;`
        );
      };
      mat.needsUpdate = true;
    }

    function setWallStoneLook() {
      currentWallStoneLookIdx = 0;
      const cfg = WALL_STONE_LOOKS[0];

      for (const mat of cathedralWallMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.08;
        mat.roughness = cfg.roughness;
        mat.metalness = 0.02;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.45;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
        mat.needsUpdate = true;
      }

      for (const mat of cathedralColumnMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.08;
        mat.roughness = cfg.roughness;
        mat.metalness = 0.02;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.48;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if (mat.normalScale) mat.normalScale.set(cfg.colNormalScale, cfg.colNormalScale);
        mat.needsUpdate = true;
      }

      return { index: 0, name: cfg.name, fullName: cfg.fullName };
    }

    function setFloorStoneLook() {
      currentFloorStoneLookIdx = 0;
      const cfg = FLOOR_STONE_LOOKS[0];

      for (const mat of cathedralFloorMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.06;
        mat.roughness = cfg.roughness;
        mat.metalness = cfg.metalness;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.36;
        if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
        mat.needsUpdate = true;
      }

      return { index: 0, name: cfg.name, fullName: cfg.fullName };
    }

    function nextWallStoneLook() {
      return setWallStoneLook(0);
    }
    function prevWallStoneLook() {
      return setWallStoneLook(0);
    }
    function nextFloorStoneLook() {
      return setFloorStoneLook(0);
    }
    function prevFloorStoneLook() {
      return setFloorStoneLook(0);
    }

    async function loadAllAssets() {
      const loaderBar = document.getElementById('loader-bar');
      const loaderText = document.getElementById('loader-text');
      const totalItems = PIECE_TYPES.length + 1;

      // 0. Pack manifest — which models/clips/timings to use. Falls back to the cathedral pack.
      const packId = resolvePackId();
      try {
        activePack = await fetchPackManifest(packId);
      } catch (err) {
        console.error(`Pack "${packId}" unavailable, falling back to "${FALLBACK_PACK_ID}":`, err);
        activePack = packId === FALLBACK_PACK_ID ? null : await fetchPackManifest(FALLBACK_PACK_ID).catch((e2) => {
          console.error('Fallback pack unavailable too:', e2);
          return null;
        });
      }
      if (activePack) {
        for (const type of PIECE_TYPES) {
          ATTACK_SYNC_PROFILES[type] = toAttackProfile(activePack.pieces[type].attackSync);
        }
      }
      const packAssetBase = activePack?.assetBase || './assets/glb/';
      const envDef = activePack?.environment || { model: 'option8_cathedral' };
      const envModelName = envDef.model || 'option8_cathedral';
      const isProceduralEnv = envDef.type === 'procedural';
      if (isProceduralEnv) buildProceduralEnvironment(envDef);
      applyBoardPalette(activePack?.board, activePack?.id === 'legend' ? `${packAssetBase}board-walnut.png` : null);

      async function loadGltfModel(baseName, base = './assets/glb/') {
        let arrayBuffer = null;
        try {
          const resB64 = await fetch(`${base}${baseName}.glb.gz.b64`);
          if (resB64.ok) {
            const b64Text = (await resB64.text()).trim();
            if (b64Text.length > 64) {
              const binStr = atob(b64Text);
              const gzBytes = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i++) {
                gzBytes[i] = binStr.charCodeAt(i);
              }
              const ds = new DecompressionStream('gzip');
              const stream = new Blob([gzBytes]).stream().pipeThrough(ds);
              arrayBuffer = await new Response(stream).arrayBuffer();
            }
          }
        } catch (e) {}

        if (!arrayBuffer) {
          const resGlb = await fetch(`${base}${baseName}.glb`);
          if (!resGlb.ok) throw new Error(`Failed to fetch ${baseName}`);
          arrayBuffer = await resGlb.arrayBuffer();
        }

        return new Promise((resolve, reject) => {
          gltfLoader.parse(arrayBuffer, base, (gltf) => resolve(gltf), (err) => reject(err));
        });
      }
      let loadedCount = 0;

      function bumpProgress(label) {
        loadedCount++;
        const pct = Math.min(100, Math.round((loadedCount / totalItems) * 100));
        if (loaderBar) loaderBar.style.width = `${pct}%`;
        if (loaderText) loaderText.textContent = label;
      }

      // Instantiate custom GLSL shaders for the 3 sculpted brazier flame layers & charred ember logs
      const flameCoreShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.96, 0.72],
        midColor: [1.0, 0.64, 0.12],
        tipColor: [1.0, 0.36, 0.03],
        strength: 1.85,
        opacity: 0.92,
        zMin: 0.60,
        zMax: 1.64,
        layerSeed: 0.0
      });
      const flameMidShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.78, 0.25],
        midColor: [1.0, 0.40, 0.04],
        tipColor: [0.92, 0.16, 0.01],
        strength: 1.35,
        opacity: 0.82,
        zMin: 0.60,
        zMax: 1.52,
        layerSeed: 2.1
      });
      const flameOuterShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.45, 0.06],
        midColor: [0.88, 0.18, 0.015],
        tipColor: [0.45, 0.03, 0.002],
        strength: 0.95,
        opacity: 0.68,
        zMin: 0.60,
        zMax: 1.36,
        layerSeed: 4.4
      });
      const charredEmberLogsShader = createCharredEmberLogsShader();

      // 1. Load Native Full-Height Cathedral Environment (shifted by z = -0.65 so the Obsidian Altar is centered at 0, 0.7215, 0)
      const maxAniso = renderer.capabilities.getMaxAnisotropy() || 8;
      await new Promise((resolve) => {
        if (isProceduralEnv) {
          bumpProgress('Biome grown...');
          resolve();
          return;
        }
        loadGltfModel(envModelName, packAssetBase).then(
          (gltf) => {
            const cathedralRoot = gltf.scene; cathedralRoot.name = 'cathedral';
            cathedralRoot.position.set(0, 0, -0.65);

            cathedralRoot.traverse((child) => {
              if (!child.isMesh) return;
              child.receiveShadow = true;
              const meshName = child.name || '';
              const mNameFirst = (Array.isArray(child.material) ? child.material[0]?.name : child.material?.name) || '';

              if (meshName.includes('Brazier_Flame_Core') || mNameFirst.includes('Flame_Core')) {
                child.material = flameCoreShader;
                child.castShadow = false;
                child.receiveShadow = false;
                child.renderOrder = 12;
                return;
              }
              if (meshName.includes('Brazier_Flame_Mid') || mNameFirst.includes('Flame_Mid')) {
                stripIcosphereSparksFromFlameGeometry(child.geometry);
                child.material = flameMidShader;
                child.castShadow = false;
                child.receiveShadow = false;
                child.renderOrder = 11;
                return;
              }
              if (meshName.includes('Brazier_Flame_Outer') || mNameFirst.includes('Flame_Outer')) {
                child.material = flameOuterShader;
                child.castShadow = false;
                child.receiveShadow = false;
                child.renderOrder = 10;
                return;
              }
              if (meshName.includes('Embers_Logs') || mNameFirst.includes('Ember')) {
                child.material = charredEmberLogsShader;
                child.castShadow = false;
                child.receiveShadow = false;
                return;
              }

              // Only the central Obsidian Altar casts real-time directional shadows;
              // cathedral columns/walls/ceiling and twin braziers use baked 3D Chiaroscuro & BVH ray-traced AO
              // so they never project clipped or directional shadows across the floor.
              const isShadowCasterProp =
                meshName.includes('Obsidian_Altar') ||
                meshName.includes('Altar_Golden_Runes');

              const mats = Array.isArray(child.material) ? child.material : [child.material];
              for (const mat of mats) {
                if (!mat) continue;
                const mName = mat.name || '';
                const isAmberGlass =
                  mName.includes('Amber') ||
                  mName.includes('Narthex_Amber') ||
                  meshName.includes('Narthex_Amber');
                const isGlass =
                  isAmberGlass ||
                  mName.includes('Glass') ||
                  mName.includes('Lancet') ||
                  mName.includes('Rose') ||
                  meshName.includes('Glass') ||
                  meshName.includes('Window');
                const isRay = mName.includes('GodRay') || meshName.includes('GodRay');

                for (const texKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
                  if (mat[texKey]) {
                    mat[texKey].anisotropy = maxAniso;
                    mat[texKey].needsUpdate = true;
                  }
                }

                // Preserve native 1024x1024 GLB-baked textures before any look switching
                if (!mat.userData.origCaptured) {
                  mat.userData.origCaptured = true;
                  mat.userData.origMap = mat.map || null;
                  mat.userData.origNormalMap = mat.normalMap || null;
                  mat.userData.origRoughnessMap = mat.roughnessMap || null;
                  mat.userData.origEmissiveMap = mat.emissiveMap || null;
                }

                if (mat.normalMap && mat.normalScale) {
                  const isDoorMat = mName.includes('Oak') || mName.includes('Door') || meshName.includes('Door');
                  const nScale = isDoorMat ? 1.05 : 1.15;
                  mat.normalScale.set(nScale, nScale);
                }

                if (isAmberGlass) {
                  mat.vertexColors = false;
                  mat.color = new THREE.Color(0xffe6b8);
                  mat.emissive = new THREE.Color(0xffa033);
                  mat.emissiveIntensity = 2.45;
                  mat.roughness = 0.15;
                  mat.metalness = 0.0;
                  mat.side = THREE.DoubleSide;
                  child.castShadow = false;
                } else if (isGlass) {
                  mat.vertexColors = false;
                  mat.color = new THREE.Color(0xdbeeff);
                  mat.emissive = new THREE.Color(0x68a8ff);
                  mat.emissiveIntensity = 2.65;
                  mat.roughness = 0.15;
                  mat.metalness = 0.0;
                  mat.side = THREE.DoubleSide;
                  child.castShadow = false;
                } else if (isRay) {
                  child.visible = false;
                  child.castShadow = false;
                  child.receiveShadow = false;
                } else {
                  if (mat.map) {
                    mat.vertexColors = true;
                  }
                  child.castShadow = isShadowCasterProp;

                  // Register Wall, Column/Arch/Plinth, and Floor stone materials for live 6-look switching & Realism Shader
                  if (mName.includes('Floor') || mName.includes('Flagstone') || meshName.includes('Floor')) {
                    applyCathedralStoneRealismShader(mat, true);
                    if (!cathedralFloorMats.includes(mat)) cathedralFloorMats.push(mat);
                  } else if (
                    mName.includes('Column_Stone') ||
                    mName.includes('Tracery') ||
                    meshName.includes('Plinth') ||
                    meshName.includes('Tracery')
                  ) {
                    applyCathedralStoneRealismShader(mat, false);
                    if (!cathedralColumnMats.includes(mat)) cathedralColumnMats.push(mat);
                  } else if (
                    mName.includes('Gothic_Ashlar') ||
                    mName.includes('Ashlar') ||
                    mName.includes('Vault') ||
                    meshName.includes('Cathedral_Stone')
                  ) {
                    applyCathedralStoneRealismShader(mat, false);
                    if (!cathedralWallMats.includes(mat)) cathedralWallMats.push(mat);
                  }
                }
                mat.needsUpdate = true;
              }
            });

            // Initialize default Look 1/6 (Original Ashlar & Abbey Flagstone) on Wall/Column Stone and Floor Stone
            setWallStoneLook(0);
            setFloorStoneLook(0);
            scene.add(cathedralRoot);
            layered.markDirty();

            bumpProgress('Cathedral Architecture Loaded...');
            resolve();
          },
          (err) => {
            console.warn('Cathedral GLB load warning:', err);
            bumpProgress('Cathedral Loaded');
            resolve();
          }
        );
      });

      // 2. Load the piece models the pack declares (one per role, or one per role and colour)
      const templateCache = {};
      async function buildTemplate(type, pieceDef, modelName) {
        if (templateCache[modelName]) return templateCache[modelName];
        const gltf = await loadGltfModel(modelName, packAssetBase);
        const toRemove = [];
        gltf.scene.traverse((child) => {
          const nm = child.name || '';
          if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
            child.visible = false;
            toRemove.push(child);
          }
        });
        for (const rem of toRemove) {
          if (rem.parent) rem.parent.remove(rem);
        }
        const animations = gltf.animations || [];
        // Role→clip adapter: resolve each clip role once per template (PLAN §4.3).
        const clipNames = animations.map((a) => a.name);
        const clipMap = {};
        for (const role of [...REQUIRED_CLIP_ROLES, ...OPTIONAL_CLIP_ROLES]) {
          const resolved = resolveClipName(pieceDef || { clips: {} }, role, clipNames);
          if (resolved) clipMap[role] = resolved;
        }
        // Fit box (model units) so animal packs can be normalised to a height in board squares.
        const bbox = new THREE.Box3().setFromObject(gltf.scene);
        const tpl = {
          scene: gltf.scene,
          animations,
          clipMap,
          rig: pieceDef?.rig || 'statue',
          keepMaterials: Boolean(pieceDef?.keepMaterials),
          fitHeight: typeof pieceDef?.fitHeight === 'number' ? pieceDef.fitHeight : null,
          yawOffset: typeof pieceDef?.yawOffset === 'number' ? pieceDef.yawOffset : 0,
          bbox
        };
        templateCache[modelName] = tpl;
        return tpl;
      }
      for (const type of PIECE_TYPES) {
        const pieceDef = activePack?.pieces?.[type] || null;
        for (const color of ['w', 'b']) {
          const modelName = (pieceDef && modelNameFor(pieceDef, color)) || `${type}_white`;
          try {
            pieceTemplates[`${type}_${color}`] = await buildTemplate(type, pieceDef, modelName);
          } catch (err) {
            console.warn(`Piece load warning (${type}/${color}):`, err);
          }
        }
        bumpProgress(getTranslations(getCurrentLang()).loadingPiece(type));
      }
      assetApi = { buildTemplate, loadGltfModel, base: packAssetBase };
      // Scenery only, so the game does not wait for it.
      seaBiome?.populate((name) => loadGltfModel(name, `${packAssetBase}sea/`)).then(() => { renderer.shadowMap.needsUpdate = true; layered.markDirty(); });
      rivalProgress = sanitizeRivalProgress(activePack, loadRivalProgress());
      cosmetics = sanitizeCosmetics(activePack, loadSavedCosmetics(), unlockedItems());
      await ensureCosmeticAssets();

      document.getElementById('loading-overlay')?.classList.add('hidden');
    }

    // =========================================================================
    // Chess Game State, Complete Move Rules, and AI Engine
    // =========================================================================
    let boardState = Array.from({ length: 8 }, () => Array(8).fill(null));
    let currentTurn = 'w';
    // Rules authority (chess.js, PLAN §4.5 Phase 0b). boardState is the picture; the referee is the truth.
    const referee = new Referee();
    function syncRefereeFromBoard(turn) {
      referee.loadCells(boardState, turn, { fullmove: Math.floor(moveHistory.length / 2) + 1 });
    }
    let selectedSquare = null;
// Hand and brain: null = off; '' = waiting for the brain; else the piece type ('knight') the hand may pick up.
let handBrainKind = null;
// 둘이 한 왕국(CO-1): 둘이 한 편인 판이면 잡기 연출을 짧게(fxSettings().quick 와 같은 효과).
let teamGame = false;
// 시작 단계가 끝났는가(isStarted). 그 전에 세운 판은 시작 단계의 resetChessBoard 가 덮어쓴다.
let engineStarted = false;
    let validMoves = [];
    let isAnimatingMove = false;
    let gameOver = false;
    let capturedByWhite = 0;
    let capturedByBlack = 0;

    // Mode & Player Configuration
    let gameMode = 'single'; // 'single' | 'multi'
    let playerColor = 'w';   // 'w' | 'b' | 'spectator'
    let aiAutoPlay = true;
    let aiTimer = null;
    // DR-1c (2026-11-10): the AI's pause before it moves. Its search takes about 10 ms; the old fixed 540 ms was a fifth of
    // all the time the board was locked (tools/tempo_probe.mjs, docs/qa/2026-11-10-dr0.md). Long enough to see whose turn it is.
    const AI_DELAY_MS = 90;   // 250 → 90(11-19): 탐색은 10ms 안팎이라 나머지는 「생각하는 척」이었다
    // DR-1c: a tap on the board while a move is playing fast-forwards that move (time runs SKIP_SPEED times faster until it
    // lands) instead of jumping to the end, so the choreography's order — contact, fall, landing — stays the same.
    const SKIP_SPEED = 4;
    let skipFast = false;

    // Multiplayer State
    let roomCode = null;
    let playerToken = localStorage.getItem('wizard_chess_token') || '';
    let roomEventSource = null;
    let roomPollTimer = null;
    let appliedMoveSeq = 0;
    let appliedResetCount = 0;

    // Camera Animation & Telemetry State
    const cameraTelemetry = {
      lastAttackSamples: [],
      attackCount: 0,
      maxStepDelta: 0,
      columnDeflections: 0,
      minColumnClearance: Infinity,
      lastColumnClearance: Infinity
    };
    window.__wizardChessTelemetry = cameraTelemetry;

    let activeCamTransition = null; // { startPos, endPos, startTarget, endTarget, elapsed, duration }

    function flushOrbitControlsDamping() {
      const wasDamping = orbitControls.enableDamping;
      orbitControls.enableDamping = false;
      orbitControls.update();
      enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
      camera.lookAt(orbitControls.target);
      orbitControls.enableDamping = wasDamping;
    }

    function smoothCameraTo(targetPos, targetLookAt, duration = 0.75) {
      flushOrbitControlsDamping();
      const clampedPos = targetPos.clone();
      const clampedLook = targetLookAt.clone();
      enforceCathedralBoundsAndSolidColumns(clampedPos, clampedPos, clampedLook);
      activeCamTransition = {
        startPos: camera.position.clone(),
        endPos: clampedPos,
        startTarget: orbitControls.target.clone(),
        endTarget: clampedLook,
        elapsed: 0,
        duration: Math.max(0.05, duration)
      };
    }

    // White sits at +Z looking toward -Z, black at -Z looking toward +Z.
    // High enough that the near ranks do not hide the board; a narrow screen backs away until the board fits across it.
    const PORTRAIT_FIT_MAX = 2.15;
    const PORTRAIT_ASPECT = 0.8;        // 이보다 좁으면 세로 구도
    const PORTRAIT_PITCH_DEG = 56;      // 내려다보는 각(가로 구도는 약 37도)
    const PORTRAIT_SIDE_ROOM = 0.42;    // 판 양옆에 남기는 칸 수(끝 줄 말의 몸이 들어올 자리)
    const PORTRAIT_TARGET_Y = 0.25;
    // On a tall screen the picture rides up by this share of the height: the board leaves the sky and the room
    // under it holds the game strip (mission, move number). Picking still works, the offset is in the projection.
    const PORTRAIT_SHIFT = 0.07;
    function shiftPortraitView() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w / h < 1) camera.setViewOffset(w, h, 0, h * PORTRAIT_SHIFT, w, h);
      else camera.clearViewOffset();
    }
    shiftPortraitView();
    // 가로로 눕힌 폰(2026-11-14): 화면이 낮아 판이 높이에 묶인다. 예전 구도(37도)는 먼 줄 한 칸이 21px 이고 가까운 판 끝이 화면 밑으로 잘렸다.
    // 더 위에서(52도) 조금 물러나 보면 먼 줄이 25px 로 커지고 판이 화면 안에 다 들어온다. 책상 화면(높이 500px 이상)은 그대로다.
    const SHORT_VIEW_H = 500;
    const SHORT_PITCH_DEG = 52;
    const SHORT_DIST = 4.2;
    let viewH = window.innerHeight;     // resize 에서 「고치기 전 모양」과 견줄 수 있게 따로 들고 있는다
    function defaultCameraFor(color, aspect = camera.aspect, height = viewH) {
      const zSign = color === 'b' ? -1 : 1;
      if (aspect > 1.5 && height > 0 && height < SHORT_VIEW_H) {
        const pitch = THREE.MathUtils.degToRad(SHORT_PITCH_DEG);
        const target = new THREE.Vector3(0, 0.35, zSign * 0.04);
        return { target, pos: new THREE.Vector3(0, Math.sin(pitch) * SHORT_DIST, zSign * Math.cos(pitch) * SHORT_DIST).add(target) };
      }
      // 세로 화면(플레이 화면 개편 2026-11-13): 판은 너비에 묶인다. 예전 구도는 더 가까이 가서 a·h 줄의 말이 화면 밖으로 잘렸다.
      // 여덟 줄이 다 들어오는 거리까지 물러나고, 대신 더 위에서 내려다봐 칸의 세로 길이(누를 자리)를 키운다.
      if (aspect < PORTRAIT_ASPECT) {
        const pitch = THREE.MathUtils.degToRad(PORTRAIT_PITCH_DEG);
        const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect;
        const dist = Math.min((4 + PORTRAIT_SIDE_ROOM) * BOARD_SQ_SIZE / tanH + 4 * BOARD_SQ_SIZE * Math.cos(pitch), 16);
        const target = new THREE.Vector3(0, PORTRAIT_TARGET_Y, zSign * 0.02);
        return { target, pos: new THREE.Vector3(0, Math.sin(pitch) * dist, zSign * Math.cos(pitch) * dist).add(target) };
      }
      // A tall phone used to sit at the 2.35 cap, the board small under half a screen of sea. Closer there, and the
      // room under the board holds the game strip (mission round 2026-11-05, grok's cap, measured on a Z Flip5).
      const fit = THREE.MathUtils.clamp(1.25 / aspect, 1, aspect < 1 ? PORTRAIT_FIT_MAX : 2.35);
      const target = new THREE.Vector3(0, 0.72, zSign * 0.06);
      return { target, pos: new THREE.Vector3(0, 2.28 * fit, zSign * 3.04 * fit).add(target) };
    }

    function setCameraForSide(color, immediate = false) {
      const { target: desiredTarget, pos: desiredPos } = defaultCameraFor(color);
      if (immediate) {
        activeCamTransition = null;
        camera.position.copy(desiredPos);
        orbitControls.target.copy(desiredTarget);
        flushOrbitControlsDamping();
      } else {
        smoothCameraTo(desiredPos, desiredTarget, 0.8);
      }
    }

    const tintedMaterialCache = new Map();
    // 동물 말의 화면 다듬기(캐릭터 룩 A, 2026-11-14): 모델·텍스처는 그대로 두고 셰이더에 두 가지만 얹는다.
    //  · 채도 — 구운 색이 옅고 회색기가 돌아 카드 그림과 따로 논다. 텍스처 색의 채도를 올린다.
    //  · 테두리 빛 — 윤곽이 왕국색으로 물든다(백: 짙은 금빛, 흑: 밝은 보랏빛). 더하는 빛이 아니라 섞는 색이다 —
    //    크림색 백 말에 빛을 더하면 하얗게 날아가 오히려 덩어리가 된다(첫 시도). 백은 윤곽이 짙어져 또렷해지고, 흑은 밝아진다. 플레이어는 자기 말의 등만 보는데,
    //    등에는 얼굴도 표식도 없어 덩어리로 보였다. 윤곽에 빛이 돌면 한 마리씩 떨어져 보이고 어느 편인지도 뒤에서 읽힌다.
    // 재질을 새로 만들지 않고 팩의 재질을 그 자리에서 고친다(한 번만) — 드로우콜·재질 수는 그대로다.
    const animalLook = {
      sat: { value: 1.20 },
      rim: { value: 0.49 },
      w: { value: new THREE.Color(0.78, 0.49, 0.22) },
      b: { value: new THREE.Color(0.85, 0.92, 1.0) },   // 흑: 은빛(11-24 흑요석 — 백의 금빛과 바로 갈린다)
      // 몸 색조(냉정 평가 1단계, 11-19): 두 진영의 몸이 둘 다 크림색이라 「흑 말이 흑으로 안 읽힌다」(블라인드 비평 세 번).
      // 흑 왕국의 몸을 한 톤 낮춘다. 백은 그대로. 받침·띠·테두리 빛은 예전대로 편을 한 번 더 말한다.
      // 11-24 사용자 결정 「흑요석」: 남보라(0.53, 0.51, 0.8)가 칙칙하다 → 거의 검정 + 은빛 테두리. 색 견본 docs/qa/2026-11-24-black-tone(백과 차이 31 → 41).
      toneW: { value: new THREE.Color(1.02, 0.95, 0.87) },
      toneB: { value: new THREE.Color(0.3, 0.3, 0.35) }
    };
    function applyAnimalLook(mat, color) {
      if (!mat || !mat.isMeshStandardMaterial || mat.userData.animalLook) return mat;
      mat.userData.animalLook = color;
      const prev = mat.customProgramCacheKey?.bind(mat);
      mat.customProgramCacheKey = () => `${prev ? prev() : ''}|animal-look-3`;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uLookSat = animalLook.sat;
        shader.uniforms.uLookRim = animalLook.rim;
        shader.uniforms.uLookRimColor = animalLook[color === 'b' ? 'b' : 'w'];
        shader.uniforms.uLookTone = animalLook[color === 'b' ? 'toneB' : 'toneW'];
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uLookSat;\nuniform float uLookRim;\nuniform vec3 uLookRimColor;\nuniform vec3 uLookTone;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          { float lookLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = max(vec3(0.0), mix(vec3(lookLuma), diffuseColor.rgb, uLookSat)) * uLookTone; }`)
          .replace('#include <opaque_fragment>', `{ float lookFres = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
            outgoingLight = mix(outgoingLight, uLookRimColor, saturate(uLookRim * lookFres)); }
          #include <opaque_fragment>`);
      };
      mat.needsUpdate = true;
      return mat;
    }

    function getTintedMaterial(material, color, tintHex) {
      const key = `${material.uuid}|${color}`;
      let m = tintedMaterialCache.get(key);
      if (!m) {
        m = material.clone();
        if (m.color) m.color.multiply(new THREE.Color(tintHex));
        tintedMaterialCache.set(key, m);
      }
      return m;
    }

    // Captured animals play their death clip and sink away instead of shattering into stone.
    const fadingPieces = [];
    // A captured animal is bonked off the board, not killed: it wobbles, then bounces away to the side.
    // A taken animal reacts in its own way (meerkat spins away, kangaroo hops and sits, panda rolls, rhino topples,
    // tiger somersaults: src/fx/captureReaction.js, capture-matchup plan CX-2), then bounces off to its own side.
    // `dir` is the way the blow came (attacker -> taken piece); same 1.25 s as the old exit, so a game is no longer.
    const reactAxisTilt = new THREE.Vector3();
    const reactAxisRoll = new THREE.Vector3();
    const reactQ = new THREE.Quaternion();
    const reactQ2 = new THREE.Quaternion();
    const UP_AXIS = new THREE.Vector3(0, 1, 0);
    function retireAnimalPiece(piece, dir = null) {
      if (!piece || !piece.mesh) return;
      const start = piece.mesh.position.clone();
      const side = start.x <= 0 ? -1 : 1;
      let dx = dir?.x || 0;
      let dz = dir?.z || 0;
      const len = Math.hypot(dx, dz);
      if (len < 1e-6) { dx = side; dz = 0; } else { dx /= len; dz /= len; }
      // A meerkat is taken in about half of all captures, so each one this game reacts a little differently (CX-6).
      const variant = piece.type === 'pawn' ? referee.history().slice(0, -1).filter((m) => m.captured === 'p').length : 0;
      fadingPieces.push({
        piece, age: 0, start, endX: side * BOARD_SQ_SIZE * 5.4, spin: side * 7,
        dx, dz, baseQ: piece.mesh.quaternion.clone(), type: piece.type, variant
      });
    }
    const contactShadows = createContactShadows(scene, { surfaceY: BOARD_SURFACE_Y, size: BOARD_SQ_SIZE * 0.92, opacity: 0.3 });
    const shadowedMeshes = [];
    function stepContactShadows() {
      shadowedMeshes.length = 0;
      for (const row of boardState) {
        for (const p of row) {
          if (p?.mesh && p.rig !== 'statue') shadowedMeshes.push(p.mesh);
        }
      }
      // A piece bounced off the board is over the water by then, where a spot on the board's plane would hang in the air.
      for (const f of fadingPieces) {
        const { x, z } = f.piece.mesh.position;
        if (Math.max(Math.abs(x), Math.abs(z)) < BOARD_SQ_SIZE * 4) shadowedMeshes.push(f.piece.mesh);
      }
      contactShadows.update(shadowedMeshes, BOARD_SQ_SIZE);
    }
    // Lion roar (capture-matchup CX-4): pieces around the taken square sway outward, then settle back exactly.
    const roarSways = [];
    const roarAxis = new THREE.Vector3();
    const roarQ = new THREE.Quaternion();
    function settleRoarSways() {
      for (const w of roarSways) w.mesh.quaternion.copy(w.baseQ);
      roarSways.length = 0;
    }
    function startRoar(origin, skip) {
      settleRoarSways();
      for (const row of boardState) {
        for (const p of row) {
          if (!p?.mesh || p.rig === 'statue' || skip.includes(p)) continue;
          const ox = p.mesh.position.x - origin.x;
          const oz = p.mesh.position.z - origin.z;
          const dist = Math.round(Math.max(Math.abs(ox), Math.abs(oz)) / BOARD_SQ_SIZE);
          if (dist < 1 || dist > ROAR_REACH) continue;
          const len = Math.hypot(ox, oz) || 1;
          roarSways.push({ mesh: p.mesh, dist, age: 0, dx: ox / len, dz: oz / len, baseQ: p.mesh.quaternion.clone() });
        }
      }
      return roarSways.length;
    }
    function stepRoarSways(dt) {
      for (let i = roarSways.length - 1; i >= 0; i--) {
        const w = roarSways[i];
        w.age += dt;
        if (w.age >= ROAR_SEC) {
          w.mesh.quaternion.copy(w.baseQ);
          roarSways.splice(i, 1);
          continue;
        }
        // Same axis as a reaction's backward fall: positive leans away from the lion.
        roarAxis.set(w.dz, 0, -w.dx);
        roarQ.setFromAxisAngle(roarAxis, roarSway(w.dist, w.age));
        w.mesh.quaternion.copy(roarQ).multiply(w.baseQ);
      }
    }
    // 소라 릴의 파도타기(PP-1): 소라가 멈출 때마다 판 위 말들이 그쪽에서부터 차례로 폴짝 뛴다. 표적이 된 종류는 더 높이
    // 뛴다(뜨끔). 높이만 잠깐 더하고 정확히 제자리로 돌아온다 — 수가 움직이기 시작하면 바로 내려놓는다.
    const reelHops = [];   // { mesh, baseY, delay, age, amp }
    function settleReelHops() {
      for (const h of reelHops) h.mesh.position.y = h.baseY;
      reelHops.length = 0;
    }
    function startReelWave(origin, targetType) {
      let n = 0;
      for (const row of boardState) {
        for (const p of row) {
          if (!p?.mesh || p.rig === 'statue') continue;
          const riding = reelHops.find((h) => h.mesh === p.mesh);
          const baseY = riding ? riding.baseY : p.mesh.position.y;
          if (riding) reelHops.splice(reelHops.indexOf(riding), 1);
          p.mesh.position.y = baseY;
          const squares = Math.hypot(p.mesh.position.x - origin.x, p.mesh.position.z - origin.z) / BOARD_SQ_SIZE;
          reelHops.push({ mesh: p.mesh, baseY, delay: reelLib.waveDelay(squares), age: 0, amp: BOARD_SQ_SIZE * (p.type === targetType ? 0.42 : 0.16) });
          n += 1;
        }
      }
      return n;
    }
    function stepReelHops(dt) {
      if (!reelHops.length) return;
      if (isAnimatingMove) { settleReelHops(); return; }
      for (let i = reelHops.length - 1; i >= 0; i--) {
        const h = reelHops[i];
        h.age += dt;
        const u = (h.age - h.delay) / reelLib.WAVE_HOP_SEC;
        if (u >= 1) {
          h.mesh.position.y = h.baseY;
          reelHops.splice(i, 1);
          continue;
        }
        h.mesh.position.y = h.baseY + h.amp * reelLib.hopHeight(u);
      }
    }
    const REEL_TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
    /** 이번 판의 계약을 정하고 릴을 돌린다. `setId` 를 주면 그 세트(시험용). */
    function startContractReel(setId = null) {
      if (!shellReel) return null;   // 모듈을 아직 못 받았다
      // 계약은 판을 열 때 이미 정해져 있다(resetChessBoard). 릴은 공개만 한다. `setId` 는 시험용.
      if (setId && contractById(setId)) contract = contractById(setId);
      if (!contract) { contract = pickContract(Math.random(), contractStore.games); contractGames += 1; }
      settleReelHops();
      contractRevealed = [false, false, false];
      contractState = null;
      contractStageNow = 'open';
      sfx.play('reelRise');
      // 기계가 내려와 레버를 기다린다. 릴이 멈출 때마다: 소리, 판 너머에서 번지는 파도타기, 그 종류의 상대 말에 딱지.
      const far = (playerCamSide === 'b' ? 1 : -1) * BOARD_SQ_SIZE * 4.5;
      const offer = respinOffer();
      contractOffered = contractOffered || Boolean(offer);
      shellReel.play(contract, (i, goal) => {
        sfx.play(i === 2 ? 'reelFinal' : 'reelStop', 0, 1 + i * 0.06);
        startReelWave(new THREE.Vector3((i - 1) * BOARD_SQ_SIZE * 2.3, BOARD_SURFACE_Y, far), REEL_TYPE[goal.type]);
        contractRevealed[goal?.index ?? i] = true;     // 이 릴이 멈춘 순간부터 그 종류의 상대 말에 딱지가 붙는다(다시 돌린 뒤에는 릴 순서와 세트 순서가 다를 수 있다)
        refreshContract(false);
      }, { ...(offer ? { respin: offer } : {}), pot: contractStore.pot || 0 });
      window.dispatchEvent(new CustomEvent('contractrevealed', { detail: { gameId, setId: contract.id, goals: contract.goals } }));
      return contract.id;
    }
    // 잠그고 다시 돌리기(2단계): 첫 수 전에, 한 판에 한 번. 잭팟 판과 익히는 첫 두 판, 연습 문제에서는 없다.
    function respinOffer() {
      if (!contract || puzzle || dailyKey || contractRespun || isJackpot(contract) || contractStore.games < FIRST_GAMES || moveHistory.length) return null;   // 오늘의 계약은 모두 같은 세트라 다시 돌리지 않는다
      return { lockable: [0, 1, 2].map((i) => respinPool(contract, i).length > 0), pick: (lock) => respinContract(lock) };
    }
    /** 계약을 다시 뽑는다. `lock` 은 그대로 둘 목표 칸(없으면 셋 다). 바뀐 세트와 릴 차례를 돌려준다. */
    function respinContract(lock = null) {
      if (!contract || puzzle || contractRespun || gameOver || moveHistory.length) return null;
      const from = contract;
      const next = respinPick(from, lock, Math.random());
      if (!next) return null;
      const order = respinLayout(from, next, lock);
      contract = next;
      contractRespun = true;
      contractRevealed = [false, false, false];
      if (lock != null) contractRevealed[order[lock]] = true;   // 잠근 칸은 돌지 않는다 — 계속 보인다
      contractStageNow = 'open';
      refreshContract(false);
      try { window.dispatchEvent(new CustomEvent('contractrevealed', { detail: { gameId, setId: contract.id, goals: contract.goals, respun: true, from: from.id, lock } })); } catch (e) {}
      return { set: next, order };
    }
    // 조커 낙하를 말로 알린다: 떨어진 순간, 누가 올라섰는지, 몇 번 버텼는지. 상태가 바뀔 때만.
    function noteHill(announce) {
      const h = hillNow;
      const key = !h ? '' : `${gameId}:${h.sq}:${h.held ? h.held.color + h.held.count : '-'}:${h.winner || ''}`;
      if (key === hillNote) return;
      const first = !hillNote && Boolean(h);
      hillNote = key;
      if (!h || h.winner || !contractHud || !announce) return;
      const mine = h.held && h.held.color === playerColor;
      if (first || !h.held) {
        if (first) sfx.play('reelFinal', 0, 0.8);
        contractHud.hint(first ? 7 : 4, first ? `★ 조커 낙하! 빛나는 칸에 말을 올리고 상대 차례를 ${HILL_HOLD}번 버티면 승리(왕은 안 돼요)` : '★ 조커 칸이 비었어요 — 먼저 올라가세요!');
      } else {
        sfx.play('reelStop', 0, mine ? 1.3 : 0.75);
        contractHud.hint(4, mine ? `★ 내 말이 조커 칸에! 버팀 ${h.held.count}/${HILL_HOLD}` : `★ 상대가 조커 칸에! 버팀 ${h.held.count}/${HILL_HOLD} — 잡거나 쫓아내세요`);
      }
    }
    // 판 위 조커 표시: 칸에 깔린 고리, 하늘에서 내려오는 빛기둥, 말 머리 위에서 도는 별. 연장 동안에만 보인다(드로우콜 셋).
    // 첫 캡처에서 고리와 낮은 별이 앞줄 말에 가려 안 보였다 — 기둥과 높은 별로 어디서든 보이게 했다.
    function stepHillMark(dt) {
      const show = Boolean((contract || trioLab) && hillNow && !hillNow.winner && !gameOver);
      if (!show) { if (hillMark) hillMark.visible = false; return; }
      if (!hillMark) {
        hillMark = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(BOARD_SQ_SIZE * 0.3, BOARD_SQ_SIZE * 0.46, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.material.userData = { outlineParameters: { visible: false } };
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(BOARD_SQ_SIZE * 0.34, BOARD_SQ_SIZE * 0.4, BOARD_SQ_SIZE * 4, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.24, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        beam.position.y = BOARD_SQ_SIZE * 2;
        beam.material.userData = { outlineParameters: { visible: false } };
        beam.renderOrder = 13;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(BOARD_SQ_SIZE * 0.24, 0), new THREE.MeshBasicMaterial({ color: 0xfff6c8, fog: false, toneMapped: false }));
        star.material.userData = { outlineParameters: { visible: false } };
        ring.renderOrder = 14;
        hillMark.add(ring, beam, star);
        hillMark.userData = { ring, star, beam };
        scene.add(hillMark);
      }
      hillSpin += dt;
      const { r, c } = squareRC(hillNow.sq);
      const at = boardToWorld(r, c);
      const { ring, star, beam } = hillMark.userData;
      hillMark.visible = true;
      hillMark.position.set(at.x, BOARD_SURFACE_Y + BOARD_SQ_SIZE * 0.02, at.z);
      // 말이 올라서 있으면 별은 머리 위로, 고리는 버티는 색으로
      const taken = Boolean(hillNow.held);
      star.position.y = BOARD_SQ_SIZE * 1.9 + Math.sin(hillSpin * 2.6) * BOARD_SQ_SIZE * 0.08;
      beam.material.opacity = 0.2 + Math.sin(hillSpin * 3) * 0.06;
      beam.material.color.set(!taken ? 0xfff2a8 : hillNow.held.color === playerColor ? 0x9dffc4 : 0xffa58c);
      star.rotation.y = hillSpin * 2.2;
      ring.material.color.set(!taken ? 0xfff2a8 : hillNow.held.color === playerColor ? 0x7dffb0 : 0xff8a6b);
      ring.scale.setScalar(1 + Math.sin(hillSpin * 4) * 0.06);
    }
    /** 판 위에 남은 `color` 의 말 수(걸 수 있는지 볼 때). */
    function piecesLeft(color) {
      const out = { p: 0, n: 0, b: 0, r: 0, q: 0 };
      const letter = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q' };
      for (const p of boardState.flat()) if (p && p.color === color && letter[p.type]) out[letter[p.type]] += 1;
      return out;
    }
    /** 내가 지금 「셋 다 채우기」를 걸 수 있는가. */
    function wagerOpen() {
      if (!contract || puzzle || dailyKey || gameOver || !contractState || (playerColor !== 'w' && playerColor !== 'b')) return false;
      if (contractStore.games < FIRST_GAMES || !contractRevealed.every(Boolean)) return false;
      const other = playerColor === 'w' ? 'b' : 'w';
      return canWager(contract, contractState, playerColor, contractWager, piecesLeft(other));
    }
    /** 건다: 이제 양쪽 다 보석 셋을 채워야 이긴다(판 키우기). 내가 셋을 채워 이기면 도토리 세 배. */
    function declareWager() {
      if (!wagerOpen()) return false;
      contractWager = { w: true, b: true, by: playerColor };
      sfx.play('reelFinal', 0, 1.2);
      refreshContract(false);
      saveResume();
      try { window.dispatchEvent(new CustomEvent('contractwager', { detail: { gameId, setId: contract.id, color: playerColor, plies: moveHistory.length } })); } catch (e) {}
      return true;
    }
    // 계약 진도를 기보에서 다시 세고, 내 말이 노리는 상대 말을 다시 찾고, 막이 바뀌었으면 알린다.
    // 수가 판에 놓였을 때와 되돌렸을 때 부른다. `announce` 가 false 면 소리·글자 없이 상태만 맞춘다.
    function refreshContract(announce = true) {
      contractSig = `${gameId}:${moveHistory.length}`;
      contractHot.clear();
      contractGold.clear();
      contractDanger.clear();
      if (!contract) { contractState = null; contractStageNow = 'open'; contractGems = null; crownGems?.clear(); if (!trioLab) { hillNow = null; hillLeft = 0; hillNote = ''; } return; }
      const played = referee.history();
      const need = wagerNeed(contractWager);
      contractState = contractProgress(contract, played, need);
      if (gemLib && crownGems) {
        contractGems = gemLib.crownGemList(contract, played, need);
        crownGems.set(contractGems, {
          fly: announce, plies: played.length,
          pos: (sq) => { const { r, c } = squareRC(sq); const v = boardToWorld(r, c); v.y += BOARD_SQ_SIZE * 0.45; return v; },
          land: () => sfx.play('reelStop', 0, 1.25),
          need
        });
      }
      contractPliesLeft = Math.max(0, CONTRACT_PLY_LIMIT - played.length);
      // 조커 낙하: 상한을 넘겼으면 판정에게 연장인지 묻는다(표준 종료는 여기서 보지 않는다 — 조커 칸의 상태만 필요하다)
      const overtime = played.length >= CONTRACT_PLY_LIMIT && !puzzle ? contractVerdict(contract, played, {}, undefined, contractWager) : null;
      hillNow = overtime?.hill || null;
      hillLeft = hillNow && !overtime.over ? overtime.pliesLeft : 0;
      noteHill(announce);
      hudDirty = true;
      if (playerColor === 'w' || playerColor === 'b') {
        for (const sq of referee.threatened(playerColor === 'w' ? 'b' : 'w')) {
          const { r, c } = squareRC(sq);
          if (boardState[r]?.[c]) contractHot.add(boardState[r][c]);
        }
      }
      // 금빛 결정타 · 위험 방패: 내 차례에만, 심판이 센 합법 수로만.
      if ((playerColor === 'w' || playerColor === 'b') && referee.turn() === playerColor && !contractState.winner && !gameOver) {
        const pieceAt = (sq) => { const { r, c } = squareRC(sq); return boardState[r]?.[c] || null; };
        try {
          if (!puzzle || puzzle.hint) for (const m of finishersAt(referee.fen(), contract, contractState)) { const p = pieceAt(m.target); if (p) contractGold.add(p); }
          if (!puzzle) for (const sq of dangerSquares(referee.fen(), contract, contractState)) { const p = pieceAt(sq); if (p) contractDanger.add(p); }
        } catch (e) { /* 표시만 잃는다 */ }
      }
      const stage = contractStage(contractState);
      if (stage === contractStageNow) return;
      const from = contractStageNow;
      contractStageNow = stage;
      window.dispatchEvent(new CustomEvent('contractstage', { detail: { gameId, stage, from, w: contractState.w, b: contractState.b, winner: contractState.winner } }));
      if (!announce) return;
      const mid = new THREE.Vector3(0, BOARD_SURFACE_Y + BOARD_SQ_SIZE * 0.6, 0);
      if (stage === 'matchPoint' && from === 'open') {
        sfx.play('heartBeat');
        sfx.play('matchHush', 0.05);
      } else if (stage === 'finalPoint') {
        sfx.play('heartBeat', 0, 1.12);
        if (!finalPointShown) { finalPointShown = true; impactFx.label(mid, '결승점', 0.1); }
      } else if (stage === 'done') {
        impactFx.label(mid, '왕관 완성!', 0.1);
      }
    }
    // 매치 포인트 무대(⑤): 하늘과 바다 빛을 한 톤 낮춘다. 덜어 내는 연출 — 번쩍임도 되풀이 경고음도 없다.
    function applyStage() {
      const ocean = seaBiome?.ocean;
      if (!ocean) return;
      if (!stageBase || stageBase.ocean !== ocean) {
        stageBase = { ocean, horizon: ocean.water.uHorizon.value.clone(), sky: ocean.water.uSky.value.clone(), deep: ocean.water.uDeep.value.clone(), shallow: ocean.water.uShallow.value.clone(), zenith: ocean.sky ? ocean.sky.uZenith.value.clone() : null };
      }
      const k = stageMix * stageMix * (3 - 2 * stageMix);
      // 색은 선형 공간 값이다 — 0.4 를 덜면 화면(sRGB)에서는 약 20% 어둡다.
      ocean.water.uHorizon.value.copy(stageBase.horizon).multiplyScalar(1 - 0.3 * k);
      ocean.water.uSky.value.copy(stageBase.sky).multiplyScalar(1 - 0.3 * k);
      ocean.water.uDeep.value.copy(stageBase.deep).multiplyScalar(1 - 0.3 * k);
      ocean.water.uShallow.value.copy(stageBase.shallow).multiplyScalar(1 - 0.22 * k);
      if (stageBase.zenith) ocean.sky.uZenith.value.copy(stageBase.zenith).multiplyScalar(1 - 0.4 * k);
    }
    // 릴 없이 목표를 다 공개한다(릴이 돌기 전에 수를 뒀거나, 이어 하기로 판 중간에 돌아왔을 때).
    function revealContractNow() {
      if (!contract) return;
      contractRevealed = [true, true, true];
      refreshContract(false);
    }
    // HUD 를 지금 판에 맞춘다: 계약이 없으면 숨기고, 공개된 목표 칸을 드러내고, 진도가 바뀌었으면 다시 그린다.
    function syncContractHud(dt) {
      if (!contractHud) return;
      if (!contract) {
        if (hudGame) { contractHud.hide(); hudGame = 0; hudSet = null; }
        return;
      }
      const wide = camera.aspect > 1.05;
      if (hudGame !== gameId || hudSet !== contract) {
        contractHud.show(contract, playerColor, wide, dailyKey ? `오늘의 계약 ${dailyKey.slice(5).replace('-', '/')}` : RUNG_NAMES[contractRung]);
        hudGame = gameId;
        hudSet = contract;
        hudWide = wide;
        hudEnded = false;
        hudShown = [false, false, false];
        hudDirty = true;
      }
      for (let i = 0; i < 3; i++) {
        if (contractRevealed[i] && !hudShown[i]) {
          hudShown[i] = true;
          contractHud.reveal(i);
          // 셋이 다 드러난 순간 규칙 한 줄을 잠깐 — 처음 몇 판만(§4-2: 「한 번 나온다」)
          if (hudShown.every(Boolean) && !moveHistory.length) {
            // 잭팟 판(세 칸이 다 같은 말)은 규칙이 달라 보이므로 늘 한 줄로 알린다. 보통 판은 첫 세 판만.
            if (isJackpot(contract)) contractHud.hint(undefined, `🎰 잭팟 판! ${reelLib?.REEL_NAMES?.[contract.goals[0].type] || ''} ${contract.joker ? contract.goals[1].count : contract.goals[0].count + contract.goals[1].count}마리를 먼저 잡으면 승리${contract.joker ? '(조커 보석 ★ 하나는 받고 시작)' : ''} · 보상 2배`);
            else if (contractStore.games < 3) contractHud.hint();
          }
        }
      }
      if (hudWide !== wide) { hudWide = wide; contractHud.layout(wide); }
      if (hudDirty && contractState) {
        const canBet = wagerOpen();
        wagerSeen = wagerSeen || canBet;
        contractHud.update(contractState, hillNow ? hillLeft : contractPliesLeft, currentTurn, contractGems, { wagerOpen: canBet, hill: hillNow && !hillNow.winner ? { held: hillNow.held, need: HILL_HOLD } : null });
        hudDirty = false;
      }
      // 판이 끝나면 HUD 를 접고 종료 배너 안에 까닭과 최종 진도를 넣는다(IR-0). 되돌리면 다시 편다.
      const ended = Boolean(gameOver && lastContractEnd && lastContractEnd.gameId === gameId && contractState);
      if (ended !== hudEnded) {
        hudEnded = ended;
        if (ended) {
          const me = playerColor === 'b' ? 'b' : 'w';
          contractHud.finish({ reason: lastContractEnd.reason, result: lastContractEnd.result, mine: contractState[me], theirs: contractState[me === 'w' ? 'b' : 'w'], note: rungNote, coins: lastContractEnd.coins, jackpot: lastContractEnd.jackpot, respun: lastContractEnd.respun, wager: lastContractEnd.wager, pot: lastContractEnd.pot, carried: lastContractEnd.carried, lostPot: lastContractEnd.lostPot, work: lastContractEnd.work, daily: lastContractEnd.daily ? { ...lastContractEnd.daily, share: () => shareDaily() } : null, gems: contractGems, missed: missedOffer ? () => startMissed() : null });
        } else contractHud.resume(wide);
      }
      contractHud.tick(dt);
    }
    function stepContract(dt) {
      syncContractHud(dt);
      stepHillMark(dt);
      if (contract) {
        if (!isAnimatingMove && (contractWasAnimating || contractSig !== `${gameId}:${moveHistory.length}`)) refreshContract();
        contractWasAnimating = isAnimatingMove;
      }
      const wantOffer = Boolean(puzzleBar && contract && !puzzle && !contractStore.practice && !moveHistory.length && !gameOver && !reelPendingFor && !shellReel?.busy());   // 슬롯머신이 떠 있는 동안은 권하지 않는다
      // 계약전을 처음 여는 사람은 릴이 표적을 뽑은 뒤 연습 1번(한 수로 왕관 완성)으로 바로 들어간다 — 첫 보석을 30초 안에 본다(HK-2). 시험 스위치(?lab=contract)로 열면 예전처럼 권유만 뜬다.
      if (wantOffer && !autoPractice && labSwitch !== 'contract' && !contractStore.games && reelPendingFor === 0 && shellReel && !shellReel.busy() && !isAnimatingMove && !aiThinking && engineStarted) {
        autoPractice = true;
        // 판을 여는 길이 아직 바쁘면 실패한다(실제 브라우저에서 봄) — 잠깐 뒤에 다시, 여덟 번까지
        Promise.resolve(startPractice(0, true)).then((ok) => { if (!ok && (autoPracticeTries += 1) < 8) setTimeout(() => { autoPractice = false; }, 600); });
      }
      if (wantOffer !== offerOn) { offerOn = wantOffer; if (wantOffer) puzzleBar.offer(); else puzzleBar?.hideOffer(); }
      const want = contract && !gameOver && (contractStageNow === 'matchPoint' || contractStageNow === 'finalPoint') ? 1 : 0;
      if (stageMix !== want) {
        stageMix += Math.sign(want - stageMix) * Math.min(Math.abs(want - stageMix), dt / 1.2);
        applyStage();
      }
      const had = tagItems.length;
      tagItems.length = 0;
      const enemy = playerColor === 'w' ? 'b' : playerColor === 'b' ? 'w' : null;
      if (contract && contractState && enemy && !gameOver) {
        const open = openGoals(contract, contractState, playerColor).filter((g) => contractRevealed[g.index]);
        if (open.length) {
          for (const row of boardState) {
            for (const p of row) {
              if (!p?.mesh || p.color !== enemy || p.rig === 'statue') continue;
              const g = open.find((o) => REEL_TYPE[o.type] === p.type);
              if (!g) continue;
              const gold = contractGold.has(p);
              tagItems.push({ id: p.mesh.id, slot: gold ? 3 : g.index, type: gold ? 'gold' : g.type, x: p.mesh.position.x, y: p.mesh.position.y + (PIECE_HEIGHTS[p.type] || 0.45) + BOARD_SQ_SIZE * 0.1, z: p.mesh.position.z, hot: gold || contractHot.has(p) });
            }
          }
        }
      }
      if (contract && !gameOver) {
        for (const p of contractDanger) {
          if (!p?.mesh || p.rig === 'statue') continue;
          tagItems.push({ id: p.mesh.id, slot: 4, type: 'shield', x: p.mesh.position.x, y: p.mesh.position.y + (PIECE_HEIGHTS[p.type] || 0.45) + BOARD_SQ_SIZE * 0.1, z: p.mesh.position.z, hot: false });
        }
      }
      if (crownGems) {
        // 모듈을 늦게 받았으면 지금 센다
        if (contract && contractState && !contractGems) refreshContract(false);
        const showCrowns = Boolean(contract && contractState && contractRevealed.every(Boolean));
        for (const side of ['w', 'b']) {
          const k = showCrowns ? kingOf(side) : null;
          if (k?.mesh && k.rig !== 'statue') {
            const spot = crownSpot[side];
            spot.x = k.mesh.position.x; spot.y = k.mesh.position.y + PIECE_HEIGHTS.king; spot.z = k.mesh.position.z;
            crownKings[side] = spot;
          } else crownKings[side] = null;
        }
        if (showCrowns || crownWas) crownGems.update(dt, camera, crownKings);
        crownWas = showCrowns;
      }
      if (!bountyTags) return;
      if (tagItems.length) bountyTags.update(dt, camera, tagItems, stageMix);
      else if (had) bountyTags.clear();
    }
    function stepFadingPieces(dt) {
      for (let i = fadingPieces.length - 1; i >= 0; i--) {
        const f = fadingPieces[i];
        f.age += dt;
        const pose = reactionPose(f.type, f.age, f.variant);
        const mesh = f.piece.mesh;
        const px = f.start.x + f.dx * pose.back * BOARD_SQ_SIZE;
        const pz = f.start.z + f.dz * pose.back * BOARD_SQ_SIZE;
        mesh.position.set(
          px + (f.endX - px) * pose.toStorage,
          f.start.y + pose.up * BOARD_SQ_SIZE,
          pz
        );
        // Tilt falls backward, away from the blow (axis = up x dir); roll topples sideways (axis = dir).
        reactAxisTilt.set(f.dz, 0, -f.dx);
        reactAxisRoll.set(f.dx, 0, f.dz);
        const exitSpin = f.spin * Math.max(0, f.age - REACT_SEC);
        reactQ.setFromAxisAngle(reactAxisTilt, pose.tilt);
        reactQ2.setFromAxisAngle(reactAxisRoll, pose.roll);
        reactQ.multiply(reactQ2);
        reactQ2.setFromAxisAngle(UP_AXIS, pose.spin + exitSpin);
        reactQ.multiply(reactQ2);
        mesh.quaternion.copy(reactQ).multiply(f.baseQ);
        // The hit squash (impactFx.squash) owns the scale for its first 0.32 s; the shrink only starts near the end.
        if (pose.scale < 1) mesh.scale.setScalar(BOARD_SQ_SIZE * Math.max(0, pose.scale));
        if (f.age >= REACTION_TOTAL) {
          scene.remove(mesh);
          fadingPieces.splice(i, 1);
        }
      }
    }

    function instantiatePiece(type, color, r, c) {
      let look = lookFor(color, type);
      const slot = slotAt(color, type, r, c);
      if (slot && slotStages[slot] && look) look = { ...look, stage: slotStages[slot] };
      const tpl = (look && pieceTemplates[`${type}_${color}_${look.stage}`]) || pieceTemplates[`${type}_${color}`];
      let root;
      let mixer = null;
      const actions = {};

      if (tpl && tpl.scene) {
        const model = SkeletonUtils.clone(tpl.scene);
        const primaryMat = color === 'w' ? whitePieceMat : blackPieceMat;
        const tintHex = activePack?.teamTint?.[color];
        model.traverse((child) => {
          const nm = child.name || '';
          if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
            child.visible = false;
            return;
          }
          if (child.isMesh) {
            // keepMaterials (PLAN §4.3): animal packs ship their own PBR materials — never recolour them.
            if (!tpl.keepMaterials) {
              const mName = child.material?.name || '';
              if (mName.includes('Gold') || mName.includes('Trim') || mName.includes('Bronze') || mName.includes('Glow')) {
                child.material = goldTrimMat;
              } else if (mName.includes('Steel')) {
                child.material = forgedSteelMat;
              } else {
                child.material = primaryMat;
              }
            } else if (tintHex && child.material) {
              // Team readability tint: a per-side multiply on a cloned copy of the pack material.
              child.material = getTintedMaterial(child.material, color, tintHex);
            }
            if (tpl.keepMaterials && tpl.rig !== 'statue') applyAnimalLook(child.material, color);
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        mixer = new THREE.AnimationMixer(model);
        if (tpl.rig === 'statue') {
          root = model;
        } else {
          // Animal rigs: wrap so the engine's rotation.y (facing) and scale stay on the group while the
          // model inside is normalised (feet at y=0, centred, height = fitHeight squares, native yaw fixed).
          root = new THREE.Group();
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          tpl.bbox.getSize(size);
          tpl.bbox.getCenter(center);
          const s = tpl.fitHeight && size.y > 1e-6 ? tpl.fitHeight / size.y : 1;
          model.scale.setScalar(s);
          model.rotation.y = tpl.yawOffset;
          model.position.set(-center.x * s, -tpl.bbox.min.y * s, -center.z * s);
          // Staunton-style turned pedestal under the animal (2026-10-30, PLAN §2.2.4): reads as "a chess piece" at
          // a glance and carries the side colour (ivory / ebony). The animal stands on top of it.
          const ped = activePack?.pedestal;
          if (ped) {
            const base = makePedestal(ped, color);
            root.add(base);
            model.position.y += base.userData.height;
            const sr = base.userData.sideRing;
            if (sr) sideRings.slots.push({ root, mesh: sideRingMesh(sr.color, sr.R, sr.hex) });
            pedestals.slots.push({ root, base, mesh: pedestalInstanced(base.userData.geometryKey) });
          }
          root.add(model);
          root.userData.animalModel = model;
          if (look) attachTrinkets(model, tpl, look);
        }
        for (const clip of tpl.animations) {
          actions[clip.name] = mixer.clipAction(clip);
        }
        activeMixers.push(mixer);
      } else {
        root = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.14, 0.42, 16),
          color === 'w' ? whitePieceMat : blackPieceMat
        );
      }

      const worldPos = boardToWorld(r, c);
      root.position.copy(worldPos);
      const scale = BOARD_SQ_SIZE;
      root.scale.set(scale, scale, scale);
      // White (at +Z, r=6,7) faces -Z (Math.PI); Black (at -Z, r=0,1) faces +Z (0)
      root.rotation.y = color === 'w' ? Math.PI : 0;
      root.name = 'piece'; scene.add(root);

      const pieceObj = {
        type,
        color,
        r,
        c,
        mesh: root,
        mixer,
        actions,
        clipMap: (tpl && tpl.clipMap) || {},
        rig: (tpl && tpl.rig) || 'statue',
        currentAction: null,
        hasMoved: false
      };

      root.traverse((child) => {
        child.userData.piece = pieceObj;
      });

      playPieceClip(pieceObj, 'Idle', true, 0);
      return pieceObj;
    }


    // ---- Pedestal (Staunton base) -------------------------------------------------------------------------------
    const pedestalCache = {};
    // 받침(엔진 선택 계획서 §5 4~6일차): 선반 + 띠를 정점색 한 지오메트리·한 재질로 합쳐 기물당 2콜 → 1콜.
    // 바닥 링은 투명 재질이라 합칠 수 없어 진영별 InstancedMesh 하나로(32콜 → 2콜). 행렬은 매 프레임 기물 root 에서 받는다.
    const pedestalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0 });
    const sideRings = { meshes: {}, slots: [] };
    const SIDE_RING_CAP = 64;
    function sideRingMesh(color, R, hex) {
      const key = `${color}_${R}`;
      if (!sideRings.meshes[key]) {
        pedestalCache[`ring_${R}`] ||= new THREE.RingGeometry(R * 1.04, R * 1.24, 48).rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(hex), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false,
          polygonOffset: true, polygonOffsetFactor: -2
        });
        const im = new THREE.InstancedMesh(pedestalCache[`ring_${R}`], mat, SIDE_RING_CAP);
        im.count = 0;
        im.renderOrder = 1;
        im.frustumCulled = false;
        im.name = 'side-rings';
        scene.add(im);
        sideRings.meshes[key] = im;
      }
      return sideRings.meshes[key];
    }
    const ringLift = new THREE.Matrix4().makeTranslation(0, 0.004, 0);
    const ringTmp = new THREE.Matrix4();
    const ringZero = new THREE.Matrix4().makeScale(0, 0, 0);
    // 받침도 진영(모양)별 InstancedMesh 하나로 그린다(잡기 드로우콜 11-09: 32콜 → 2콜). 기물 아래의 받침 메시는 높이·행렬만
    // 주고 보이지 않는다. 그림자도 InstancedMesh 가 드리운다.
    const pedestals = { meshes: {}, slots: [] };
    function pedestalInstanced(key) {
      if (!pedestals.meshes[key]) {
        const im = new THREE.InstancedMesh(pedestalCache[key], pedestalMat, SIDE_RING_CAP);
        im.count = 0;
        im.frustumCulled = false;
        im.castShadow = true;
        im.receiveShadow = true;
        im.name = 'pedestals';
        scene.add(im);
        pedestals.meshes[key] = im;
      }
      return pedestals.meshes[key];
    }
    function syncPedestals() {
      for (const im of Object.values(pedestals.meshes)) im.count = 0;
      for (let i = pedestals.slots.length - 1; i >= 0; i--) {
        const slot = pedestals.slots[i];
        if (slot.root.parent !== scene || slot.base.parent !== slot.root) { pedestals.slots.splice(i, 1); continue; }
        const im = slot.mesh;
        if (im.count >= SIDE_RING_CAP) continue;
        slot.root.updateMatrixWorld();
        im.setMatrixAt(im.count++, slot.root.visible ? slot.base.matrixWorld : ringZero);
      }
      for (const im of Object.values(pedestals.meshes)) im.instanceMatrix.needsUpdate = true;
    }
    function syncSideRings() {
      syncPedestals();
      for (const im of Object.values(sideRings.meshes)) im.count = 0;
      for (let i = sideRings.slots.length - 1; i >= 0; i--) {
        const slot = sideRings.slots[i];
        if (slot.root.parent !== scene) { sideRings.slots.splice(i, 1); continue; }
        const im = slot.mesh;
        if (im.count >= SIDE_RING_CAP) continue;
        slot.root.updateMatrixWorld();
        ringTmp.multiplyMatrices(slot.root.matrixWorld, ringLift);
        im.setMatrixAt(im.count++, slot.root.visible ? ringTmp : ringZero);
      }
      for (const im of Object.values(sideRings.meshes)) im.instanceMatrix.needsUpdate = true;
    }
    function makePedestal(ped, color) {
      const R = typeof ped.radius === 'number' ? ped.radius : 0.36;
      const H = typeof ped.height === 'number' ? ped.height : 0.09;
      const hex = (color === 'w' ? ped.w : ped.b) || (color === 'w' ? '#efe4cf' : '#2a2420');
      const bandHex = color === 'w' ? ped.bandW : ped.bandB;
      const key = `merged_${R}_${H}_${hex}_${bandHex || ''}`;
      if (!pedestalCache[key]) {
        // profile (x = radius, y = height): wide foot, bead, cove, narrow top collar
        const pts = [
          [0, 0], [R, 0], [R, H * 0.18], [R * 0.96, H * 0.3], [R * 0.9, H * 0.36], [R * 0.93, H * 0.48],
          [R * 0.86, H * 0.6], [R * 0.74, H * 0.74], [R * 0.7, H * 0.86], [R * 0.74, H * 0.94], [R * 0.72, H], [0, H]
        ].map(([x, y]) => new THREE.Vector2(x, y));
        const paint = (geo, h) => {
          const col = new THREE.Color(h);
          const n = geo.attributes.position.count;
          const arr = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
          geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
          return geo;
        };
        const parts = [paint(new THREE.LatheGeometry(pts, 40), hex)];
        if (bandHex) {
          // The side colour as a painted band, so a piece's team reads against either square.
          parts.push(paint(new THREE.TorusGeometry(R * 0.98, R * 0.09, 8, 48).rotateX(Math.PI / 2).translate(0, H * 0.24, 0), bandHex));
        }
        const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()), false);
        parts.forEach((g) => g.dispose());
        pedestalCache[key] = merged;
      }
      const m = new THREE.Mesh(pedestalCache[key], pedestalMat);
      // Drawn by the per-shape InstancedMesh (pedestalInstanced); this one only carries the height and the matrix.
      m.visible = false;
      m.name = 'pedestal';
      m.userData.geometryKey = key;
      m.userData.height = H;
      // A flat ring of the side colour on the square: from the high default view the bases hide behind the
      // animals, but the ring still shows whose piece it is. Registered on the root by the caller (needs root).
      m.userData.sideRing = bandHex ? { color, R, hex: bandHex } : null;
      return m;
    }

    // ---- Appearance: stage templates, trinket templates, bone sockets -------------------------------------------
    async function ensureCosmeticAssets() {
      if (!activePack || !assetApi) return;
      const jobs = [];
      for (const color of ['w', 'b']) {
        for (const type of PIECE_TYPES) {
          const def = activePack.pieces?.[type];
          const look = lookFor(color, type);
          if (!def || !look) continue;
          for (const stage of new Set(Object.entries(slotStages).filter(([id]) => id[0] === color && slotRole(id) === type).map(([, st]) => st))) {
            const key = `${type}_${color}_${stage}`;
            if (!pieceTemplates[key]) {
              jobs.push(assetApi.buildTemplate(type, def, stageModelFor(def, stage, color))
                .then((t) => { pieceTemplates[key] = t; })
                .catch((e) => console.warn(`Look load warning (${key}):`, e)));
            }
          }
          const key = `${type}_${color}_${look.stage}`;
          if (!pieceTemplates[key]) {
            const name = stageModelFor(def, look.stage, color);
            jobs.push(assetApi.buildTemplate(type, def, name)
              .then((t) => { pieceTemplates[key] = t; })
              .catch((e) => console.warn(`Look load warning (${key}):`, e)));
          }
          for (const slot of ITEM_SLOTS) {
            const id = look[slot];
            if (id && itemTemplates[id] === undefined) jobs.push(loadItemTemplate(id));
          }
        }
      }
      await Promise.all(jobs);
    }

    const itemLoads = {};
    function loadItemTemplate(id) {
      if (itemLoads[id]) return itemLoads[id];
      const def = activePack?.items?.[id];
      if (!def || !assetApi) return Promise.resolve(null);
      itemLoads[id] = assetApi.loadGltfModel(def.model, assetApi.base).then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        itemTemplates[id] = { scene: gltf.scene, bbox: new THREE.Box3().setFromObject(gltf.scene), def };
        return itemTemplates[id];
      }).catch((e) => {
        console.warn(`Item load warning (${id}):`, e);
        itemTemplates[id] = null;
        return null;
      });
      return itemLoads[id];
    }

    // Sockets from the bind pose: vertices skinned mostly to Head give the head top and width; vertices skinned
    // mostly to Chest give the neck line. Computed once per template, in the template's model space.
    function computeSockets(tpl) {
      if (tpl.sockets !== undefined) return tpl.sockets;
      tpl.sockets = null;
      let skinned = null;
      tpl.scene.traverse((o) => { if (!skinned && o.isSkinnedMesh) skinned = o; });
      if (!skinned) return null;
      tpl.scene.updateMatrixWorld(true);
      const bones = skinned.skeleton.bones;
      const idx = (n) => bones.findIndex((b) => b.name === n);
      const iHead = idx('Head');
      const iChest = idx('Chest');
      if (iHead < 0 || iChest < 0) return null;
      const g = skinned.geometry;
      const pos = g.attributes.position;
      const si = g.attributes.skinIndex;
      const sw = g.attributes.skinWeight;
      const v = new THREE.Vector3();
      const headBox = new THREE.Box3();
      const chestPts = [];
      const weightOf = (i, bi) => {
        let w = 0;
        for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === bi) w += sw.getComponent(i, k);
        return w;
      };
      for (let i = 0; i < pos.count; i++) {
        const wh = weightOf(i, iHead);
        const wc = weightOf(i, iChest);
        if (wh < 0.6 && wc < 0.5) continue;
        v.fromBufferAttribute(pos, i);
        skinned.applyBoneTransform(i, v);          // rest pose as the bones see it (bind matrices are not identity)
        v.applyMatrix4(skinned.matrixWorld);
        if (wh >= 0.6) headBox.expandByPoint(v);
        else chestPts.push(v.clone());
      }
      if (headBox.isEmpty() || chestPts.length < 8) return null;
      let chestTop = -Infinity;
      let chestLow = Infinity;
      for (const p of chestPts) { chestTop = Math.max(chestTop, p.y); chestLow = Math.min(chestLow, p.y); }
      const ring = chestPts.filter((p) => p.y > chestTop - 0.25 * (chestTop - chestLow));
      const ringBox = new THREE.Box3().setFromPoints(ring);
      const hc = headBox.getCenter(new THREE.Vector3());
      const rc = ringBox.getCenter(new THREE.Vector3());
      // Chibi heads overhang the neck, so the neck trinket hangs on the front of the upper chest instead: the
      // frontmost (+Z = model forward) chest point in a band 10–35 % below the chest top.
      const span = chestTop - chestLow;
      const hangY = chestTop - 0.15 * span;
      const band = chestPts.filter((p) => Math.abs(p.y - hangY) < 0.06 * span);
      const frontZ = band.length ? Math.max(...band.map((p) => p.z)) : ringBox.max.z;
      const front = new THREE.Vector3(rc.x, hangY, frontZ);
      tpl.sockets = {
        dbg: { chestTop, chestLow, headMinY: headBox.min.y, headMaxY: headBox.max.y, n: chestPts.length },
        head: { bone: bones[iHead], at: new THREE.Vector3(hc.x, headBox.max.y, hc.z), width: headBox.max.x - headBox.min.x },
        // width = the chest band's x extent (the very top ring can be a handful of points); never under half a head
        neck: {
          bone: bones[iChest],
          at: new THREE.Vector3(rc.x, front.y, front.z),
          width: Math.max(
            band.length ? Math.max(...band.map((p) => p.x)) - Math.min(...band.map((p) => p.x)) : 0,
            ringBox.max.x - ringBox.min.x,
            0.5 * (headBox.max.x - headBox.min.x)
          )
        }
      };
      return tpl.sockets;
    }

    function attachTrinkets(model, tpl, look) {
      const sockets = computeSockets(tpl);
      if (!sockets) return;
      for (const slot of ITEM_SLOTS) {
        const id = look[slot];
        const item = id && itemTemplates[id];
        const sock = sockets[slot];
        if (!item || !sock) continue;
        let bone = null;
        model.traverse((o) => { if (!bone && o.isBone && o.name === sock.bone.name) bone = o; });
        if (!bone) continue;
        // head shape changes with the stage, so a face item can override its fit per stage
        const fit = { ...item.def.fit, ...item.def.fit?.byStage?.[look.stage] };
        const size = item.bbox.getSize(new THREE.Vector3());
        const center = item.bbox.getCenter(new THREE.Vector3());
        const inner = SkeletonUtils.clone(item.scene);   // safe for skinned trinkets too
        // origin: 'bottom' (hats, bows) sits on the anchor; 'center' (collars) is centred on it
        inner.position.set(-center.x, fit.origin === 'center' ? -center.y : -item.bbox.min.y, -center.z);
        // no shadow pass for trinkets: they are small and each one would add a draw call to the shadow map (§14.0)
        inner.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
        const holder = new THREE.Group();
        holder.name = `trinket_${slot}_${id}`;
        holder.add(inner);
        const w = sock.width;
        const at = fit.at || [0, 0, 0];
        const P = sock.at.clone().add(new THREE.Vector3(at[0] * w, at[1] * w, at[2] * w));
        const t = (fit.tilt || [0, 0, 0]).map((d) => THREE.MathUtils.degToRad(d));
        const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(t[0], t[1], t[2]));
        const S = ((fit.size || 0.5) * w) / Math.max(size.x, size.z, 1e-6);
        const want = new THREE.Matrix4().compose(P, Q, new THREE.Vector3(S, S, S));
        // bone-local = (bind-pose bone world)^-1 · wanted model-space transform
        const local = sock.bone.matrixWorld.clone().invert().multiply(want);
        local.decompose(holder.position, holder.quaternion, holder.scale);
        bone.add(holder);
      }
    }

    function rebuildAllPieces() {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.mesh) {
            scene.remove(p.mesh);
            if (p.mixer) {
              const i = activeMixers.indexOf(p.mixer);
              if (i >= 0) activeMixers.splice(i, 1);
            }
            const newInst = instantiatePiece(p.type, p.color, r, c);
            newInst.hasMoved = p.hasMoved;
            boardState[r][c] = newInst;
          }
        }
      }
      // 계약 표시(금빛 결정타·위험 방패·현상 딱지)는 말 객체를 기억한다 — 새 말로 다시 센다.
      // 안 하면 외형을 바꾼 뒤(게임을 켤 때 별빛 외형을 입힐 때 포함) 금빛이 사라졌다(IR-1 회귀, 2026-11-16).
      if (contract && contractState) refreshContract(false);
    }

    async function setCosmetics(next) {
      cosmetics = sanitizeCosmetics(activePack, next, unlockedItems(), stageCaps());
      saveCosmetics();
      await ensureCosmeticAssets();
      rebuildAllPieces();
      try { window.dispatchEvent(new CustomEvent('cosmeticschange', { detail: getCosmetics() })); } catch (e) {}
      return getCosmetics();
    }

    function getCosmetics() {
      return JSON.parse(JSON.stringify(cosmetics));
    }

    function getRivalCatalog() {
      const rivals = activePack?.rivals;
      if (!rivals?.length) return null;
      return {
        active: activeRivalId,
        unlocked: rivalProgress.unlocked.slice(),
        wins: { ...rivalProgress.wins },
        items: activePack.items,
        rivals: rivals.map(({ id, name, blurb, rewards, stage, style }) => ({ id, name, blurb, rewards, stage: stage || null, style: style || null })),
        freePlay: { ...freePlay }
      };
    }

    function notifyRivalChange() {
      try { window.dispatchEvent(new CustomEvent('rivalchange', { detail: getRivalCatalog() })); } catch (e) {}
    }

    async function startRival(id) {
      if (id && !(activePack?.rivals || []).some((r) => r.id === id)) return false;
      if (gameMode !== 'single') return false;
      activeRivalId = id || null;
      await ensureCosmeticAssets();
      resetChessBoard(true);
      if (activeRivalId) playRivalEntrance();
      notifyRivalChange();
      return true;
    }

    // Desire plan D4: a rival walks on. Its pieces drop onto their squares, then yours, all inside two seconds, and the
    // card (RivalEntrance) says what it wears that you have not got. A move or the skip button lands everything at once.
    const ENTRANCE_DROP = 1.4;      // height the pieces fall from
    const ENTRANCE_FALL = 0.3;      // seconds one piece takes to land
    const ENTRANCE_STEP = 0.045;    // seconds between pieces: 32 pieces land in about 1.7 s
    function playRivalEntrance() {
      const show = rivalShowcase(activePack, activeRivalId, rivalProgress.unlocked, rivalProgress.wins, stageCaps()[playerColor] || {});
      try { window.dispatchEvent(new CustomEvent('rivalentrance', { detail: show })); } catch (e) {}
      entranceDrops = [];
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const them = rivalColor();
      // The rival comes first, back rank before pawns; then the player's side the same way.
      const rows = them === 'b' ? [0, 1, 7, 6] : [7, 6, 0, 1];
      for (const r of rows) {
        for (let c = 0; c < 8; c++) {
          const mesh = boardState[r][c]?.mesh;
          if (!mesh) continue;
          entranceDrops.push({ mesh, y: mesh.position.y, delay: entranceDrops.length * ENTRANCE_STEP });
          mesh.position.y += ENTRANCE_DROP;
          mesh.visible = false;
        }
      }
      entranceT = 0;
    }
    function stepEntrance(dt) {
      if (isAnimatingMove) return landEntrance();
      entranceT += dt;
      let falling = false;
      for (const d of entranceDrops) {
        const k = Math.min(1, Math.max(0, (entranceT - d.delay) / ENTRANCE_FALL));
        d.mesh.visible = entranceT >= d.delay;
        d.mesh.position.y = d.y + ENTRANCE_DROP * (1 - k * k);
        if (k < 1) falling = true;
      }
      renderer.shadowMap.needsUpdate = true;
      if (!falling) entranceDrops = [];
    }
    function landEntrance() {
      for (const d of entranceDrops) {
        d.mesh.visible = true;
        d.mesh.position.y = d.y;
      }
      entranceDrops = [];
      renderer.shadowMap.needsUpdate = true;
    }

    // The won trinket comes off the rival piece that wore it and lands on the banner line (desire plan D4).
    function flyTrophy(target, itemId, label) {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || typeof target.animate !== 'function') return;
      const role = rivalWearer(activePack, activeRivalId, itemId);
      let from = null;
      for (const type of [role, 'king']) {
        for (let r = 0; r < 8 && !from; r++) {
          for (let c = 0; c < 8 && !from; c++) {
            const p = boardState[r][c];
            if (p?.mesh && p.color === rivalColor() && p.type === type) from = p.mesh.position.clone();
          }
        }
        if (from) break;
      }
      let sx = window.innerWidth / 2;
      let sy = window.innerHeight * 0.15;
      if (from) {
        from.y += 0.45;
        const at = from.project(camera);
        sx = ((at.x + 1) / 2) * window.innerWidth;
        sy = ((1 - at.y) / 2) * window.innerHeight;
      }
      const chip = document.createElement('div');
      chip.className = 'trophy-fly';
      chip.textContent = `🎁 ${label}`;
      document.body.appendChild(chip);
      target.style.visibility = 'hidden';
      requestAnimationFrame(() => {
        const box = target.getBoundingClientRect();
        const tx = box.left + box.width / 2;
        const ty = box.top + box.height / 2;
        const at = (x, y, s) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
        const anim = chip.animate([
          { transform: at(sx, sy, 0.5), opacity: 0 },
          { transform: at(sx, sy - 70, 1.2), opacity: 1, offset: 0.3 },
          { transform: at(tx, ty, 1), opacity: 1 }
        ], { duration: 1100, easing: 'cubic-bezier(.3,.7,.3,1)' });
        anim.onfinish = () => {
          chip.remove();
          target.style.visibility = '';
          target.classList.add('landed');
        };
      });
    }

    // Paid at mate, worn from the next game: rebuilding now would cut the kneel and cheer short.
    function awardRivalWin(winnerColor) {
      const rival = activeRival();
      if (!rival || rivalPaid || scriptedGameActive || gameMode !== 'single' || winnerColor !== playerColor) return;
      rivalPaid = true;
      rivalProgress.wins[rival.id] = (rivalProgress.wins[rival.id] || 0) + 1;
      const itemId = nextRivalReward(activePack, rival.id, rivalProgress.unlocked);
      lastTrophy = null;
      if (itemId) {
        rivalProgress.unlocked.push(itemId);
        const role = trophyRole(activePack, cosmetics[playerColor], itemId, lastMoverType);
        if (role) {
          cosmetics[playerColor][role][activePack.items[itemId].slot] = itemId;
          saveCosmetics();
          ensureCosmeticAssets();
        }
        lastTrophy = { item: itemId, role, name: activePack.items[itemId].name };
      }
      saveRivalProgress();
      notifyRivalChange();
    }

    function getLookCatalog() {
      if (!activePack) return null;
      const open = unlockedItems();
      const roles = {};
      const ids = stageIds(activePack);
      for (const type of PIECE_TYPES) {
        const def = activePack.pieces?.[type];
        roles[type] = { slots: slotsFor(def), stages: ids.filter((id, i) => i === 0 || def?.stages?.[id]) };
      }
      return { stages: activePack.looks?.stages || [], note: activePack.looks?.note || null, items: Object.fromEntries(Object.entries(activePack.items || {}).filter(([id]) => !open || open.includes(id))), roles };
    }


    // ---- Promotion chooser (PLAN §14.0 (a): auto-queen by default, under-promotion in one tap) -------------------
    let promotionPickerOpen = false;
    const PROMO_SPECIES_KO = { lion: '사자', tiger: '호랑이', rhino: '코뿔소', panda: '판다', kangaroo: '캥거루', meerkat: '미어캣', fox: '여우' };
    function showPromotionPicker(color, onPick) {
      const roles = [['queen', '♛', '퀸', 'Q'], ['rook', '♜', '룩', 'R'], ['bishop', '♝', '비숍', 'B'], ['knight', '♞', '나이트', 'N']];
      const AUTO_MS = 2500;
      promotionPickerOpen = true;
      const wrap = document.createElement('div');
      wrap.className = 'promo-picker';
      wrap.id = 'promo-picker';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-label', '승급할 기물 고르기');
      const title = document.createElement('div');
      title.className = 'promo-title';
      title.textContent = '승급 — 고르지 않으면 퀸';
      wrap.appendChild(title);
      const row = document.createElement('div');
      row.className = 'promo-row';
      wrap.appendChild(row);
      const bar = document.createElement('div');
      bar.className = 'promo-bar';
      const fill = document.createElement('div');
      fill.className = 'promo-bar-fill';
      fill.style.animationDuration = `${AUTO_MS}ms`;
      bar.appendChild(fill);
      wrap.appendChild(bar);
      let done = false;
      const finish = (role) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        window.removeEventListener('keydown', onKey, true);
        wrap.remove();
        promotionPickerOpen = false;
        onPick(role);
      };
      for (const [role, glyph, ko, key] of roles) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `promo-btn${role === 'queen' ? ' default' : ''}`;
        b.dataset.role = role;
        const model = activePack?.pieces?.[role] ? modelNameFor(activePack.pieces[role], color) : '';
        const species = PROMO_SPECIES_KO[(model || '').replace(/_[wb]$/, '').replace(/_s\d.*$/, '')] || '';
        b.innerHTML = `<span class="promo-glyph">${glyph}</span><span>${ko}</span>${species ? `<small>${species}</small>` : ''}<kbd>${key}</kbd>`;
        b.addEventListener('click', (e) => { e.stopPropagation(); finish(role); });
        row.appendChild(b);
      }
      const onKey = (e) => {
        const k = e.key.toLowerCase();
        const hit = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight', enter: 'queen' }[k];
        if (hit) { e.preventDefault(); e.stopPropagation(); finish(hit); }
      };
      window.addEventListener('keydown', onKey, true);
      const timer = setTimeout(() => finish('queen'), AUTO_MS);
      document.body.appendChild(wrap);
    }

    // Exact per-piece Attack keyframe synchronization (24 fps Blender clips, zero overhead suspension freeze):
    // - All 6 pieces wind up smoothly through Frame 8..10 (0.29s..0.38s), launch their weapon strike at Frame 9..10 (0.35s..0.38s),
    //   make physical weapon contact at Frame 15 (0.58s..0.60s), and drive through the opponent at Frame 19.5..20 (0.76s..0.79s) before shatter burst!
    const ATTACK_SYNC_PROFILES = {
      pawn:   { timeScale: 1.15, swingStartClip: 0.36, contactClip: 0.60, blowClip: 0.78, maxLunge: 0.095 },
      king:   { timeScale: 1.10, swingStartClip: 0.34, contactClip: 0.56, blowClip: 0.75, maxLunge: 0.080 },
      queen:  { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 },
      rook:   { timeScale: 1.06, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.055 },
      knight: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.060 },
      bishop: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 }
    };

    function playPieceClip(piece, clipKeyword, loop = true, fadeSeconds = 0.18) {
      if (!piece || !piece.actions) return;
      const lowerKw = clipKeyword.toLowerCase();
      // Pack adapter first (clip role → actual clip name), then the legacy substring match.
      const mapped = piece.clipMap && piece.clipMap[lowerKw];
      const key = (mapped && piece.actions[mapped]) ? mapped : Object.keys(piece.actions).find((k) =>
        k.toLowerCase().includes(lowerKw)
      );
      if (!key) return;
      const nextAction = piece.actions[key];
      const isIdle = lowerKw.includes('idle');
      const isAttack = lowerKw.includes('attack');
      if (piece.currentAction && piece.currentAction !== nextAction) {
        piece.currentAction.fadeOut(fadeSeconds);
      }
      nextAction.reset();
      nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      nextAction.clampWhenFinished = !loop;
      if (isAttack) {
        const prof = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
        nextAction.timeScale = prof.timeScale;
      } else {
        // Deliberate, weighty stone stride and idle breathing (another 10% slower than 0.90)
        nextAction.timeScale = 0.81;
      }
      if (isIdle && (!fadeSeconds || fadeSeconds <= 0.01)) {
        // Stagger initial idle phase per board square so the 32 pieces breathe organically out of lockstep
        nextAction.time = ((piece.r * 5 + piece.c * 3) % 16) * 0.11;
      }
      nextAction.fadeIn(fadeSeconds).play();
      piece.currentAction = nextAction;
      if (piece.mixer) {
        piece.mixer.update(0.016);
      }
      renderer.shadowMap.needsUpdate = true;
    }

    // Short one-off acts that play over the board and never hold up a move.
    const IDLE_FLOURISH_MIN = 9;
    const IDLE_FLOURISH_SPREAD = 8;
    const PAWN_LOOKOUT_CHANCE = 0.3;
    const flourishes = [];
    let idleFlourishIn = IDLE_FLOURISH_MIN;

    function playFlourish(piece, role) {
      const name = piece?.clipMap?.[role];
      const action = name && piece.actions?.[name];
      if (!action) return false;
      clearFlourish(piece);
      playPieceClip(piece, role, false, 0.16);
      flourishes.push({ piece, left: action.getClip().duration / action.timeScale });
      return true;
    }

    function clearFlourish(piece) {
      const i = flourishes.findIndex((f) => f.piece === piece);
      if (i >= 0) flourishes.splice(i, 1);
    }

    function stepFlourishes(dt) {
      for (let i = flourishes.length - 1; i >= 0; i--) {
        const f = flourishes[i];
        f.left -= dt;
        if (f.left <= 0) {
          flourishes.splice(i, 1);
          playPieceClip(f.piece, 'Idle', true, 0.2);
        }
      }
      if (isAnimatingMove || gameOver || flourishes.length) return;
      idleFlourishIn -= dt;
      if (idleFlourishIn > 0) return;
      idleFlourishIn = IDLE_FLOURISH_MIN + Math.random() * IDLE_FLOURISH_SPREAD;
      const pieces = boardState.flat().filter((p) => p && p.rig !== 'statue');
      const piece = pieces[Math.floor(Math.random() * pieces.length)];
      if (piece) playFlourish(piece, piece.type === 'pawn' && Math.random() < 0.5 ? 'lookout' : 'yawn');
    }

    function clearAllPieces() {
      flourishes.length = 0;
      signatureFx.clear();
      clearFinisherFx();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] && boardState[r][c].mesh) {
            scene.remove(boardState[r][c].mesh);
          }
          boardState[r][c] = null;
        }
      }
      activeMixers.length = 0;
    }

    // Scripted Chess Notation & Step-Through Choreography State (Features 3a, 3b, 3c)
    let scriptedGameActive = false;
    let scriptDeviated = false;
    let scriptMoves = [];
    let scriptCursor = 0;
    let moveHistory = [];
    let preMoveHighlightTask = null;
    let activeDuelSavedCam = null;
    let checkmateState = {
      active: false,
      bannerVisible: false,
      defeatedColor: null,
      winnerColor: null,
      kingFallAngleDeg: 0,
      phase: 'none'
    };

    function clearCheckmateSequence() {
      checkmateState.active = false;
      document.body.classList.remove('checkmate-in-progress');
      checkmateState.bannerVisible = false;
      checkmateState.defeatedColor = null;
      checkmateState.winnerColor = null;
      checkmateState.kingFallAngleDeg = 0;
      checkmateState.phase = 'none';
      drawBannerShown = false;
      const overlay = document.getElementById('checkmate-overlay');
      if (overlay) {
        overlay.classList.remove('visible');
      }
    }

    function captureBoardSnapshot() {
      return {
        fen: referee.fen(),
        currentTurn,
        gameOver,
        capturedByWhite,
        capturedByBlack,
        scriptCursor,
        scriptedGameActive,
        scriptDeviated,
        cells: boardState.map((row) =>
          row.map((p) => (p ? { type: p.type, color: p.color, hasMoved: Boolean(p.hasMoved) } : null))
        )
      };
    }

    function restoreBoardSnapshot(snap, { keepReferee = false } = {}) {
      if (!snap) return false;
      clearPremove();   // DR-2a: a premove belongs to the position it was made in
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
        dropAiThought();
      }
      preMoveHighlightTask = null;
      activeMoveTweens.length = 0;
      clearCheckmateSequence();
      for (const d of shatterDebris) {
        if (d.mesh) scene.remove(d.mesh);
      }
      shatterDebris.length = 0;
      impactFlashLight.intensity = 0;
      impactFlashLight.visible = false;
      if (activeDuelSavedCam) {
        camera.position.copy(activeDuelSavedCam.pos);
        orbitControls.target.copy(activeDuelSavedCam.target);
        activeDuelSavedCam = null;
      }
      orbitControls.enabled = true;
      orbitControls.update();

      clearAllPieces();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      isAnimatingMove = false;
      currentTurn = snap.currentTurn;
      gameOver = snap.gameOver;
      capturedByWhite = snap.capturedByWhite;
      capturedByBlack = snap.capturedByBlack;
      if (typeof snap.scriptCursor === 'number') {
        scriptCursor = snap.scriptCursor;
      }
      if (typeof snap.scriptedGameActive === 'boolean') {
        scriptedGameActive = snap.scriptedGameActive;
      }
      if (typeof snap.scriptDeviated === 'boolean') {
        scriptDeviated = snap.scriptDeviated;
      }

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = snap.cells[r][c];
          if (cell) {
            const inst = instantiatePiece(cell.type, cell.color, r, c);
            inst.hasMoved = Boolean(cell.hasMoved);
            boardState[r][c] = inst;
          }
        }
      }
      if (keepReferee) {
        // The referee already stepped back with its history intact; loading a position would wipe the moves.
      } else if (snap.fen) {
        try {
          referee.load(snap.fen);
        } catch (e) {
          syncRefereeFromBoard(currentTurn);
        }
      } else {
        syncRefereeFromBoard(currentTurn);
      }

      syncLastMoveMark();
      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      return true;
    }

    // `announce` is false only on a start that is about to resume a saved game: no new game begins.
    function resetChessBoard(orientCamera = true, preserveScript = false, announce = true) {
      puzzle = null;
      missedOffer = null;
      puzzleBar?.hide();
      rivalPaid = false;
      entranceDrops = [];
      gameReported = false;
      lastMoveMark.visible = false;
      gameId = (gameId + 1) >>> 0;
      clearPremove();   // DR-2a: a new game starts with no premove (the AI may be thinking with no timer pending)
      if (announce) window.dispatchEvent(new CustomEvent('gamestarted', { detail: { gameId, rivalId: activeRivalId, color: playerColor, online: gameMode === 'multi', contract: Boolean(contractLab && gameMode === 'single' && !scriptedGameActive && (playerColor === 'w' || playerColor === 'b')), ...(slotLab ? { lab: trioLab ? 'trio' : 'summon' } : {}) } }));   // 계약은 바로 아래에서 같은 조건으로 정해진다
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
        dropAiThought();
      }
      preMoveHighlightTask = null;
      activeMoveTweens.length = 0;
      clearCheckmateSequence();
      if (activeDuelSavedCam) {
        camera.position.copy(activeDuelSavedCam.pos);
        orbitControls.target.copy(activeDuelSavedCam.target);
        activeDuelSavedCam = null;
      }
      orbitControls.enabled = true;
      clearAllPieces();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      currentTurn = 'w';
      isAnimatingMove = false;
      gameOver = false;
      capturedByWhite = 0;
      capturedByBlack = 0;
      moveHistory = [];
      scriptDeviated = false;
      if (!preserveScript) {
        scriptCursor = 0;
      }

      if (slotLab && gameMode === 'single' && !scriptedGameActive) {
        if (trioLab) setupTrioBoard();
        else setupSummonBoard();
      } else {
        const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
        for (let c = 0; c < 8; c++) {
          boardState[7][c] = instantiatePiece(backRow[c], 'w', 7, c);
          boardState[6][c] = instantiatePiece('pawn', 'w', 6, c);
          boardState[1][c] = instantiatePiece('pawn', 'b', 1, c);
          boardState[0][c] = instantiatePiece(backRow[c], 'b', 0, c);
        }
        referee.reset();
      }
      saveResume();

      if (orientCamera) {
        const viewSide = playerColor === 'b' ? 'b' : 'w';
        playerCamSide = viewSide;
        setActiveCamButton('btn-cam-player');
        setCameraForSide(viewSide, false);
      }

      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      maybeScheduleAIMove();
      // 소라 릴(PP-1): 새 판이면 잠시 뒤에 튼다. 그 사이 이어 하기가 수를 되살리면(판 중간) 틀지 않는다.
      settleReelHops();
      // 계약은 판을 여는 순간 정해진다(릴은 공개만 한다) — 릴이 돌기 전에 둔 수에도 같은 규칙이 걸린다.
      const contractGame = contractLab && announce && gameMode === 'single' && !scriptedGameActive && (playerColor === 'w' || playerColor === 'b');
      contract = contractGame ? pickContract(Math.random(), contractStore.games) : null;
      if (contract) contractGames += 1;
      contractRung = contractStore.rung;
      // 오늘의 계약: 세트는 날짜에서, 상대는 누구에게나 같은 칸(계약을 다 아는 상대)
      dailyKey = contractGame && dailyPending ? dailyPending : null;
      dailyPending = null;
      if (dailyKey) { contract = dailySet(dailyKey); contractRung = RUNG_FULL; }
      rungNote = '';
      oopsKey = '';
      contractState = null;
      contractGems = null;
      crownGems?.clear();
      contractStageNow = 'open';
      contractRevealed = [false, false, false];
      contractRespun = false;
      contractOffered = false;
      contractWager = { w: false, b: false };
      wagerSeen = false;
      hillNow = null;
      hillLeft = 0;
      hillNote = '';
      contractHot.clear();
      finalPointShown = false;
      contractPliesLeft = CONTRACT_PLY_LIMIT;
      lastContractEnd = null;
      reelPendingFor = contract ? gameId : 0;
      reelPendingAge = 0;
      shellReel?.cancel();          // 앞 판의 슬롯머신이 떠 있으면 치운다
    }

    // =========================================================================
    // Legal Chess Move Generation (Including Check Filtering)
    // =========================================================================
    function getPseudoMovesForPiece(r, c, board = boardState) {
      const piece = board[r][c];
      if (!piece) return [];
      const moves = [];
      const { type, color } = piece;
      const dir = color === 'w' ? -1 : 1;

      const inBounds = (nr, nc) => nr >= 0 && nr < 8 && nc >= 0 && nc < 8;
      const addMove = (nr, nc) => {
        if (!inBounds(nr, nc)) return false;
        const target = board[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc, capture: false });
          return true;
        } else if (target.color !== color) {
          moves.push({ r: nr, c: nc, capture: true });
          return false;
        }
        return false;
      };

      if (type === 'pawn') {
        if (inBounds(r + dir, c) && !board[r + dir][c]) {
          moves.push({ r: r + dir, c, capture: false });
          const startRow = color === 'w' ? 6 : 1;
          if (r === startRow && !board[r + dir * 2][c]) {
            moves.push({ r: r + dir * 2, c, capture: false });
          }
        }
        for (const dc of [-1, 1]) {
          if (inBounds(r + dir, c + dc)) {
            const target = board[r + dir][c + dc];
            if (target && target.color !== color) {
              moves.push({ r: r + dir, c: c + dc, capture: true });
            }
          }
        }
      } else if (type === 'knight') {
        const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        for (const [dr, dc] of jumps) addMove(r + dr, c + dc);
      } else if (type === 'king') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr !== 0 || dc !== 0) addMove(r + dr, c + dc);
          }
        }
      } else {
        const dirs = [];
        if (type === 'rook' || type === 'queen') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
        if (type === 'bishop' || type === 'queen') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
        for (const [dr, dc] of dirs) {
          for (let step = 1; step < 8; step++) {
            if (!addMove(r + dr * step, c + dc * step)) break;
          }
        }
      }
      return moves;
    }

    function isKingInCheck(color, board = boardState) {
      let kingR = -1;
      let kingC = -1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.color === color && p.type === 'king') {
            kingR = r;
            kingC = c;
            break;
          }
        }
      }
      if (kingR === -1) return true;
      const oppColor = color === 'w' ? 'b' : 'w';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.color === oppColor) {
            const oppMoves = getPseudoMovesForPiece(r, c, board);
            if (oppMoves.some((m) => m.r === kingR && m.c === kingC)) {
              return true;
            }
          }
        }
      }
      return false;
    }

    function getLegalMovesForPiece(r, c) {
      // chess.js is the authority (en passant, castling-through-check, pins all included).
      if (boardState[r][c]) return referee.legalMovesFor(r, c);
      return [];
    }

    // Legacy generator kept only as a reference for the PGN parser's virtual boards (loadNotation).
    function getLegalMovesForPieceLegacy(r, c) {
      const piece = boardState[r][c];
      if (!piece) return [];
      const pseudo = getPseudoMovesForPiece(r, c, boardState);
      const legal = [];
      for (const m of pseudo) {
        const savedTarget = boardState[m.r][m.c];
        boardState[m.r][m.c] = piece;
        boardState[r][c] = null;
        const inCheck = isKingInCheck(piece.color, boardState);
        boardState[r][c] = piece;
        boardState[m.r][m.c] = savedTarget;
        if (!inCheck) legal.push(m);
      }

      // Castling (Kingside O-O to c=6, Queenside O-O-O to c=2)
      const homeRow = piece.color === 'w' ? 7 : 0;
      if (
        piece.type === 'king' &&
        !piece.hasMoved &&
        r === homeRow &&
        c === 4 &&
        !isKingInCheck(piece.color, boardState)
      ) {
        // Kingside (O-O: King e->g [4->6], Rook h->f [7->5])
        const kRook = boardState[homeRow][7];
        if (
          kRook &&
          kRook.type === 'rook' &&
          kRook.color === piece.color &&
          !kRook.hasMoved &&
          !boardState[homeRow][5] &&
          !boardState[homeRow][6]
        ) {
          boardState[homeRow][5] = piece;
          boardState[homeRow][4] = null;
          const checkF = isKingInCheck(piece.color, boardState);
          boardState[homeRow][6] = piece;
          boardState[homeRow][5] = null;
          const checkG = isKingInCheck(piece.color, boardState);
          boardState[homeRow][4] = piece;
          boardState[homeRow][6] = null;
          if (!checkF && !checkG) {
            legal.push({ r: homeRow, c: 6, capture: false, castle: 'k', rookFromC: 7, rookToC: 5 });
          }
        }
        // Queenside (O-O-O: King e->c [4->2], Rook a->d [0->3])
        const qRook = boardState[homeRow][0];
        if (
          qRook &&
          qRook.type === 'rook' &&
          qRook.color === piece.color &&
          !qRook.hasMoved &&
          !boardState[homeRow][1] &&
          !boardState[homeRow][2] &&
          !boardState[homeRow][3]
        ) {
          boardState[homeRow][3] = piece;
          boardState[homeRow][4] = null;
          const checkD = isKingInCheck(piece.color, boardState);
          boardState[homeRow][2] = piece;
          boardState[homeRow][3] = null;
          const checkC = isKingInCheck(piece.color, boardState);
          boardState[homeRow][4] = piece;
          boardState[homeRow][2] = null;
          if (!checkD && !checkC) {
            legal.push({ r: homeRow, c: 2, capture: false, castle: 'q', rookFromC: 0, rookToC: 3 });
          }
        }
      }

      return legal;
    }

    function getAllLegalMoves(color) {
      return referee.allLegalMoves(color);
    }

    // =========================================================================
    // Square Highlights
    // =========================================================================
    function clearSquareHighlights() {
      moveMarks.clear();
      while (squareHighlightsGroup.children.length > 0) {
        squareHighlightsGroup.remove(squareHighlightsGroup.children[0]);
      }
    }

    // Marks the player's pieces under attack. Purely a reading aid: the marks clear with the next selection.
    function showThreats() {
      if (isAnimatingMove || gameOver || currentTurn !== playerColor) return -1;
      clearSquareHighlights();
      const squares = referee.threatened(playerColor);
      const cells = squares.map((sq) => ({ r: 8 - Number(sq[1]), c: sq.charCodeAt(0) - 97 }));
      moveMarks.threats(cells);
      // 글자는 한 번만 — 말마다 띄우면 이웃한 칸에서 겹쳐 뭉개진다. 위험한 말들의 한가운데에 둔다.
      if (cells.length) {
        const mid = cells.map((cell) => boardToWorld(cell.r, cell.c)).reduce((a, p) => a.add(new THREE.Vector3(p.x, 0, p.z)), new THREE.Vector3()).multiplyScalar(1 / cells.length);
        impactFx.label(new THREE.Vector3(mid.x, BOARD_SURFACE_Y + 0.3, mid.z), '위험!', 0.12);
      }
      return squares.length;
    }

    // Takes back the player's last move and the reply. The referee undoes the moves itself, so the game record stays whole.
    function takeBackMove() {
      if (gameMode !== 'single' || scriptedGameActive || isAnimatingMove || gameOver || currentTurn !== playerColor || puzzle || dailyKey || slotLab) return false;   // 오늘의 계약은 무르지 않는다(같은 상대 · 첫 판 기록)
      if (moveHistory.length < 2 || referee.history().length < 2) return false;
      referee.undo();
      referee.undo();
      moveHistory.pop();
      const entry = moveHistory.pop();
      restoreBoardSnapshot(entry.snapshot, { keepReferee: true });
      saveResume();
      return true;
    }

    // An unfinished single game survives a reload: the move list is kept after every move and replayed on start
    // (src/rules/resume.js). A finished, multiplayer, scripted or empty game keeps nothing.
    function saveResume() {
      if (puzzle) return;   // 연습 국면은 이어 할 판이 아니다 — 남아 있던 기록도 그대로 둔다
      if (slotLab) return;   // 소환전(시험): 증원은 수 목록에 없어 이어 하기가 되살리지 못한다 — 저장하지 않고, 보통 판의 기록도 건드리지 않는다
      try {
        const history = referee.history();
        if (gameMode !== 'single' || scriptedGameActive || playerColor === 'spectator' || gameOver || !history.length) {
          window.localStorage.removeItem(RESUME_KEY);
          return;
        }
        window.localStorage.setItem(RESUME_KEY, JSON.stringify(resumeRecord({ gameId, color: playerColor, rivalId: activeRivalId, history, contract: contract ? contract.id : null, daily: contract ? dailyKey : null, respun: Boolean(contract && contractRespun), wager: contract && contractWager.w ? contractWager.by || playerColor : null })));
      } catch (e) { /* a blocked store only loses the resume */ }
    }

    function readResume() {
      try {
        return sanitizeResume(JSON.parse(window.localStorage.getItem(RESUME_KEY) || 'null'));
      } catch (e) {
        return null;
      }
    }

    // Same game id, so the cards and the island treat the rest of the game as the same game.
    async function resumeGame(record, asPuzzle = null) {
      const back = record && replayResume(record);
      if (!back) return false;
      puzzle = asPuzzle;
      // 계약 세트를 국면보다 먼저 맞춘다 — 판을 되살리며 판정이 한 번 돌 때 앞 판의 세트로 세면 안 된다.
      contract = contractLab && record.contract ? contractById(record.contract) : null;
      missedOffer = null;
      if (!asPuzzle) puzzleBar?.hide();
      gameMode = 'single';
      scriptedGameActive = false;
      playerColor = record.color;
      activeRivalId = (activePack?.rivals || []).some((r) => r.id === record.rivalId) ? record.rivalId : null;
      if (activeRivalId) await ensureCosmeticAssets();
      rivalPaid = false;
      gameReported = false;
      gameId = record.gameId;
      referee.adopt(back.chess);
      restoreBoardSnapshot({
        fen: back.chess.fen(), currentTurn: back.turn, gameOver: false, capturedByWhite: back.capturedByWhite,
        capturedByBlack: back.capturedByBlack, scriptCursor: 0, scriptedGameActive: false, scriptDeviated: false, cells: back.cells
      }, { keepReferee: true });
      moveHistory = back.before.map(takebackEntry);
      // 계약전을 이어 한다: 같은 세트, 진도는 수에서 다시 센다. 릴은 다시 돌지 않고 목표는 바로 다 보인다.
      contract = contractLab && record.contract ? contractById(record.contract) : null;
      contractRespun = Boolean(contract && record.respun);
      contractOffered = contractRespun;
      contractWager = contract && record.wager ? { w: true, b: true, by: record.wager } : { w: false, b: false };
      wagerSeen = Boolean(contractWager.w);
      contractRung = contractStore.rung;
      dailyKey = contract && record.daily && dailySet(record.daily) === contract ? record.daily : null;
      dailyPending = null;
      if (dailyKey) contractRung = RUNG_FULL;
      oopsKey = '';
      reelPendingFor = 0;
      shellReel?.cancel();
      finalPointShown = false;
      lastContractEnd = null;
      contractStageNow = 'open';
      contractGems = null;
      crownGems?.clear();
      if (contract) revealContractNow();
      window.dispatchEvent(new CustomEvent('gamestarted', { detail: { gameId, resumed: record.moves.length, rivalId: activeRivalId, color: playerColor, contract: Boolean(contract), ...(puzzle ? { puzzle: puzzle.kind } : {}) } }));
      notifyRivalChange();
      saveResume();
      maybeScheduleAIMove();
      return true;
    }

    // 고른 말 · 갈 칸 · 잡을 말(플레이 화면 개편 2차, 2026-11-13).
    // 예전에는 칸마다 메시를 새로 만들었다(퀸을 고르면 드로우콜 +20, 고리는 말 밑에 깔려 안 보였다).
    // 이제 인스턴스 메시 셋이다: 고른 칸을 통째로 물들이는 판 · 갈 칸의 큰 점 · 잡을 말 발밑의 굵은 고리. 드로우콜은 많아야 +3.
    const moveMarks = (() => {
      const paint = (draw) => {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 128;
        const g = cv.getContext('2d');
        draw(g);
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      };
      const make = (name, size, tex, count, lift) => {
        const geo = new THREE.PlaneGeometry(size, size);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
        mat.userData = { outlineParameters: { visible: false } };
        const mesh = new THREE.InstancedMesh(geo, mat, count);
        mesh.name = name;
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        mesh.userData.lift = lift;
        scene.add(mesh);
        return mesh;
      };
      // 고른 칸: 금빛 판에 밝은 테
      const tile = make('move-selected', BOARD_SQ_SIZE * 0.96, paint((g) => {
        g.fillStyle = 'rgba(255, 210, 63, 0.62)'; g.fillRect(0, 0, 128, 128);
        g.strokeStyle = '#fff6c8'; g.lineWidth = 12; g.strokeRect(6, 6, 116, 116);
      }), 1, 0.008);
      // 갈 칸: 흰 테를 두른 하늘색 큰 점 — 초록 칸과 크림 칸 어디서나 보인다
      const dot = make('move-dot', BOARD_SQ_SIZE * 0.56, paint((g) => {
        g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fillStyle = 'rgba(20, 60, 90, 0.35)'; g.fill();
        g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
        g.beginPath(); g.arc(64, 64, 38, 0, Math.PI * 2); g.fillStyle = '#19a8f0'; g.fill();
      }), 28, 0.011);
      // 말 뒤에 가린 점(4차): 낮은 구도에서는 앞줄 말이 뒤 칸의 점을 가린다. 같은 점을 「가려진 곳에만」 한 번 더 그린다
      // (깊이 비교를 뒤집는다) — 말 몸 위로 옅게 비쳐, 갈 수 있는 칸이 몇 개인지 세지 않아도 보인다. 드로우콜 +1.
      const ghost = make('move-dot-ghost', BOARD_SQ_SIZE * 0.56, dot.material.map, 28, 0.011);
      ghost.material.depthFunc = THREE.GreaterDepth;
      ghost.material.opacity = 0.5;
      ghost.material.polygonOffset = false;
      ghost.renderOrder = 5;
      // 잡을 말: 칸을 붉게 물들이고 네 귀퉁이에 꺾쇠를 친다. 둥근 고리는 흑 말의 붉은 발판과 겹쳐 안 보였다(3차) —
      // 발판이 닿지 않는 칸 귀퉁이에 표시를 둔다.
      const ring = make('move-capture', BOARD_SQ_SIZE * 1.0, paint((g) => {
        g.fillStyle = 'rgba(255, 59, 78, 0.42)'; g.fillRect(0, 0, 128, 128);
        const corner = (w, color) => {
          g.lineWidth = w; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
          for (const [x, y, dx, dy] of [[12, 12, 1, 1], [116, 12, -1, 1], [12, 116, 1, -1], [116, 116, -1, -1]]) {
            g.beginPath(); g.moveTo(x + dx * 36, y); g.lineTo(x, y); g.lineTo(x, y + dy * 36); g.stroke();
          }
        };
        corner(20, '#ffffff'); corner(11, '#ff2d44');
      }), 16, 0.009);
      // 위험한 내 말 · 체크메이트 당한 왕: 칸을 가득 채우는 주황 톱니 고리 — 잡기 고리(빨강)와 헷갈리지 않게 색과 모양이 다르다.
      const warn = make('move-threat', BOARD_SQ_SIZE * 1.04, paint((g) => {
        g.fillStyle = 'rgba(255, 122, 26, 0.28)'; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
        g.setLineDash([17, 10]);
        g.lineWidth = 20; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 12; g.strokeStyle = '#ff7a1a'; g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.stroke();
      }), 16, 0.012);
      // 고른 말 머리 위의 금빛 화살표: 고른 칸의 빛은 말과 발판에 가려 잘 안 보인다 — 「이 말」이라는 표시는 머리 위에 둔다.
      const arrowMat = new THREE.SpriteMaterial({ map: paint((g) => {
        g.beginPath(); g.moveTo(14, 26); g.lineTo(114, 26); g.lineTo(64, 110); g.closePath();
        g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#ffffff'; g.stroke();
        g.fillStyle = '#ffc233'; g.fill();
        g.lineWidth = 5; g.strokeStyle = '#8a5a00'; g.stroke();
      }), transparent: true, depthTest: false, depthWrite: false });
      arrowMat.userData = { outlineParameters: { visible: false } };
      const arrow = new THREE.Sprite(arrowMat);
      arrow.name = 'move-arrow';
      arrow.scale.setScalar(BOARD_SQ_SIZE * 0.44);
      arrow.visible = false;
      arrow.renderOrder = 6;
      scene.add(arrow);
      let held = null;
      let age = 0;
      const aim = () => {
        if (!held?.mesh) { arrow.visible = false; return; }
        const p = held.mesh.position;
        // 머리 위로 띄운 만큼 화면에서는 한 칸 앞(갈 칸의 점)으로 밀려 보인다 — 띄운 높이를 줄이고, 그만큼 카메라 쪽으로 당겨 말 머리 바로 위에 붙인다.
        const lift = BOARD_SQ_SIZE * (0.26 + (reducedMotion ? 0 : 0.05 * Math.sin(age * 5)));
        const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
        const flat = Math.hypot(dx, dz) || 1;
        const pull = Math.min(lift * flat / Math.max(0.5, camera.position.y - p.y), BOARD_SQ_SIZE * 0.4);
        arrow.position.set(p.x + dx / flat * pull, p.y + (PIECE_HEIGHTS[held.type] || 0.4) + lift, p.z + dz / flat * pull);
        arrow.visible = true;
      };
      const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      const m4 = new THREE.Matrix4();
      const put = (mesh, list) => {
        list.forEach((p, i) => { const v = boardToWorld(p.r, p.c); m4.makeTranslation(v.x, BOARD_SURFACE_Y + mesh.userData.lift, v.z); mesh.setMatrixAt(i, m4); });
        mesh.count = list.length;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = list.length > 0;
      };
      return {
        show(r, c, moves) { age = 0; held = boardState[r]?.[c] || null; aim(); put(tile, [{ r, c }]); put(dot, moves.filter((m) => !m.capture).slice(0, 28)); put(ghost, moves.filter((m) => !m.capture).slice(0, 28)); put(ring, moves.filter((m) => m.capture).slice(0, 16)); },
        clear() { held = null; arrow.visible = false; put(tile, []); put(dot, []); put(ghost, []); put(ring, []); put(warn, []); },
        threats(cells) { put(warn, cells.slice(0, 16)); },
        mate(r, c) { put(warn, [{ r, c }]); put(ring, [{ r, c }]); },
        // 갈 칸이 살짝 숨 쉰다 — 누를 수 있는 자리라는 뜻. 효과 줄이기(prefers-reduced-motion)에서는 멈춘다.
        step(dt) {
          if (!tile.visible) return;
          age += dt;
          aim();
          if (reducedMotion) return;
          dot.material.opacity = 0.82 + 0.18 * Math.sin(age * 4.2);
          ring.material.opacity = 0.8 + 0.2 * Math.sin(age * 4.2);
        },
        state: () => ({ selected: tile.visible, dots: dot.visible ? dot.count : 0, rings: ring.visible ? ring.count : 0, threats: warn.visible ? warn.count : 0, arrow: arrow.visible, draws: [tile, dot, ghost, ring, warn, arrow].filter((x) => x.visible).length })
      };
    })();
    function showSquareHighlights(r, c, moves) {
      clearSquareHighlights();
      moveMarks.show(r, c, moves);
    }

    // =========================================================================
    // Stone Shatter Debris Physics (Shared VBO to avoid mid-attack GPU buffer allocation)
    // =========================================================================
    const sharedShardGeo = new THREE.DodecahedronGeometry(1, 0);

    function spawnStoneShatter(worldPos, color) {
      const mat = color === 'w' ? whitePieceMat : blackPieceMat;
      for (let i = 0; i < 32; i++) {
        const sz = 0.024 + Math.random() * 0.048;
        const frag = new THREE.Mesh(sharedShardGeo, mat);
        frag.scale.setScalar(sz);
        frag.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.16,
          worldPos.y + 0.10 + Math.random() * 0.28,
          worldPos.z + (Math.random() - 0.5) * 0.16
        );
        frag.castShadow = true;
        scene.add(frag);
        shatterDebris.push({
          mesh: frag,
          baseScale: sz,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            1.2 + Math.random() * 2.0,
            (Math.random() - 0.5) * 2.2
          ),
          rotVel: new THREE.Vector3(
            Math.random() * 9,
            Math.random() * 9,
            Math.random() * 9
          ),
          life: 2.2
        });
      }
      impactFlashLight.position.set(worldPos.x, worldPos.y + 0.4, worldPos.z);
      impactFlashLight.intensity = 7.5;
    }

    const dustMat = new THREE.MeshStandardMaterial({ color: 0xc9b58a, roughness: 1.0, metalness: 0.0 });
    // The moment of the hit: freeze both pieces briefly so the blow registers, while the effects keep flying.
    let impactCount = 0;
    let lastUpset = false;
    let lastAttackPose = null;
    let lastSpecial = null;
    let lastMirrorPose = null;
    let hitStopLeft = 0;
    let slowLeft = 0;
    function landImpact(captured, origin, attackerType, attackerFrom = null, attacker = null) {
      const last = referee.history().at(-1);
      const san = last?.san || '';
      const tierId = impactTier(captured.type, san);
      const tier = IMPACT_TIERS[tierId];
      const ground = new THREE.Vector3(origin.x, BOARD_SURFACE_Y, origin.z);
      impactCount += 1;
      clearFlourish(captured);
      hitStopLeft = tier.stopSec;
      slowLeft = tier.slowSec;
      impactFx.burst(ground, captured.type, tierId);
      impactFx.ring(ground, tierId);
      const upset = isUpset(captured.type, san);
      lastUpset = upset;
      if (signatureFx.play(ground, attackerType, attackerFrom, { still: quietMarks() }) && SIGNATURE_WORD[attackerType]) {
        // An upset (a small animal taking a much bigger one) says so instead of the attacker's own word.
        impactFx.label(ground, upset ? UPSET_WORD : SIGNATURE_WORD[attackerType], tier.wordSize);
      } else if (upset) impactFx.label(ground, UPSET_WORD, tier.wordSize);
      else impactFx.word(ground, tierId);
      impactFx.shake(tier.shake);
      const hitterColor = attacker?.color || (captured.color === 'w' ? 'b' : 'w');
      hitGlow?.hit(ground, attackerFrom ? { x: ground.x - attackerFrom.x, z: ground.z - attackerFrom.z } : null, tierId, GLOW_COLOR[hitterColor]);
      flashScreen('capture', { tierId, mine: mineOf(hitterColor) });
      // Pawn takes pawn (CX-4): the commonest capture stays small, but each one this game lands a semitone higher.
      const comboN = attackerType === 'pawn' && captured.type === 'pawn' ? countPawnTrades(referee.history()) : 0;
      // DR-1a: the side that keeps capturing or checking climbs too; the higher of the two steps is heard.
      const streak = momentumSteps(referee.history(), attacker?.color || (captured.color === 'w' ? 'b' : 'w'));
      const pitch = Math.max(comboN ? pawnComboPitch(comboN) : 1, streak ? pawnComboPitch(streak) : 1);
      sfx.impact(tierId, attackerType, pitch);
      const swayed = attackerType === 'king' ? startRoar(ground, [captured, attacker]) : 0;
      lastSpecial = { mirror: isMirror(attackerType, captured.type), comboN, streak, pitch, swayed };
      playLadder(ground, attackerType, hitterColor, { from: attackerFrom });
      reportCapture(captured, ground, attackerType);
      if (captured.rig !== 'statue' && captured.mesh) {
        impactFx.flash(captured.mesh);
        impactFx.squash(captured.mesh, BOARD_SQ_SIZE, 0.42, 0.32);
        impactFx.dizzy(captured.mesh, 1.1);
      }
    }

    function kingOf(color) {
      for (const row of boardState) {
        for (const p of row) {
          if (p && p.type === 'king' && p.color === color) return p;
        }
      }
      return null;
    }

    // The move is already on the referee when a piece lands, so its notation says what the landing meant.
    // Everything here plays over the next turn instead of delaying it.
    function playMoveOutcome(moverColor, quietMove, promoted, landing, castleRookPiece) {
      const san = referee.history().at(-1)?.san || '';
      if (gameMode === 'single' && !scriptedGameActive) {
        // `check` lets the cards pay the lion common for a game with a check in it (desire plan D7).
        // `move` is chess.js's verbose move: the shared race missions read it (cards/missions.js `raceStep`).
        const detail = { gameId, ply: referee.history().length, byPlayer: moverColor === playerColor, check: /[+#]$/.test(san), move: referee.history().at(-1) || null };
        window.dispatchEvent(new CustomEvent('movelanded', { detail }));
      }
      if (contract) {
        // 매치 포인트 동안에는 수가 놓일 때마다 심장 박자 한 번(막이 방금 바뀐 수는 refreshContract 가 친다).
        const before = contractStageNow;
        refreshContract();
        if (before === contractStageNow && (before === 'matchPoint' || before === 'finalPoint')) sfx.play('heartBeat', 0.1);
      }
      saveResume();
      const ground = new THREE.Vector3(landing.x, BOARD_SURFACE_Y, landing.z);
      const enemyKing = kingOf(moverColor === 'w' ? 'b' : 'w');
      const kingGround = enemyKing?.mesh ? new THREE.Vector3(enemyKing.mesh.position.x, BOARD_SURFACE_Y, enemyKing.mesh.position.z) : ground;
      if (quietMove) sfx.play('place');
      if (castleRookPiece) {
        sfx.play('clap');
        playEvent('castle', ground, moverColor);
        if (castleRookPiece.mesh) impactFx.squash(castleRookPiece.mesh, BOARD_SQ_SIZE, 0.14, 0.24);
      }
      if (promoted) {
        sfx.promote(promoted);
        playEvent('promote', ground, moverColor, promoted);
      }
      if (san.endsWith('#') && quietMove) playLadder(ground, referee.history().at(-1)?.piece ? TYPE_FROM_LETTER[referee.history().at(-1).piece] : 'king', moverColor, { capture: false });
      if (san.endsWith('#')) {
        const playerLost = gameMode === 'single' && playerColor !== 'spectator' && moverColor !== playerColor;
        sfx.play(playerLost ? 'lose' : 'mate', 0.15);
        playEvent('mate', kingGround, moverColor);
        if (playFlourish(kingOf(moverColor), 'roar')) sfx.voice('king', 0.4);
      } else if (referee.gameOverReason()) {
        sfx.play('draw', 0.15);
      } else if (san.endsWith('+')) {
        // DR-1a: a check that continues a run of captures and checks lands a semitone higher each time.
        const streak = momentumSteps(referee.history(), moverColor);
        sfx.play('check', 0.08, streak > 1 ? pawnComboPitch(streak) : 1);
        playEvent('check', kingGround, moverColor);
        if (!quietMarks() && enemyKing?.mesh && enemyKing.rig !== 'statue') impactFx.hop(enemyKing.mesh, 0.09, 0.34);
      }
    }

    // Only what happened on the board goes out; cards are decided elsewhere and cannot touch the game.
    function reportCapture(captured, ground, attackerType) {
      if (gameMode !== 'single' || scriptedGameActive || playerColor === 'spectator') return;
      const at = ground.clone().project(camera);
      const byPlayer = captured.color !== playerColor;
      const detail = { gameId, ply: referee.history().length, type: captured.type, attackerType, byPlayer, x: (at.x + 1) * 50, y: (1 - at.y) * 50 };
      window.dispatchEvent(new CustomEvent('piececaptured', { detail }));
    }

    function spawnDustPuff(worldPos) {
      for (let i = 0; i < 18; i++) {
        const sz = 0.02 + Math.random() * 0.035;
        const puff = new THREE.Mesh(sharedShardGeo, dustMat);
        puff.scale.setScalar(sz);
        puff.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.2,
          worldPos.y + 0.04 + Math.random() * 0.12,
          worldPos.z + (Math.random() - 0.5) * 0.2
        );
        scene.add(puff);
        shatterDebris.push({
          mesh: puff,
          baseScale: sz,
          vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4),
          rotVel: new THREE.Vector3(Math.random() * 4, Math.random() * 4, Math.random() * 4),
          life: 1.1
        });
      }
      impactFlashLight.position.set(worldPos.x, worldPos.y + 0.3, worldPos.z);
      impactFlashLight.intensity = 3.0;
    }

    // =========================================================================
    // Concrete 3D Piece Dimensions & Anti-Clipping Collision Constants
    // =========================================================================
    const PIECE_HEIGHTS = {
      pawn: 0.36,
      rook: 0.46,
      knight: 0.50,
      bishop: 0.51,
      queen: 0.55,
      king: 0.59
    };
    const MIN_PIECE_SEP = 0.318; // Stone pedestal diameter is ~0.29m; 0.318m enforces a solid concrete gap
    const MELEE_STANDOFF = 0.36; // Optimal melee standoff (1.06 squares) so sword blades visibly bridge the gap and cleave into defender before burst

    // =========================================================================
    // Smooth Attack Camera & Move Execution Choreography
    // =========================================================================
    function executeChessMove(fromR, fromC, toR, toC, options = {}) {
      const piece = boardState[fromR]?.[fromC];
      if (!piece || isAnimatingMove || gameOver) return false;
      if (piece.color !== currentTurn) return false;
      lastMoverType = piece.type;

      const targetOnDest = boardState[toR]?.[toC];
      // Strictly forbid friendly fire (a piece can never move onto or attack a piece of the same color)
      if (targetOnDest && targetOnDest.color === piece.color) {
        return false;
      }

      // 한 방 퍼즐(IR-3): 왕관을 완성하는 잡기만 놓인다. 다른 수는 놓지 않고 귀띔(금빛 딱지)을 켠다.
      if (rush?.over) return false;   // 러시가 끝났다 — 결과 카드가 떠 있는 동안 판은 멈춘다
      if (puzzle && !puzzle.solved && contract && contractState) {
        const from = sqName(fromR, fromC), to = sqName(toR, toC);
        if (!finishersAt(referee.fen(), contract, contractState).some((m) => m.from === from && m.to === to)) {
          if (!getLegalMovesForPiece(fromR, fromC).some((m) => m.r === toR && m.c === toC)) return false;
          puzzle.tries += 1;
          puzzle.hint = true;
          puzzleStats.wrong += 1;
          if (puzzle.kind === 'rush' && rush) { rush = rushLib.rushWrong(rush); rushBar?.penalty(rushLib.RUSH_PENALTY); if (rush.over) endRush(); }
          refreshContract(false);
          puzzleBar?.wrong();
          sfx.play('heartBeat', 0, 0.9);
          return false;
        }
      }

      // 아차 방지(IR-1): 이 수 뒤에 상대가 한 수로 계약을 완성할 수 있고 그걸 막는 다른 수가 있으면, 놓기 전에 한 번 알린다.
      // 같은 수를 다시 고르면 그대로 둔다. 입문·초급 상대에서만 — 정식 상대는 스스로 본다.
      if (contract && !puzzle && contractRung < RUNG_FULL && contractState && gameMode === 'single' && !scriptedGameActive && !options.fromRemote && !options.fromAi && !options.fromScript && piece.color === playerColor) {
        const key = `${gameId}:${referee.history().length}:${fromR}${fromC}:${toR}${toC}:${options.promotion || ''}`;
        if (key === oopsKey) { oopsStats.played += 1; oopsKey = ''; }
        else {
          let check = null;
          try {
            const played = referee.history();
            const promo = options.promotion ? { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' }[options.promotion] : (piece.type === 'pawn' && (toR === 0 || toR === 7) ? 'q' : undefined);
            check = oopsCheck(referee.fen(), contract, { from: sqName(fromR, fromC), to: sqName(toR, toC), promotion: promo }, (m) => contractProgress(contract, [...played, m], wagerNeed(contractWager)));
          } catch (e) { check = null; }
          if (check?.oops && check.avoidable && oopsStats.game === gameId && oopsStats.inGame >= 3) check = null;   // 한 판에 세 번까지만 — 잔소리가 되지 않게
          if (check?.oops && check.avoidable) {
            if (oopsStats.game !== gameId) { oopsStats.game = gameId; oopsStats.inGame = 0; }
            oopsStats.inGame += 1;
            oopsKey = key;
            oopsStats.warned += 1;
            oopsStats.last = { from: sqName(fromR, fromC), to: sqName(toR, toC), threats: check.threats.map((t) => t.san) };
            contractDanger.clear();
            for (const t of check.threats) {
              const at = t.target === sqName(toR, toC) ? piece : (() => { const { r, c } = squareRC(t.target); return boardState[r]?.[c]; })();
              if (at && at.color === playerColor) contractDanger.add(at);
            }
            sfx.play('heartBeat', 0, 0.9);
            window.dispatchEvent(new CustomEvent('gamenote', { detail: { ko: '이렇게 두면 상대가 다음 수에 목표를 다 채워요. 그래도 두려면 한 번 더.', en: 'This lets your opponent finish next move. Tap again to play it anyway.', ms: 4200 } }));
            return false;
          }
          oopsKey = '';
        }
      }

      // 손과 뇌: 클릭 말고 다른 길(디버그 API·승급 고르기 뒤 호출)로도 부르지 않은 종류는 둘 수 없다(CO-1).
      if (!options.fromRemote && gameMode === 'single' && !scriptedGameActive && piece.color === playerColor && !kindAllows(handBrainKind, piece.type)) {
        window.dispatchEvent(new CustomEvent('handbrainblocked', { detail: { type: piece.type, want: handBrainKind } }));
        return false;
      }

      if (!options.fromRemote) {
        const legalForPiece = getLegalMovesForPiece(fromR, fromC);
        if (!legalForPiece.some((m) => m.r === toR && m.c === toC)) {
          return false;
        }
      }

      // Promotion piece for this move (null when not a promotion). Was hard-coded to queen in
      // three places before Phase 0a; UI/PGN/network may now request an under-promotion.
      const promotionType =
        piece.type === 'pawn' && (toR === 0 || toR === 7) ? normalizePromotion(options.promotion) : null;

      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
      }

      // Commit to the referee first: it is the only legality check for remote moves and the source of
      // en-passant / castling facts for the choreography below.
      const refMove = referee.move({ fromR, fromC, toR, toC, promotion: promotionType });
      if (!refMove) {
        console.warn('Referee rejected move', { fromR, fromC, toR, toC, promotionType, fen: referee.fen() });
        return false;
      }
      syncLastMoveMark();
      // The moment a move is made (before its walk): the lightning board times the player's thinking from here.
      if (gameMode === 'single' && !scriptedGameActive) {
        window.dispatchEvent(new CustomEvent('movestarted', { detail: { gameId, byPlayer: piece.color === playerColor, ply: referee.history().length - 1 } }));   // ply: this move's index in the game
      }
      const enPassantVictim = refMove.enPassantVictim ? boardState[refMove.enPassantVictim.r]?.[refMove.enPassantVictim.c] : null;

      // Save board state snapshot (including pre-move scriptCursor & scriptDeviated) so Left Arrow / [ can step backward & re-record
      moveHistory.push({
        snapshot: captureBoardSnapshot(),
        move: {
          color: piece.color,
          pieceType: piece.type,
          fromR,
          fromC,
          toR,
          toC,
          capture: Boolean(targetOnDest),
          promotion: promotionType || 'queen'
        }
      });

      // Advance scriptCursor if executing a scripted move or a manual move matching the script;
      // otherwise mark scriptDeviated = true and exit scriptedGameActive so the user takes over cleanly
      if (options.fromScript) {
        scriptCursor = Math.min(scriptMoves.length, scriptCursor + 1);
      } else if (!scriptDeviated && scriptCursor < scriptMoves.length) {
        const expected = scriptMoves[scriptCursor];
        if (
          expected &&
          expected.fromR === fromR &&
          expected.fromC === fromC &&
          expected.toR === toR &&
          expected.toC === toC
        ) {
          scriptCursor = Math.min(scriptMoves.length, scriptCursor + 1);
        } else {
          scriptDeviated = true;
          scriptedGameActive = false;
        }
      } else if (scriptMoves.length > 0) {
        scriptDeviated = true;
        scriptedGameActive = false;
      }
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();

      const captured = targetOnDest;
      const isCapture = Boolean(captured);
      settleRoarSways();
      lastMirrorPose = null;
      isAnimatingMove = true;
      activeCamTransition = null;
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];

      // 친구 초대 대전(src/net): 내 수를 화면 층(Online.tsx)에 알린다 — 그쪽이 검증·전송한다.
      if (gameMode === 'multi' && !options.fromRemote) {
        const last = referee.history().at(-1);
        if (last) window.dispatchEvent(new CustomEvent('onlinemove', { detail: { from: last.from, to: last.to, promotion: last.promotion } }));
      }

      const startPos = boardToWorld(fromR, fromC);
      const endPos = boardToWorld(toR, toC);
      const dx = endPos.x - startPos.x;
      const dz = endPos.z - startPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const moveHeading = Math.atan2(dx, dz);
      piece.mesh.rotation.y = moveHeading;
      clearFlourish(piece);
      playPieceClip(piece, 'Move', true, 0.10);

      // Detect Castling (King moves 2 files horizontally: e1->g1/c1 or e8->g8/c8) and animate the Rook simultaneously
      const isCastling = piece.type === 'king' && fromR === toR && Math.abs(toC - fromC) === 2;
      const castleRookFromC = isCastling ? (toC > fromC ? 7 : 0) : -1;
      const castleRookToC = isCastling ? (toC > fromC ? 5 : 3) : -1;
      const castleRook = isCastling ? boardState[fromR][castleRookFromC] : null;
      const castleRookStartPos = castleRook ? boardToWorld(fromR, castleRookFromC) : null;
      const castleRookEndPos = castleRook ? boardToWorld(fromR, castleRookToC) : null;
      if (castleRook && castleRook.mesh) {
        const rDx = castleRookEndPos.x - castleRookStartPos.x;
        const rDz = castleRookEndPos.z - castleRookStartPos.z;
        castleRook.mesh.rotation.y = Math.atan2(rDx, rDz);
        playPieceClip(castleRook, 'Move', true, 0.10);
      }

      // Defending enemy statue turns to face the incoming attacker shield-to-shield
      if (isCapture && captured && captured.mesh) {
        captured.mesh.rotation.y = Math.atan2(-dx, -dz);
      }
      const mirrorMatch = isCapture && captured?.mesh && captured.rig !== 'statue' && piece.rig !== 'statue' && isMirror(piece.type, captured.type);
      if (mirrorMatch) captured.mesh.rotation.order = 'YXZ';
      const mirrorRest = mirrorMatch ? captured.mesh.scale.y : 1;

      // Full Concrete Standoff Distance for Melee Strike (0.36m for multi-square captures, scaled to 0.76*dist for 1-square captures so attacker always steps forward)
      const standoffForPiece = ATTACK_SYNC_PROFILES[piece.type]?.standoff ?? MELEE_STANDOFF;
      const stopOffset = isCapture ? Math.min(standoffForPiece, dist * 0.76) : 0;
      const strikePos = new THREE.Vector3(
        endPos.x - dirX * stopOffset,
        BOARD_SURFACE_Y,
        endPos.z - dirZ * stopOffset
      );

      // Collect all bystander pieces (both friendly and enemy) on the board for concrete collision avoidance
      const bystanders = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const other = boardState[r][c];
          if (other && other !== piece && other !== captured && other.mesh) {
            bystanders.push({
              piece: other,
              homePos: boardToWorld(r, c),
              height: PIECE_HEIGHTS[other.type] || 0.45
            });
          }
        }
      }

      // Pre-analyze Knight path vs bystanders so Knights cleanly skirt single blockers or vault high over walls
      const segDx = (isCapture ? strikePos.x : endPos.x) - startPos.x;
      const segDz = (isCapture ? strikePos.z : endPos.z) - startPos.z;
      const segLen = Math.hypot(segDx, segDz) || 0.001;
      const segUx = segDx / segLen;
      const segUz = segDz / segLen;
      const segPerpX = -segUz;
      const segPerpZ = segUx;

      let knightLateralSign = 0;
      let knightVaultPeak = 0;
      if (piece.type === 'knight') {
        let blockedPosSide = false;
        let blockedNegSide = false;
        let maxBlockerHeight = 0;
        for (const b of bystanders) {
          const relX = b.homePos.x - startPos.x;
          const relZ = b.homePos.z - startPos.z;
          const proj = relX * segUx + relZ * segUz;
          if (proj > 0.04 && proj < segLen - 0.04) {
            const signedPerp = relX * segPerpX + relZ * segPerpZ;
            if (Math.abs(signedPerp) < MIN_PIECE_SEP) {
              if (signedPerp >= 0) blockedPosSide = true;
              if (signedPerp <= 0) blockedNegSide = true;
              if (b.height > maxBlockerHeight) maxBlockerHeight = b.height;
            }
          }
        }
        if (blockedPosSide && !blockedNegSide) {
          knightLateralSign = -1; // Skirt cleanly around the open -perp channel
        } else if (blockedNegSide && !blockedPosSide) {
          knightLateralSign = 1;  // Skirt cleanly around the open +perp channel
        } else if (blockedPosSide && blockedNegSide) {
          // Solid wall of pieces across both L-channels: vault high above the tallest blocker's crown/helmet
          knightVaultPeak = maxBlockerHeight + 0.09;
        }
      }

      function resetBystandersToHome() {
        for (const b of bystanders) {
          b.piece.mesh.position.copy(b.homePos);
        }
      }

      // Concrete 3D Trajectory Solver: enforces zero mesh intersection against all friendly & enemy bystanders
      const isDiagonalSlide =
        Math.abs(toR - fromR) === Math.abs(toC - fromC) &&
        Math.abs(toR - fromR) >= 1 &&
        piece.type !== 'knight';

      // Each animal crosses the board its own way. The solver below still keeps it clear of bystanders.
      const styled = piece.rig !== 'statue';
      const restScale = piece.mesh.scale.y;
      if (styled) piece.mesh.rotation.order = 'YXZ';
      function applyStylePose(style) {
        const side = restScale * (1 - (style.stretch - 1) * 0.5);
        piece.mesh.rotation.set(style.pitch, moveHeading + style.yaw, style.roll);
        piece.mesh.scale.set(side, restScale * style.stretch, side);
      }

      function applyConcreteTrajectory(u, fromVec, toVec) {
        const style = styled ? moveStyle(piece.type, u, squaresMoved) : null;
        const shaped = style ? style.progress : easeInOutCubic(u);
        const ease = isCapture ? (0.28 * u + 0.72 * shaped) : shaped;
        let bx = fromVec.x + (toVec.x - fromVec.x) * ease;
        let bz = fromVec.z + (toVec.z - fromVec.z) * ease;
        let by = BOARD_SURFACE_Y;

        const archSin = Math.sin(u * Math.PI);

        if (piece.type === 'knight') {
          if (knightLateralSign !== 0) {
            // Curve horizontally through the open L-corridor
            bx += segPerpX * knightLateralSign * 0.165 * archSin;
            bz += segPerpZ * knightLateralSign * 0.165 * archSin;
            by = BOARD_SURFACE_Y + archSin * 0.06;
          } else if (knightVaultPeak > 0) {
            // Broad, high stone-steed vault that clears the full height of blocking pieces
            by = BOARD_SURFACE_Y + Math.pow(archSin, 0.65) * knightVaultPeak;
          } else {
            by = BOARD_SURFACE_Y + archSin * 0.06;
          }
        }

        // Check every bystander (friendly or enemy) for concrete 3D non-penetration
        const effectiveMinSep = isDiagonalSlide ? 0.262 : MIN_PIECE_SEP;
        for (const b of bystanders) {
          const hx = b.homePos.x;
          const hz = b.homePos.z;
          const dHomeX = bx - hx;
          const dHomeZ = bz - hz;
          const dHome = Math.hypot(dHomeX, dHomeZ);

          // If the moving piece is already vertically above this bystander's top + 2.5cm margin, no horizontal push needed
          if (by >= BOARD_SURFACE_Y + b.height + 0.025) {
            b.piece.mesh.position.copy(b.homePos);
            continue;
          }

          // When squeezing diagonally between adjacent pieces, bystanders subtly yield outward within their square
          if (dHome < 0.36 && dHome > 0.001 && knightVaultPeak === 0) {
            const yieldProx = Math.max(0, (0.36 - dHome) / 0.36) * archSin;
            const yieldDist = Math.min(0.068, yieldProx * 0.082);
            b.piece.mesh.position.set(
              hx - (dHomeX / dHome) * yieldDist,
              BOARD_SURFACE_Y,
              hz - (dHomeZ / dHome) * yieldDist
            );
          } else {
            b.piece.mesh.position.copy(b.homePos);
          }

          // Hard concrete cylinder separation against bystander's instantaneous position
          const curBx = b.piece.mesh.position.x;
          const curBz = b.piece.mesh.position.z;
          const sepX = bx - curBx;
          const sepZ = bz - curBz;
          const sepDist = Math.hypot(sepX, sepZ);

          if (sepDist < effectiveMinSep) {
            if (piece.type === 'knight' && knightVaultPeak > 0) {
              // Ensure Knight pedestal bottom clears the blocker's crown/helmet
              by = Math.max(by, BOARD_SURFACE_Y + b.height + 0.03);
            } else if (sepDist > 0.0001) {
              const push = effectiveMinSep - sepDist;
              bx += (sepX / sepDist) * push;
              bz += (sepZ / sepDist) * push;
            } else {
              bx += segPerpX * effectiveMinSep;
              bz += segPerpZ * effectiveMinSep;
            }
          }
        }

        if (style) {
          // Added after the solver: a tumble's height must not read as having cleared the pieces beside it.
          if (knightVaultPeak === 0) by += style.lift;
          bx += dirX * style.forward;
          bz += dirZ * style.forward;
          applyStylePose(style);
        }
        piece.mesh.position.set(bx, by, bz);
      }

      // Save Player Camera State for Smooth Eased Entry & Return
      const savedCamPos = camera.position.clone();
      const savedTarget = orbitControls.target.clone();

      // Calculate Optimal Unobstructed 3/4 Duel Camera Angle
      const midPoint = new THREE.Vector3(
        (strikePos.x + endPos.x) * 0.5,
        BOARD_SURFACE_Y + 0.32,
        (strikePos.z + endPos.z) * 0.5
      );

      // Score both perpendicular sides for foreground bystander occlusion across both mid and close camera poses
      const perpA = new THREE.Vector3(-dirZ, 0, dirX);
      const perpB = new THREE.Vector3(dirZ, 0, -dirX);
      const camFromMid = new THREE.Vector3().subVectors(savedCamPos, midPoint);
      const prefPerp = camFromMid.dot(perpA) >= 0 ? perpA : perpB;
      const altPerp = prefPerp === perpA ? perpB : perpA;

      function scoreDuelPerpOcclusion(perpVec) {
        let penalty = 0;
        const probes = [
          { perpMul: 1.24, dirMul: -0.34 },
          { perpMul: 0.92, dirMul: 0.14 }
        ];
        for (const pr of probes) {
          const camX = midPoint.x + perpVec.x * pr.perpMul + dirX * pr.dirMul;
          const camZ = midPoint.z + perpVec.z * pr.perpMul + dirZ * pr.dirMul;
          const rayX = midPoint.x - camX;
          const rayZ = midPoint.z - camZ;
          const rayLenSq = Math.max(0.0001, rayX * rayX + rayZ * rayZ);
          for (const b of bystanders) {
            const bPos = b.piece && b.piece.mesh ? b.piece.mesh.position : b.homePos;
            if (!bPos) continue;
            const px = bPos.x - camX;
            const pz = bPos.z - camZ;
            const t = (px * rayX + pz * rayZ) / rayLenSq;
            if (t > 0.10 && t < 0.98) {
              const cx = camX + rayX * t;
              const cz = camZ + rayZ * t;
              const distB = Math.hypot(bPos.x - cx, bPos.z - cz);
              if (distB < 0.44) {
                penalty += (0.44 - distB) * 12.0;
              }
            }
          }
        }
        return penalty;
      }

      const chosenPerp =
        scoreDuelPerpOcclusion(prefPerp) > scoreDuelPerpOcclusion(altPerp) + 0.25 ? altPerp : prefPerp;

      // The camera leans in from where the player already is, so both pieces stay in frame and nothing ends up in front
      // of the blow. Only the biggest moments swing round to the less crowded side.
      const hitTier = isCapture ? impactTier(captured.type, referee.history().at(-1)?.san || '') : 'small';
      const cameraLean = CAMERA_LEAN[hitTier];
      const duelCamClose = savedCamPos.clone().lerp(midPoint, cameraLean);
      duelCamClose.y = Math.max(duelCamClose.y, midPoint.y + 1.0);
      if (hitTier === 'big') duelCamClose.addScaledVector(chosenPerp, 0.45);
      const duelCamMid = savedCamPos.clone().lerp(duelCamClose, 0.5);
      duelCamMid.y += 0.06;
      const duelTargetStart = savedTarget.clone().lerp(midPoint, 0.35);
      const duelTargetEnd = savedTarget.clone().lerp(midPoint, 0.75);

      function evalQuadraticBezier(outVec, p0, p1, p2, t) {
        const inv = 1 - t;
        const c0 = inv * inv;
        const c1 = 2 * inv * t;
        const c2 = t * t;
        outVec.set(
          c0 * p0.x + c1 * p1.x + c2 * p2.x,
          c0 * p0.y + c1 * p1.y + c2 * p2.y,
          c0 * p0.z + c1 * p1.z + c2 * p2.z
        );
      }

      if (isCapture) {
        activeDuelSavedCam = {
          pos: savedCamPos.clone(),
          target: savedTarget.clone()
        };
        orbitControls.enabled = false;
        cameraTelemetry.lastAttackSamples = [];
        cameraTelemetry.attackCount += 1;
        cameraTelemetry.maxStepDelta = 0;
        cameraTelemetry.minCombatSeparation = Infinity;
      } else {
        cameraTelemetry.lastSpaceMoveSamples = [];
      }

      // Distance-scaled piece movement duration (slowed by ~12-18% + scaled per square so 4-5 space Bishop/Rook/Queen glides feel weighty and unhurried):
      // - 1 square move: 0.64s
      // - 4-5 square move: 1.10s - 1.29s
      const squaresMoved = Math.max(1, Math.hypot(toR - fromR, toC - fromC));
      // 템포(냉정 평가 1단계, 11-19): 한 순환(내 수 → AI 답 → 다시 내 차례)의 중앙값이 1.87초였다(조용한 수 0.67 · AI 대기 0.25 · AI 수 0.80).
      // 조용한 수를 0.64 + 0.14/칸 → 0.42 + 0.08/칸으로. 잡기는 다가가기와 뒤풀이만 줄이고 타격 클립의 박자는 그대로 둔다.
      const stdMoveDuration = Number((0.42 + Math.max(0, squaresMoved - 1) * 0.08).toFixed(3));
      const atkProfile = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
      const SWING_START_CLIP_TIME = atkProfile.swingStartClip;
      const CONTACT_CLIP_TIME = atkProfile.contactClip; // Weapon physically strikes defender, triggering flash & flinch
      const BLOW_CLIP_TIME = atkProfile.blowClip;       // After visible weapon impact, defender explodes into stone shards
      const tApproach = isCapture
        ? Number((0.5 + Math.max(0, squaresMoved - 1) * 0.09).toFixed(3))
        : stdMoveDuration;
      const tContact = isCapture ? (tApproach + CONTACT_CLIP_TIME / atkProfile.timeScale) : stdMoveDuration;
      const tImpact = isCapture ? (tApproach + BLOW_CLIP_TIME / atkProfile.timeScale) : stdMoveDuration;
      const tStrikeDone = isCapture ? (tImpact + 0.36) : stdMoveDuration;
      // Slower, distance-aware post-attack camera return (~1.30s - 1.60s instead of 0.64s)
      const camReturnDist = savedCamPos.distanceTo(duelCamClose);
      const quickMove = fxSettings().quick || teamGame;
      const camMoves = !quickMove && cameraLean > 0;
      const fullReturn = 0.3 + Math.min(0.25, camReturnDist * 0.3);
      // A zero-size window (innerWidth 0) makes the camera NaN, and a NaN length never ends the move (11-09, ego 창 0×0).
      const returnDuration = isCapture ? Number((camMoves && Number.isFinite(fullReturn) ? fullReturn : 0.22).toFixed(3)) : 0;
      const totalDuration = isCapture ? (tStrikeDone + returnDuration) : stdMoveDuration;

      if (!isCapture) {
        cameraTelemetry.lastSpaceMoveDuration = stdMoveDuration;
        cameraTelemetry.lastSquaresMoved = Number(squaresMoved.toFixed(3));
      } else {
        cameraTelemetry.lastCaptureTiming = {
          pieceType: piece.type,
          squaresMoved: Number(squaresMoved.toFixed(3)),
          tApproach: Number(tApproach.toFixed(3)),
          tContact: Number(tContact.toFixed(3)),
          tImpact: Number(tImpact.toFixed(3)),
          tStrikeDone: Number(tStrikeDone.toFixed(3)),
          returnDuration: Number(returnDuration.toFixed(3)),
          totalDuration: Number(totalDuration.toFixed(3))
        };
      }

      let elapsed = 0;
      let attackAnimStarted = false;
      let preChargeTried = false;
      // 잡지 않는 체크메이트: 내려앉는 순간이 터지는 순간이 되게, 그보다 0.55초 앞(수가 그보다 짧으면 지금)에 기를 모은다
      if (!isCapture && spectacleTiming) {
        const preGame = gameId;
        const wait = Math.max(0, stdMoveDuration - spectacleTiming.burst) * 1000;
        // 앙파상은 잡기다 — 잡힌 졸은 도착 칸 옆에 있고, 내려앉을 때 그 자리에서 터진다(finishMove 의 landImpact)
        const preAt = enPassantVictim?.mesh ? enPassantVictim.mesh.position.clone() : endPos;
        const go = () => { if (gameId === preGame) preChargeSpectacle(piece.type, piece.color, preAt, startPos, { capture: Boolean(enPassantVictim) }); };
        if (wait > 0) setTimeout(go, wait); else go();
      }
      moveClock = { total: totalDuration, strikeDone: tStrikeDone, isCapture, elapsed: () => elapsed };
      let defenderFlinchTriggered = false;
      let shatterTriggered = false;
      let impactActualTime = tImpact;
      const postShatterPiecePos = strikePos.clone();
      const attackPoseOffset = new THREE.Vector3();
      const postStrikePiecePos = strikePos.clone();
      let prevCamPos = camera.position.clone();
      let prevPiecePos = piece.mesh.position.clone();

      function finishMove() {
        resetBystandersToHome();
        if (styled) {
          applyStylePose(moveStyle(piece.type, 1, squaresMoved));
          if (!isCapture && !promotionType && LANDING_SQUASH[piece.type]) {
            impactFx.squash(piece.mesh, restScale, LANDING_SQUASH[piece.type], 0.24);
          }
        }
        boardState[fromR][fromC] = null;
        boardState[toR][toC] = piece;
        piece.r = toR;
        piece.c = toC;
        piece.hasMoved = true;

        if (isCastling && castleRook) {
          boardState[fromR][castleRookFromC] = null;
          boardState[fromR][castleRookToC] = castleRook;
          castleRook.r = fromR;
          castleRook.c = castleRookToC;
          castleRook.hasMoved = true;
          if (castleRook.mesh) {
            castleRook.mesh.position.copy(castleRookEndPos);
            castleRook.mesh.rotation.y = castleRook.color === 'w' ? Math.PI : 0;
          }
          playPieceClip(castleRook, 'Idle', true, 0.18);
        }

        // Pawn Promotion (queen by default; rook/bishop/knight when requested)
        if (promotionType) {
          scene.remove(piece.mesh);
          const promoted = instantiatePiece(promotionType, piece.color, toR, toC);
          promoted.hasMoved = true;
          boardState[toR][toC] = promoted;
        } else {
          piece.mesh.position.copy(endPos);
          piece.mesh.rotation.y = piece.color === 'w' ? Math.PI : 0;
          playPieceClip(piece, 'Idle', true, 0.18);
        }

        if (isCapture) {
          if (piece.color === 'w') capturedByWhite += 1;
          else capturedByBlack += 1;
          activeDuelSavedCam = null;
          camera.position.copy(savedCamPos);
          orbitControls.target.copy(savedTarget);
          orbitControls.enabled = true;
          orbitControls.update();
        }

        // En passant: the taken pawn sits beside the destination, not on it.
        if (enPassantVictim && boardState[enPassantVictim.r]?.[enPassantVictim.c] === enPassantVictim) {
          boardState[enPassantVictim.r][enPassantVictim.c] = null;
          const origin = enPassantVictim.mesh ? enPassantVictim.mesh.position.clone() : boardToWorld(enPassantVictim.r, enPassantVictim.c);
          if (enPassantVictim.rig === 'statue') {
            if (enPassantVictim.mesh) scene.remove(enPassantVictim.mesh);
            spawnStoneShatter(origin, enPassantVictim.color);
          } else {
            playPieceClip(enPassantVictim, 'Shatter', false, 0.1);
            retireAnimalPiece(enPassantVictim, { x: dirX, z: dirZ });
            spawnDustPuff(origin);
          }
          landImpact(enPassantVictim, origin, piece.type, startPos, piece);
          if (piece.color === 'w') capturedByWhite += 1;
          else capturedByBlack += 1;
        }

        const quietMove = !isCapture && !enPassantVictim;
        playMoveOutcome(piece.color, quietMove, promotionType, endPos, isCastling ? castleRook : null);
        if (quietMove && piece.type === 'pawn' && !promotionType && Math.random() < PAWN_LOOKOUT_CHANCE && playFlourish(piece, 'lookout')) {
          sfx.voice('pawn', 0.5);
        }

        currentTurn = currentTurn === 'w' ? 'b' : 'w';
        isAnimatingMove = false;
        updateTurnUI();
        maybeScheduleAIMove();
        // DR-2a: the player's premove goes the moment the turn is theirs (after this frame's bookkeeping).
        if (premove && currentTurn === playerColor) setTimeout(runPremove, 0);
      }

      sfx.move(piece.type, isCapture ? tApproach : stdMoveDuration);

      function stepMove(dt) {
        elapsed += dt;

        if (!isCapture) {
          const u = Math.min(1, elapsed / totalDuration);
          applyConcreteTrajectory(u, startPos, endPos);
          if (isCastling && castleRook && castleRook.mesh) {
            const rEase = easeInOutCubic(u);
            castleRook.mesh.position.set(
              castleRookStartPos.x + (castleRookEndPos.x - castleRookStartPos.x) * rEase,
              BOARD_SURFACE_Y + Math.sin(u * Math.PI) * 0.05,
              castleRookStartPos.z + (castleRookEndPos.z - castleRookStartPos.z) * rEase
            );
          }
          const pDelta = piece.mesh.position.distanceTo(prevPiecePos);
          prevPiecePos.copy(piece.mesh.position);
          cameraTelemetry.lastSpaceMoveSamples.push({
            t: Number(elapsed.toFixed(3)),
            u: Number(u.toFixed(3)),
            piecePos: [
              Number(piece.mesh.position.x.toFixed(3)),
              Number(piece.mesh.position.y.toFixed(3)),
              Number(piece.mesh.position.z.toFixed(3))
            ],
            pieceStep: Number(pDelta.toFixed(4))
          });
          if (u >= 1) {
            finishMove();
            return true;
          }
          return false;
        }

        // Capture Sequence with Continuous C-infinity Quadratic Bezier Camera & Zero-Freeze Piece Choreography
        let phaseName = 'approach';
        if (isCapture && captured && !preChargeTried && spectacleTiming && elapsed >= tImpact - spectacleTiming.burst) {
          preChargeTried = true;
          preChargeSpectacle(piece.type, piece.color, endPos, piece.mesh.position);
        }
        if (elapsed <= tStrikeDone) {
          // Single unbroken C-infinity camera arc across both approach and strike (never stops at tApproach!)
          const uActive = Math.min(1, elapsed / tStrikeDone);
          const sActive = 0.38 * uActive + 0.62 * easeInOutCubic(uActive);
          if (camMoves) {
            evalQuadraticBezier(camera.position, savedCamPos, duelCamMid, duelCamClose, sActive);
            evalQuadraticBezier(orbitControls.target, savedTarget, duelTargetStart, duelTargetEnd, sActive);
          }

          if (elapsed <= tApproach) {
            // Phase 1: Smooth Glide-In to Concrete Standoff Position
            phaseName = 'approach';
            const u = Math.min(1, elapsed / tApproach);
            applyConcreteTrajectory(u, startPos, strikePos);
          } else {
            // Phase 2: Rigged Attack (Continuous Stalk -> Physical Weapon Impact -> Shatter Burst -> Follow-Through Advance)
            phaseName = 'strike';
            if (!attackAnimStarted) {
              attackAnimStarted = true;
              if (styled) applyStylePose(moveStyle(piece.type, 1, squaresMoved));
              // The old 14% squash here was the wind-up; each animal's own wind-up (attackStyle) now plays instead.
              playPieceClip(piece, 'Attack', false, 0.08);
            }

            // Keep any bystanders immediately adjacent to strikePos yielded slightly outward during the weapon swing
            for (const b of bystanders) {
              const dxB = strikePos.x - b.homePos.x;
              const dzB = strikePos.z - b.homePos.z;
              const dB = Math.hypot(dxB, dzB);
              if (dB < 0.42 && dB > 0.001) {
                const yieldDist = ((0.42 - dB) / 0.42) * 0.068;
                b.piece.mesh.position.set(
                  b.homePos.x - (dxB / dB) * yieldDist,
                  BOARD_SURFACE_Y,
                  b.homePos.z - (dzB / dB) * yieldDist
                );
              } else {
                b.piece.mesh.position.copy(b.homePos);
              }
            }

            const atkClipTime = (elapsed - tApproach) * atkProfile.timeScale;

            // Keep attacker continuously moving forward during wind-up stalk, downward strike, and post-shatter follow-through
            if (!shatterTriggered && captured && captured.mesh) {
              const stalkLead = 0.028;
              let lungeOffset = 0;
              if (atkClipTime < SWING_START_CLIP_TIME) {
                const windupProgress = Math.min(1, atkClipTime / Math.max(0.05, SWING_START_CLIP_TIME));
                lungeOffset = windupProgress * stalkLead;
              } else {
                const slashPhase = Math.min(
                  1,
                  (atkClipTime - SWING_START_CLIP_TIME) / Math.max(0.05, BLOW_CLIP_TIME - SWING_START_CLIP_TIME)
                );
                lungeOffset =
                  stalkLead + Math.sin(slashPhase * Math.PI * 0.85) * Math.max(0.018, atkProfile.maxLunge - stalkLead);
              }
              piece.mesh.position.set(
                strikePos.x + dirX * lungeOffset,
                BOARD_SURFACE_Y,
                strikePos.z + dirZ * lungeOffset
              );
              if (atkClipTime < CONTACT_CLIP_TIME) {
                captured.mesh.position.copy(endPos);
              } else {
                // Weapon makes physical impact on defender before defender bursts
                const shoveProgress = Math.min(
                  1,
                  (atkClipTime - CONTACT_CLIP_TIME) / Math.max(0.04, BLOW_CLIP_TIME - CONTACT_CLIP_TIME)
                );
                const shoveDist = shoveProgress * 0.045;
                captured.mesh.position.set(
                  endPos.x + dirX * shoveDist,
                  BOARD_SURFACE_Y,
                  endPos.z + dirZ * shoveDist
                );
              }

              // Mirror match (CX-4): the same animal copies half of the attacker's wind-up, then lets go before the blow.
              if (mirrorMatch) {
                const strikeSpan = Math.max(0.05, tStrikeDone - tApproach);
                const m = mirrorPose(captured.type, (elapsed - tApproach) / strikeSpan, (tImpact - tApproach) / strikeSpan);
                captured.mesh.rotation.set(m.pitch, Math.atan2(-dx, -dz) + m.yaw, m.roll);
                captured.mesh.position.y += m.lift;
                const mSide = mirrorRest * (1 - (m.stretch - 1) * 0.5);
                captured.mesh.scale.set(mSide, mirrorRest * m.stretch, mSide);
                lastMirrorPose = { type: captured.type, ...m };
              }

              const curSep = piece.mesh.position.distanceTo(captured.mesh.position);
              if (curSep < (cameraTelemetry.minCombatSeparation ?? Infinity)) {
                cameraTelemetry.minCombatSeparation = Number(curSep.toFixed(3));
              }
            }

            // Contact: weapon physically strikes defender
            if (
              !defenderFlinchTriggered &&
              (atkClipTime >= CONTACT_CLIP_TIME || elapsed >= tContact + 0.06)
            ) {
              defenderFlinchTriggered = true;
              if (captured) {
                // Statues crack at contact; rigs with a hit clip flinch first and collapse at the blow.
                playPieceClip(captured, captured.clipMap?.hit ? 'Hit' : 'Shatter', false, 0.04);
                impactFlashLight.position.set(
                  endPos.x - dirX * 0.08,
                  BOARD_SURFACE_Y + 0.28,
                  endPos.z - dirZ * 0.08
                );
                impactFlashLight.intensity = 4.5;
              }
            }

            // Blow Burst: after visible weapon impact & follow-through, defender explodes into stone shards!
            if (!shatterTriggered && (atkClipTime >= BLOW_CLIP_TIME || elapsed >= tImpact + 0.06)) {
              shatterTriggered = true;
              impactActualTime = elapsed;
              // The follow-through starts from where the body is, without this frame's attack pose on top.
              postShatterPiecePos.copy(piece.mesh.position).sub(attackPoseOffset);
              if (captured && captured.mesh) {
                const shatterOrigin = captured.mesh.position.clone();
                if (captured.rig === 'statue') {
                  scene.remove(captured.mesh);
                  spawnStoneShatter(shatterOrigin, captured.color);
                } else {
                  retireAnimalPiece(captured, { x: dirX, z: dirZ });
                }
                landImpact(captured, shatterOrigin, piece.type, startPos, piece);
              }
            }

            // Immediately after shattering defender, attacker smoothly begins advancing toward endPos (no post-impact freeze!)
            if (shatterTriggered) {
              const postStrikeSpan = Math.max(0.08, tStrikeDone - impactActualTime);
              const uFollow = Math.min(1, Math.max(0, (elapsed - impactActualTime) / postStrikeSpan));
              piece.mesh.position.lerpVectors(postShatterPiecePos, endPos, uFollow * 0.38);
              postStrikePiecePos.copy(piece.mesh.position);
            }

            // Each attacker's own strike (capture-matchup CX-3): meerkat headbutt, kangaroo double kick, panda roll,
            // rhino scrape-and-ram, tiger rear-and-swipe, lion roar. Whole-body pose only; the timing is unchanged.
            attackPoseOffset.set(0, 0, 0);
            if (styled) {
              const strikeSpan = Math.max(0.05, tStrikeDone - tApproach);
              const atk = attackStyle(piece.type, (elapsed - tApproach) / strikeSpan, (tImpact - tApproach) / strikeSpan);
              applyStylePose(atk);
              attackPoseOffset.set(dirX * atk.forward, atk.lift, dirZ * atk.forward);
              piece.mesh.position.add(attackPoseOffset);
              lastAttackPose = { type: piece.type, u: (elapsed - tApproach) / strikeSpan, ...atk, mesh: piece.mesh };
            }

            // Subtle damped perpendicular impact vibration right when the blow shatters the defender
            if (camMoves && shakeAllowed() && shatterTriggered && elapsed >= impactActualTime && elapsed <= impactActualTime + 0.26) {
              const shakeProgress = (elapsed - impactActualTime) / 0.26;
              const decay = (1 - shakeProgress) * (1 - shakeProgress);
              const amp = 0.024 * decay;
              camera.position.y += Math.sin(shakeProgress * Math.PI * 8) * amp;
            }
          }
        } else {
          // Phase 3: Complete Advance onto Captured Square & Smooth Unhurried Camera Ease-Back
          phaseName = 'return';
          const uReturn = Math.min(1, (elapsed - tStrikeDone) / Math.max(0.1, totalDuration - tStrikeDone));
          const easeRet = easeInOutCubic(uReturn);
          const pieceAdvanceBlend = 0.35 * uReturn + 0.65 * easeRet;

          piece.mesh.position.lerpVectors(postStrikePiecePos, endPos, pieceAdvanceBlend);
          if (camMoves) {
            camera.position.lerpVectors(duelCamClose, savedCamPos, easeRet);
            orbitControls.target.lerpVectors(duelTargetEnd, savedTarget, easeRet);
          }
        }

        camera.lookAt(orbitControls.target);

        const stepDelta = camera.position.distanceTo(prevCamPos);
        const pieceStepDelta = piece.mesh.position.distanceTo(prevPiecePos);
        if (stepDelta > cameraTelemetry.maxStepDelta) {
          cameraTelemetry.maxStepDelta = stepDelta;
        }
        prevCamPos.copy(camera.position);
        prevPiecePos.copy(piece.mesh.position);

        cameraTelemetry.lastAttackSamples.push({
          t: Number(elapsed.toFixed(3)),
          phase: phaseName,
          camStep: Number(stepDelta.toFixed(4)),
          pieceStep: Number(pieceStepDelta.toFixed(4)),
          pos: [
            Number(camera.position.x.toFixed(3)),
            Number(camera.position.y.toFixed(3)),
            Number(camera.position.z.toFixed(3))
          ],
          target: [
            Number(orbitControls.target.x.toFixed(3)),
            Number(orbitControls.target.y.toFixed(3)),
            Number(orbitControls.target.z.toFixed(3))
          ],
          piecePos: [
            Number(piece.mesh.position.x.toFixed(3)),
            Number(piece.mesh.position.y.toFixed(3)),
            Number(piece.mesh.position.z.toFixed(3))
          ]
        });

        if (elapsed >= totalDuration) {
          finishMove();
          return true;
        }
        return false;
      }

      activeMoveTweens.push(stepMove);
      return true;
    }

    const activeMoveTweens = [];
    // Debug only: the running move's clock (debugMoveState).
    let moveClock = null;

    // =========================================================================
    // Single-Player Tactical AI (Auto-Plays Opponent Turn + Manual AI Button)
    // =========================================================================
    // A short search (src/rules/ai.js): the AI guards its own pieces and finishes won games instead of shuffling.
    // The one-ply scorer it replaced drew 14 of 20 games against itself (island economy round, 2026-11-02).
    // A rival plays at its own level: a careless one searches less and slips more.
    // What the AI is asked for this turn: the position and how this opponent plays.
    function aiAskFor(color) {
      const rival = color === rivalColor() ? activeRival() : null;
      // FN-2: 라이벌의 탐색 단계는 팩의 `search`(없으면 옛 규칙: 실수 0.3 이상이면 쉬움). 라이벌 없는 자유 대국은 freePlay(첫 판들은 쉬움).
      const level = rival ? rival.search || (rival.mistake >= 0.3 ? 'easy' : 'normal') : freePlay.search;
      const history = referee.history().map((m) => positionKey(m.after));
      // 계약전(SC-1): AI 도 같은 게임을 안다 — 양쪽 진도와 남은 차례를 함께 넘긴다.
      // IR-1: 상대는 사다리 칸만큼만 계약을 안다 — 입문은 모르고, 초급은 제 목표만 노린다.
      const contractOpt = contract ? contractAiState(contract, referee.history(), undefined, contractRung, color, contractWager) : undefined;
      // 오늘의 계약: 단계 · 실수율은 고정, 무작위는 날짜와 반수에서 — 같은 수를 두면 누구에게나 같은 수가 돌아온다.
      if (dailyKey && contract) return { fen: referee.fen(), opts: { level: 'normal', history, contract: contractOpt, seed: dailyMoveSeed(dailyKey, history.length) } };
      // 소환전: 0단계 시뮬과 같은 상대(보통 단계, 킹 밖의 아무 말 셋)
      if (summonLab && summonState === 'playing') return { fen: referee.fen(), opts: { level: 'normal', history, contract: summonAiContract(summonCaptures(), moveHistory.length) } };
      // 3대 3: 시뮬과 같은 상대(보통 단계, 아무 말 둘, 조커 칸을 안다)
      if (trioLab && trioState === 'playing') return { fen: referee.fen(), opts: { level: 'normal', history, contract: trioAiContract(summonCaptures(), referee.history()) } };
      return { fen: referee.fen(), opts: { level, history, slip: rival ? rival.mistake : freePlay.mistake, blind: rival ? 0 : freePlay.blind, contract: contractOpt } };
    }
    function engineMoveOf(pick) {
      if (!pick) return null;
      const from = squareRC(pick.from);
      const to = squareRC(pick.to);
      return { fromR: from.r, fromC: from.c, toR: to.r, toC: to.c, promotion: pick.promotion ? TYPE_FROM_LETTER[pick.promotion] : undefined };
    }
    function chooseSmartAIMove(color) {
      if (referee.turn() !== color) return null;
      const ask = aiAskFor(color);
      return engineMoveOf(chooseMove(ask.fen, ask.opts));
    }

    // FN-5 (2026-11-11): the AI thinks in a worker so the scene keeps moving. A 3-ply search (step 7, the lion king) took
    // 1-2 s on the page's own thread and froze the board (docs/qa/2026-11-10-dr-m1.md). A reply counts only if the game,
    // the position and the side to move are still the ones it was asked about; anything that resets the board bumps
    // `aiAsk` and drops it. Without workers (or with ?aisync=1, for comparison) the AI thinks in place as before.
    let aiWorker = null;          // null: not made yet · false: not available · Worker
    let aiAsk = 0;
    let aiThinking = false;
    let aiPending = null;
    function dropAiThought() {
      aiAsk += 1;
      aiThinking = false;
      aiPending = null;
      clearPremove();
    }
    function aiWorkerOrNull() {
      if (aiWorker === false) return null;
      if (aiWorker) return aiWorker;
      try {
        if (typeof Worker === 'undefined' || new URLSearchParams(window.location.search).get('aisync') === '1') {
          aiWorker = false;
          return null;
        }
        aiWorker = new Worker(new URL('./rules/aiWorker.js', import.meta.url), { type: 'module' });
        aiWorker.onmessage = (e) => onAiReply(e.data || {});
        aiWorker.onerror = () => {
          try { aiWorker.terminate(); } catch (err) { /* already gone */ }
          aiWorker = false;
          // The thought in flight is lost: think again in place.
          if (aiThinking) {
            dropAiThought();
            triggerAIMoveNow();
          }
        };
      } catch (err) {
        aiWorker = false;
      }
      return aiWorker || null;
    }
    function onAiReply({ id, move }) {
      if (id !== aiAsk || !aiPending) return;
      const asked = aiPending;
      aiThinking = false;
      aiPending = null;
      if (gameOver || isAnimatingMove || gameId !== asked.gameId || currentTurn !== asked.color || referee.fen() !== asked.fen) return;
      const chosen = engineMoveOf(move);
      if (!chosen) return;
      executeChessMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC, { promotion: chosen.promotion, fromAi: true });
    }

    function triggerAIMoveNow() {
      if (isAnimatingMove || gameOver || aiThinking) return false;
      // 슬롯머신이 떠 있는 동안(레버를 기다리거나 도는 중)에는 AI 가 먼저 두지 않는다 — 기계가 빠지면 둔다.
      if (!moveHistory.length && (reelPendingFor || shellReel?.busy())) { aiHeldBySlot = true; return false; }
      if (referee.turn() !== currentTurn) return false;
      const worker = aiWorkerOrNull();
      if (worker) {
        const ask = aiAskFor(currentTurn);
        aiAsk += 1;
        aiThinking = true;
        aiPending = { fen: ask.fen, color: currentTurn, gameId };
        worker.postMessage({ id: aiAsk, fen: ask.fen, opts: ask.opts });
        return true;
      }
      const chosen = chooseSmartAIMove(currentTurn);
      if (!chosen) return false;
      return executeChessMove(chosen.fromR, chosen.fromC, chosen.toR, chosen.toC, { promotion: chosen.promotion, fromAi: true });
    }

    // ── DR-2a 미리 두기(premove) 1수 ──────────────────────────────────────────────────────────────────────────
    // AI 가 생각하거나 수가 움직이는 동안에도 내 말을 고르고 다음 수를 정해 둘 수 있다. 내 차례가 오는 순간 그 수가
    // 그 국면에서 합법이면 바로 두고, 아니면 조용히 버린다(lichess 와 같은 약속). 1수만, 승급은 퀸.
    // 후보 칸은 심판의 국면으로 계산한다(심판은 연출보다 먼저 수를 둔다) — 내 차례인 것처럼 본 합법 수.
    let premove = null;      // { fromR, fromC, toR, toC, gameId, ply } — ply: 이 수가 둘 심판 기록 길이
    let preSel = null;       // { r, c, moves } 고르고 있는 말
    const premoveStats = { set: 0, played: 0, dropped: 0 };
    function premoveWaiting() {
      return gameMode === 'single' && !scriptedGameActive && aiAutoPlay && !gameOver && !promotionPickerOpen &&
        (playerColor === 'w' || playerColor === 'b') && (currentTurn !== playerColor || isAnimatingMove);
    }
    function clearPremove() {
      premove = null;
      preSel = null;
      while (premoveGroup.children.length) {
        const m = premoveGroup.children.pop();
        m.geometry?.dispose();
        m.material?.dispose();
      }
    }
    function premoveMark(r, c, kind) {
      const geo = kind === 'dot' ? new THREE.CircleGeometry(0.06, 24) : kind === 'to' ? new THREE.CircleGeometry(0.14, 32) : new THREE.RingGeometry(0.115, 0.158, 32);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: kind === 'to' ? 0.6 : 0.9, side: THREE.DoubleSide, depthWrite: false }));
      const pos = boardToWorld(r, c);
      mesh.position.set(pos.x, BOARD_SURFACE_Y + 0.014, pos.z);
      mesh.renderOrder = 3;
      premoveGroup.add(mesh);
    }
    function drawPremove() {
      const keep = { premove, preSel };
      clearPremove();
      ({ premove, preSel } = keep);
      if (preSel) {
        premoveMark(preSel.r, preSel.c, 'ring');
        for (const m of preSel.moves) premoveMark(m.r, m.c, 'dot');
      }
      if (premove) {
        premoveMark(premove.fromR, premove.fromC, 'ring');
        premoveMark(premove.toR, premove.toC, 'to');
      }
    }
    const tapMatches = (target) => (m) => (m.r === target.r && m.c === target.c) || (m.castle && m.r === target.r && m.rookFromC === target.c);
    /** A board tap while waiting for the turn. True when the tap was about the premove (it then does nothing else). */
    function premoveTap(target) {
      if (!premoveWaiting()) {
        if (premove || preSel) clearPremove();
        return false;
      }
      const hadPlan = Boolean(premove || preSel);
      if (target && preSel) {
        const m = preSel.moves.find(tapMatches(target));
        if (m) {
          const L = referee.history().length;
          premove = { fromR: preSel.r, fromC: preSel.c, toR: m.r, toC: m.c, gameId, ply: referee.turn() === playerColor ? L : L + 1 };
          preSel = null;
          premoveStats.set += 1;
          drawPremove();
          sfx.play('button', 0, 1.12);
          // Ready for the next move: the AI need not wait out its pause either (DR-1c).
          if (aiTimer !== null && !isAnimatingMove) {
            clearTimeout(aiTimer);
            aiTimer = null;
            aiAsk += 1;
            aiThinking = false;
            aiPending = null;
            triggerAIMoveNow();
          }
          return true;
        }
      }
      if (target && referee.colorAt(target.r, target.c) === playerColor) {
        if (preSel && preSel.r === target.r && preSel.c === target.c) {
          clearPremove();
          return true;
        }
        premove = null;
        preSel = { r: target.r, c: target.c, moves: referee.legalMovesFor(target.r, target.c) };
        drawPremove();
        return true;
      }
      if (hadPlan) {
        clearPremove();
        return true;
      }
      return false;
    }
    /** At the hand-off to the player: play the premove when it is still legal, otherwise drop it without a word. */
    function runPremove() {
      const p = premove;
      clearPremove();
      if (!p) return false;
      const ok = !gameOver && !isAnimatingMove && gameMode === 'single' && !scriptedGameActive && !promotionPickerOpen &&
        currentTurn === playerColor && p.gameId === gameId && referee.history().length === p.ply;
      const piece = ok && boardState[p.fromR]?.[p.fromC];
      const legal = piece && piece.color === playerColor && kindAllows(handBrainKind, piece.type) &&
        getLegalMovesForPiece(p.fromR, p.fromC).find(tapMatches({ r: p.toR, c: p.toC }));
      const played = Boolean(legal) && executeChessMove(p.fromR, p.fromC, legal.r, legal.c, { promotion: 'queen' });
      if (played) premoveStats.played += 1;
      else premoveStats.dropped += 1;
      return played;
    }

    /** DR-1c: hurry the move that is playing (a tap on the board, or the API). False when nothing is playing. */
    function requestSkip() {
      if (!isAnimatingMove && hitStopLeft <= 0 && slowLeft <= 0) return false;
      skipFast = true;
      hitStopLeft = 0;
      slowLeft = 0;
      return true;
    }

    function maybeScheduleAIMove() {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
        dropAiThought();
      }
      if (gameOver || isAnimatingMove || preMoveHighlightTask) return;
      if (scriptedGameActive) return;
      if (gameMode !== 'single' || !aiAutoPlay) return;

      const aiColor = playerColor === 'w' ? 'b' : 'w';
      // 소환전: 상대도 레버가 차면 먼저 당기고(공짜) 나서 둔다
      if (currentTurn === aiColor && summonCanPull(aiColor)) { pullSummonLever(aiColor).then(() => maybeScheduleAIMove()); return; }
      if (currentTurn === aiColor && summonBusy) return;
      if (currentTurn === aiColor) {
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (
            !scriptedGameActive &&
            gameMode === 'single' &&
            currentTurn === aiColor &&
            !isAnimatingMove &&
            !gameOver
          ) {
            triggerAIMoveNow();
          }
        }, AI_DELAY_MS);
      }
    }

    // =========================================================================
    // Feature 3 (3a, 3b, 3c): Chess Notation Parser & Step-Through Choreography
    // =========================================================================
    function createInitialVirtualBoard() {
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
      for (let c = 0; c < 8; c++) {
        b[7][c] = { type: backRow[c], color: 'w', hasMoved: false };
        b[6][c] = { type: 'pawn', color: 'w', hasMoved: false };
        b[1][c] = { type: 'pawn', color: 'b', hasMoved: false };
        b[0][c] = { type: backRow[c], color: 'b', hasMoved: false };
      }
      return b;
    }

    function getVirtualLegalMovesForSquare(r, c, vBoard) {
      const piece = vBoard[r][c];
      if (!piece) return [];
      const pseudo = getPseudoMovesForPiece(r, c, vBoard);
      const legal = [];
      for (const m of pseudo) {
        const savedTarget = vBoard[m.r][m.c];
        vBoard[m.r][m.c] = piece;
        vBoard[r][c] = null;
        const inCheck = isKingInCheck(piece.color, vBoard);
        vBoard[r][c] = piece;
        vBoard[m.r][m.c] = savedTarget;
        if (!inCheck) legal.push(m);
      }
      return legal;
    }

    function parseNotationToMoves(notationText) {
      const cleaned = String(notationText || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/;[^\n]*/g, ' ')
        .replace(/\([^)]*\)/g, ' ');

      const rawTokens = cleaned
        .split(/\s+/)
        .map((t) => t.replace(/^\d+\.+/g, '').trim())
        .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*|\d+\.?)$/.test(t));

      const vBoard = createInitialVirtualBoard();
      let turn = 'w';
      const parsedMoves = [];
      const promoMap = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
      const sanPieceMap = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king', P: 'pawn' };

      for (const rawTok of rawTokens) {
        let tok = rawTok.replace(/[+#!?]+$/g, '');
        if (!tok) continue;

        let matched = null;

        // 1. Castling (O-O / 0-0 / O-O-O / 0-0-0)
        if (/^(O-O-O|0-0-0|O-O|0-0)$/i.test(tok)) {
          const isQueenside = tok.length >= 5;
          const kr = turn === 'w' ? 7 : 0;
          const fromC = 4;
          const toC = isQueenside ? 2 : 6;
          if (vBoard[kr][fromC] && vBoard[kr][fromC].type === 'king') {
            matched = {
              fromR: kr,
              fromC,
              toR: kr,
              toC,
              pieceType: 'king',
              capture: false,
              promotion: null,
              castling: isQueenside ? 'q' : 'k'
            };
          }
        }

        // 2. Coordinate / UCI notation (e.g. e2e4, e2-e4, e4xd5, g1f3, e7e8q)
        if (!matched) {
          const uciMatch = tok.match(/^([a-h])([1-8])[-x]?([a-h])([1-8])(?:=?([qrbnQRBN]))?$/);
          if (uciMatch) {
            const fromC = uciMatch[1].charCodeAt(0) - 97;
            const fromR = 8 - parseInt(uciMatch[2], 10);
            const toC = uciMatch[3].charCodeAt(0) - 97;
            const toR = 8 - parseInt(uciMatch[4], 10);
            const promoChar = uciMatch[5] ? uciMatch[5].toLowerCase() : null;
            const p = vBoard[fromR]?.[fromC];
            if (p && p.color === turn) {
              matched = {
                fromR,
                fromC,
                toR,
                toC,
                pieceType: p.type,
                capture: Boolean(vBoard[toR]?.[toC]),
                promotion: promoChar ? promoMap[promoChar] : null
              };
            }
          }
        }

        // 3. Standard Algebraic Notation (SAN: e4, exd5, Nf3, Nc6, Bc4, Qxd5, Nbd7, R1e2, e8=Q)
        if (!matched) {
          let promotion = null;
          const promoEq = tok.match(/=([QRBNqrbn])$/);
          if (promoEq) {
            promotion = promoMap[promoEq[1].toLowerCase()] || 'queen';
            tok = tok.slice(0, -2);
          }

          let pieceType = 'pawn';
          let rest = tok;
          if (/^[NBRQK]/.test(rest)) {
            pieceType = sanPieceMap[rest[0]];
            rest = rest.slice(1);
          } else if (/^P/.test(rest)) {
            pieceType = 'pawn';
            rest = rest.slice(1);
          }

          const destMatch = rest.match(/([a-h])([1-8])$/);
          if (destMatch) {
            const toC = destMatch[1].charCodeAt(0) - 97;
            const toR = 8 - parseInt(destMatch[2], 10);
            const prefix = rest.slice(0, rest.length - 2).replace(/x/g, '');

            let disambigC = null;
            let disambigR = null;
            for (const ch of prefix) {
              if (ch >= 'a' && ch <= 'h') disambigC = ch.charCodeAt(0) - 97;
              else if (ch >= '1' && ch <= '8') disambigR = 8 - parseInt(ch, 10);
            }

            const candidates = [];
            for (let r = 0; r < 8; r++) {
              for (let c = 0; c < 8; c++) {
                const p = vBoard[r][c];
                if (!p || p.color !== turn || p.type !== pieceType) continue;
                if (disambigC !== null && c !== disambigC) continue;
                if (disambigR !== null && r !== disambigR) continue;
                const legals = getVirtualLegalMovesForSquare(r, c, vBoard);
                const hit = legals.find((m) => m.r === toR && m.c === toC);
                if (hit) {
                  candidates.push({
                    fromR: r,
                    fromC: c,
                    toR,
                    toC,
                    pieceType,
                    capture: Boolean(hit.capture || vBoard[toR][toC]),
                    promotion
                  });
                }
              }
            }
            if (candidates.length > 0) {
              matched = candidates[0];
            }
          }
        }

        if (!matched) {
          console.warn('Could not parse notation token:', rawTok);
          break;
        }

        const movingPiece = vBoard[matched.fromR][matched.fromC];
        vBoard[matched.fromR][matched.fromC] = null;
        if (matched.castling) {
          const kr = matched.fromR;
          if (matched.castling === 'k') {
            vBoard[kr][5] = vBoard[kr][7];
            vBoard[kr][7] = null;
          } else {
            vBoard[kr][3] = vBoard[kr][0];
            vBoard[kr][0] = null;
          }
        }
        const finalType =
          matched.promotion ||
          (movingPiece.type === 'pawn' && (matched.toR === 0 || matched.toR === 7)
            ? 'queen'
            : movingPiece.type);
        vBoard[matched.toR][matched.toC] = {
          type: finalType,
          color: turn,
          hasMoved: true
        };

        parsedMoves.push({
          index: parsedMoves.length,
          ply: parsedMoves.length + 1,
          moveNumber: Math.floor(parsedMoves.length / 2) + 1,
          color: turn,
          san: rawTok,
          fromR: matched.fromR,
          fromC: matched.fromC,
          toR: matched.toR,
          toC: matched.toC,
          pieceType: matched.pieceType,
          capture: matched.capture,
          promotion: matched.promotion || 'queen'
        });

        turn = turn === 'w' ? 'b' : 'w';
      }

      return parsedMoves;
    }

    function updateScriptBarUI() {
      const label = document.getElementById('script-step-label');
      const statusMsg = document.getElementById('script-status-msg');
      const prevBtn = document.getElementById('btn-script-prev');
      const nextBtn = document.getElementById('btn-script-next');

      const total = scriptMoves.length;
      if (label) {
        if (total === 0) {
          label.textContent = `Move ${moveHistory.length}`;
        } else if (scriptDeviated) {
          label.textContent = `Move ${moveHistory.length} • Custom Takeover`;
        } else if (scriptCursor < total) {
          const nextSan = scriptMoves[scriptCursor].san;
          label.textContent = `Step ${scriptCursor}/${total} • Next: ${nextSan}`;
        } else {
          label.textContent = `Step ${total}/${total} (Done)`;
        }
      }
      if (prevBtn) {
        prevBtn.disabled = moveHistory.length === 0 && !preMoveHighlightTask && !isAnimatingMove;
      }
      if (nextBtn) {
        nextBtn.disabled = gameOver || (!scriptDeviated && total > 0 && scriptCursor >= total && !preMoveHighlightTask);
      }
      if (statusMsg && total > 0) {
        if (scriptDeviated) {
          statusMsg.textContent = `Custom takeover active at Move ${moveHistory.length} (Use [ to step back or ] for AI move).`;
        } else {
          statusMsg.textContent = `Loaded ${total} half-moves. Step ${scriptCursor}/${total} ready (Use [ and ] to step, Arrow keys to rotate cam).`;
        }
      }
    }

    const DEFAULT_DIRECTOR_NOTATION =
      '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qd8 4. d4 c6 5. Bc4 h6 6. Nf3 Bg4 7. Bxf7+ Kxf7 8. Ne5+ Ke8 9. Qxg4 Nf6 10. Qg6#';

    function loadNotationScript(notationStr, options = {}) {
      const parsed = parseNotationToMoves(notationStr);
      scriptMoves = parsed;
      scriptCursor = 0;
      scriptDeviated = false;
      scriptedGameActive = parsed.length > 0;
      const inputEl = document.getElementById('input-notation');
      if (inputEl && notationStr) {
        inputEl.value = notationStr;
      }
      resetChessBoard(Boolean(options.orientCamera), true);
      updateScriptBarUI();
      return {
        ok: parsed.length > 0,
        count: parsed.length,
        moves: parsed
      };
    }

    function completeCurrentMoveImmediately() {
      if (preMoveHighlightTask) {
        const mv = preMoveHighlightTask.move;
        const fromScriptFlag = Boolean(preMoveHighlightTask.fromScript);
        preMoveHighlightTask = null;
        executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { fromScript: fromScriptFlag, promotion: mv.promotion });
      }
      let safety = 0;
      while (activeMoveTweens.length > 0 && safety < 200) {
        safety++;
        for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
          const done = activeMoveTweens[i](0.05);
          if (done) activeMoveTweens.splice(i, 1);
        }
      }
    }

    function isScriptMoveLegalOnCurrentBoard(mv) {
      if (!mv) return false;
      const piece = boardState[mv.fromR]?.[mv.fromC];
      if (!piece || piece.color !== currentTurn) return false;
      const destPiece = boardState[mv.toR]?.[mv.toC];
      if (destPiece && destPiece.color === piece.color) return false;
      const legals = getLegalMovesForPiece(mv.fromR, mv.fromC);
      return legals.some((m) => m.r === mv.toR && m.c === mv.toC);
    }

    function stepScriptForward() {
      if (gameOver) return false;

      // If a move animation or pre-move highlight is currently running, finish it cleanly before advancing
      if (isAnimatingMove || preMoveHighlightTask) {
        completeCurrentMoveImmediately();
        if (gameOver) return false;
        if (!scriptDeviated && scriptMoves.length > 0 && scriptCursor >= scriptMoves.length) return false;
      }

      // If no notation script has been loaded yet and no moves have been played, parse the default script in #input-notation
      if (scriptMoves.length === 0 && moveHistory.length === 0) {
        const defaultPgn =
          document.getElementById('input-notation')?.value || DEFAULT_DIRECTOR_NOTATION;
        loadNotationScript(defaultPgn, { orientCamera: false });
      }

      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
        dropAiThought();
      }

      // Determine whether the next scripted move is still valid on the current board
      let nextMove = null;
      let isFromScript = false;
      if (!scriptDeviated && scriptCursor < scriptMoves.length) {
        const candidate = scriptMoves[scriptCursor];
        if (isScriptMoveLegalOnCurrentBoard(candidate)) {
          nextMove = candidate;
          isFromScript = true;
          scriptedGameActive = true;
        } else {
          scriptDeviated = true;
          scriptedGameActive = false;
        }
      }

      // If the user took over and deviated from the script, Next ] cleanly executes a smart legal move for currentTurn
      if (!nextMove) {
        if (!scriptDeviated && scriptMoves.length > 0 && scriptCursor >= scriptMoves.length) {
          return false;
        }
        const aiFallback = chooseSmartAIMove(currentTurn);
        if (!aiFallback) return false;
        nextMove = {
          fromR: aiFallback.fromR,
          fromC: aiFallback.fromC,
          toR: aiFallback.toR,
          toC: aiFallback.toC,
          color: currentTurn
        };
        isFromScript = false;
      }

      const chkHighlight = document.getElementById('chk-premove-highlight');
      const chkBoth = document.getElementById('chk-premove-both');
      const showPreHighlight = chkHighlight ? chkHighlight.checked : true;
      const highlightBothSides = chkBoth ? chkBoth.checked : false;

      // Feature 3c: When triggering moves for the player's side (or both sides if toggled),
      // first show selecting the piece and its legal destination squares before executing the move!
      if (showPreHighlight && (nextMove.color === playerColor || highlightBothSides)) {
        selectedSquare = { r: nextMove.fromR, c: nextMove.fromC };
        validMoves = getLegalMovesForPiece(nextMove.fromR, nextMove.fromC);
        showSquareHighlights(nextMove.fromR, nextMove.fromC, validMoves);
        preMoveHighlightTask = {
          move: nextMove,
          fromScript: isFromScript,
          elapsedSim: 0,
          startWallMs: performance.now(),
          duration: 0.62
        };
        updateScriptBarUI();
        return true;
      }

      return executeChessMove(nextMove.fromR, nextMove.fromC, nextMove.toR, nextMove.toC, {
        fromScript: isFromScript,
        promotion: nextMove.promotion
      });
    }

    function stepScriptBackward() {
      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        updateScriptBarUI();
        return true;
      }

      if (moveHistory.length === 0) {
        return false;
      }

      const lastEntry = moveHistory.pop();
      restoreBoardSnapshot(lastEntry.snapshot);
      return true;
    }

    // =========================================================================
    // Feature 1: Toggle All On-Screen UI Off/On for Clean Cinematic Recording
    // =========================================================================
    function toggleUI(forceHidden) {
      const shouldHide =
        typeof forceHidden === 'boolean'
          ? forceHidden
          : !document.body.classList.contains('cinematic-ui-hidden');
      document.body.classList.toggle('cinematic-ui-hidden', shouldHide);
      const btnHide = document.getElementById('btn-hide-ui');
      if (btnHide) {
        const t = getTranslations(getCurrentLang());
        btnHide.textContent = shouldHide ? t.showUi : t.hideUi;
      }
      return shouldHide;
    }

    // =========================================================================
    // Feature 4: Video-Game Style WASD + R/F Translation & Arrow-Key Rotation
    // with Configurable Speed (Default 10%) & Smooth Ease-In / Ease-Out
    // =========================================================================
    const heldCameraKeys = new Set();
    const CAM_MOVE_KEY_CODES = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyR',
      'KeyF',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight'
    ]);
    let cameraKeySpeedPct = 35;
    let cameraRotSpeedPct = 35;
    const keyMoveVelocity = new THREE.Vector3(0, 0, 0);
    const keyRotVelocity = { yaw: 0, pitch: 0 };

    function setCameraKeySpeedPercent(pct) {
      const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
      cameraKeySpeedPct = clamped;
      const sliderEl = document.getElementById('input-cam-speed');
      const valEl = document.getElementById('cam-speed-val');
      if (sliderEl && Number(sliderEl.value) !== clamped) {
        sliderEl.value = String(clamped);
      }
      if (valEl) {
        valEl.textContent = `${clamped}%`;
      }
      return cameraKeySpeedPct;
    }

    function setCameraRotSpeedPercent(pct) {
      const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
      cameraRotSpeedPct = clamped;
      const sliderEl = document.getElementById('input-rot-speed');
      const valEl = document.getElementById('rot-speed-val');
      if (sliderEl && Number(sliderEl.value) !== clamped) {
        sliderEl.value = String(clamped);
      }
      if (valEl) {
        valEl.textContent = `${clamped}%`;
      }
      return cameraRotSpeedPct;
    }

    const camSpeedSliderEl = document.getElementById('input-cam-speed');
    if (camSpeedSliderEl) {
      camSpeedSliderEl.addEventListener('input', (e) => {
        setCameraKeySpeedPercent(e.target.value);
      });
      camSpeedSliderEl.addEventListener('change', (e) => {
        setCameraKeySpeedPercent(e.target.value);
      });
    }

    const rotSpeedSliderEl = document.getElementById('input-rot-speed');
    if (rotSpeedSliderEl) {
      rotSpeedSliderEl.addEventListener('input', (e) => {
        setCameraRotSpeedPercent(e.target.value);
      });
      rotSpeedSliderEl.addEventListener('change', (e) => {
        setCameraRotSpeedPercent(e.target.value);
      });
    }

    function isTypingInInput(el) {
      if (!el) return false;
      const tag = (el.tagName || '').toUpperCase();
      if (tag === 'TEXTAREA' || el.isContentEditable) return true;
      if (tag === 'INPUT') {
        const type = (el.type || '').toLowerCase();
        return type !== 'range' && type !== 'checkbox' && type !== 'button';
      }
      return false;
    }

    window.addEventListener('keydown', (e) => {
      if (isTypingInInput(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (CAM_MOVE_KEY_CODES.has(e.code)) {
        e.preventDefault();
        heldCameraKeys.add(e.code);
        return;
      }

      if (e.code === 'KeyH' || e.code === 'KeyU') {
        e.preventDefault();
        toggleUI();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (CAM_MOVE_KEY_CODES.has(e.code)) {
        heldCameraKeys.delete(e.code);
      }
    });

    window.addEventListener('blur', () => {
      heldCameraKeys.clear();
    });

    // =========================================================================
    // Feature 7: Checkmate Rigged King Fall-Over Animation & Cathedral Overlay
    // =========================================================================
    function spawnKingFallImpact(worldPos, color) {
      const mat = color === 'w' ? whitePieceMat : blackPieceMat;
      for (let i = 0; i < 18; i++) {
        const sz = 0.015 + Math.random() * 0.028;
        const geo = new THREE.DodecahedronGeometry(sz, 0);
        const frag = new THREE.Mesh(geo, mat);
        frag.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.14,
          BOARD_SURFACE_Y + 0.04 + Math.random() * 0.10,
          worldPos.z + (Math.random() - 0.5) * 0.14
        );
        frag.castShadow = true;
        scene.add(frag);
        shatterDebris.push({
          mesh: frag,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 1.45,
            0.65 + Math.random() * 1.25,
            (Math.random() - 0.5) * 1.45
          ),
          rotVel: new THREE.Vector3(
            Math.random() * 8,
            Math.random() * 8,
            Math.random() * 8
          ),
          life: 1.65
        });
      }
      impactFlashLight.position.set(worldPos.x, BOARD_SURFACE_Y + 0.35, worldPos.z);
      impactFlashLight.intensity = 6.2;
    }

    let drawBannerShown = false;
    function showDrawBanner(subtitle) {
      if (drawBannerShown || puzzle) return;
      drawBannerShown = true;
      const t = getTranslations(getCurrentLang());
      document.getElementById('checkmate-crown').textContent = '🤝';
      document.getElementById('checkmate-title').textContent = t.drawTitle;
      document.getElementById('checkmate-subtitle').textContent = subtitle;
      document.getElementById('btn-checkmate-replay').style.display = 'none';
      document.getElementById('checkmate-overlay').classList.add('visible');
    }

    function showCheckmateBanner(winnerColor, defeatedColor) {
      const overlay = document.getElementById('checkmate-overlay');
      const crownEl = document.getElementById('checkmate-crown');
      document.getElementById('btn-checkmate-replay').style.display = '';
      const titleEl = document.getElementById('checkmate-title');
      const subEl = document.getElementById('checkmate-subtitle');

      const t = getTranslations(getCurrentLang());
      if (crownEl) crownEl.textContent = winnerColor === 'w' ? '♔' : '♚';
      if (titleEl) titleEl.textContent = t.checkmateTitle;
      if (subEl) {
        subEl.textContent = winnerColor === 'w' ? t.whiteTriumphs : t.blackTriumphs;
        if (lastTrophy) {
          const ko = getCurrentLang() !== 'en';
          const name = (ko ? lastTrophy.name?.ko : lastTrophy.name?.en) || lastTrophy.item;
          const line = document.createElement('div');
          line.className = 'trophy-line';
          line.textContent = ko ? `전리품 획득: ${name}` : `Trophy won: ${name}`;
          subEl.appendChild(line);
          flyTrophy(line, lastTrophy.item, name);
          lastTrophy = null;
        }
      }
      if (overlay) {
        overlay.classList.add('visible');
      }
      document.body.classList.remove('checkmate-in-progress');
      checkmateState.bannerVisible = true;
    }

    function triggerCheckmateSequence(defeatedColor = currentTurn, winnerColor = null) {
      const actualWinner = winnerColor || (defeatedColor === 'w' ? 'b' : 'w');

      // Find the defeated King on the board
      let kingPiece = null;
      let kingR = -1;
      let kingC = -1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.type === 'king' && p.color === defeatedColor) {
            kingPiece = p;
            kingR = r;
            kingC = c;
            break;
          }
        }
      }

      checkmateState.active = true;
      document.body.classList.add('checkmate-in-progress');
      checkmateState.defeatedColor = defeatedColor;
      checkmateState.winnerColor = actualWinner;
      checkmateState.kingFallAngleDeg = 0;
      checkmateState.phase = 'stagger';

      if (!kingPiece || !kingPiece.mesh) {
        showCheckmateBanner(actualWinner, defeatedColor);
        return false;
      }

      // Find the checkmating attacker piece so the King falls away from the blow or into the clearest open square
      let attackerPos = null;
      if (moveHistory.length > 0) {
        const lastMv = moveHistory[moveHistory.length - 1].move;
        if (lastMv) {
          attackerPos = boardToWorld(lastMv.toR, lastMv.toC);
        }
      }
      if (!attackerPos) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            if (p && p.color === actualWinner) {
              const moves = getPseudoMovesForPiece(r, c, boardState);
              if (moves.some((m) => m.r === kingR && m.c === kingC)) {
                attackerPos = boardToWorld(r, c);
                break;
              }
            }
          }
        }
      }

      const homePos = boardToWorld(kingR, kingC);
      const forwardDirZ = defeatedColor === 'b' ? 1 : -1;

      // Evaluate 16 candidate fall directions around the King to pick the clearest open path on the board
      let bestDirX = 0.24;
      let bestDirZ = forwardDirZ * 0.97;
      let bestScore = -Infinity;

      const awayFromAttacker = attackerPos
        ? new THREE.Vector2(homePos.x - attackerPos.x, homePos.z - attackerPos.z).normalize()
        : new THREE.Vector2(0.25, forwardDirZ).normalize();

      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        // Check where the King's crown (0.50m from base) lands in board coordinates
        const tipWorldX = homePos.x + dx * 0.44;
        const tipWorldZ = homePos.z + dz * 0.44;
        const tipC = Math.round(tipWorldX / BOARD_SQ_SIZE + 3.5);
        const tipR = Math.round(tipWorldZ / BOARD_SQ_SIZE + 3.5);

        let score = 0;
        // Prefer staying inside the 8x8 board surface
        if (tipR >= 0 && tipR < 8 && tipC >= 0 && tipC < 8) {
          score += 40;
          const occ = boardState[tipR]?.[tipC];
          if (!occ) {
            score += 65; // Open square for the fallen King's body & crown!
          } else if (occ !== kingPiece) {
            score -= 50;
          }
        } else {
          score -= 35;
        }

        // Prefer falling away from the attacker's blow or forward-diagonally toward the center
        score += (dx * awayFromAttacker.x + dz * awayFromAttacker.y) * 18;
        score += dz * forwardDirZ * 14;

        if (score > bestScore) {
          bestScore = score;
          bestDirX = dx;
          bestDirZ = dz;
        }
      }

      const fallLen = Math.hypot(bestDirX, bestDirZ) || 1;
      const fallDirX = bestDirX / fallLen;
      const fallDirZ = bestDirZ / fallLen;

      // Highlight the defeated King's square with a crimson-and-gold Checkmate ring
      clearSquareHighlights();
      moveMarks.mate(kingR, kingC);

      // Rigged animals (2026-10-30): no toppling, no brazier — the defeated king kneels (clamped Kneel clip) and
      // every piece of the winning side cheers. Mild, cartoon-like (PLAN §14.0 rating notes). Statues keep the
      // topple below.
      if (kingPiece.rig && kingPiece.rig !== 'statue') {
        checkmateState.phase = 'kneel';
        playPieceClip(kingPiece, 'kneel', false, 0.2);
        let i = 0;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            if (!p || p.color !== actualWinner) continue;
            const delay = 250 + (i++ % 6) * 90;           // a ripple, not a unison
            setTimeout(() => {
              if (checkmateState.active && boardState[r][c] === p) playPieceClip(p, 'victory', true, 0.25);
            }, delay);
          }
        }
        if (heldCameraKeys.size === 0) {
          const camSideX = homePos.x >= 0 ? -1.2 : 1.2;
          smoothCameraTo(
            new THREE.Vector3(homePos.x + camSideX, BOARD_SURFACE_Y + 1.05, homePos.z + forwardDirZ * 1.6),
            new THREE.Vector3(homePos.x, BOARD_SURFACE_Y + 0.3, homePos.z),
            0.95
          );
        }
        setTimeout(() => {
          if (!checkmateState.active) return;
          checkmateState.phase = 'fallen';
          showCheckmateBanner(actualWinner, defeatedColor);
        }, 1300);
        return true;
      }

      // Pause the King's idle mixer so its stone statue mesh pivots cleanly as a rigid monument
      if (kingPiece.currentAction) {
        kingPiece.currentAction.paused = true;
      }

      // Face the King toward the checkmating attacker (or forward) before toppling
      const baseYaw = attackerPos
        ? Math.atan2(attackerPos.x - homePos.x, attackerPos.z - homePos.z)
        : (defeatedColor === 'w' ? Math.PI : 0);
      const qBaseFacing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), baseYaw);
      // Right-handed horizontal axis perpendicular to fallDir so +angle pitches the King's crown toward (fallDirX, 0, fallDirZ)
      const tiltAxis = new THREE.Vector3(fallDirZ, 0, -fallDirX).normalize();
      const qTilt = new THREE.Quaternion();

      // Smoothly frame the checkmate on the board if the user isn't manually flying the camera with WASD
      if (heldCameraKeys.size === 0) {
        const camSideX = homePos.x >= 0 ? -1.35 : 1.35;
        const camSideZ = homePos.z + forwardDirZ * 1.45;
        smoothCameraTo(
          new THREE.Vector3(homePos.x + camSideX, BOARD_SURFACE_Y + 1.15, camSideZ),
          new THREE.Vector3(
            homePos.x + fallDirX * 0.22,
            BOARD_SURFACE_Y + 0.18,
            homePos.z + fallDirZ * 0.22
          ),
          0.95
        );
      }

      const RIM_RADIUS = 0.135;    // Pedestal bottom rim radius so the lower edge stays grounded on the board
      const MAX_FALL_RAD = 1.50;   // 86 degrees: King lies fallen on its side across the board tiles
      const tStagger = 0.36;
      const tImpact = 1.12;
      const tTotal = 1.82;

      let elapsed = 0;
      let impactTriggered = false;
      let bannerShown = false;

      function applyKingTopplePose(thetaRad, shudderRoll = 0) {
        const clampedTheta = Math.max(-0.15, Math.min(1.55, thetaRad));
        checkmateState.kingFallAngleDeg = Number(((clampedTheta * 180) / Math.PI).toFixed(1));

        const px = homePos.x + fallDirX * RIM_RADIUS * (1 - Math.cos(clampedTheta));
        const py = BOARD_SURFACE_Y + RIM_RADIUS * Math.sin(Math.max(0, clampedTheta));
        const pz = homePos.z + fallDirZ * RIM_RADIUS * (1 - Math.cos(clampedTheta));
        kingPiece.mesh.position.set(px, py, pz);

        qTilt.setFromAxisAngle(tiltAxis, clampedTheta);
        if (Math.abs(shudderRoll) > 1e-4) {
          const qShudder = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(fallDirX, 0, fallDirZ),
            shudderRoll
          );
          qTilt.multiply(qShudder);
        }
        kingPiece.mesh.quaternion.copy(qTilt).multiply(qBaseFacing);
      }

      function stepKingFall(dt) {
        if (!checkmateState.active || !kingPiece.mesh) return true;
        elapsed += dt;

        if (!bannerShown && elapsed >= 0.48) {
          bannerShown = true;
          showCheckmateBanner(actualWinner, defeatedColor);
        }

        if (elapsed <= tStagger) {
          // Phase 1: Royal Stagger & Tremor as the checkmate blow echoes through the King statue
          checkmateState.phase = 'stagger';
          const u = elapsed / tStagger;
          const shudder = Math.sin(u * Math.PI * 6) * 0.065 * (1 - u * 0.3);
          const initialLean = u * u * 0.12;
          applyKingTopplePose(initialLean, shudder);
        } else if (elapsed <= tImpact) {
          // Phase 2: Accelerating Gravity Topple around the stone pedestal rim (0.12 rad -> 1.50 rad = 86 deg)
          checkmateState.phase = 'topple';
          const u = Math.min(1, (elapsed - tStagger) / (tImpact - tStagger));
          const gravCurve = Math.pow(u, 2.25);
          const theta = 0.12 + (MAX_FALL_RAD - 0.12) * gravCurve;
          applyKingTopplePose(theta, 0);
        } else {
          // Phase 3: Heavy Stone Impact, Crown Shard Burst & Damped Restitution Bounce
          checkmateState.phase = 'impact';
          if (!impactTriggered) {
            impactTriggered = true;
            const crownImpactPos = new THREE.Vector3(
              homePos.x + fallDirX * 0.45,
              BOARD_SURFACE_Y,
              homePos.z + fallDirZ * 0.45
            );
            spawnKingFallImpact(crownImpactPos, defeatedColor);
          }

          const uBounce = Math.min(1, (elapsed - tImpact) / (tTotal - tImpact));
          const bounceAmp = 0.13 * Math.pow(1 - uBounce, 1.85);
          const theta = MAX_FALL_RAD - Math.abs(Math.sin(uBounce * Math.PI * 2.0)) * bounceAmp;
          applyKingTopplePose(theta, 0);

          // Subtle damped camera tremor when the heavy stone King crashes onto the altar board
          if (elapsed <= tImpact + 0.28) {
            const sProg = (elapsed - tImpact) / 0.28;
            const decay = (1 - sProg) * (1 - sProg);
            camera.position.y += Math.cos(sProg * Math.PI * 8) * 0.022 * decay;
          }
        }

        if (elapsed >= tTotal) {
          applyKingTopplePose(MAX_FALL_RAD, 0);
          checkmateState.phase = 'fallen';
          if (!bannerShown) {
            showCheckmateBanner(actualWinner, defeatedColor);
          }
          return true;
        }
        return false;
      }

      activeMoveTweens.push(stepKingFall);
      return true;
    }

    // =========================================================================
    // UI & Turn Status Updates
    // =========================================================================
    function updateTurnUI() {
      const turnDot = document.getElementById('turn-dot');
      const turnText = document.getElementById('turn-text');
      const modeBadge = document.getElementById('mode-badge');
      const btnAiMove = document.getElementById('btn-ai-move');
      const btnSideToggle = document.getElementById('btn-side-toggle');
      const roomPill = document.getElementById('room-pill');
      const capturedTray = document.getElementById('captured-tray');
      const t = getTranslations(getCurrentLang());

      turnDot.className = 'turn-dot' + (currentTurn === 'b' ? ' black' : '');
      document.body.classList.toggle('my-turn', !gameOver && !scriptedGameActive && currentTurn === playerColor);

      const legalMoves = getAllLegalMoves(currentTurn);
      const inCheck = referee.inCheck(currentTurn);
      const stdReason = referee.turn() === currentTurn ? referee.gameOverReason() : null;
      // 계약전(SC-1, §3.2-1): 체크메이트 → 계약 2개 → 스테일메이트 → 반복 → 50수 → 킹만 남음 → 차례 상한.
      // 「킹만 남음」 말고는 기물 부족으로 끝내지 않는다 — 메이트가 안 돼도 목표 포획으로 이길 수 있다.
      const verdict = contract && referee.turn() === currentTurn ? contractVerdict(contract, referee.history(), referee.contractStandard(), undefined, contractWager) : null;
      const endReason = verdict && stdReason === 'insufficient' ? null : stdReason;
      // 소환전: 셋을 먼저 잡으면 왕관, 상한에서는 많이 잡은 쪽(체크메이트 · 스테일메이트는 아래 보통 판정)
      const summonEnd = summonLab && summonState === 'playing' && !gameOver ? summonVerdict(summonCaptures(), moveHistory.length) : null;

      // 3대 3: 둘 먼저 잡으면 승리, 25반수 뒤에는 조커 칸(기보에서 다시 센다). 심판이 앞서 있는 연출 중에는 판정하지 않는다.
      const trioEnd = trioLab && trioState === 'playing' && !gameOver && referee.turn() === currentTurn ? trioVerdict(summonCaptures(), referee.history(), legalMoves.length === 0) : null;
      if (trioEnd) {
        trioLast = trioEnd;
        hillNow = trioEnd.hill || null;
        hillLeft = hillNow && !trioEnd.over ? trioEnd.pliesLeft : 0;
        noteTrioHill();
      }

      if (trioEnd?.over) {
        gameOver = true;
        const cap = summonCaptures();
        const sideName = (c) => (c === playerColor ? '내' : '상대');
        const result = !trioEnd.winner ? 'draw' : trioEnd.winner === playerColor ? 'win' : 'loss';
        const line = trioEnd.reason === 'trio' ? `${sideName(trioEnd.winner)} 승리 — 말 둘을 먼저 잡았습니다 (${cap.w} 대 ${cap.b})`
          : trioEnd.reason === 'hill' ? `${sideName(trioEnd.winner)} 조커 왕관 — 조커 칸을 ${HILL_HOLD}번 지켰습니다`
          : trioEnd.reason === 'stuck' ? '둘 수 있는 수가 없습니다 — 무승부' : `무승부 (${cap.w} 대 ${cap.b})`;
        turnText.textContent = trioEnd.reason === 'trio' ? `${sideName(trioEnd.winner)} 승리` : trioEnd.reason === 'hill' ? `${sideName(trioEnd.winner)} 조커 왕관` : '무승부';
        showDrawBanner(line);
        document.getElementById('checkmate-crown').textContent = result === 'win' ? '👑' : result === 'loss' ? '🏳️' : '🤝';
        document.getElementById('checkmate-title').textContent = result === 'win' ? (trioEnd.reason === 'hill' ? '조커 왕관' : '승리') : result === 'loss' ? '상대 승리' : t.drawTitle;
        const tone = result === 'win' ? 'mate' : result === 'loss' ? 'lose' : 'draw';
        if (fxHoldTimer) pendingFinishSound = tone;
        else sfx.play(tone, 0.25);
        finishTrio(result, trioEnd.reason);
        reportGameEnd(result, { reason: trioEnd.reason });
      } else if (summonEnd) {
        gameOver = true;
        const cap = summonCaptures();
        const sideName = (c) => (c === playerColor ? '내' : '상대');
        const result = !summonEnd.winner ? 'draw' : summonEnd.winner === playerColor ? 'win' : 'loss';
        const line = summonEnd.reason === 'summon' ? `${sideName(summonEnd.winner)} 왕관 — 말 셋을 먼저 잡았습니다 (${cap.w} 대 ${cap.b})`
          : summonEnd.winner ? `24차례 끝 — ${sideName(summonEnd.winner)} 승리 (${cap.w} 대 ${cap.b})` : `24차례 끝 — 무승부 (${cap.w} 대 ${cap.b})`;
        turnText.textContent = summonEnd.reason === 'summon' ? `${sideName(summonEnd.winner)} 왕관` : '24차례 판정';
        showDrawBanner(line);
        document.getElementById('checkmate-crown').textContent = result === 'win' ? '👑' : result === 'loss' ? '🏳️' : '🤝';
        document.getElementById('checkmate-title').textContent = result === 'win' ? '왕관 완성' : result === 'loss' ? '상대가 왕관' : t.drawTitle;
        sfx.play(result === 'win' ? 'mate' : result === 'loss' ? 'lose' : 'draw', 0.25);
        if (summonEnd.winner && !fxHoldTimer) playFlourish(kingOf(summonEnd.winner), 'roar');
        finishSummon(result, moveHistory.length);
        reportGameEnd(result, { reason: summonEnd.reason });
      } else if (verdict?.over && (verdict.reason === 'contract' || verdict.reason === 'hill' || verdict.reason === 'limit' || verdict.reason === 'kings')) {
        if (!gameOver) {
          gameOver = true;
          const { w, b } = verdict.progress;
          const sideName = (c) => (c === 'w' ? t.whiteColor : t.blackColor);
          const line = verdict.reason === 'contract' ? `${sideName(verdict.winner)} 왕관 완성 — 보석 ${verdict.progress.need?.[verdict.winner] === 3 ? '셋' : '둘'}을 먼저 모았습니다`
            : verdict.reason === 'hill' ? `${sideName(verdict.winner)} 조커 왕관 — 조커 칸을 ${HILL_HOLD}번 지켰습니다`
            : verdict.reason === 'kings' ? '킹만 남았습니다 — 무승부'
            : verdict.winner ? `24차례 끝 — ${sideName(verdict.winner)} 승리 (계약 ${Math.max(w.done, b.done)} 대 ${Math.min(w.done, b.done)})`
            : `24차례 끝 — 무승부 (계약 ${w.done} 대 ${b.done})`;
          // 위쪽 차례 글자는 짧게(길면 단추 줄을 밀어낸다), 자세한 줄은 배너에
          turnText.textContent = verdict.reason === 'contract' ? `${sideName(verdict.winner)} 왕관 완성` : verdict.reason === 'hill' ? `${sideName(verdict.winner)} 조커 왕관` : verdict.winner ? `24차례 판정 — ${sideName(verdict.winner)} 승` : '무승부';
          const result = !verdict.winner ? 'draw' : verdict.winner === playerColor ? 'win' : 'loss';
          showDrawBanner(line);
          document.getElementById('checkmate-crown').textContent = result === 'win' ? '👑' : result === 'loss' ? '🏳️' : '🤝';
          document.getElementById('checkmate-title').textContent = verdict.reason === 'contract' ? '왕관 완성' : verdict.reason === 'hill' ? '조커 왕관' : result === 'draw' ? t.drawTitle : '24차례 판정';
          const tone = result === 'win' ? 'mate' : result === 'loss' ? 'lose' : 'draw';
          if (fxHoldTimer) pendingFinishSound = tone;
          else sfx.play(tone, 0.25);
          if (verdict.winner && !fxHoldTimer) playFlourish(kingOf(verdict.winner), 'roar');
          refreshContract(false);
          reportGameEnd(result, { reason: verdict.reason });
        }
      } else if (!trioLab && (legalMoves.length === 0 || endReason)) {
        gameOver = true;
        if (endReason === 'checkmate' || (legalMoves.length === 0 && inCheck)) {
          const winner = currentTurn === 'w' ? t.blackColor : t.whiteColor;
          turnText.textContent = t.checkmateWin(winner);
          if (!checkmateState.active) {
            if (!contract) awardRivalWin(currentTurn === 'w' ? 'b' : 'w');   // 계약전은 라이벌 사다리에 닿지 않는다
            triggerCheckmateSequence(currentTurn, currentTurn === 'w' ? 'b' : 'w');
          }
          if (summonLab) finishSummon(currentTurn === playerColor ? 'loss' : 'win', moveHistory.length);
          reportGameEnd(currentTurn === playerColor ? 'loss' : 'win', { reason: 'checkmate' });
        } else if (endReason === 'stalemate' || legalMoves.length === 0) {
          turnText.textContent = t.stalemate;
          showDrawBanner(t.stalemate);
          if (summonLab) finishSummon('draw', moveHistory.length);
          reportGameEnd('draw', { reason: 'stalemate' });
        } else {
          turnText.textContent = (t.drawBy && t.drawBy(endReason)) || t.stalemate;
          showDrawBanner(turnText.textContent);
          if (summonLab) finishSummon('draw', moveHistory.length);
          reportGameEnd('draw', { reason: endReason });
        }
      } else {
        // 차례 판(플레이 화면 개편 2026-11-13): 내가 두는 판에서는 색 이름 대신 「내 차례 / 상대 차례」.
        const seated = !scriptedGameActive && (playerColor === 'w' || playerColor === 'b');
        const en = getCurrentLang() === 'en';
        const turnLabel = !seated ? (currentTurn === 'w' ? t.turnWhite : t.turnBlack) : currentTurn === playerColor ? (en ? 'Your move' : '내 차례') : (en ? 'Their move' : '상대 차례');
        const aiColor = playerColor === 'w' ? 'b' : 'w';
        const isAiTurn = !scriptedGameActive && gameMode === 'single' && currentTurn === aiColor;
        if (inCheck) {
          turnText.textContent = `${turnLabel} ${t.checkSuffix}`;
        } else if (isAiTurn) {
          turnText.textContent = `${turnLabel} ${t.aiThinkingSuffix}`;
        } else {
          turnText.textContent = turnLabel;
        }
      }

      if (modeBadge) {
        modeBadge.textContent = playerColor === 'w' ? t.playingAsWhite : t.playingAsBlack;
      }
      // 친구 대전(랭크 포함)에서는 「AI 수」·「색 바꾸기」를 숨긴다 — AI 가 내 수를 대신 두면 사람끼리 두는 판이 아니다
      // (기획서 §12.1 「랭크 중 btn-ai-move 비활성」, LA-R R-1). 클릭 처리도 막는다.
      if (btnAiMove) {
        btnAiMove.style.display = gameMode === 'multi' ? 'none' : 'inline-flex';
        btnAiMove.textContent = t.aiMove;
      }
      if (btnSideToggle) {
        btnSideToggle.style.display = gameMode === 'multi' ? 'none' : 'inline-flex';
        btnSideToggle.textContent = playerColor === 'w' ? t.playAsBlack : t.playAsWhite;
      }
      if (roomPill) {
        roomPill.style.display = 'none';
      }

      if (capturedTray) {
        if (capturedByWhite > 0 || capturedByBlack > 0) {
          const lang = getCurrentLang();
          // TA-2 (2026-11-04 시험 A): 「백: n | 흑: m」은 잡은 수인지 잃은 수인지 읽히지 않았다. 내가 둘 때는 나/상대로 적는다.
          if (playerColor === 'w' || playerColor === 'b') {
            const mine = playerColor === 'w' ? capturedByWhite : capturedByBlack;
            const theirs = playerColor === 'w' ? capturedByBlack : capturedByWhite;
            capturedTray.textContent = lang === 'ko' ? `내가 잡음 ${mine} · 상대가 잡음 ${theirs}` : `You took ${mine} · They took ${theirs}`;
          } else if (lang === 'ko') {
            capturedTray.textContent = `백이 잡음 ${capturedByWhite} · 흑이 잡음 ${capturedByBlack}`;
          } else {
            capturedTray.textContent = `White took ${capturedByWhite} · Black took ${capturedByBlack}`;
          }
        } else {
          capturedTray.textContent = '';
        }
      }
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      refreshSummon();
    }

    // =========================================================================
    // Raycasting & Board Interaction
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    raycaster.layers.enableAll();   // 계층 렌더가 보드를 정적 층(1)에 두어도 칸을 집을 수 있게
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    // DR-2b 끌기: 내 말에서 시작한 끌기는 카메라를 돌리지 않고 그 말을 옮긴다 — 끌기 시작 = 말 누르기, 놓은 칸 = 두 번째 누르기
    // (미리 두기도 같은 길). 다른 곳에서 시작한 끌기는 예전처럼 카메라를 돌린다. 말이 손가락을 따라오지는 않는다(표시만).
    let dragFrom = null;          // { r, c } — the press began on a piece the player may pick up
    let dragShown = false;        // the pick-up already happened (marks are showing)
    let dragHeldOrbit = false;    // this drag turned the camera controls off
    const dragStats = { started: 0, moved: 0 };
    function aimPointer(e) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
    }
    function releaseDrag() {
      dragFrom = null;
      dragShown = false;
      // A capture duel that began during the drag owns the camera now; it turns the controls back on when it ends.
      if (dragHeldOrbit && !activeDuelSavedCam) orbitControls.enabled = true;
      dragHeldOrbit = false;
    }
    function mayPickUp(sq) {
      if (!sq || gameOver || promotionPickerOpen) return false;
      if (premoveWaiting()) return referee.colorAt(sq.r, sq.c) === playerColor;
      if (isAnimatingMove || (gameMode === 'multi' && currentTurn !== playerColor)) return false;
      if (gameMode === 'single' && !scriptedGameActive && currentTurn !== playerColor && (aiThinking || aiTimer !== null)) return false;
      return boardState[sq.r][sq.c]?.color === currentTurn;
    }

    renderer.domElement.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      releaseDrag();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      aimPointer(e);
      const sq = squareUnderPointer();
      if (!mayPickUp(sq)) return;
      dragFrom = sq;
      if (orbitControls.enabled) {
        orbitControls.enabled = false;
        dragHeldOrbit = true;
      }
    });

    renderer.domElement.addEventListener('pointermove', (e) => {
      if (!dragFrom || dragShown) return;
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) <= 6) return;
      dragShown = true;
      dragStats.started += 1;
      // A premove pick of the same piece is already showing: picking it again would put it down.
      if (!(preSel && preSel.r === dragFrom.r && preSel.c === dragFrom.c)) boardTap(dragFrom);
    });

    renderer.domElement.addEventListener('pointercancel', releaseDrag);

    renderer.domElement.addEventListener('pointerup', (e) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const from = dragFrom;
      const shown = dragShown;
      releaseDrag();
      if (gameOver) return;
      aimPointer(e);
      if (moveDist > 6) {
        if (!from) return;            // a drag that began off my pieces turned the camera
        if (!shown && !(preSel && preSel.r === from.r && preSel.c === from.c)) boardTap(from);
        const to = squareUnderPointer();
        if (!to || (to.r === from.r && to.c === from.c)) return;   // dropped where it began: stays picked up
        const sig = () => `${referee.history().length}:${premove ? `${premove.toR}${premove.toC}` : ''}`;
        const before = sig();
        boardTap(to);
        if (sig() !== before) dragStats.moved += 1;   // a move made, or a premove set
        return;
      }
      boardTap(squareUnderPointer());
    });

    // The square a tap means: null when the tap missed the board, undefined when it hit something that is no square.
    function squareUnderPointer() {
      const waiting = premoveWaiting();
      // While waiting for the turn the referee says whose piece stands where (the animation may still be walking there).
      const mine = waiting ? playerColor : currentTurn;
      const colorOf = (r, c) => (waiting ? referee.colorAt(r, c) : boardState[r][c]?.color);
      const choices = waiting ? (preSel ? preSel.moves : []) : (selectedSquare ? validMoves : []);

      const pieceMeshes = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] && boardState[r][c].mesh) {
            pieceMeshes.push(boardState[r][c].mesh);
          }
        }
      }

      const hits = raycaster.intersectObjects([...pieceMeshes, ...boardSquareMeshes], true);
      if (hits.length === 0) return null;

      // What a hit stands for: a piece (its square) or a board square.
      const squareOf = (hit) => {
        for (let obj = hit.object; obj; obj = obj.parent) {
          if (obj.userData?.piece) return { r: obj.userData.piece.r, c: obj.userData.piece.c, isPiece: true };
          if (obj.userData?.isSquare) {
            const sq = obj.userData.squares?.[hit.instanceId];
            return sq ? { r: sq.r, c: sq.c, isPiece: false } : null;
          }
        }
        return null;
      };
      // The square under the finger wins over a taller piece standing in front of it. From the player camera on a
      // phone the back rank hides most of the second: tapping e2 picked the e1 king, and a pawn took only a 10px band
      // of its 30px square (Galaxy Z Flip5, 2026-11-05). A piece's body still counts where the square under it is empty
      // and not a move: the head of a piece reaching over an empty square, or an enemy to take.
      const first = squareOf(hits[0]);
      const floorHit = hits.find((h) => squareOf(h)?.isPiece === false);
      const floor = floorHit && squareOf(floorHit);
      const floorMatters = floor && (colorOf(floor.r, floor.c) === mine || choices.some(tapMatches(floor)));
      const target = floorMatters ? floor : first;
      return target ? { r: target.r, c: target.c } : undefined;
    }

    /** What a tap on the board does. `target`: a square, null (missed the board) or undefined (no square). */
    function boardTap(target) {
      // 소라 릴이 도는 중에 누르면 바로 목표를 공개한다. 누르기는 삼키지 않는다 — 말 고르기는 그대로 된다.
      if (shellReel?.revealing()) shellReel.skip();
      if (gameOver || summonBusy) return;   // 소환전: 증원이 떨어지는 동안은 판을 누를 수 없다
      // DR-2a: while waiting for the turn a tap on my piece (or its move) is a premove.
      if (premoveTap(target)) return;
      // DR-1c: a tap while a move plays hurries it along; it never selects anything.
      if (isAnimatingMove) { requestSkip(); return; }

      // Enforce turn ownership in Multiplayer, and in Single Player only block while AI auto-move timer is actively pending
      if (gameMode === 'multi' && currentTurn !== playerColor) return;
      // FN-5: while the AI thinks in its worker the board waits too.
      if (!scriptedGameActive && gameMode === 'single' && currentTurn !== playerColor && aiThinking) return;
      // DR-1c: a tap while the AI is about to move lets it move now instead of waiting out its pause.
      if (!scriptedGameActive && gameMode === 'single' && currentTurn !== playerColor && aiTimer !== null) {
        clearTimeout(aiTimer);
        aiTimer = null;
        dropAiThought();
        triggerAIMoveNow();
        return;
      }
      if (target === null) {
        if (preMoveHighlightTask) preMoveHighlightTask = null;
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        return;
      }
      if (!target) return;
      const clickedR = target.r;
      const clickedC = target.c;
      if (promotionPickerOpen) return;          // the promotion chooser owns the next click

      // Cancel any pending scripted pre-move highlight timer when the user manually interacts with the board
      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
      }

      if (selectedSquare) {
        const move = validMoves.find(
          (m) =>
            (m.r === clickedR && m.c === clickedC) ||
            (m.castle && m.r === clickedR && m.rookFromC === clickedC)
        );
        if (move) {
          const mover = boardState[selectedSquare.r][selectedSquare.c];
          if (mover && mover.type === 'pawn' && (move.r === 0 || move.r === 7)) {
            const from = { r: selectedSquare.r, c: selectedSquare.c };
            showPromotionPicker(mover.color, (choice) => {
              executeChessMove(from.r, from.c, move.r, move.c, { promotion: choice });
            });
            return;
          }
          executeChessMove(selectedSquare.r, selectedSquare.c, move.r, move.c);
          return;
        }
      }

      const clickedPiece = boardState[clickedR][clickedC];
      // Hand and brain (cards/handBrain.js): on the player's turn the hand picks up only the kind the brain named;
      // '' means the brain has not named one yet.
      if (gameMode === 'single' && clickedPiece && clickedPiece.color === currentTurn && currentTurn === playerColor && !kindAllows(handBrainKind, clickedPiece.type)) {
        window.dispatchEvent(new CustomEvent('handbrainblocked', { detail: { type: clickedPiece.type, want: handBrainKind } }));
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        return;
      }
      if (clickedPiece && clickedPiece.color === currentTurn) {
        selectedSquare = { r: clickedR, c: clickedC };
        validMoves = getLegalMovesForPiece(clickedR, clickedC);
        showSquareHighlights(clickedR, clickedC, validMoves);
      } else {
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
      }
    }

    // =========================================================================
    // Multiplayer Room Synchronization (Same-Origin API + Static Site Fallback)
    // =========================================================================
    const CLOUD_MP_API_BASE = '';
    const isStaticHost =
      window.location.hostname.includes('zipline') ||
      window.location.hostname.includes('github.io') ||
      window.location.protocol === 'file:';

    let staticBroadcastChannel = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        staticBroadcastChannel = new BroadcastChannel('wizard_chess_mp_channel');
        staticBroadcastChannel.onmessage = (ev) => {
          const msg = ev.data;
          if (msg && msg.type === 'room_state' && msg.room && msg.room.code === roomCode) {
            applyRemoteRoomState(msg.room);
          }
        };
      }
    } catch (e) {}

    window.addEventListener('storage', (ev) => {
      if (ev.key === `wizard_chess_room_${roomCode}` && ev.newValue) {
        try {
          applyRemoteRoomState(JSON.parse(ev.newValue));
        } catch (e) {}
      }
    });

    function getStaticRoom(code) {
      try {
        const raw = localStorage.getItem(`wizard_chess_room_${code}`);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }

    function saveAndBroadcastStaticRoom(room) {
      try {
        localStorage.setItem(`wizard_chess_room_${room.code}`, JSON.stringify(room));
      } catch (e) {}
      try {
        if (staticBroadcastChannel) {
          staticBroadcastChannel.postMessage({ type: 'room_state', room });
        }
      } catch (e) {}
    }

    function ensurePlayerToken() {
      if (!playerToken) {
        playerToken = 'tok_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        try {
          localStorage.setItem('wizard_chess_token', playerToken);
        } catch (e) {}
      }
      return playerToken;
    }

    async function mpApiRequest(apiPath, options = {}) {
      const bases = isStaticHost
        ? (CLOUD_MP_API_BASE ? [CLOUD_MP_API_BASE] : [])
        : (CLOUD_MP_API_BASE ? ['', CLOUD_MP_API_BASE] : ['']);
      for (const base of bases) {
        try {
          const res = await fetch(`${base}${apiPath}`, options);
          if (res.ok) {
            const ct = res.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              return await res.json();
            }
          }
        } catch (e) {}
      }
      return null;
    }

    async function sendMultiplayerMove(movePayload) {
      if (!roomCode) return;
      // 1. Update static local/BroadcastChannel room store immediately
      const stRoom = getStaticRoom(roomCode);
      if (stRoom) {
        stRoom.moves = stRoom.moves || [];
        stRoom.moves.push({
          seq: stRoom.moves.length + 1,
          color: movePayload.color,
          from: movePayload.from,
          to: movePayload.to,
          promotion: movePayload.promotion || 'queen',
          ts: Date.now()
        });
        stRoom.turn = movePayload.color === 'w' ? 'b' : 'w';
        stRoom.updatedAt = Date.now();
        saveAndBroadcastStaticRoom(stRoom);
      }
      // 2. Also broadcast to cloud/local room API if reachable
      await mpApiRequest(`/api/rooms/${roomCode}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(movePayload)
      });
    }

    function stopMultiplayerSync() {
      if (roomEventSource) {
        roomEventSource.close();
        roomEventSource = null;
      }
      if (roomPollTimer) {
        clearInterval(roomPollTimer);
        roomPollTimer = null;
      }
    }

    function applyRemoteRoomState(room) {
      if (!room) return;
      const statusEl = document.getElementById('hud-room-status');
      const bothReady = room.whiteJoined && room.blackJoined;
      if (statusEl) {
        statusEl.textContent = bothReady ? '2/2 Connected' : 'Waiting for Opponent';
      }
      const mpMsg = document.getElementById('mp-status-msg');
      if (mpMsg && roomCode) {
        mpMsg.textContent = bothReady
          ? `Both players connected to Room ${room.code}!`
          : `Room ${room.code} ready — waiting for second player to join...`;
      }

      if (room.resetCount > appliedResetCount) {
        appliedResetCount = room.resetCount;
        appliedMoveSeq = 0;
        resetChessBoard(false);
      }

      if (Array.isArray(room.moves) && room.moves.length > appliedMoveSeq) {
        const tryApplyNext = () => {
          if (isAnimatingMove) {
            setTimeout(tryApplyNext, 120);
            return;
          }
          if (appliedMoveSeq >= room.moves.length) return;
          const nextMove = room.moves[appliedMoveSeq];
          appliedMoveSeq = nextMove.seq || (appliedMoveSeq + 1);
          const pieceAtFrom = boardState[nextMove.from.r]?.[nextMove.from.c];
          if (pieceAtFrom) {
            executeChessMove(
              nextMove.from.r,
              nextMove.from.c,
              nextMove.to.r,
              nextMove.to.c,
              { fromRemote: true, promotion: nextMove.promotion }
            );
          }
          if (appliedMoveSeq < room.moves.length) {
            setTimeout(tryApplyNext, 250);
          }
        };
        tryApplyNext();
      }
    }

    function startMultiplayerSync(code) {
      stopMultiplayerSync();
      roomCode = code;

      if (!isStaticHost) {
        try {
          roomEventSource = new EventSource(`/api/rooms/${code}/events`);
          roomEventSource.onmessage = (ev) => {
            try {
              const data = JSON.parse(ev.data);
              if (data.room) applyRemoteRoomState(data.room);
            } catch (e) {}
          };
        } catch (e) {}
      }

      roomPollTimer = setInterval(async () => {
        if (gameMode !== 'multi' || !roomCode) return;
        const data = await mpApiRequest(
          `/api/rooms/${roomCode}/state?playerToken=${encodeURIComponent(playerToken)}`
        );
        if (data && data.ok && data.room) {
          saveAndBroadcastStaticRoom(data.room);
          applyRemoteRoomState(data.room);
          return;
        }
        const stRoom = getStaticRoom(roomCode);
        if (stRoom) {
          applyRemoteRoomState(stRoom);
        }
      }, 1500);
    }

    async function createMultiplayerRoom(preferredColor) {
      const mpMsg = document.getElementById('mp-status-msg');
      mpMsg.textContent = 'Creating room...';
      ensurePlayerToken();

      let data = await mpApiRequest('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferredColor, playerToken })
      });

      // Pure static fallback if neither local nor remote server is reachable
      if (!data || !data.ok) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let genCode = '';
        for (let i = 0; i < 4; i++) {
          genCode += chars[Math.floor(Math.random() * chars.length)];
        }
        const side = preferredColor === 'b' ? 'b' : 'w';
        const staticRoom = {
          code: genCode,
          status: 'waiting',
          whiteJoined: side === 'w',
          blackJoined: side === 'b',
          turn: 'w',
          moves: [],
          resetCount: 0,
          updatedAt: Date.now()
        };
        saveAndBroadcastStaticRoom(staticRoom);
        data = {
          ok: true,
          code: genCode,
          color: side,
          playerToken,
          room: staticRoom
        };
      } else if (data.room) {
        saveAndBroadcastStaticRoom(data.room);
      }

      playerToken = data.playerToken;
      try {
        localStorage.setItem('wizard_chess_token', playerToken);
      } catch (e) {}
      scriptedGameActive = false;
      gameMode = 'multi';
      playerColor = data.color;
      roomCode = data.code;
      appliedMoveSeq = 0;
      appliedResetCount = data.room.resetCount || 0;

      document.getElementById('modal-room-code').textContent = roomCode;
      document.getElementById('room-created-panel').style.display = 'block';

      resetChessBoard(true);
      startMultiplayerSync(roomCode);
      applyRemoteRoomState(data.room);
      window.history.replaceState({}, '', `?room=${roomCode}`);
    }

    async function joinMultiplayerRoom(codeInput) {
      const code = String(codeInput || '').trim().toUpperCase();
      const mpMsg = document.getElementById('mp-status-msg');
      if (!code) {
        mpMsg.textContent = 'Please enter a 4-character Room Code.';
        return false;
      }
      mpMsg.textContent = `Joining room ${code}...`;
      ensurePlayerToken();

      let data = await mpApiRequest('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, playerToken })
      });

      if (!data || !data.ok) {
        let stRoom = getStaticRoom(code);
        if (!stRoom) {
          stRoom = {
            code,
            status: 'playing',
            whiteJoined: true,
            blackJoined: true,
            turn: 'w',
            moves: [],
            resetCount: 0,
            updatedAt: Date.now()
          };
        } else {
          if (!stRoom.whiteJoined) stRoom.whiteJoined = true;
          else if (!stRoom.blackJoined) stRoom.blackJoined = true;
          stRoom.status = stRoom.whiteJoined && stRoom.blackJoined ? 'playing' : 'waiting';
          stRoom.updatedAt = Date.now();
        }
        const assignedColor = !stRoom.blackJoined ? 'w' : 'b';
        saveAndBroadcastStaticRoom(stRoom);
        data = {
          ok: true,
          code,
          color: assignedColor,
          playerToken,
          room: stRoom
        };
      } else if (data.room) {
        saveAndBroadcastStaticRoom(data.room);
      }

      playerToken = data.playerToken;
      try {
        localStorage.setItem('wizard_chess_token', playerToken);
      } catch (e) {}
      scriptedGameActive = false;
      gameMode = 'multi';
      playerColor = data.color;
      roomCode = data.code;
      appliedMoveSeq = 0;
      appliedResetCount = data.room.resetCount || 0;

      resetChessBoard(true);
      startMultiplayerSync(roomCode);
      applyRemoteRoomState(data.room);
      window.history.replaceState({}, '', `?room=${roomCode}`);
      closeLobbyModal();
      return true;
    }

    // =========================================================================
    // Camera Presets & HUD Controls
    // =========================================================================
    const camButtons = [
      'btn-cam-player',
      'btn-cam-top',
      'btn-cam-side',
      'btn-cam-wide'
    ];

    function setActiveCamButton(activeId) {
      for (const id of camButtons) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', id === activeId);
      }
    }

    let playerCamSide = 'w';     // toggles 'w' (White) <-> 'b' (Black) on repeat click of Player Cam
    let overheadCamSide = 'w';   // toggles 'w' (White) <-> 'b' (Black) on repeat click of Overhead
    let sideCamSide = 'east';    // toggles 'east' (+X) <-> 'west' (-X) on repeat click of Side
    let cathedralWideSide = 'north'; // toggles 'north' (Rose Window) <-> 'south' (Narthex Triptych) on repeat click of Cathedral

    function setCameraPose(posArr, targetArr) {
      activeCamTransition = null;
      if (Array.isArray(posArr) && posArr.length === 3) {
        camera.position.set(posArr[0], posArr[1], posArr[2]);
      }
      if (Array.isArray(targetArr) && targetArr.length === 3) {
        orbitControls.target.set(targetArr[0], targetArr[1], targetArr[2]);
      }
      enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
      flushOrbitControlsDamping();
    }

    function setCameraPreset(preset) {
      if (preset === 'player') {
        const wasPlayerActive = document.getElementById('btn-cam-player')?.classList.contains('active');
        if (wasPlayerActive) {
          playerCamSide = playerCamSide === 'w' ? 'b' : 'w';
        } else {
          playerCamSide = playerColor === 'b' ? 'b' : 'w';
        }
        setActiveCamButton('btn-cam-player');
        setCameraForSide(playerCamSide, false);
      } else if (preset === 'top') {
        const wasTopActive = document.getElementById('btn-cam-top')?.classList.contains('active');
        if (wasTopActive) {
          overheadCamSide = overheadCamSide === 'w' ? 'b' : 'w';
        } else {
          overheadCamSide = playerColor === 'b' ? 'b' : 'w';
        }
        setActiveCamButton('btn-cam-top');
        const zSign = overheadCamSide === 'b' ? -1 : 1;
        smoothCameraTo(new THREE.Vector3(0, 6.85, zSign * 3.65), new THREE.Vector3(0, 0.78, 0), 0.75);
      } else if (preset === 'side') {
        const wasSideActive = document.getElementById('btn-cam-side')?.classList.contains('active');
        if (wasSideActive) {
          sideCamSide = sideCamSide === 'east' ? 'west' : 'east';
        } else {
          sideCamSide = 'east';
        }
        setActiveCamButton('btn-cam-side');
        const xSign = sideCamSide === 'west' ? -1 : 1;
        smoothCameraTo(new THREE.Vector3(xSign * 2.85, 1.85, 0), new THREE.Vector3(0, 0.84, 0), 0.75);
      } else if (preset === 'wide') {
        const wasWideActive = document.getElementById('btn-cam-wide')?.classList.contains('active');
        if (wasWideActive) {
          cathedralWideSide = cathedralWideSide === 'north' ? 'south' : 'north';
        } else {
          cathedralWideSide = playerColor === 'b' ? 'south' : 'north';
        }
        setActiveCamButton('btn-cam-wide');
        if (cathedralWideSide === 'south') {
          // Black's wide Cathedral perspective looking South toward the Narthex Triptych (chessboard centered in frame)
          smoothCameraTo(new THREE.Vector3(0, 2.55, -6.65), new THREE.Vector3(0, 1.95, 2.50), 0.85);
        } else {
          // White's wide Cathedral perspective looking North toward the Rose Window (chessboard centered in frame)
          smoothCameraTo(new THREE.Vector3(0, 2.55, 6.65), new THREE.Vector3(0, 1.95, -2.50), 0.85);
        }
      } else if (preset === 'white_backdrop') {
        smoothCameraTo(new THREE.Vector3(0, 2.35, -3.10), new THREE.Vector3(0, 2.20, 8.50), 0.85);
      } else if (preset === 'vaults') {
        smoothCameraTo(new THREE.Vector3(-1.60, 2.65, 3.20), new THREE.Vector3(2.20, 7.60, -9.50), 0.85);
      } else if (preset === 'side_windows') {
        smoothCameraTo(new THREE.Vector3(-1.40, 2.30, 0.60), new THREE.Vector3(5.20, 4.10, -5.80), 0.85);
      } else if (preset === 'back_windows') {
        smoothCameraTo(new THREE.Vector3(0, 3.40, -7.80), new THREE.Vector3(0, 4.60, -18.10), 0.85);
      } else if (preset === 'rear_windows') {
        smoothCameraTo(new THREE.Vector3(0, 3.40, 7.80), new THREE.Vector3(0, 4.60, 18.10), 0.85);
      }
    }

    document.getElementById('btn-cam-player')?.addEventListener('click', () => setCameraPreset('player'));
    document.getElementById('btn-cam-top')?.addEventListener('click', () => setCameraPreset('top'));
    document.getElementById('btn-cam-side')?.addEventListener('click', () => setCameraPreset('side'));
    document.getElementById('btn-cam-wide')?.addEventListener('click', () => setCameraPreset('wide'));
    document.getElementById('btn-hide-ui')?.addEventListener('click', () => toggleUI());
    subscribeLanguage(() => {
      updateTurnUI();
    });

    document.getElementById('btn-script-modal')?.addEventListener('click', () => openLobbyModal('script'));
    document.getElementById('btn-script-prev')?.addEventListener('click', () => stepScriptBackward());
    document.getElementById('btn-script-next')?.addEventListener('click', () => stepScriptForward());

    document.getElementById('btn-ai-move')?.addEventListener('click', () => {
      if (gameMode === 'multi') return;
      triggerAIMoveNow();
    });

    // Leaving a game the player has started asks first: its cards only count when the game ends (plan §2).
    const RESIGN_KEEP_MOVES = 10;     // a resignation this late counts as a lost game; earlier it is just leaving
    function quitInfo() {
      const history = referee.history();
      const myMoves = history.filter((m) => m.color === playerColor).length;
      const active = gameMode === 'single' && !scriptedGameActive && !gameOver && playerColor !== 'spectator' && myMoves > 0 && !puzzle;   // 연습은 그만둘지 묻지 않는다
      return { active, myMoves, keepMoves: RESIGN_KEEP_MOVES, keeps: myMoves >= RESIGN_KEEP_MOVES };
    }

    function askToQuit(kind) {
      const info = quitInfo();
      if (!info.active) return false;
      window.dispatchEvent(new CustomEvent('quitrequest', { detail: { kind, ...info } }));
      return true;
    }

    function switchSide() {
      if (gameMode !== 'single') return;
      playerColor = playerColor === 'w' ? 'b' : 'w';
      resetChessBoard(true, scriptedGameActive);
    }

    // A late resignation ends the game as a loss, so its cards and the island are paid; an early one is a new game.
    function resign() {
      const info = quitInfo();
      if (!info.active) return false;
      if (!info.keeps) {
        resetChessBoard(true, false);
        return true;
      }
      if (isAnimatingMove) {
        setTimeout(resign, 150);
        return true;
      }
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
        dropAiThought();
      }
      gameOver = true;
      // 계약전은 카드를 주지 않는다 — 「카드는 받았어요」는 일반 판에서만 참이다(IR-0)
      showDrawBanner(contract ? '' : getCurrentLang() === 'en' ? 'You resigned. Your cards are in.' : '기권했어요. 이번 판 카드는 받았어요.');
      document.getElementById('checkmate-crown').textContent = '🏳️';
      document.getElementById('checkmate-title').textContent = getCurrentLang() === 'en' ? 'Game over' : '대국 끝';
      reportGameEnd('loss', { resigned: true });
      return true;
    }

    function quitNow(kind) {
      if (kind === 'resign') return resign();
      if (kind === 'side') return switchSide();
      if (kind === 'daily') return startDaily(true);
      return resetChessBoard(true, false);
    }

    document.getElementById('btn-side-toggle')?.addEventListener('click', () => {
      if (gameMode !== 'single' || askToQuit('side')) return;
      switchSide();
    });

    document.getElementById('btn-resign')?.addEventListener('click', () => {
      if (gameMode === 'multi') { window.dispatchEvent(new CustomEvent('onlinebutton', { detail: { kind: 'resign' } })); return; }
      askToQuit('resign');
    });

    // 친구 대전 중의 새 판·기권은 화면 층(Online.tsx)이 상대와 맞춰 처리한다. 옛 방 전송층(/api/rooms)은 쓰지 않는다.
    document.getElementById('btn-reset')?.addEventListener('click', () => {
      if (gameMode === 'multi') { window.dispatchEvent(new CustomEvent('onlinebutton', { detail: { kind: 'new' } })); return; }
      if (askToQuit('new')) return;
      resetChessBoard(true, false);
    });

    // =========================================================================
    // Lobby & Director Script Modal Interactions
    // =========================================================================
    const lobbyModal = document.getElementById('lobby-modal');
    let selectedSpColor = 'w';
    let selectedMpColor = 'w';

    function openLobbyModal(tab = null) {
      lobbyModal?.classList.add('open');
      if (tab === 'multi') switchLobbyTab('multi');
      else if (tab === 'script') switchLobbyTab('script');
      else if (tab === 'single') switchLobbyTab('single');
    }

    function closeLobbyModal() {
      lobbyModal?.classList.remove('open');
    }

    function switchLobbyTab(tab) {
      const isSingle = tab === 'single';
      const isMulti = tab === 'multi';
      const isScript = tab === 'script';
      document.getElementById('tab-single').classList.toggle('active', isSingle);
      document.getElementById('tab-multi').classList.toggle('active', isMulti);
      document.getElementById('tab-script').classList.toggle('active', isScript);
      document.getElementById('panel-single').style.display = isSingle ? 'block' : 'none';
      document.getElementById('panel-multi').style.display = isMulti ? 'block' : 'none';
      document.getElementById('panel-script').style.display = isScript ? 'block' : 'none';
    }

    document.getElementById('btn-lobby')?.addEventListener('click', () => openLobbyModal());
    document.getElementById('btn-close-lobby')?.addEventListener('click', closeLobbyModal);
    document.getElementById('tab-single')?.addEventListener('click', () => switchLobbyTab('single'));
    document.getElementById('tab-multi')?.addEventListener('click', () => switchLobbyTab('multi'));
    document.getElementById('tab-script')?.addEventListener('click', () => switchLobbyTab('script'));

    document.getElementById('btn-preset-scandi')?.addEventListener('click', () => {
      document.getElementById('input-notation').value = DEFAULT_DIRECTOR_NOTATION;
    });
    document.getElementById('btn-preset-italian')?.addEventListener('click', () => {
      document.getElementById('input-notation').value =
        '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+';
    });
    document.getElementById('btn-preset-scholar')?.addEventListener('click', () => {
      document.getElementById('input-notation').value =
        '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#';
    });

    document.getElementById('btn-load-notation')?.addEventListener('click', () => {
      const val = document.getElementById('input-notation').value;
      const res = loadNotationScript(val, { orientCamera: false });
      if (res.ok) {
        closeLobbyModal();
      } else {
        document.getElementById('script-status-msg').textContent =
          'Could not parse notation. Please enter valid PGN/SAN (e.g. 1. e4 e5 2. Nf3 Nc6) or UCI.';
      }
    });

    document.getElementById('pick-sp-white')?.addEventListener('click', () => {
      selectedSpColor = 'w';
      document.getElementById('pick-sp-white').classList.add('selected');
      document.getElementById('pick-sp-black').classList.remove('selected');
    });
    document.getElementById('pick-sp-black')?.addEventListener('click', () => {
      selectedSpColor = 'b';
      document.getElementById('pick-sp-black').classList.add('selected');
      document.getElementById('pick-sp-white').classList.remove('selected');
    });

    document.getElementById('btn-start-single')?.addEventListener('click', () => {
      stopMultiplayerSync();
      scriptedGameActive = false;
      gameMode = 'single';
      roomCode = null;
      playerColor = selectedSpColor;
      window.history.replaceState({}, '', window.location.pathname);
      closeLobbyModal();
      resetChessBoard(true);
    });

    document.getElementById('pick-mp-white')?.addEventListener('click', () => {
      selectedMpColor = 'w';
      document.getElementById('pick-mp-white').classList.add('selected');
      document.getElementById('pick-mp-black').classList.remove('selected');
    });
    document.getElementById('pick-mp-black')?.addEventListener('click', () => {
      selectedMpColor = 'b';
      document.getElementById('pick-mp-black').classList.add('selected');
      document.getElementById('pick-mp-white').classList.remove('selected');
    });

    document.getElementById('btn-create-room')?.addEventListener('click', () => {
      createMultiplayerRoom(selectedMpColor);
    });

    document.getElementById('btn-enter-created-room')?.addEventListener('click', () => {
      closeLobbyModal();
    });

    document.getElementById('btn-copy-code')?.addEventListener('click', () => {
      if (!roomCode) return;
      navigator.clipboard?.writeText(roomCode);
      document.getElementById('mp-status-msg').textContent = `Copied room code ${roomCode}!`;
    });

    document.getElementById('btn-copy-link')?.addEventListener('click', () => {
      if (!roomCode) return;
      const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      navigator.clipboard?.writeText(inviteUrl);
      document.getElementById('mp-status-msg').textContent = 'Copied invite link to clipboard!';
    });

    document.getElementById('room-pill')?.addEventListener('click', () => {
      openLobbyModal('multi');
    });

    document.getElementById('btn-join-room')?.addEventListener('click', () => {
      const val = document.getElementById('input-room-code').value;
      joinMultiplayerRoom(val);
    });

    document.getElementById('input-room-code')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        joinMultiplayerRoom(e.target.value);
      }
    });

    document.getElementById('btn-checkmate-stepback')?.addEventListener('click', () => {
      stepScriptBackward();
    });
    document.getElementById('btn-checkmate-replay')?.addEventListener('click', () => {
      const defCol = checkmateState.defeatedColor || currentTurn;
      const winCol = checkmateState.winnerColor || (defCol === 'w' ? 'b' : 'w');
      document.getElementById('checkmate-overlay')?.classList.remove('visible');
      checkmateState.bannerVisible = false;
      const king = kingOf(defCol);
      if (king) playEvent('mate', boardToWorld(king.r, king.c), winCol);
      triggerCheckmateSequence(defCol, winCol);
    });
    document.getElementById('btn-checkmate-newgame')?.addEventListener('click', () => {
      // 친구 대전 중에는 새 판을 혼자 열지 않는다 — 화면 층이 「다시 두기」로 받는다.
      if (gameMode === 'multi') { window.dispatchEvent(new CustomEvent('onlinebutton', { detail: { kind: 'new' } })); return; }
      resetChessBoard(true, false);
    });
    document.getElementById('btn-checkmate-dismiss')?.addEventListener('click', () => {
      const overlay = document.getElementById('checkmate-overlay');
      if (overlay) overlay.classList.remove('visible');
      checkmateState.bannerVisible = false;
    });

    // =========================================================================
    // Programmatic API for Automated Verification & Camera Inspection
    // =========================================================================
    window.wizardChess = {
      // Debug: world-space height (in board squares) of one piece per type/colour, measured in its current pose.
      debugPieceHeights: () => {
        const out = {};
        const box = new THREE.Box3();
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            const key = p ? `${p.type}_${p.color}` : null;
            if (!p || !p.mesh || out[key]) continue;
            box.setFromObject(p.mesh, true);
            out[key] = Number(((box.max.y - box.min.y) / BOARD_SQ_SIZE).toFixed(2));
          }
        }
        return out;
      },
      // Debug: play a clip role (idle/move/attack/hit/shatter/victory/kneel/bored) on the piece at (r, c).
      debugPlayClip: (r, c, role, loop = false) => {
        const p = boardState[r]?.[c];
        if (!p) return false;
        playPieceClip(p, role, loop, 0.08);
        return p.clipMap?.[role.toLowerCase()] || null;
      },
      // Appearance (PLAN §14.2 · §14.3): looks only — stages and trinkets never change a move.
      getLookCatalog,
      getCosmetics,
      setCosmetics,
      debugImpacts: () => impactCount,
      // Debug: whether the last capture counted as an upset ("역전!", capture-matchup plan CX-1).
      debugLastUpset: () => lastUpset,
      // Debug: hide the impact words, for the muted who-took-whom quiz recordings (capture-matchup human test A).
      debugHideWords: (on) => impactFx.setWordsHidden(on),
      // Debug: the last capture's special case (CX-4): mirror match, pawn combo count and pitch, pieces swayed by a roar.
      // Debug: the game's moves (chess.js verbose history), for the twenty-game capture log (capture-matchup human test B).
      debugHistory: () => referee.history(),
      debugSpecial: () => ({ ...(lastSpecial || {}), impacts: impactCount, mirrorPose: lastMirrorPose && { ...lastMirrorPose }, swaying: roarSways.length }),
      // Debug: a move (or its highlight) is still playing, so a test waits before the next step.
      debugBusy: () => isAnimatingMove || Boolean(preMoveHighlightTask) || aiThinking,
      debugAiWorker: () => (aiWorker ? 'worker' : aiWorker === false ? 'sync' : 'unset'),
      // DR-1c: the same as tapping the board while a move plays.
      skipAnimation: () => requestSkip(),
      // DR-2a: the same as tapping square (r, c) on the board (tests drive the tap path without aiming the camera).
      tapSquare: (r, c) => boardTap(r == null ? null : { r, c }),
      debugDrag: () => ({ ...dragStats, holding: Boolean(dragFrom), orbit: orbitControls.enabled }),
      debugPremove: () => ({ premove: premove && { ...premove }, preSel: preSel && { r: preSel.r, c: preSel.c, n: preSel.moves.length }, marks: premoveGroup.children.length, waiting: premoveWaiting(), ...premoveStats }),
      // Debug: why a move is still running (a test that waits on debugBusy can say what it is waiting for).
      debugMoveState: () => ({ clock: moveClock && { total: moveClock.total, strikeDone: moveClock.strikeDone, isCapture: moveClock.isCapture, elapsed: moveClock.elapsed() }, animating: isAnimatingMove, preMove: Boolean(preMoveHighlightTask), tweens: activeMoveTweens.length, hitStopLeft, slowLeft, aiTimer: Boolean(aiTimer), gameOver, gameMode, aiAutoPlay, renderPaused, manualStepMode }),
      debugFlourish: (r, c, role) => playFlourish(boardState[r][c], role),
      showThreats,
      takeBackMove,
      quitInfo,
      quitNow,
      setFreePlay,
      setLastMoveMarks,
      debugLastMoveMark: () => ({ visible: lastMoveMark.visible, at: [0, 1].map((i) => { const m = new THREE.Matrix4(); lastMoveMark.getMatrixAt(i, m); const v = new THREE.Vector3().setFromMatrixPosition(m); return [+v.x.toFixed(3), +v.z.toFixed(3)]; }) }),
      debugSounds: () => ({ played: sfx.playedCount(), state: sfx.state(), muted: sfx.isMuted(), recent: sfx.recent() }),
      getRivalCatalog,
      startRival,
      skipEntrance: landEntrance,
      getVillageRivals: () => (activePack?.rivals || []).map(({ id, name, visitsFor, flag, rewards }) => ({
        id,
        name,
        visitsFor,
        flag,
        wins: rivalProgress.wins[id] || 0,
        owned: rewards.filter((x) => rivalProgress.unlocked.includes(x)).length,
        total: rewards.length,
        complete: rewards.every((x) => rivalProgress.unlocked.includes(x))
      })),
      getVillageWeekly: () => activePack?.weekly || [],
      setRenderPaused: (on) => { renderPaused = Boolean(on); },
      // 잠수 전환 (아틀란티스 계획서 AT-2): 마을로 갈 때 카메라가 판 가장자리 아래 수면 바로 위로 내려가고, 돌아오면 떠났던 자리로 올라온다.
      diveCamera: (seconds = 0.45) => {
        divePose = { pos: camera.position.clone(), target: orbitControls.target.clone() };
        const dir = new THREE.Vector3(camera.position.x, 0, camera.position.z);
        if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
        dir.normalize();
        // Over the beach just past the board's rim, tipping down into the water, so the pieces slide out of the frame instead of filling it.
        const from = dir.clone().multiplyScalar(2.6);
        const into = dir.clone().multiplyScalar(1.9);
        smoothCameraTo(new THREE.Vector3(from.x, BOARD_SURFACE_Y + 0.1, from.z), new THREE.Vector3(into.x, BOARD_SURFACE_Y - 1.2, into.z), seconds);
      },
      surfaceCamera: (seconds = 0.6) => {
        const back = divePose || defaultCameraFor(playerCamSide);
        divePose = null;
        smoothCameraTo(back.pos, back.target, seconds);
      },
      // Hearts earned in the village grow that one individual on the board; the model set already has every stage.
      // 절차적 섬(PI-3): 체스 판 둘레의 해안선을 군도의 지금 섬 모양으로. 같은 섬이면 아무것도 안 한다.
      setIslandCoast: (theme, seed = 0) => publicApiCoast(theme, seed),
      debugIslandCoast: () => ({ reef: seaBiome?.reefCheck?.() || null, key: islandCoastKey, on: Boolean(seaBiome?.ocean?.coastOn?.()), horizon: horizonIsland ? horizonIsland.state() : null, zenith: seaBiome?.ocean?.sky ? seaBiome.ocean.sky.uZenith.value.getHexString() : null, calls: renderer.info.render.calls }),
      setSlotStages: async (map) => {
        slotStages = map || {};
        await ensureCosmeticAssets();
        rebuildAllPieces();
      },
      debugRenderCalls: () => renderer.info.render.calls,
      // 캐릭터 룩 A 의 세기를 바꾼다(전후 비교용). 인자 없이 부르면 지금 값만 돌려준다.
      // 타격 1(GX-1~3): 마지막 화면 번쩍임과 겹친 불빛의 상태
      debugHitFx: (v) => ({ slow: (v && typeof v.slow === 'number' ? (hitFxSlow = Math.min(1, Math.max(0.02, v.slow))) : hitFxSlow), flash: lastFlash, flashes: flashCount, glow: hitGlow ? hitGlow.state() : null }),
      debugAnimalLook: (v) => { if (v) { if (typeof v.sat === 'number') animalLook.sat.value = v.sat; if (typeof v.rim === 'number') animalLook.rim.value = v.rim; } return { sat: animalLook.sat.value, rim: animalLook.rim.value }; },
      // 계층 렌더 실험(①): 켜기/끄기, 프레임 통계, 모아 둔 GPU ms 표본(EXT_disjoint_timer_query_webgl2 가 있을 때만).
      setLayered: (on, hz) => layered.setEnabled(on, hz),
      debugLayered: () => layered.stats(),
      debugGpuMs: () => gpuTimer.take(),
      // 화면 보정(WG-P1): 켜고 끄기 · 세기 · 상태
      setPost: (on) => { if (!on) clearFinisherFx(); return postFx.setEnabled(on); },
      setPostParams: (p) => postFx.setParams(p),
      setPostSamples: (n) => postFx.setSamples(n),
      debugPost: () => postFx.state(),
      // 진영 몸 색조(시험용): setSideTone('b', [r, g, b], [테두리 빛 r, g, b]) — 색 견본을 찍을 때 쓴다(docs/qa/2026-11-24-black-tone)
      setSideTone: (side, rgb, rim) => {
        const u = animalLook[side === 'b' ? 'toneB' : 'toneW'];
        const r = animalLook[side === 'b' ? 'b' : 'w'];
        if (Array.isArray(rgb)) u.value.setRGB(rgb[0], rgb[1], rgb[2]);
        if (Array.isArray(rim)) r.value.setRGB(rim[0], rim[1], rim[2]);
        return { tone: u.value.toArray(), rim: r.value.toArray() };
      },
      // 판의 시간 · 밀물(WG-4 · WG-5)
      debugTime: () => ({ day: +dayNow.toFixed(3), name: dayLook(dayNow).name, tide: +tideNow.toFixed(3), override: timeOverride && { ...timeOverride } }),
      setTimeOverride: (o) => { timeOverride = o && typeof o === 'object' ? { ...o } : null; return timeOverride; },
      gpuTimerAvailable: gpuTimer.available,
      // 드로우콜 분해 실험(엔진 선택 계획서 §5 1일차): 장면·렌더러·카메라를 읽기 전용으로 노출
      debugScene: () => scene, debugRenderer: () => renderer, debugCamera: () => camera,
      // 피킹 디버그: NDC 좌표에서 클릭 처리와 같은 레이캐스트를 돌려 어느 칸이 잡히는지 돌려준다
      debugPick: (nx, ny) => {
        raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);
        const hits = raycaster.intersectObjects([...boardSquareMeshes], true);
        const h = hits[0];
        if (!h) return null;
        const sq = h.object.userData.squares?.[h.instanceId];
        return { instanceId: h.instanceId, r: sq?.r, c: sq?.c, dist: +h.distance.toFixed(3), isInstanced: !!h.object.isInstancedMesh };
      },
      // Debug: where square (r, c) sits on the page, so a test can tap it like a finger.
      debugSquareClient: (r, c) => {
        const w = boardToWorld(r, c);
        const v = new THREE.Vector3(w.x, BOARD_SURFACE_Y, w.z).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
      },
      debugSelected: () => (selectedSquare ? { ...selectedSquare } : null),
      // Debug: the attacker's strike pose this frame and where it is on screen (capture-matchup CX-3).
      debugAttackPose: () => {
        if (!lastAttackPose) return null;
        const { mesh, ...p } = lastAttackPose;
        const v = mesh.getWorldPosition(new THREE.Vector3()).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return { ...p, x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
      },
      // Debug: the taken animals still on their way out (capture-matchup CX-2): age, height in squares, how far the
      // head leans from upright (degrees) and where they are on screen.
      debugFading: () => fadingPieces.map((f) => {
        const m = f.piece.mesh;
        const v = m.getWorldPosition(new THREE.Vector3()).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        const head = new THREE.Vector3(0, 1, 0).applyQuaternion(m.quaternion);
        return {
          type: f.type, age: f.age, variant: f.variant,
          up: (m.position.y - f.start.y) / BOARD_SQ_SIZE,
          back: ((m.position.x - f.start.x) * f.dx + (m.position.z - f.start.z) * f.dz) / BOARD_SQ_SIZE,
          leanDeg: Math.acos(Math.max(-1, Math.min(1, head.y))) * 180 / Math.PI,
          x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height
        };
      }),
      // Debug: open the promotion chooser; resolves with the picked role
      debugPromotionPicker: (color = 'w') => new Promise((res) => showPromotionPicker(color, res)),
      // Debug: bone sockets of a piece template (model space, bind pose)
      debugSockets: (type, color = 'w') => {
        const look = cosmetics?.[color]?.[type];
        const tpl = (look && pieceTemplates[`${type}_${color}_${look.stage}`]) || pieceTemplates[`${type}_${color}`];
        const s = tpl && computeSockets(tpl);
        const bb = tpl && tpl.bbox;
        return s && { bbox: bb && [bb.min.toArray(), bb.max.toArray()], head: { at: s.head.at.toArray(), width: s.head.width }, neck: { at: s.neck.at.toArray(), width: s.neck.width }, dbg: s.dbg };
      },
      setCameraPreset,
      setBountyMarks,
      // Debug: signature captures on or off, to compare a capture with and without them.
      setSignatureFx: (on) => signatureFx.setEnabled(on),
      debugSignatureFx: () => signatureFx.state(),
      // 소라 릴(PP-1, 시험): 스위치 · 지금 릴 돌리기 · 상태.
      // 둘째 인자가 참이면 켜 둠을 저장한다(메뉴의 「왕관 계약전」). 다음 새 판부터 적용된다.
      setContractLab: (on, keep = false) => {
        if (slotLab) return false;   // 소환전 시험 중에는 계약전을 켜지 않는다
        contractLab = Boolean(on);
        if (contractLab) { loadShellReel(); sfx.preload?.(); }
        if (keep) { contractStore = { ...contractStore, on: contractLab }; try { window.localStorage.setItem(CONTRACT_STORE_KEY, JSON.stringify(contractStore)); } catch (e) { /* */ } }
        return contractLab;
      },
      isContractOn: () => contractLab,
      debugSamples: () => sfx.samples(),
      playReel: (setId) => loadShellReel().then(() => startContractReel(setId)),
      skipReel: () => Boolean(shellReel?.skip()),
      pullLever: () => Boolean(shellReel?.pull()),
      // 2단계: 슬롯이 멈춘 뒤의 고르기(이대로 · 잠금 · 다시 돌리기)와 걸기
      slotKeep: () => Boolean(shellReel?.keep()),
      slotLock: (i) => Boolean(shellReel?.lockReel(i)),
      slotRespin: () => Boolean(shellReel?.respin()),
      wagerOpen: () => wagerOpen(),
      declareWager: () => declareWager(),
      // 파도타기로 지금 가장 높이 뜬 말(칸 단위)과, 쉬는 높이에서 벗어나 있는 말의 수(움직이는 수가 없을 때 0 이어야 한다).
      debugReelHopMax: () => reelHops.reduce((m, h) => Math.max(m, (h.mesh.position.y - h.baseY) / BOARD_SQ_SIZE), 0),
      debugReelOffBase: () => boardState.flat().filter((p) => p?.mesh && p.rig !== 'statue' && Math.abs(p.mesh.position.y - BOARD_SURFACE_Y) > 1e-6).length,
      // 현상 딱지 · 매치 포인트 무대(PP-1 ②·⑤) 상태.
      // 슬롯 소환전(?lab=summon): 상태 · 레버(검증 스크립트는 진짜 단추를 누르고, 이건 확인용)
      debugSummon: () => ({ on: summonLab, army: summonArmy, state: summonState, captures: summonCaptures(), atPull: { ...summonAtPull }, pulls: { ...summonPulls }, busy: summonBusy,
        ready: summonCanPull(playerColor), plies: moveHistory.length, last: lastSummonDrop, store: summonStore, hud: Boolean(summonHud), fen: referee.fen() }),
      summonPull: () => pullSummonLever(playerColor),
      // 3대 3 소환전(?lab=trio): 상태(확인용)
      debugTrio: () => ({ on: trioLab, state: trioState, types: trioDeal?.types || null, start: trioDeal?.fen || null, captures: summonCaptures(), plies: moveHistory.length, hillAt: TRIO_HILL_AT,
        hill: hillNow ? { sq: hillNow.sq, held: hillNow.held, winner: hillNow.winner, left: hillLeft, mark: Boolean(hillMark?.visible) } : null, last: trioLast, store: trioStore, hud: Boolean(summonHud), screen: summonHud?.state?.() || null, fen: referee.fen() }),
      // 도파민 사다리 · 필살기(PR 1): 고른 계단 · 낸 연출 · 결과 창 가림
      // 스펙터클 확인: debugSpectacle('rook', { at: 'e5', from: 'e2', t: 0.9 }) — t 를 주면 그 시각에 멈춰 그린다, 안 주면 재생
      debugSpectacle: (kind, { at = 'e5', from = 'e2', t = null } = {}) => {
        if (!spectacleFx) return null;
        if (kind === null) { spectacleFrozen = false; spectacleFx.clear(); return spectacleFx.state(); }
        const A = squareRC(at); const F = squareRC(from);
        spectacleFx.play({ kind, at: boardToWorld(A.r, A.c), from: boardToWorld(F.r, F.c) });
        spectacleFrozen = t != null;
        if (t != null) spectacleFx.scrub(t);
        return spectacleFx.state();
      },
      setLadderFx: (on) => { ladderFxForcedOff = !on; if (!on) clearFinisherFx(); return !ladderFxForcedOff; },
      debugLadder: () => ({ loaded: Boolean(finisherFx), on: ladderFxOn(), last: ladderLast, log: ladderLog.map((e) => ({ ...e })), count: [...ladderCount], hold: document.body.classList.contains('fx-hold'), fx: finisherFx?.state() || null, spectacle: spectacleFx?.state() || null, tide: seaBiome?.ocean?.tide?.() ?? null, kick: Boolean(tideKick) }),
      debugContract: () => ({
        stage: contractStageNow, mix: +stageMix.toFixed(3), revealed: contractRevealed.slice(), finalShown: finalPointShown, hotPieces: contractHot.size,
        set: contract ? contract.id : null, pliesLeft: contractPliesLeft, gameOver, end: lastContractEnd && { ...lastContractEnd },
        daily: dailyKey, respun: contractRespun, offered: contractOffered, wager: { ...contractWager }, wagerOpen: wagerOpen(), need: contractState ? { ...contractState.need } : null,
        hill: hillNow ? { sq: hillNow.sq, held: hillNow.held, winner: hillNow.winner, left: hillLeft, mark: Boolean(hillMark?.visible) } : null, pot: contractStore.pot || 0,
        store: { games: contractStore.games, win: contractStore.win, loss: contractStore.loss, draw: contractStore.draw },
        hud: contractHud ? contractHud.state() : null,
        aiContract: contract ? contractAiState(contract, referee.history(), undefined, contractRung, playerColor === 'w' ? 'b' : 'w', contractWager) || null : null,
        rung: contractRung, rungName: RUNG_NAMES[contractRung], storeRung: contractStore.rung, goldPieces: contractGold.size, dangerPieces: contractDanger.size, oops: { ...oopsStats },
        progress: contractState && { w: contractState.w, b: contractState.b, winner: contractState.winner, matchPoint: contractState.matchPoint },
        seaTime: +seaTime.toFixed(3), shallow: seaBiome?.ocean ? seaBiome.ocean.water.uShallow.value.getHexString() : null, zenith: seaBiome?.ocean?.sky ? seaBiome.ocean.sky.uZenith.value.getHexString() : null,
        crown: crownGems ? crownGems.state() : null,
        ...(bountyTags ? bountyTags.state() : { tags: 0, hot: 0, halos: 0, gold: 0, shield: 0, draws: 0, types: [] })
      }),
      // 한 방 퍼즐(IR-3, 시험): 연습 열기 · 놓친 왕관 열기 · 상태.
      startPractice: (i = 0) => loadShellReel().then(() => startPractice(i)),
      startMissedCrown: () => startMissed(),
      // 왕관 러시
      startRush: () => startRush(),
      // 오늘의 계약: 여는 것 · 상태(오늘 열쇠, 이 판이 그 판인가, 오늘 뒀나, 연속 일수) · 기록을 글자로 내보내기
      startDaily: () => startDaily(),
      dailyState: () => { const key = dayKey(); return { key, active: dailyKey, done: dailyDone(dailyStore, key), streak: dailyStore.last && (dailyStore.last === key || dailyStore.last === dayKey(Date.now() - 86400000)) ? dailyStore.streak : 0, best: dailyStore.best, today: dailyStore.days[key] ? { ...dailyStore.days[key] } : null, set: dailySet(key).id }; },
      shareDaily: () => shareDaily(),
      closeRush: () => closeRush(),
      debugRush: () => ({ rush: rush && { ...rush, order: undefined }, loading: rushLoading, store: rushStore, count: rushData ? rushData.length : 0, bar: rushBar ? rushBar.state() : null }),
      debugPuzzle: () => ({ loaded: Boolean(puzzleLib), count: puzzleData ? puzzleData.length : 0, puzzle: puzzle && { ...puzzle }, missed: missedOffer && { ply: missedOffer.ply, answers: missedOffer.answers.slice() }, practiceDone: Boolean(contractStore.practice), stats: { ...puzzleStats }, bar: puzzleBar ? puzzleBar.state() : null, resume: (() => { try { return window.localStorage.getItem(RESUME_KEY) !== null; } catch (e) { return null; } })() }),
      debugReel: () => ({ lab: contractLab, contract: contract && contract.id, games: contractGames, hops: reelHops.length, pending: reelPendingFor !== 0, loaded: Boolean(shellReel), ...(shellReel ? shellReel.state() : { active: false, waiting: false, plays: 0, stopped: [], goals: [] }) }),
      // Hand and brain (objective-layer OL-4): the kind the hand may move this turn, and what the brain needs to see.
      // 종류 잠금(CO-1): 부른 종류는 손이 둘 때까지 다른 종류로 못 바꾼다. 바뀌었는지 돌려준다.
      setHandBrain: (kind) => {
        const want = kind === null || kind === undefined ? null : String(kind);
        handBrainKind = lockKind(handBrainKind, want);
        const changed = handBrainKind === want;
        const held = selectedSquare && boardState[selectedSquare.r][selectedSquare.c];
        if (held && handBrainKind !== null && held.type !== handBrainKind) {
          clearSquareHighlights();
          selectedSquare = null;
          validMoves = [];
        }
        return changed;
      },
      setTeamGame: (on) => { teamGame = Boolean(on); },
      // 친구 초대 대전(src/net/matchCore.js · Online.tsx). 내 색으로 새 판을 그리고, 이미 둔 수(이어 받기)는 연출 없이 놓는다.
      startOnline: ({ color, moves = [] } = {}) => {
        scriptedGameActive = false;
        gameMode = 'multi';
        playerColor = color === 'b' ? 'b' : 'w';
        activeRivalId = null;
        notifyRivalChange();
        handBrainKind = null;
        teamGame = false;
        const back = moves.length ? replayResume({ moves }) : null;
        resetChessBoard(true, false, !back);
        if (back) {
          referee.adopt(back.chess);
          restoreBoardSnapshot({
            fen: back.chess.fen(), currentTurn: back.turn, gameOver: false, capturedByWhite: back.capturedByWhite,
            capturedByBlack: back.capturedByBlack, scriptCursor: 0, scriptedGameActive: false, scriptDeviated: false, cells: back.cells
          }, { keepReferee: true });
          moveHistory = back.before.map(takebackEntry);
          window.dispatchEvent(new CustomEvent('gamestarted', { detail: { gameId, resumed: moves.length, color: playerColor, online: true } }));
        }
        return { gameId, plies: referee.history().length };
      },
      // 상대 수. 연출 중이면 끝날 때까지 기다렸다 둔다. 둔 뒤에 true(엔진·심판이 거부하면 false).
      applyOnlineMove: (mv) => new Promise((done) => {
        const go = () => {
          if (gameMode !== 'multi' || !mv) return done(false);
          if (isAnimatingMove) { setTimeout(go, 120); return; }
          const a = squareRC(mv.from);
          const b = squareRC(mv.to);
          done(executeChessMove(a.r, a.c, b.r, b.c, { fromRemote: true, promotion: mv.promotion }) !== false);
        };
        go();
      }),
      endOnline: () => {
        if (gameMode !== 'multi') return;
        gameMode = 'single';
        resetChessBoard(true, false);
      },
      isOnline: () => gameMode === 'multi',
      // 시작 단계(모델 읽기·첫 판)가 끝났는가. 친구 대전 화면은 이것을 기다렸다가 판을 세운다.
      isStarted: () => engineStarted,
      getHandBrainState: () => ({
        fen: referee.fen(),
        history: referee.history().map((m) => positionKey(m.after)),
        playerColor,
        turn: referee.turn(),
        gameId,
        ready: gameMode === 'single' && !scriptedGameActive && !gameOver && !isAnimatingMove && playerColor !== 'spectator'
      }),
      setCameraPose,
      setCameraLook: setCameraPose,
      setCameraKeySpeedPercent,
      setCameraRotSpeedPercent,
      setWallStoneLook,
      nextWallStoneLook,
      prevWallStoneLook,
      setFloorStoneLook,
      nextFloorStoneLook,
      prevFloorStoneLook,
      WALL_STONE_LOOKS,
      FLOOR_STONE_LOOKS,
      holdCameraKey: (code, down = true) => {
        if (down) heldCameraKeys.add(code);
        else heldCameraKeys.delete(code);
      },
      executeChessMove,
      triggerAIMoveNow,
      resetChessBoard,
      openLobbyModal,
      closeLobbyModal,
      toggleUI,
      onLanguageChanged: () => {
        updateTurnUI();
      },
      loadNotation: (pgn, opts) => loadNotationScript(pgn, opts),
      stepScriptForward,
      stepScriptBackward,
      triggerCheckmateSequence,
      testColumnCollisionSlide: (startArr, endArr, steps = 20) => {
        activeCamTransition = null;
        camera.position.set(startArr[0], startArr[1], startArr[2]);
        const path = [];
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          const prev = camera.position.clone();
          camera.position.set(
            startArr[0] + (endArr[0] - startArr[0]) * u,
            startArr[1] + (endArr[1] - startArr[1]) * u,
            startArr[2] + (endArr[2] - startArr[2]) * u
          );
          enforceCathedralBoundsAndSolidColumns(prev, camera.position, orbitControls.target);
          path.push(camera.position.toArray().map((v) => Number(v.toFixed(3))));
        }
        renderer.render(scene, camera);
        return path;
      },
      setSinglePlayerSide: (color) => {
        stopMultiplayerSync();
        scriptedGameActive = false;
        gameMode = 'single';
        playerColor = color === 'b' ? 'b' : 'w';
        resetChessBoard(true);
      },
      setupCustomScenario: (pieces, turn = 'w') => {
        stopMultiplayerSync();
        if (aiTimer) {
          clearTimeout(aiTimer);
          aiTimer = null;
          dropAiThought();
        }
        activeMoveTweens.length = 0;
        isAnimatingMove = false;
        gameOver = false;
        scriptedGameActive = false;
        scriptDeviated = false;
        preMoveHighlightTask = null;
        clearCheckmateSequence();
        clearSquareHighlights();
        clearAllPieces();
        for (const p of pieces) {
          const inst = instantiatePiece(p.type, p.color, p.r, p.c);
          inst.hasMoved = Boolean(p.hasMoved);
          boardState[p.r][p.c] = inst;
        }
        currentTurn = turn;
        syncRefereeFromBoard(turn);
        updateTurnUI();
        renderer.render(scene, camera);
      },
      triggerDemoCapture: () => {
        // Set up an immediate pawn capture (e4 x d5) and execute it
        resetChessBoard(true);
        // Move White e2->e4 and Black d7->d5 immediately on boardState, then animate White e4xd5
        const wp = boardState[6][4];
        boardState[6][4] = null;
        boardState[4][4] = wp;
        wp.r = 4; wp.c = 4;
        wp.mesh.position.copy(boardToWorld(4, 4));

        const bp = boardState[1][3];
        boardState[1][3] = null;
        boardState[3][3] = bp;
        bp.r = 3; bp.c = 3;
        bp.mesh.position.copy(boardToWorld(3, 3));

        currentTurn = 'w';
        syncRefereeFromBoard('w');
        return executeChessMove(4, 4, 3, 3);
      },
      getFen: () => referee.fen(),
      getPgn: () => referee.pgn(),
      getState: () => ({
        gameMode,
        scriptedGameActive,
        scriptDeviated,
        scriptMovesCount: scriptMoves.length,
        scriptCursor,
        moveHistoryCount: moveHistory.length,
        preMoveHighlightActive: Boolean(preMoveHighlightTask),
        selectedSquare,
        validMovesCount: validMoves.length,
        highlightMeshCount: squareHighlightsGroup.children.length,
        moveMarks: moveMarks.state(),
        uiHidden: document.body.classList.contains('cinematic-ui-hidden'),
        playerColor,
        currentTurn,
        roomCode,
        isAnimatingMove,
        gameOver,
        checkmateState: { ...checkmateState },
        capturedByWhite,
        capturedByBlack,
        cameraPos: camera.position.toArray(),
        cameraTarget: orbitControls.target.toArray(),
        playerCamSide,
        overheadCamSide,
        sideCamSide,
        cathedralWideSide,
        cameraKeySpeedPct,
        cameraRotSpeedPct,
        wallStoneLookIndex: currentWallStoneLookIdx,
        wallStoneLookName: WALL_STONE_LOOKS[currentWallStoneLookIdx]?.name || '',
        floorStoneLookIndex: currentFloorStoneLookIdx,
        floorStoneLookName: FLOOR_STONE_LOOKS[currentFloorStoneLookIdx]?.name || '',
        floorMaterialRoughness: cathedralFloorMats[0]?.roughness ?? null,
        floorMaterialMetalness: cathedralFloorMats[0]?.metalness ?? null,
        keyMoveVelocity: keyMoveVelocity.toArray().map((v) => Number(v.toFixed(4))),
        keyRotVelocity: {
          yaw: Number(keyRotVelocity.yaw.toFixed(4)),
          pitch: Number(keyRotVelocity.pitch.toFixed(4))
        },
        cathedralBounds: CATHEDRAL_BOUNDS,
        solidColumnsCount: CATHEDRAL_SOLID_PILLARS.filter((p) => p.isColumn).length,
        brazierPillars: CATHEDRAL_SOLID_PILLARS.filter((p) => !p.isColumn),
        telemetry: cameraTelemetry
      }),
      captureScreenshot: async (filename) => {
        drawFrame();
        const outCanvas = document.createElement('canvas');
        outCanvas.width = renderer.domElement.width;
        outCanvas.height = renderer.domElement.height;
        const ctx = outCanvas.getContext('2d');
        ctx.drawImage(renderer.domElement, 0, 0);

        const scale = outCanvas.width / window.innerWidth;

        // Draw Gothic Cathedral Checkmate Banner if active
        if (checkmateState.bannerVisible) {
          ctx.save();
          ctx.scale(scale, scale);
          const bw = 560;
          const bh = 168;
          const bx = (window.innerWidth - bw) / 2;
          const by = 84;

          ctx.fillStyle = 'rgba(10, 12, 20, 0.94)';
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.88)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 6);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.38)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx + 6, by + 6, bw - 12, bh - 12, 4);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(212, 175, 55, 0.88)';
          ctx.font = '600 12px Georgia, serif';
          ctx.fillText('✦   SANCTUM JUDGMENT   ✦', window.innerWidth / 2, by + 28);

          ctx.fillStyle = '#f5d76e';
          ctx.font = '26px serif';
          const crownChar = checkmateState.winnerColor === 'b' ? '♚' : '♔';
          ctx.fillText(crownChar, window.innerWidth / 2, by + 56);

          ctx.fillStyle = '#f7e299';
          ctx.font = 'bold 40px Georgia, serif';
          ctx.fillText('C H E C K M A T E', window.innerWidth / 2, by + 102);

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
          ctx.beginPath();
          ctx.moveTo(bx + 90, by + 116);
          ctx.lineTo(bx + bw - 90, by + 116);
          ctx.stroke();

          const subTxt =
            document.getElementById('checkmate-subtitle')?.textContent ||
            'WHITE TRIUMPHS • THE BLACK KING HAS FALLEN';
          ctx.fillStyle = '#f0ece1';
          ctx.font = 'bold 14px Georgia, serif';
          ctx.fillText(subTxt.toUpperCase(), window.innerWidth / 2, by + 142);
          ctx.restore();
        }

        // Only draw HUD summary bar if UI is NOT hidden by cinematic mode
        if (!document.body.classList.contains('cinematic-ui-hidden')) {
          ctx.save();
          ctx.scale(scale, scale);
          ctx.fillStyle = 'rgba(12, 15, 22, 0.82)';
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(16, 16, 520, 42, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#d4af37';
          ctx.font = 'bold 13px Inter, sans-serif';
          ctx.fillText('WIZARD CHESS', 30, 42);

          const turnStr = document.getElementById('turn-text')?.textContent || '';
          const modeStr = document.getElementById('mode-badge')?.textContent || '';
          ctx.fillStyle = '#f0ece1';
          ctx.font = '600 13px Inter, sans-serif';
          ctx.fillText(`${turnStr}   |   ${modeStr}`, 155, 42);

          if (lobbyModal?.classList.contains('open')) {
            ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
            ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
            const cw = 440;
            const ch = 290;
            const cx = (window.innerWidth - cw) / 2;
            const cy = (window.innerHeight - ch) / 2;
            ctx.fillStyle = 'rgba(14, 17, 26, 0.96)';
            ctx.strokeStyle = '#d4af37';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(cx, cy, cw, ch, 16);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#d4af37';
            ctx.font = 'bold 18px Inter, sans-serif';
            ctx.fillText('MULTIPLAYER LOBBY • ROOM CODE', cx + 28, cy + 42);

            ctx.fillStyle = '#9aa0a6';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText('Share this 4-character Room Code with Player 2:', cx + 28, cy + 82);

            ctx.fillStyle = '#f5d76e';
            ctx.font = 'bold 38px monospace';
            ctx.fillText(roomCode || '----', cx + 150, cy + 138);

            ctx.fillStyle = '#4ea8de';
            ctx.font = '600 14px Inter, sans-serif';
            ctx.fillText('Create Room  •  Join Room by Code  •  Live Move Sync', cx + 42, cy + 195);

            ctx.fillStyle = '#f0ece1';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText(`Host Assigned: ${playerColor === 'w' ? 'White' : 'Black'}  |  Status: Waiting for Opponent`, cx + 48, cy + 240);
          }
          ctx.restore();
        }

        const dataUrl = outCanvas.toDataURL('image/png');
        const res = await fetch('/api/upload-screenshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: dataUrl, filename })
        });
        return res.json();
      }
    };

    window.wizardChess.stepBy = (seconds, steps = 24) => {
      const subDt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        stepScene(subDt, false);
      }
      drawFrame();
    };

    // =========================================================================
    // Main Animation Loop
    // =========================================================================
    let elapsedTotal = 0;
    // Bounty marks (objective-layer plan OL-1, 2026-11-06): a 💰 with the capture count over every piece wearing a
    // bounty, all drawn as one Points object that follows its pieces. The cards layer says which squares (setBountyMarks).
    let bountyMarks = [];
    const bountyAtlas = (() => {
      const C = 64;
      const canvas = document.createElement('canvas');
      canvas.width = C * 4;
      canvas.height = C;
      const ctx = canvas.getContext('2d');
      for (let i = 0; i < 4; i++) {
        const x = i * C + C / 2;
        ctx.fillStyle = 'rgba(255, 214, 92, 0.96)';
        ctx.strokeStyle = '#8a5a00';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, C / 2, C / 2 - 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '30px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💰', x - 7, C / 2 + 2);
        ctx.font = 'bold 22px sans-serif';
        ctx.fillStyle = '#5a2d0c';
        ctx.fillText(String(i + 2), x + 15, C / 2 + 12);   // cells: 2, 3, 4, 5+ captures
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    })();
    const bountyGeo = new THREE.BufferGeometry();
    bountyGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(16 * 3), 3));
    bountyGeo.setAttribute('aCell', new THREE.Float32BufferAttribute(new Float32Array(16), 1));
    bountyGeo.setDrawRange(0, 0);
    const bountyPoints = new THREE.Points(bountyGeo, new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: bountyAtlas }, uSize: { value: 44 * renderer.getPixelRatio() } },
      vertexShader: `attribute float aCell; varying float vCell; uniform float uSize;
        void main() { vCell = aCell; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize; }`,
      fragmentShader: `uniform sampler2D uAtlas; varying float vCell;
        void main() { vec4 c = texture2D(uAtlas, vec2((vCell + gl_PointCoord.x) / 4.0, 1.0 - gl_PointCoord.y));
          if (c.a < 0.05) discard; gl_FragColor = c; }`,
      transparent: true,
      depthTest: false,
      depthWrite: false
    }));
    bountyPoints.frustumCulled = false;
    bountyPoints.visible = false;
    bountyPoints.renderOrder = 20;
    bountyPoints.material.userData = { outlineParameters: { visible: false } };   // OutlineEffect reads the material
    scene.add(bountyPoints);
    const bountyBox = new THREE.Box3();
    function updateBountyMarks() {
      const pos = bountyGeo.attributes.position;
      const cell = bountyGeo.attributes.aCell;
      let n = 0;
      for (const mark of bountyMarks) {
        const piece = boardState[mark.r]?.[mark.c];
        if (!piece?.mesh || n >= 16) continue;
        // The piece's own height, measured once: a lion's mane stands taller than a meerkat.
        if (piece.bountyTop === undefined) piece.bountyTop = bountyBox.setFromObject(piece.mesh).max.y - piece.mesh.position.y;
        const p = piece.mesh.position;
        pos.setXYZ(n, p.x, p.y + piece.bountyTop + 0.08, p.z);
        cell.setX(n, Math.min(3, mark.captures - 2));
        n++;
      }
      bountyGeo.setDrawRange(0, n);
      bountyPoints.visible = n > 0;   // an empty draw still counts against the 100-call gate
      if (n) { pos.needsUpdate = true; cell.needsUpdate = true; }
    }
    /** [{ sq: 'e5', captures: 2 }, ...] from the cards layer; [] clears the board. */
    function setBountyMarks(marks) {
      bountyMarks = (marks || []).map((m) => ({ r: 8 - Number(m.sq[1]), c: 'abcdefgh'.indexOf(m.sq[0]), captures: m.captures }));
      updateBountyMarks();
    }

    // 판의 시간 · 밀물(WG-4 · WG-5, 11-19): 판의 수에서 목표를 정하고 1~2초에 걸쳐 다가간다. 시험용으로 `setTimeOverride` 가 덮는다.
    let dayNow = 0;
    let tideNow = 0;
    let timeOverride = null;   // { day?, tide? } — 캡처·블라인드 측정용
    function stepDayAndTide(dt) {
      const played = moveHistory.length;
      const limit = contract ? CONTRACT_PLY_LIMIT : 0;
      const dayTarget = timeOverride?.day ?? dayPhase({ plies: played, limit, puzzle: Boolean(puzzle) });
      const tideTarget = timeOverride?.tide ?? (contract && !puzzle ? tideLevel({ pliesLeft: contractPliesLeft, limit: CONTRACT_PLY_LIMIT }) : 0);
      dayNow = timeOverride?.snap ? dayTarget : approach(dayNow, dayTarget, dt, 1.1);
      tideNow = timeOverride?.snap ? tideTarget : approach(tideNow, tideTarget, dt, 0.9);
      const look = dayLook(dayNow);
      postFx.setTint(look.tint, look.lift);
      let kick = 0;
      if (tideKick) {
        tideKick.t += dt;
        kick = tideKick.amp * Math.sin(tideKick.t * 8) * Math.exp(-tideKick.t * 2.2);
        if (tideKick.t > 2.5) tideKick = null;
      }
      seaBiome?.ocean?.setTide?.(Math.max(0, tideNow + kick));
    }

    function stepScene(dt, doRender = true) {
      // 왕관 러시: 답을 두면 잡기 연출을 빨리 넘긴다(풀고 다음 문제까지 2.4초 → 1초 안, 11-19) — 러시의 재미는 다음 문제다
      if (rush && !rush.over && isAnimatingMove) skipFast = true;
      if (skipFast) {
        if (isAnimatingMove || hitStopLeft > 0 || slowLeft > 0) dt *= SKIP_SPEED;
        else skipFast = false;
      }
      elapsedTotal += dt;
      stepDayAndTide(dt);
      stepRush(dt);
      const prevCamPos = camera.position.clone();

      // Effects run on real time; the game itself holds during a hit stop and slows through a big capture.
      impactFx.update(dt);
      hitGlow?.update(dt * hitFxSlow);
      if ((fxHoldTimer || finisherFx?.busy()) && !ladderFxOn()) clearFinisherFx();
      else finisherFx?.update(dt * hitFxSlow);
      if (!spectacleFrozen) spectacleFx?.update(dt * hitFxSlow);
      signatureFx.update(dt * hitFxSlow);
      if (reelPendingFor) {
        reelPendingAge += dt;
        if (reelPendingFor !== gameId || gameOver) reelPendingFor = 0;
        else if (moveHistory.length) { reelPendingFor = 0; revealContractNow(); }   // 릴보다 먼저 뒀다 — 릴 없이 목표를 다 공개
        else if (reelPendingAge >= 0.3 && shellReel) { reelPendingFor = 0; startContractReel(); }
        else if (reelPendingAge > 10 && !shellReel) { reelPendingFor = 0; revealContractNow(); }   // 연출 묶음을 못 받았다 — 기계 없이 공개
      }
      shellReel?.update(dt);
      if (aiHeldBySlot && !reelPendingFor && !shellReel?.busy()) { aiHeldBySlot = false; if (!gameOver && gameMode === 'single' && currentTurn !== playerColor) triggerAIMoveNow(); }
      stepReelHops(dt);
      moveMarks.step(dt);
      stepContract(dt);
      const realDt = dt;
      if (hitStopLeft > 0) {
        hitStopLeft -= realDt;
        dt = 0;
      } else if (slowLeft > 0) {
        slowLeft -= realDt;
        dt = realDt * SLOW_FACTOR;
      }
      impactFx.updateGame(dt);
      stepFlourishes(dt);

      for (const mixer of activeMixers) {
        mixer.update(dt);
      }
      if (bountyMarks.length) updateBountyMarks();

      // Feature 3c: Advance pre-move piece selection & valid-squares highlight beat before executing scripted move
      if (preMoveHighlightTask && !isAnimatingMove) {
        preMoveHighlightTask.elapsedSim += dt;
        const wallElapsed = (performance.now() - preMoveHighlightTask.startWallMs) / 1000;
        if (
          preMoveHighlightTask.elapsedSim >= preMoveHighlightTask.duration ||
          wallElapsed >= preMoveHighlightTask.duration
        ) {
          const mv = preMoveHighlightTask.move;
          const fromScriptFlag = Boolean(preMoveHighlightTask.fromScript);
          preMoveHighlightTask = null;
          executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { fromScript: fromScriptFlag, promotion: mv.promotion });
        }
      }

      for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
        const done = activeMoveTweens[i](dt);
        if (done) activeMoveTweens.splice(i, 1);
      }
      if (entranceDrops.length) stepEntrance(dt);

      // Feature 4: Video-game style WASD + R/F camera translation AND Arrow-key camera rotation
      // with separate UI-configurable Move Speed & Rot Speed (both default 10%) and smooth ease-in / ease-out velocity damping
      if (!isAnimatingMove) {
        const moveSpeedScale = cameraKeySpeedPct / 100;
        const rotSpeedScale = cameraRotSpeedPct / 100;
        const maxMoveSpeed = 3.2 * moveSpeedScale; // 0.32 m/s at default 10%
        const maxVertSpeed = 2.6 * moveSpeedScale; // 0.26 m/s at default 10%
        const maxRotSpeed = 1.2 * rotSpeedScale;   // 0.12 rad/s at default 10%

        const forward = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
        forward.y = 0;
        if (forward.lengthSq() < 1e-6) {
          camera.getWorldDirection(forward);
          forward.y = 0;
        }
        forward.normalize();
        const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();

        const horizDir = new THREE.Vector3(0, 0, 0);
        if (heldCameraKeys.has('KeyW')) horizDir.add(forward);
        if (heldCameraKeys.has('KeyS')) horizDir.sub(forward);
        if (heldCameraKeys.has('KeyD')) horizDir.add(right);
        if (heldCameraKeys.has('KeyA')) horizDir.sub(right);
        if (horizDir.lengthSq() > 1e-6) horizDir.normalize();

        const desiredMoveVel = horizDir.multiplyScalar(maxMoveSpeed);
        if (heldCameraKeys.has('KeyR')) desiredMoveVel.y += maxVertSpeed;
        if (heldCameraKeys.has('KeyF')) desiredMoveVel.y -= maxVertSpeed;

        let desiredYawVel = 0;
        let desiredPitchVel = 0;
        if (heldCameraKeys.has('ArrowLeft')) desiredYawVel += maxRotSpeed;
        if (heldCameraKeys.has('ArrowRight')) desiredYawVel -= maxRotSpeed;
        if (heldCameraKeys.has('ArrowUp')) desiredPitchVel += maxRotSpeed;
        if (heldCameraKeys.has('ArrowDown')) desiredPitchVel -= maxRotSpeed;

        // Smooth ease-in when keys are pressed and smooth ease-out when keys are released
        const easeAlpha = 1 - Math.exp(-Math.max(0.001, dt) * 7.5);
        keyMoveVelocity.lerp(desiredMoveVel, easeAlpha);
        keyRotVelocity.yaw += (desiredYawVel - keyRotVelocity.yaw) * easeAlpha;
        keyRotVelocity.pitch += (desiredPitchVel - keyRotVelocity.pitch) * easeAlpha;

        if (keyMoveVelocity.lengthSq() < 1e-8 && desiredMoveVel.lengthSq() === 0) {
          keyMoveVelocity.set(0, 0, 0);
        }
        if (Math.abs(keyRotVelocity.yaw) < 1e-5 && desiredYawVel === 0) keyRotVelocity.yaw = 0;
        if (Math.abs(keyRotVelocity.pitch) < 1e-5 && desiredPitchVel === 0) keyRotVelocity.pitch = 0;

        const hasActiveMove = keyMoveVelocity.lengthSq() > 0;
        const hasActiveRot = keyRotVelocity.yaw !== 0 || keyRotVelocity.pitch !== 0;

        if (hasActiveMove || hasActiveRot) {
          activeCamTransition = null;

          if (hasActiveMove) {
            const moveDelta = keyMoveVelocity.clone().multiplyScalar(dt);
            const beforeMovePos = camera.position.clone();
            camera.position.add(moveDelta);
            enforceCathedralBoundsAndSolidColumns(beforeMovePos, camera.position, orbitControls.target);
            const actualMoveDelta = camera.position.clone().sub(beforeMovePos);
            orbitControls.target.add(actualMoveDelta);
          }

          if (hasActiveRot) {
            const lookOffset = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
            const dist = Math.max(0.5, lookOffset.length());
            const dir = lookOffset.normalize();
            let yaw = Math.atan2(dir.x, dir.z);
            let pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));

            yaw += keyRotVelocity.yaw * dt;
            pitch = Math.max(-1.35, Math.min(1.35, pitch + keyRotVelocity.pitch * dt));

            const cosP = Math.cos(pitch);
            const newOffset = new THREE.Vector3(
              Math.sin(yaw) * cosP * dist,
              Math.sin(pitch) * dist,
              Math.cos(yaw) * cosP * dist
            );
            orbitControls.target.copy(camera.position).add(newOffset);
          }

          if (heldCameraKeys.size > 0) {
            document
              .querySelectorAll('#btn-cam-player, #btn-cam-wide, #btn-cam-top, #btn-cam-side')
              .forEach((b) => b.classList.remove('active'));
          }
        }
      }

      if (activeCamTransition && !isAnimatingMove) {
        activeCamTransition.elapsed += dt;
        const u = Math.min(1, activeCamTransition.elapsed / activeCamTransition.duration);
        const ease = easeInOutCubic(u);
        camera.position.lerpVectors(activeCamTransition.startPos, activeCamTransition.endPos, ease);
        orbitControls.target.lerpVectors(activeCamTransition.startTarget, activeCamTransition.endTarget, ease);
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
        if (u >= 1) {
          activeCamTransition = null;
          flushOrbitControlsDamping();
        }
      } else if (orbitControls.enabled && !isAnimatingMove) {
        orbitControls.update();
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
      } else if (isAnimatingMove) {
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
      }

      if (impactFlashLight.intensity > 0) {
        impactFlashLight.intensity = Math.max(0, impactFlashLight.intensity - dt * 28);
      }

      stepFadingPieces(dt);
      stepRoarSways(dt);
      syncSideRings();
      stepContactShadows();

      for (let i = shatterDebris.length - 1; i >= 0; i--) {
        const d = shatterDebris[i];
        d.life -= dt;
        if (d.life <= 0) {
          scene.remove(d.mesh);
          shatterDebris.splice(i, 1);
          continue;
        }
        d.vel.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.mesh.position.y < BOARD_SURFACE_Y + 0.03) {
          d.mesh.position.y = BOARD_SURFACE_Y + 0.03;
          d.vel.y *= -0.35;
          d.vel.x *= 0.72;
          d.vel.z *= 0.72;
        }
        // Bounce flying stone shards off intact pieces on the board so all statues feel solid
        if (d.mesh.position.y < BOARD_SURFACE_Y + 0.48) {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = boardState[r][c];
              if (p && p.mesh) {
                const rx = d.mesh.position.x - p.mesh.position.x;
                const rz = d.mesh.position.z - p.mesh.position.z;
                const rDist = Math.hypot(rx, rz);
                if (rDist < 0.165 && rDist > 0.0001) {
                  const nx = rx / rDist;
                  const nz = rz / rDist;
                  d.mesh.position.x = p.mesh.position.x + nx * 0.165;
                  d.mesh.position.z = p.mesh.position.z + nz * 0.165;
                  const vn = d.vel.x * nx + d.vel.z * nz;
                  if (vn < 0) {
                    d.vel.x -= 1.55 * vn * nx;
                    d.vel.z -= 1.55 * vn * nz;
                  }
                }
              }
            }
          }
        }
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        if (d.life < 0.5) {
          const s = Math.max(0.01, d.life * 2);
          d.mesh.scale.setScalar((d.baseScale || 0.036) * s);
        }
      }

      // Advance volumetric GLSL brazier flames & active warm firelight flicker
      for (let i = 0; i < brazierFireUniforms.length; i++) {
        brazierFireUniforms[i].uTime.value = elapsedTotal;
      }
      for (let i = 0; i < brazierGlowSprites.length; i++) {
        const sp = brazierGlowSprites[i];
        const baseOp = sp.userData.baseOpacity || 0.4;
        const seed = sp.userData.seed || 0;
        sp.material.opacity =
          baseOp +
          Math.sin(elapsedTotal * 5.2 + seed) * 0.045 +
          Math.cos(elapsedTotal * 8.4 + seed * 1.3) * 0.025;
      }
      for (let i = 0; i < brazierLights.length; i++) {
        const baseInt = brazierLights[i].userData.baseIntensity || 3.2;
        brazierLights[i].intensity =
          baseInt +
          Math.sin(elapsedTotal * 5.6 + i * 1.7) * 0.28 +
          Math.cos(elapsedTotal * 9.1 + i) * 0.16;
      }

      if (isAnimatingMove || activeMoveTweens.length > 0 || shatterDebris.length > 0 || checkmateState.active) {
        renderer.shadowMap.needsUpdate = true;
      }

      if (doRender) {
        camera.position.add(impactFx.shakeOffset);
        gpuTimer.begin();
        drawFrame(elapsedTotal);
        gpuTimer.end();
        camera.position.sub(impactFx.shakeOffset);
      }
    }

    let manualStepMode = false;
    window.wizardChess.setManualStepMode = (v) => {
      manualStepMode = Boolean(v);
    };

    function animate() {
      if (!navigator.webdriver && !manualStepMode) {
        requestAnimationFrame(animate);
      }
      if (manualStepMode) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      if (renderPaused) return;
      seaTime += dt * (1 - 0.6 * stageMix);
      seaBiome?.tick(seaTime);
      horizonIsland?.face(camera.position.z);
      stepScene(dt || 0.016, true);
    }

    window.addEventListener('resize', () => {
      // A camera still at the default view refits to the new shape; one the player has turned stays where it is.
      const before = camera.aspect;
      const atDefault = !activeCamTransition && ['w', 'b'].find((side) => camera.position.distanceTo(defaultCameraFor(side, before).pos) < 0.12);
      camera.aspect = window.innerWidth / window.innerHeight;
      viewH = window.innerHeight;
      if (atDefault) setCameraForSide(atDefault, true);
      shiftPortraitView();
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });


    // Startup sequence (Standalone Single-Player AI Studio Applet)
    (async () => {
      await loadAllAssets();
      const params = new URLSearchParams(window.location.search);
      const urlSide = params.get('side');
      // 소환전 · 3대 3(시험판)은 이어 하기가 없다 — 남아 있는 보통 판의 저장을 불러오면 그 판의 32칸이 시험판을 덮는다(11-24 사용자 캡처)
      const saved = urlSide || slotLab ? null : readResume();
      if (urlSide === 'b' || urlSide === 'black') {
        playerColor = 'b';
      }
      if (saved) playerColor = saved.color;
      // 친구 대전(?room=)은 화면 층이 엔진 준비 뒤에 판을 세운다 — 여기서 혼자 판을 열어 덮어쓰지 않는다.
      if (gameMode !== 'multi') {
        resetChessBoard(true, true, !saved);
        if (saved) await resumeGame(saved);
        setCameraForSide(playerColor === 'b' ? 'b' : 'w', true);
      }
      engineStarted = true;
      window.dispatchEvent(new CustomEvent('enginestarted'));
      if (navigator.webdriver) {
        window.wizardChess.stepBy(0.9, 15);
      } else {
        animate();
      }
    })();
}
