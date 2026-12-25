# 와일드 크라운(D:/chess) 섬·배경 퀄리티 진단 및 실행 계획

요청된 자료, 스크린샷(`chess-desk-sheet.jpg`, `chess-phone-sheet.jpg`, `desk-island.jpg`, `phone-island.jpg`, `bellwater-sheet.jpg`, `bellwater-river.jpg`), 소스 코드 및 MengTo 스킬을 직접 확인한 결과입니다. (이미 보고된 ① 산호 4종 67만 삼각형 43% ② 섬 그림자 맵 꺼짐·OutlineEffect ③ 보카 관련 사항은 중복 설명을 생략하고 **새로 확인한 문제** 위주로 정리합니다.)

---

## 1. 진단 (섬 장면 우선 → 판 장면 배경)

### [섬(마을) 장면]

1. **64개 분리 격자 블록 바닥과 점유 칸 식생 제거, 단절된 돌길**
   - **무엇이 / 어디서:** 섬 땅이 연속된 지형이 아니라 틈이 벌어진 8×8 정사각형 블록으로 보이고, 건물이 놓인 칸은 맨바닥이 그대로 드러나며 돌길 타일 2칸만 사각형으로 뚝 끊겨 보입니다 (`desk-island.jpg`, `phone-island.jpg`).
   - **왜:** `RoundedBoxGeometry(0.985, 0.2, 0.985, 3, 0.07)` 64개를 높낮이를 살짝 엇갈려(`-0.02 + rnd() * 0.03`) 개별 배치했고([islandScene.ts:469](file:///D:/chess/src/village/islandScene.ts#L469), [511](file:///D:/chess/src/village/islandScene.ts#L511)), `drawGround`에서 `if (occupied.has(sq)) return;`([islandScene.ts:1135](file:///D:/chess/src/village/islandScene.ts#L1135))로 건물·밭·기념물 칸의 풀·꽃·자갈 생성을 통째로 건너뛰기 때문입니다. 길(`vWear > 0.9`)도 칸 내부 보로노이 색칠(`gStones`, [islandScene.ts:128-133](file:///D:/chess/src/village/islandScene.ts#L128-L133))이라 인접 칸과 이어지지 않습니다.
   - **Bellwater 대비:** Bellwater는 마을·건물·발밑 3단계 축척으로 지면을 연속 블렌딩하고 물가·건물 주변을 고사리·풀·돌 전이 소품으로 메웁니다(`bellwater-river.jpg`, `texture-3d-game-landscapes.md:11-17`).

2. **건물 받침·연결부 부재, 업그레이드 실루엣 변화 없음, 고립된 성문**
   - **무엇이 / 어디서:** TRELLIS 건물들이 땅 위에 들떠 있듯 붙어 있고, 오른쪽 돔 테두리 안 해저에 회색 성문(`gate`)이 섬과 아무 다리·계단 연결 없이 혼자 서 있습니다(`desk-island.jpg`).
   - **왜:** `addBuildingModel`에서 레벨 성장(`grown`)을 `1 + grown * 0.05`([islandScene.ts:625](file:///D:/chess/src/village/islandScene.ts#L625))의 5% 단순 확대만으로 처리해 업그레이드 실루엣 변화가 없고, 받침(plinth)·계단 프레임이 없습니다. 성문도 `at.position.set(4.95, -0.74, -2)`([islandScene.ts:1366](file:///D:/chess/src/village/islandScene.ts#L1366))에 회색 `RoundedBoxGeometry` 한 장 위에만 놓여 있습니다.
   - **Bellwater 대비:** Bellwater는 모든 건축물에 돌 받침·계단·처마 두께가 있고 업그레이드마다 누각·지붕 형태가 분명히 달라집니다(`bellwater-sheet.jpg` 2~4행, `site-3d-game-structures.md:14-19`).

3. **과도한 가산(Additive) 빛줄기·거품·부유 배지의 시야 방해 및 주간 국소광 소등**
   - **무엇이 / 어디서:** 대각선 청백색 빛줄기 6가닥과 중앙 거품 기둥이 마을 중앙 건물들을 하얗게 날리고, 그 위에 흰 원형 이모지 배지·별·깃발이 겹쳐 초점이 흩어집니다(`desk-island.jpg`, `phone-island.jpg`).
   - **왜:** `shaftStrength`가 주간 `0.55`([undersea.ts:26](file:///D:/chess/src/village/undersea.ts#L26))인 `AdditiveBlending` 교차 평면 6개([undersea.ts:207-250](file:///D:/chess/src/village/undersea.ts#L207-L250))와 중앙 승강 거품관+`bubbles`(`size: 0.16`, `opacity: 0.85`, [undersea.ts:268-271](file:///D:/chess/src/village/undersea.ts#L268-L271), [322-329](file:///D:/chess/src/village/undersea.ts#L322-L329))가 겹치고, `badgeMat`이 `depthTest: false`, `renderOrder: 10`([islandScene.ts:990, 1033](file:///D:/chess/src/village/islandScene.ts#L990))으로 상시 최상단에 찍히기 때문입니다. 반면 `addGlow` 포인트광들은 `g.visible = name === 'night'`([islandScene.ts:1617](file:///D:/chess/src/village/islandScene.ts#L1617))로 낮에 전부 꺼져 건물 따뜻한 포인트가 없습니다.
   - **Bellwater 대비:** Bellwater는 한 방향의 따뜻한 태양광과 낮은 채도 대비로 장면을 정리하고, 아이콘은 하단 1줄에 모아 건축물을 가리지 않습니다(`bellwater-river.jpg`).

4. **단조로운 롤리팝 나무, 원시 도형 해저 폐허, 두꺼운 베이지 돔 고리 및 균일 코스틱**
   - **무엇이 / 어디서:** 섬 위 나무가 크기만 다른 똑같은 둥근 초록 공들이고, 바깥 해저는 평평한 바닥 전체에 물결 그물이 균일하게 깔린 채 굵은 베이지 튜브 고리·단순 실린더+박스 기둥·반투명 분홍 돔 해파리가 놓여 장난감 CAD 블록처럼 보입니다(`desk-island.jpg`, `phone-island.jpg`).
   - **왜:** `makeTrees`([islandScene.ts:745-793](file:///D:/chess/src/village/islandScene.ts#L745-L793))가 전부 같은 원통 줄기+`IcosahedronGeometry` 구 코어+카드 1종류에 2개 초록색([islandScene.ts:1264](file:///D:/chess/src/village/islandScene.ts#L1264))만 씁니다. 해저 기둥·아치·파편은 비텍스처 기본 도형 조합(`CylinderGeometry`+`BoxGeometry`+`DodecahedronGeometry`, [undersea.ts:152-204](file:///D:/chess/src/village/undersea.ts#L152-L204))이고, `baseRing`은 매끈한 단색 토러스([undersea.ts:144-149](file:///D:/chess/src/village/undersea.ts#L144-L149)), 해저 `uRipple`은 거리 감쇠 없이 `totalEmissiveRadiance`에 일괄 가산됩니다([undersea.ts:94](file:///D:/chess/src/village/undersea.ts#L94)).
   - **Bellwater 대비:** Bellwater는 침엽수·수양·꽃나무·활엽수 등 수종별 다층 실루엣과 자연 돌둑·수심에 따른 물빛 감쇠를 씁니다(`bellwater-river.jpg`, `VIDEO_ANALYSIS.md:51, 53`).

5. **모바일(폰) 상단 HUD·안내 카드가 화면의 약 38%를 차지해 3D 섬 축소**
   - **무엇이 / 어디서:** 폰 세로 화면에서 상단 자원 알약 + 버튼 2줄 + 3단계 바 + 불투명 흰색 안내 카드가 위쪽 3분의 1 이상을 가리고, 아래쪽은 빈 해저와 버튼이 차지해 섬이 가운데에 작게 갇힙니다(`phone-island.jpg`, `chess-phone-sheet.jpg` 좌측).
   - **왜:** 상단 UI 패널 높이에 맞춰 `topInset`으로 카메라 뷰 중심을 아래로 밀어 내리는 보정만 두고([islandScene.ts:419-421, 446](file:///D:/chess/src/village/islandScene.ts#L419-L421)) 불투명 대형 카드 자체를 줄이지 않았기 때문입니다.
   - **Bellwater 대비:** Bellwater는 얇은 반투명 글라스 칩과 하단 1줄 도크만 두어 화면의 약 90%를 월드로 남깁니다(`bellwater-river.jpg`, `VIDEO_ANALYSIS.md:40, 55`).

6. **섬 장면에 `postFx.js` 미연결로 깊이 AO·거리 감쇠·톤 정리 부재**
   - **무엇이 / 어디서:** 섬 건물·나무 아래는 평면 검은 원형 스티커만 깔릴 뿐 처마 밑·벽 틈·원경 해저 사이에 깊이 기반 차폐나 공기 원근 구분이 없어 전체가 평면적으로 뜹니다(`desk-island.jpg`, `phone-island.jpg`).
   - **왜:** 판 장면은 `postFx.js`의 깊이 AO·채도/대비·비네트를 쓰지만, 섬 장면(`islandScene.ts:393-401, 1845`)은 `outline.render(scene, camera)`만 직접 호출하고 `contactSpots`(`MeshBasicMaterial` 원형 알파맵, [islandScene.ts:593](file:///D:/chess/src/village/islandScene.ts#L593))으로만 접지를 대신하기 때문입니다.
   - **Bellwater 대비:** Bellwater는 처마·돌 틈 AO와 원경 안개/피사계 흐림으로 전경과 원경을 명확히 분리합니다(`VIDEO_ANALYSIS.md:50, 56`).

### [판 장면 배경]

7. **계단식 저폴리 원경 섬(`horizonIsland.js`)과 미인스턴싱 구형 이소렛(`seaBiome.js`)의 스타일 충돌**
   - **무엇이 / 어디서:** 판 뒤쪽 수평선 섬이 각진 세모 면이 드러나는 뭉툭한 저폴리 언덕이고, 판 양옆 작은 섬들은 눌린 둥근 구 위에 공 모양 나무만 얹혀 있어 판 위의 고밀도 동물 말·야자수와 질감이 따로 돕니다(`chess-desk-sheet.jpg` 우측, `chess-phone-sheet.jpg` 우측).
   - **왜:** `horizonIsland.js:11`이 `flatShading: true` 정점색 단일 메시(`PlaneGeometry`, [horizonIsland.js:11, 19-41](file:///D:/chess/src/fx/horizonIsland.js#L11))로 나무·바위·해안 디테일 없이 세워져 있고, `seaBiome.js`의 `makeIslet`([seaBiome.js:26-61, 98-107](file:///D:/chess/src/fx/seaBiome.js#L26-L61))은 납작한 `SphereGeometry` + `IcosahedronGeometry(1, 2)` 공 나무를 인스턴싱 없이 매번 개별 `Mesh`로 생성하기 때문입니다.
   - **Bellwater 대비:** 전경 건축·캐릭터와 원경 지형·식생이 동일한 표면 밀도와 실루엣 규칙을 공유합니다(`bellwater-sheet.jpg`).

8. **과발광 산호·물고기(`reefLife.js`)와 거리 감쇠 없는 후처리·2패널 가짜 환경맵**
   - **무엇이 / 어디서:** 특히 폰 판 화면(`chess-phone-sheet.jpg` 우측) 하단 40%에서 거대한 뇌산호·관산호·노란 물고기들이 말만큼 밝고 쨍한 색으로 빛나며, 판 자체의 반사도 단조로운 플라스틱 광택입니다.
   - **왜:** `reefLife.js:59-64`의 `glowing()`이 텍스처를 그대로 `emissiveMap`으로 삼아 `emissiveIntensity`를 `0.42~0.72`([reefLife.js:15-16, 59-64](file:///D:/chess/src/fx/reefLife.js#L15-L16))로 높게 걸었고, `postFx.js:82-150`은 `rawDepth`를 읽고도 거리별 채도·대비 감쇠를 적용하지 않으며([postFx.js:82, 139-149](file:///D:/chess/src/fx/postFx.js#L82)), `daylightEnvironment`([seaBiome.js:64-81](file:///D:/chess/src/fx/seaBiome.js#L64-L81))는 단색 박스 패널 2개만 찍은 PMREM을 쓰기 때문입니다.
   - **Bellwater 대비:** 원경·주변부는 대비와 채도를 낮추고 핵심 플레이 영역에만 시선을 집중시킵니다(`2026-11-30-threejs-skills-upgrade-plan.md:69`).

---

## 2. 할 일 목록 (우선순위 순, 12개)

> **계획 충돌 고지:** `docs/plans/2026-11-30-threejs-skills-upgrade-plan.md:9, 39, 90`은 **「새 모델 없음 / 소품·입자 더하기 금지」**를 원칙으로 두고 있습니다. 아래 5·6·7·9번은 섬/원경 에셋 보강을 위해 새·개선 모델을 포함하므로 해당 계획의 범위를 넓히는 **대표 승인**이 필요합니다.

1. **[공통] 산호 4종 등 바다 GLB 데시메이트 및 KTX2 재압축**
   - **무엇을:** `packs/legend/sea/*.glb`(특히 `coral-brain` 14k, `coral-staghorn` 10k)를 각 800~1,500 삼각형 수준으로 줄이고 텍스처를 512px 이하 KTX2로 압축해 삼각형 예산을 확보.
   - **도구:** Blender 헤드리스 + `D:/tools/ktx/4.4.2` + `D:/tools/gltf-validator`
   - **예상 비용:** 드로우콜 ±0 / 삼각형 **-58만 ~ -60만(추정)** / 용량 -1.0~1.5MB(추정) / GPU 시간 0(CPU ~2분 추정)
   - **측정 방법:** `SCORE_GPU=1 node tools/scorecard_capture.mjs`, `npm run gate:assets`
   - **근거:** `CHESS_SURVEY.md:78-85`, `CONSTRAINTS.md:35` (`tools/asset_gate.mjs:18`)

2. **[섬] 가산 빛줄기·거품·상시 배지·돔 고리 정리 및 주간 따뜻한 국소광 추가**
   - **무엇을:** `undersea.ts:26`의 `shaft` 강도를 0.55→0.18(추정)로, `bubbles` 투명도/크기를 낮춰 중앙 가림을 없애고 `baseRing`을 어두운 청동·바위 톤+`NO_OUTLINE`으로 변경. `badgeMat`은 기본 숨김/선택·줌아웃 시에만 노출하고, 낮에도 빵집·집 창문 등에 약한 `emissive`·포인트광 유지.
   - **도구:** three.js 코드(`undersea.ts`, `islandScene.ts`)
   - **예상 비용:** 드로우콜 -1~-2 / 삼각형 ±0 / JS gzip +0.2~0.5KB(추정) / GPU 시간 -0.3~0.8ms(추정, 오버드로우 감소)
   - **측정 방법:** `scorecard_capture.mjs` 섬 화면 중앙부 포화 픽셀(255) 비율 및 비평가 시인성 비교
   - **근거:** `undersea.ts:26, 144-149, 207-250`, `islandScene.ts:982-992, 1617`, `VIDEO_ANALYSIS.md:40, 43`

3. **[섬] 연속 지형 셰이더(길 이어짐) + 건물·기념물 테두리 전이 풀·돌 복구**
   - **무엇을:** 64개 블록 틈새를 줄이고 `groundShader`에 인접 길 칸(`vWear > 0.9`)끼리 이어지는 월드 좌표 길 마스크를 추가. `islandScene.ts:1135`의 점유 칸 무조건 반환 대신 건물 반경 바깥(타일 가장자리 `0.36~0.48`)에 기존 `tufts`·`stones` 인스턴스를 배치해 건물과 땅의 경계를 메움.
   - **도구:** three.js 코드(`islandScene.ts`)
   - **예상 비용:** 드로우콜 ±0(기존 `InstancedMesh` 재사용) / 삼각형 +0~+15k(추정, 기존 `64*60` 버퍼 내) / JS gzip +0.6~1.0KB(추정) / GPU 시간 +0.2~0.5ms(추정)
   - **측정 방법:** `npm run gate:drawcalls:village`(≤150), 건물 바닥 경계 캡처 전후 비교
   - **근거:** `MengTo/texture-3d-game-landscapes.md:13-17` ("Keep the core of the path continuous"), `islandScene.ts:88-139, 1135`

4. **[섬] 그림자 맵 조건부 복원 + `postFx` 깊이 AO 연결 + `OutlineEffect` 축소**
   - **무엇을:** `islandScene.ts:398`에서 끈 `shadowMap`을 데스크톱/상 품질에서 `PCFSoftShadowMap`(1024~2048px, 건물·나무·동물만 캐스터)으로 켜고 `OutlineEffect`([islandScene.ts:401](file:///D:/chess/src/village/islandScene.ts#L401)) 전역 2패스를 제거하거나 캐릭터에만 제한. 동시에 `postFx.js`의 깊이 AO를 섬 렌더러에 연결해 처마 밑·돌 틈을 어둡게 함.
   - **도구:** three.js 코드(`islandScene.ts`, `postFx.js`)
   - **예상 비용:** 드로우콜 **-20 ~ -40(추정, Outline 2패스 제거 시)** / 삼각형 ±0 / JS gzip +0.5KB(추정) / GPU 시간 ±1~2ms(실측 필요)
   - **측정 방법:** `wildcrownIsland.renderCalls()`(≤150), `SCORE_GPU=1 node tools/scorecard_capture.mjs` GPU ms
   - **근거:** `islandScene.ts:396-401`, `postFx.js:86-110`, `VIDEO_ANALYSIS.md:50`

5. **[섬] 다층 수종 나무 3~4종 제작 및 인스턴싱 교체** *(11-30 계획 예외 승인 필요)*
   - **무엇을:** 단일 구형 롤리팝(`islandScene.ts:745-793`)을 체스 세계관에 맞는 3~4종 수종(침엽수·활엽수·과수/야자 변형 등)으로 교체. 줄기+가지+잎 카드 아틀라스(512px)를 수종별 `InstancedMesh`로 배치.
   - **도구:** Blender MCP(`look` 다각도 검수) + KTX2 + three.js 코드(`islandScene.ts`)
   - **예상 비용:** 드로우콜 +2~+4 / 삼각형 +10k~+25k(24그루 기준, 추정) / 용량 +150~300KB(추정) / GPU 시간 +0.3ms(추정)
   - **측정 방법:** `npm run gate:assets`(소품 ≤3k/300KB), `gate:drawcalls:village`, 비평가 수종 구분 테스트
   - **근거:** `VIDEO_ANALYSIS.md:53`, `islandScene.ts:743-794`

6. **[섬] 건물 돌 받침(Plinth)·계단·성문 다리 연결 및 업그레이드 단계 부품화** *(11-30 계획 예외 승인 필요)*
   - **무엇을:** `packs/legend/town/*.glb`에 돌 받침+계단을 붙이고 문 높이를 주민 키(`0.56`, [islandScene.ts:1445](file:///D:/chess/src/village/islandScene.ts#L1445))에 맞춰 검수. 고립된 `gate`([islandScene.ts:1364-1373](file:///D:/chess/src/village/islandScene.ts#L1364-L1373))는 돌다리/계단으로 섬과 연결. `b.level` 업그레이드는 단순 5% 확대([islandScene.ts:625](file:///D:/chess/src/village/islandScene.ts#L625)) 대신 지붕 장식·2층·간판 등 카메라에서 보이는 부품을 단계별로 추가/애니메이트.
   - **도구:** Flow/Grok(콘셉트 — 약관 확인 후) → TRELLIS(필요 소품만, GPU 락) → Blender MCP(`look`) + `gltf-validator` + three.js 코드(`islandScene.ts`)
   - **예상 비용:** 드로우콜 +0~+8(추정) / 삼각형 +20k~+50k(건물당 ≤16k 유지, 추정) / 용량 건물당 ≤700KB / GPU 생성 시간 건당 ~2~4분(추정)
   - **측정 방법:** `npm run gate:assets`(건물 ≤16k/700KB), 주민(`actors`) 문 앞 보행 캡처 확인
   - **근거:** `MengTo/site-3d-game-structures.md:9, 14-19`, `MengTo/animate-3d-construction.md:9-15`, `islandScene.ts:625, 1364-1373`

7. **[섬] 해저 원시 폐허(`columns`·`arches`·`shards`) 석조 GLB 교체 및 바닥 코스틱 거리 감쇠** *(11-30 계획 예외 승인 필요)*
   - **무엇을:** `undersea.ts:152-204`의 단순 도형 기둥·아치·파편을 이끼·산호가 낀 풍화 석조 2~3종(각 ≤2k 삼각형)으로 교체해 기존 `InstancedMesh` 3개에 넣고, `seabedMat`([undersea.ts:94](file:///D:/chess/src/village/undersea.ts#L94))의 `uRipple`을 돔 외곽으로 갈수록 감쇠.
   - **도구:** Flow/Grok(약관 확인 후) → TRELLIS(GPU 락) → Blender 헤드리스/KTX2 + three.js 코드(`undersea.ts`)
   - **예상 비용:** 드로우콜 ±0 / 삼각형 +15k~+30k(1번 절감분 내 상쇄, 추정) / 용량 +300~500KB(추정) / GPU 생성 시간 ~5분(추정)
   - **측정 방법:** `npm run gate:assets`, `gate:drawcalls:village`, 해저 배경 자연스러움 캡처 비교
   - **근거:** `undersea.ts:94, 152-204`, `VIDEO_ANALYSIS.md:48-51`

8. **[섬] 폰 상단 HUD 점유율 축소(38% → 15~18%) 및 반투명 글라스 툴바화**
   - **무엇을:** `phone-island.jpg` 상단의 불투명 안내 카드·2줄 버튼·단계 바를 Bellwater처럼 상단 1줄 자원 칩 + 하단 1줄 반투명 글라스 툴바 + 접이식 1줄 알림으로 압축해 `topInset`을 줄임.
   - **도구:** React/CSS UI 코드 + `islandScene.ts:setTopInset`
   - **예상 비용:** 드로우콜 ±0 / 삼각형 ±0 / JS gzip -0.5~+0.3KB(추정) / GPU 시간 ±0
   - **측정 방법:** 390×844 캡처에서 섬 가시 면적 비율 및 밝은/어두운 배경 위 텍스트 가독성 검사
   - **근거:** `VIDEO_ANALYSIS.md:40, 55`, `islandScene.ts:419-421, 446`

9. **[판 배경] `horizonIsland.js` 계단식 원경 섬 스무싱·식생 실루엣·해안 거품 추가** *(11-30 계획 예외 승인 필요)*
   - **무엇을:** `horizonIsland.js:11`의 `flatShading: true`를 스무스 셰이딩 + 고도·경사 기반 모래/초원/바위 블렌딩 셰이더로 바꾸고, 원경 섬 위에 저폴리/빌보드 나무·바위 실루엣 인스턴스와 수면 거품 띠 추가.
   - **도구:** three.js 코드(`horizonIsland.js`) + Blender(저폴리/아틀라스 제작 시)
   - **예상 비용:** 드로우콜 +1~+2(판 67→69/100) / 삼각형 +1k~+4k(추정) / JS gzip +0.5KB(추정) / GPU 시간 +0.1~0.2ms(추정)
   - **측정 방법:** `npm run gate:drawcalls`(≤100), `desk-board.jpg` 전후 질감 일체감 비평가 판정
   - **근거:** `CHESS_SURVEY.md:56`, `horizonIsland.js:11-46`, `MengTo/texture-3d-game-landscapes.md:17`

10. **[판 배경] `seaBiome.js` 이소렛 인스턴싱화 및 `reefLife.js` 발광 억제로 배경 시선 분리**
    - **무엇을:** `makeIslet`([seaBiome.js:26-61, 98-107](file:///D:/chess/src/fx/seaBiome.js#L26-L61))의 섬별 개별 `Mesh`들을 모래·풀·나무 줄기·잎 `InstancedMesh` 4개로 통합하고, 공 모양 나무를 야자/관목 톤으로 통일. `reefLife.js:59-64`의 `emissiveIntensity`(0.42~0.72)를 0.15~0.25로 낮춰 판 위 말보다 튀지 않게 조정.
    - **도구:** three.js 코드(`seaBiome.js`, `reefLife.js`)
    - **예상 비용:** 드로우콜 **-20 ~ -40(추정)** / 삼각형 ±0 / JS gzip +0.3KB(추정) / GPU 시간 -0.3ms(추정)
    - **측정 방법:** `scorecard_capture.mjs` (판 드로우콜·배경 vs 판 휘도/채도 대비)
    - **근거:** `CHESS_SURVEY.md:15, 55`, `seaBiome.js:26-61, 98-107`, `reefLife.js:15-16, 59-64`

11. **[판 배경] `postFx.js` 깊이 기반 공기 원근(TS-7) + `daylightEnvironment` HDRI/스카이돔 교체**
    - **무엇을:** `postFx.js:82`의 `rawDepth`를 이용해 원거리일수록 채도·대비를 낮추고 하늘·바다 안개색을 섞음(11-30 계획 `TS-7`). `seaBiome.js:64-81`의 2패널 박스 환경맵을 Poly Haven CC0(또는 Blender로 구운 경량 256×128 환경맵)으로 교체.
    - **도구:** three.js 코드(`postFx.js`, `seaBiome.js`) + Poly Haven CC0 / Blender
    - **예상 비용:** 드로우콜 ±0 / 삼각형 ±0 / 용량 +30~80KB(환경맵, JS gzip +0.2KB 추정) / GPU 시간 +0.05ms(추정)
    - **측정 방법:** `scorecard_capture.mjs` 판/배경 가장자리 밀도 비율, `npm run gate:bundle`
    - **근거:** `2026-11-30-threejs-skills-upgrade-plan.md:69`, `postFx.js:82-150`, `seaBiome.js:64-81`

12. **[공통 검증] 저각 태양·줌아웃 타일 검사 및 `village` 동적 청크 분리**
    - **무엇을:** `texture-3d-game-landscapes.md:25`의 저각 태양 궤도·줌아웃 검사와 `animate-3d-construction.md:23` 체크를 QA 캡처에 추가. 현재 첫 화면 JS gzip이 398/400KB([CHESS_SURVEY.md:40](file:///D:/chess/CHESS_SURVEY.md#L40))이므로 코드 추가 전후 게이트 초과 시 `village`·후처리 확장을 동적 `import()`로 분리.
    - **도구:** Vite + `npm run floor`(`bundle_gate`, `drawcall_gate`, `asset_gate`)
    - **예상 비용:** 드로우콜 ±0 / 삼각형 ±0 / 초기 JS gzip 0 또는 청크 분리 시 대폭 감소(추정) / GPU 시간 0
    - **측정 방법:** `npm run floor` 전 항목 통과
    - **근거:** `CONSTRAINTS.md:11, 19-36`, `MengTo/texture-3d-game-landscapes.md:25`

---

## 3. 하지 말 것 (최대 5개)

1. **Bellwater의 일본풍 건축·식생(기와·나마코벽·벚꽃 등)을 그대로 베끼지 말 것** — 와일드 크라운은 동물 왕국+수중 아틀란티스 돔 정체성이며, 구도·밀도·전이·빛의 문법만 가져와야 합니다(`BRIEF.md:44`, `VIDEO_ANALYSIS.md:62`).
2. **데스크톱 고사양 밀도(풀 카드 수천 장·실시간 굴절 패스·고해상 다중 블러)를 그대로 넣지 말 것** — 이미 산호 때문에 137만~154만 삼각형 상태이며 섬 드로우콜 상한 150, 폰 목표 30만 삼각형입니다(`CHESS_SURVEY.md:50-51`, `CONSTRAINTS.md:24`).
3. **TRELLIS 무가공 출력이나 유료 SaaS(Tripo·Meshy·ElevenLabs)를 쓰지 말 것** — 유료 SaaS는 규칙 위반(`BRIEF.md:18, 22`)이며, TRELLIS 원본은 삼각형 폭증(산호 43%)과 바닥 피벗·건축 엣지 뭉개짐의 주범이므로 반드시 Blender 데시메이트와 `gltf-validator`·`asset_gate`를 거쳐야 합니다.
4. **Google Flow / Grok Imagine 생성물의 상업 라이선스 확인 전에 최종 텍스처·아트로 직접 탑재하지 말 것** — 수익화 프로젝트(`BRIEF.md:20`)이며 `CONSTRAINTS.md:58`상 비영리·카피레프트 제한 에셋 탑재가 금지되어 있습니다.
5. **대표 승인 없이 `CONSTRAINTS.md` 게이트(JS 400KB, 드로우콜 100/150, 에셋 상한) 숫자를 올리거나 우회하지 말 것** — `bin/quality_gate.py`가 차단하며, 현재 JS gzip 여유가 2KB(`398/400KB`)뿐이므로 청크 설계 없이 코드를 덧대면 게이트가 실패합니다.

---

## 4. 틀릴 수 있는 곳 3개

1. **섬 장면에서 `OutlineEffect` 제거와 `shadowMap` 복원의 GPU 비용 상쇄 추정:**
   - 코드상(`islandScene.ts:396-401`) `OutlineEffect` 2패스를 끄면 드로우콜은 확실히 크게 줄지만, 모바일 WebGL2에서 `PCFSoftShadowMap` 1패스+PCF 필터링 비용이 2패스 버텍스 윤곽선 비용보다 실제로 더 쌀지는 `SCORE_GPU=1` 및 실기기 측정 없이는 확언할 수 없습니다.
2. **건물 업그레이드·폐허 리모델링에 TRELLIS를 쓰는 것의 실효성:**
   - 기존 건물 10종도 이미 `Flow → TRELLIS → make_building.py`(`CHESS_SURVEY.md:30-31`)를 거쳤으나 질감이 시끄럽고 형태가 뭉개졌습니다(`CHESS_SURVEY.md:65`). 소형 부품·돌 받침·성문 다리까지 TRELLIS로 뽑으면 뭉개짐이 반복될 수 있어, 실제로는 **Blender MCP로 직접 저폴리 모듈 조립+절차 텍스처 굽기**가 더 깔끔할 가능성이 큽니다.
3. **Google Flow / Grok Imagine의 상업적 사용 가능 여부:**
   - 본 세션에서는 두 서비스의 이용약관 원문을 열람하지 못해 상업 사용 가능 여부를 **확인 못함** 상태입니다. 약관이 상업 이용을 막는다면 콘셉트 입력용이나 Poly Haven CC0/자체 Blender 제작으로 대체해야 합니다.

---

## 5. 대표에게 물어야 할 것

1. **`2026-11-30` 계획의 「새 모델 없음」 원칙을 섬 장면에 한해 해제할지:** 나무 3~4종, 건물 받침·업그레이드 부품, 해저 폐허·원경 섬 식생을 새로/다시 만들려면 기존 계획(`2026-11-30-threejs-skills-upgrade-plan.md:9, 39`)의 예외 승인이 필요합니다.
2. **Google Flow / Grok Imagine 계정의 상업 약관 및 활용 범위:** 광고·스토어 수익화 빌드에 생성 이미지를 텍스처로 직접 쓸지, 아니면 TRELLIS 입력용 내부 시안 참고까지만 허용할지 결정이 필요합니다.
3. **섬 장면의 만화 잉크 외곽선(`OutlineEffect`) 유지 여부:** 카드 UI와 통일하려 넣은 외곽선(`islandScene.ts:20, 401`)을 유지할지, 캐릭터만 남길지, 아니면 완전히 끄고 그림자+깊이 AO 기반의 Bellwater식 입체감으로 갈지 아트 방향 결정이 필요합니다.
4. **작업 우선순위 및 총 삼각형 게이트 신설 여부:** 기존 `TS-5~TS-8`(판 HUD·흑 말 명도·품질 단계)을 먼저 끝낼지, 산호 데시메이트+섬 꾸미기 리모델링을 먼저 착수할지, 그리고 보고용 폰 30만/데스크 75만 삼각형 기준을 게이트로 승격할지(`2026-11-30-threejs-skills-upgrade-plan.md:97`) 결정이 필요합니다.
