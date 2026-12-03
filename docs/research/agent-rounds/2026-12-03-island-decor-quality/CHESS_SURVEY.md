# 와일드 크라운(D:/chess) 꾸미기 현황 — 통합자 조사 (2026-12-03, 읽기만)

브랜치 `feat/phase-0a-pack-manifest`, HEAD 68a4bf9. 표시 ✔ = 통합자가 파일을 다시 열어 확인한 줄.

## 장면 둘
1. **판 장면(체스)** — 기본 팩 `legend` 의 `environment.type:"procedural"` + `environment.sea` → 「바다 위 섬 디오라마」. 대성당 GLB 는 `?pack=cathedral` 에서만.
2. **섬(마을) 장면** — 별도 렌더러 `src/village/islandScene.ts` + `src/village/undersea.ts`. 8×8 칸 섬이 **수중 유리 돔(아틀란티스)** 안에 있다. 건물 · 밭 · 나무를 칸에 놓는 「꾸밈 점수」 경제(대표가 말한 「섬 꾸미기」가 이것).

## 판 장면 렌더 (src/wizardChessEngine.js)
- ✔ 80–93: antialias, `setPixelRatio(min(dpr,2))`, PCFSoftShadowMap, `autoUpdate=false`, ACESFilmic exposure 1.24.
- ✔ 274–283: key 그림자 2048×2048.
- 빛: Hemisphere 0.62 · key Directional 2.55 · rim 0.72 · southFill 0.52. legend 는 `buildProceduralEnvironment`(1931–1966)에서 팩 값으로 덮어씀 → sea 가 있으면 `daylightEnvironment()`(박스 2개 PMREM), NeutralToneMapping exposure 1.02.
- 환경맵은 박스 패널로 만든 가짜 방 PMREM. **HDRI 파일 없음**.
- 판: 칸 RoundedBox InstancedMesh 2개, 128px 캔버스 결, 테두리 `board-walnut.png`(Blender 절차 노이즈 굽기).
- 판 둘레: `src/fx/seaBiome.js`(흙 받침 + 돌 96 인스턴스, 작은 섬 6개 — 섬마다 Mesh 여러 개, **인스턴싱 안 됨**, 나무 1~3그루 개별 Mesh), `src/fx/openSea.js`(바닥 · 물 · 하늘 ShaderMaterial 3장, 물은 160×160 평면 1장 · 정점 변위 없음, 구름 Icosahedron 96 인스턴스), `src/fx/reefLife.js`(산호 4 · 물고기 4 · 거북 · 만타 · 야자 GLB 종류별 InstancedMesh, onBeforeCompile 헤엄), `src/fx/horizonIsland.js`(먼 섬 — Lambert flatShading 정점색 메시 1개).
- ✔ openSea.js:93 코스틱 주석 「after Dave Hoskins' water turbulence」 — undersea.ts:6 은 「출처 라이선스 확인 전이라 쓰지 않는다」.
- 후처리 ✔ `src/fx/postFx.js` 자체 1패스(FXAA → 깊이 AO 8표본 → bloom 12표본 → 판의 시간 색 → 톤매핑 → 채도/대비/따뜻함/비네트/디더). POST_DEFAULTS ✔ 12–23: ao 0.8 · bloom 0.4 · threshold 1.5 · saturation 1.14 · contrast 0.2 · vignette 0.3. EffectComposer · SSAO · HDRI 미사용.
- `src/fx/layeredRender.js` 정적 층 RT 실험(기본 끔, `?layers=1&hz=12`) — 정지 시 20.6 → 11.8ms(STATUS 304).

## 섬(마을) 장면 렌더
- ✔ islandScene.ts 393–401: `setPixelRatio(min(dpr,1.5))`, **shadowMap 끔**(「돔 아래 빛은 부드럽다 · 그림자 패스가 캐스터마다 콜」→ 접촉 점 그림자로 대신), NeutralToneMapping, **OutlineEffect**(두께 0.0024 — 모든 메시를 두 번 그린다).
- 카메라 FOV 24, pitch 0.74. Hemisphere + Directional, 낮 hemi 1.5/sun 2.4, 밤 1.25/0.7.
- onBeforeCompile: 땅 · 풀 · 꽃 · 잎 흔들림 · 건물. Points: 반딧불 · 이슬 · 색종이.
- undersea.ts: Fog(30,70), 물 · 빛줄기 · 해파리 셰이더, 기둥 · 아치 · 파편 InstancedMesh, DOME_R 6.4.

## 에셋 (public/, GLB 125개)
| 위치 | 수 | 크기 | 출처 |
|---|---|---|---|
| packs/legend/*.glb 기물 | 85 | ~80.5MB | 원화 → 로컬 TRELLIS → Blender |
| packs/legend/sea/ | 11 | 2.57MB | Google Flow 콘셉트 → TRELLIS → make_building.py |
| packs/legend/town/ 건물 | 10 | 5.4MB (458~660KB) | 같음 |
| packs/legend/items/ 소품 | 7 | 1.2MB | make_prop.py |
| packs/savanna/ | 12 | 11.9MB | Quaternius CC0 |
| assets/glb 대성당 | 7 | 13MB | 출처 미확인 |
- **환경 전용 텍스처는 나뭇결 PNG 하나뿐.** 하늘 · 물 · 바닥 · 섬 · 땅은 전부 절차.

## 예산 · 게이트
- 드로우콜: 체스 ≤100, 섬 ≤150 (`tools/drawcall_gate.mjs:13`).
- asset_gate.mjs 15–22: 기물 20k 삼각형/1400KB, 소품 3k/300KB, 건물 16k/700KB, 바다 14k/800KB, GLB 전체 120MB.
- 첫 화면 JS gzip ≤400KB — 11-30 기준 398/400.
- 품질 단계 · 모바일 전환 **없음**(PF-8 · WG-0a · TS-8 계획만).
- 게이트 숫자 변경은 `npm run floor` 가 잡고 대표 승인 필요.

## 통합자 실측 (2026-12-03, `SCORE_GPU=1 node tools/scorecard_capture.mjs`, RTX 4060 Laptop)
| 장면 | 드로우콜 | 삼각형 | 텍스처 |
|---|---|---|---|
| 판 첫 국면 데스크 1440×900 | 67 | **1,543,393** | 64 |
| 판 첫 국면 폰 390×844 DPR2 | 66 | 1,542,916 | 64 |
| 잡기 순간 데스크 | 74 | 1,411,591 | 63 |
| 섬 데스크 / 폰 | 119 / 119 | **1,370,998** | — |
그림: `shots/chess/desk-board.jpg` · `desk-island.jpg` · `phone-board.jpg` · `phone-island.jpg` 외 14장. 11-30 점수표 문서는 판 154만 · 섬 138만으로 같은 값(원문 예산은 데스크 75만 · 폰 30만 삼각형).
→ **삼각형의 대부분이 어디서 오는지는 아직 재지 않았다**(기물 GLB 32개 × 최대 20k = 64만이 상한 추정 — 나머지 90만이 환경인지 확인 필요).

## 문서가 이미 적은 불만 · 계획
- 최신 계획 `docs/plans/2026-11-30-threejs-skills-upgrade-plan.md`: 진단 「효과가 평면이고, 왼쪽 HUD 가 카드이고, 배경이 판만큼 바빠서」 프리미엄 문턱 아래. 블라인드 점수 기준선 1.95(세계 2.5 · 빛/렌더 2), 문턱 모든 칸 ≥2 · 평균 ≥2.3. 남은 것: TS-6 먼 흑 말 명도, TS-7 배경 차분히(먼 깊이 채도 · 대비 낮춤, 0콜), TS-8 품질 단계. **하지 않을 것: 픽셀 통계 올리려 소품 · 입자 더하기, WebGPU · R3F, 새 모델.**
- scorecard README: 「폰 판이 화면의 약 35%, 아래 40% 가 모래 · 산호」, 「먼 섬의 계단식 복셀이 매끈한 말과 따로 논다」.
- wow 계획(11-18) 미착수: WG-0a 품질 단계 · WG-1 물속 빛 · WG-2 물결 · WG-3 젖은 모래 · WG-6 고비의 하늘 · WG-7 물고기 대량.
- STATUS 254: 「섬을 꾸미기가 아니라 전리품 진열장으로」.
- 규칙(CLAUDE.md): 한국어, 커밋은 대표가 말할 때만, 화면 바뀌면 docs/qa 캡처, 기능 하나에 측정 하나, PR 하나 스토리 ≤3, 끝 전에 `npm run floor`, GPL · AGPL · CC-BY-NC 복사 금지, GPU 동시 사용 금지(tools/gpu_lock.mjs).

## 통합자가 스크린샷에서 본 것 (판정 전 메모)
섬(desk-island · phone-island):
- 8×8 칸이 **똑같은 높이의 정육면체 블록**이고 칸 경계(격자)가 그대로 보인다 — 땅이 「판」으로 읽힌다. 칸 사이 전이(길 · 둑 · 돌 테두리) 없음.
- 나무가 **같은 롤리팝 공 모양** 복제, 크기만 다르다. 풀은 짧은 털 몇 가닥.
- 건물(TRELLIS)은 형태가 뭉개지고 질감이 시끄럽다 — 처마 · 지붕 두께 · 받침 · 계단 같은 「건축」 신호가 약하다. 크기도 칸에 비해 제각각.
- 그림자 맵이 꺼져 있어 건물 · 나무가 땅에 붙어 보이지 않는다(접촉 점만).
- 빛줄기(god ray) 3개 + 거품 기둥 + 떠 있는 아이콘 8개 + 깃발 다수가 섬 위를 가로질러 **초점이 없다**. 빛줄기가 섬 왼쪽을 하얗게 날린다.
- 섬 둘레의 큰 베이지색 고리(돔 기초 링)가 화면을 가로지르고, 바깥 바다는 비어 있다(산호 · 물고기가 흩어져 떠 있음).
- 폰: 상단 HUD 두 줄 + 단계 바 + 안내 문단이 화면 위 1/3, 섬은 가운데 1/3 크기.
판(desk-board):
- 판 자체는 깔끔하나 뒤 섬이 **계단식 저폴리 언덕**(먼 섬)으로 말과 질감이 다르다. 산호 · 물고기가 판 높이에 떠 있다.

## 통합자 실측 2 — 삼각형은 어디서 오나 (앱 브라우저, `?lab=classic&seed=7`, scene.traverse 로 보이는 메시만 합산)
판 장면 합계 1,557,953:
| 대상 | 한 개 삼각형 | 인스턴스 | 합 |
|---|---|---|---|
| 기물 `low` 메시 32개 | 최대 18,000 | — | 502,000 |
| coral-brain | 13,998 | 20 | **279,960** |
| coral-staghorn | 9,997 | 24 | **239,928** |
| coral-fan | 4,000 | 20 | 80,000 |
| coral-tube | 4,000 | 18 | 72,000 |
| 그 밖 산호/물고기 인스턴스(이름 없음) | 3,000~5,000 | 6~14 | ~180,000 |
| 바다 바닥 ShaderMaterial 메시 | 42,560 | 1 | 42,560 |
| 받침대 | 1,648 | 32 | 52,736 |
→ **산호 4종만 671,888 = 전체의 43%.** 판 위 기물보다 많다. 산호는 판 가장자리 장식인데 원본 TRELLIS 밀도(brain 14k)를 그대로 쓴다.

섬 장면(새 저장 — 건물이 적은 상태) renderCalls 41 · triangles 1,040,716 중 같은 산호 4종 671,888(65%). 풀 잎 인스턴스 3,780 × 8 = 30,240.
