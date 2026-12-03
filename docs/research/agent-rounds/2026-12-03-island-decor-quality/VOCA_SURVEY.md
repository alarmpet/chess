# 보카라이더(D:/study-game) 꾸미기 현황 — 통합자 조사 (2026-12-03, 읽기만)

main, HEAD c58fcc2d. 표시 ✔ = 통합자가 파일을 다시 열어 확인한 줄.

## 「섬 꾸미기」가 가리키는 것
- **농장 월드 군도 `?world=1` 「🌾 내 농장」** — 레이스에서 맞힌 단어로 3D 섬 위 물체(사과나무 · 우물 · 일꾼 · 밭 · 온실 …)를 짓는 메타 화면. 시제품(FARM-001 review_ready, 저장 0 · 코인 0, `deployAuthorized:false`). ✔ `src/farm/farm-panel.js:7-8` 은 `?world=1` 에서만 켬.
- 자유 배치는 없다 — 자리는 코드에 고정, 단어 상태(none/faded/recent)에 따라 청사진 · 흐림 · 선명. 계획서도 「섬 안은 정해진 자리 격자 탭」(`tools/research/2026-12-02-word-rpg/plan.md` §13-1).
- 혼동 주의: 2D 차고 꾸미기(`src/collection/garage-room.js`, GLB 가구 31종은 `FURNITURE_ENABLED=false`), 레이스 테마 프로토 `world-proto.js`.
- 다음 계획(`plan.md` §13 v4): 테마 군도 6섬(거점 · 들판 · 온실 · 목장 · 마을·장터 · 놀이), 하단 섬 띠 + 다리 비행, 섬마다 세 박자(연다 / 도착 / 다시 옴). 성능 규칙: 지금 보는 섬만 GLB, 이웃은 병합 저폴리, 잠긴 섬은 구름. 실패 판정: 폰에서 2섬+실루엣 > 60 콜.
- 대표 원문(2026-12-02, `tools/assets/workorders/2026-12-02-AGY-FARM-UI.md`): 「그래픽이 이게 최선이야? 너무 허접한거 같은데」. 지시서 결함 9개: 도형 그대로인 섬, 평면 하늘, 원경 0, 회색 청사진, 장난감 같지 않은 소품, 패널 위계, 3D↔패널 단절, 조작 버튼, 연출 0, 단서 창. 우선순위 폰 프레임 > 가독성 > 화질 > 용량. `farm-rules.js` 와 id 계약 고정. agy 브랜치(`D:/study-game-agy`)는 PL5 작업 중이라 FARM-G1 미착수.

## 농장 섬 렌더 — ✔ `src/farm/farm-scene.js` (356줄, 별도 WebGLRenderer)
- ✔ 262–266: antialias, `powerPreference:'low-power'`, `setPixelRatio(min(2,dpr))`, ACESFilmic exposure 1.25, 그림자 PCFSoft(FX 일 때만).
- 하늘: 4×256 캔버스 그라데이션(`#9fd3ff → #d7ecff → #fde3c4`)을 background 로.
- ✔ 269: `Fog(0xe6f0ff, 30, 80)` FX 때만. 카메라 FOV 40.
- ✔ 271–275: Hemisphere(0xfff4e0, 0x9db58a, **2.2**) + Directional(0xffe2b8, 2.4), 그림자 1024² 범위 ±9, radius 4. 해가 보는 섬을 따라감. **환경맵 없음**.
- ✔ 276: 바다 = `CircleGeometry(90,48)` + MeshStandardMaterial 평면 하나, y −9. 물 셰이더 없음.
- 모델 `FARM_MODELS` 12종, TRELLIS 재질은 metalness 0 · roughness ≥0.75 강제(「검게 보임」). GLB 실패 시 코드 도형.
- 섬별 배치: 거점(나무 3 · 우물 · 일꾼), 들판(채소밭 · 곡물밭 · 허수아비 · 할머니 · 수레 · 온실 청사진).
- 다리 판자 InstancedMesh, 잠긴 섬 = 구 6개 병합 구름, 빈 자리 점선 원 병합 1콜(「따로 그리면 빈 섬 105회 실측」), 청사진 MeshBasic 0x9fd8ff opacity 0.38.
- **후처리 · 커스텀 셰이더 · 파티클 없음.** OrbitControls 거리 7~30. `?fwfx=0` 로 그림자 · 안개 · 바다 끔.
- 패널 `farm-panel.js` — 화면 위 62% 가 3D, 아래가 카드 UI.

## 농장 에셋 `assets/farm/` — GLB 12개 ~3.3MB
cart 284K · farmer 186K · grain 410K · grandma 162K · greenhouse 384K · island 306K · scarecrow 256K · tree1 112K · tree2 212K · tree3 293K · veg 351K · well 384K.
출처: Google Flow(Nano Banana 2.1) 콘셉트 → 로컬 TRELLIS → pack-statue(meshoptimizer). 섬 받침 8.7만 → 1.2만 tri. **`src/credits.js` 에 항목 없음.** 콘셉트 그림 `tools/assets/workorders/refs/2026-12-03-farm/`(1-island · 2-empty-slots · 3-ui-mood · 4-farmer · 5-tree-stages).

## 레이스 트랙 환경 (참고 — 「섬」은 아니지만 같은 앱)
- main.js:680–721: antialias false(직접 만든 컨텍스트), DPR ≤2, PCFShadowMap 1024² ±35, ACESFilmic + 테마별 노출. `src/render/lighting.js` PMREM 경량 씬 환경맵(HDRI 없음).
- 후처리(main.js:830–878): RenderPass → ToneMap → UnrealBloom 0.26 → Afterimage(끔) → Vignette → SpeedBlur → Output → FXAA. 후처리 픽셀 비 상한 1.25, 프레임 EMA 20ms 3초 초과 시 0.25씩 낮춤.
- 하늘 THREE.Sky + 그라데이션 돔, 지형 캔버스 체크무늬 잔디 + 정점색, PL1 농장 맵(onBeforeCompile 초원 색조 · 원경 채도 빼기), 식생 `src/scatter*.js`(InstancedMesh), `setpieces/*`.
- 에셋: `assets/generated/props` GLB 84개 5.4MB — props-manifest 83개 중 79개 license/source 없음(4개만 Quaternius CC0). 루트 `grasslight-big.jpg` 2.5MB 등.
- **드로우콜 예산 150은 문서에만**(`docs/research/2026-11-30-threejs-skills-plan.md:10` 모바일 출발 예산 150 · 지오메트리 200 · 삼각형 30만 · 텍스처 40). S2a 뒤 10맵 165~266콜(농장 247) — 아직 초과. Flip5 폰 p50 16.6ms / p95 21~22ms, 「그리기 호출이 프레임 시간을 정하지 않았다」(같은 문서 :243–248). research.md:289 P6 「병목은 픽셀이 아니라 그리기 호출」 — 두 문서가 서로 다른 결론(재 보지 않음).
- 품질 단계(티어) 없음.

## 섬 예산 (문서)
- `plan.md` §13-4: 지금 보는 섬 ≤45콜, 평소 ≤65. FARM-G1 지시서 §5: 채운 섬 ≤120콜, **삼각형 ≤60,000**.

## 통합자 실측 (2026-12-03, `node tools/qa/farm-shots.mjs`, Playwright iPhone 13 390×844, 헤드리스)
| 화면 | 콜 | 삼각형 | 텍스처 |
|---|---|---|---|
| 빈 거점섬 | 14 | 64,663 | 5 |
| 채운 거점섬 | 19 | **144,194** | 13 |
| 들판섬 | 19 | **130,694** | 12 |
→ 콜은 예산 안, **삼각형은 지시서 상한 60k 의 2.2~2.4배**. 그림: `shots/voca/farm/1-empty.png` · `2-toast.png` · `3-filled.png` · `4-clue-harvested.png` · `5-field.png`. 폰 fps 는 재지 않았다.

## 규칙
- AGENTS.md/CLAUDE.md: `git add -A` 금지(훅 exit 2), 삭제 대신 `_quarantine/`, 산출물(`assets/generated/` · `dist/` · `shots/`) 커밋 금지, 완료 · 커밋 · 푸시 · 배포는 서로 다른 사건. Serena 우선, main.js 통읽기 금지, 육안 검토는 컨택트 시트 1장. 마치기 전 `python bin/quality_gate.py`. `.claude/skills` 는 `.agents/skills` 복사본.
- 스킬: `.claude/skills/threejs-quality-pass`(점수표 10항목, 형태 → 재질 → 조명 → 효과 순, 새 재질은 shader-warm 예열 목록), `trellis-local-ops` · `ai-3d-asset-remaster` · `flow-concept-batch`.

## 통합자가 스크린샷에서 본 것 (판정 전 메모)
- 섬이 **돌 테두리를 두른 둥근 화분/욕조** 모양 — 평평한 원판 + 돌 블록 링. 섬의 「땅」이 아니라 「받침대」로 읽힌다. 테두리 바깥으로 흘러내리는 흙 · 풀 · 절벽 · 해안이 없다.
- 땅이 **무늬 없는 단색 연두**(정점색) — 풀 결 · 흙 길 · 그늘 얼룩 없음. 물체 사이 빈 땅이 화면 섬 면적의 절반 이상.
- 물체(TRELLIS)는 서로 잘 붙어 있지 않다 — 밭 · 수레 · 허수아비가 바닥에 「놓인」 느낌. 접촉부(풀 무더기 · 흙 자국) 없음.
- 배경은 **연한 하늘 그라데이션뿐** — 수평선 · 바다 · 이웃 섬 · 구름 원경이 화면에 안 보인다(바다 평면은 y −9 라 카메라 각도상 안 잡힘). 섬이 허공에 떠 있다.
- 카메라가 가까워 섬 오른쪽 · 아래가 잘리고, 오른쪽 세로 조작 막대가 섬을 가린다.
- 청사진(온실)은 반투명 하늘색 덩어리 — 지시서 결함 「회색 청사진」 그대로.
- 빛은 고르게 밝고 그림자가 약해 입체감이 적다(hemi 2.2 가 sun 2.4 와 거의 같음).
