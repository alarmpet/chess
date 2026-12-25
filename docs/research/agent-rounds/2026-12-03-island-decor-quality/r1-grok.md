BRIEF.md부터 읽고, 그 지시대로 영상·외부 사실만 확인한 뒤 한국어로 답하겠습니다. 파일은 수정하지 않습니다.

배정 자료를 먼저 읽고, 그다음 웹에서 약관·기법·라이선스를 확인하겠습니다.

화면과 스킬 원문은 봤습니다. 이제 스크린샷과 웹 근거(MengTo 자료, 상업 약관, 모바일 기법, Poly Haven)를 대조합니다.

## 진단

1. **땅이 한 장의 단색이다.** `shots/voca-farm-sheet.jpg`의 거점·들판은 결 없는 연두 원판이고, `shots/chess-desk-sheet.jpg` 왼쪽 섬은 높이가 같은 칸이 격자 그대로다. Bellwater(`shots/bellwater-river.jpg`, `shots/bellwater-storehouse.jpg`)는 풀 다발·밟힌 자리·색 얼룩이 깔려 평평한 초록 면이 없다. 보카 땅은 정점색 단색으로 기록돼 있다(`VOCA_SURVEY.md:53`).

2. **재질이 만나는 곳에 전이 띠가 없다.** 보카는 돌 링이 연두와 한 줄로 만나 화분으로 읽힌다(`shots/voca-farm-sheet.jpg`). 체스 섬은 칸 경계가 판처럼 남는다(`shots/chess-desk-sheet.jpg`). Bellwater 개울은 젖은 가장자리, 자갈, 키 큰 풀 띠, 돌 줄이 겹친다(`shots/bellwater-river.jpg`). 스킬 문장은 “Blend from wet silt through exposed gravel to drier grass across overlapping bands.” (`mengto/texture-3d-game-landscapes.md:17`).

3. **물체가 땅에 꽂히지 않고 얹혀 있다.** 보카 들판의 밭·수레·허수아비 발밑에 풀 무더기·흙 자국이 없다(`shots/voca-farm-sheet.jpg` 오른쪽). 체스 건물·롤리팝 나무도 칸 위에 놓인 실루엣이다(`shots/chess-desk-sheet.jpg`). Bellwater 창고는 돌 받침·계단·처마 아래 풀이 기초를 덮는다(`shots/bellwater-storehouse.jpg`). 스킬은 게임 줌에서 “Block out the plinth, occupied volume and roof”를 먼저 하라고 한다(`mengto/site-3d-game-structures.md:19`). 체스 섬은 그림자 맵 대신 접촉 점을 쓰라고 적어 두었으나(`islandScene.ts:396-398`) 시트에서는 그 접촉이 받침·풀 띠로 읽히지 않는다.

4. **빛이 한 방향의 낮은 해가 아니다.** 보카는 반구광 2.2와 태양 2.4가 거의 같다(`farm-scene.js:271`, `farm-scene.js:273`). 시트는 고르게 밝고 접촉 그늘이 약하다. Bellwater는 나무 그림자가 풀밭에 길게 얼룩진다(`shots/bellwater-storehouse.jpg`). 체스 섬은 빛줄기 세 줄기가 왼쪽을 하얗게 밀어 건물 명암이 죽는다(`shots/chess-desk-sheet.jpg` 왼쪽).

5. **물이 바닥과 가장자리가 없는 면이다.** 보카 바다는 `CircleGeometry(90, 48)` + `MeshStandardMaterial` 한 장이고 위치가 `y = -9`라 폰 시트에 수면이 없다(`farm-scene.js:276`, `shots/voca-farm-sheet.jpg`). 체스 판의 물은 셰이더 평면이나 정점 변위가 없다(`CHESS_SURVEY.md:15`). Bellwater 개울은 바닥 돌, 파문 링, 하이라이트 점이 보인다(`shots/bellwater-river.jpg`).

6. **나무가 한 실루엣이다.** 체스 섬 나무는 같은 롤리팝이고 크기만 다르다(`CHESS_SURVEY.md:64`, `shots/chess-desk-sheet.jpg`). 보카 사과나무는 둥근 캐노피 한 덩이다(`shots/voca-farm-sheet.jpg` 가운데). Bellwater는 삼나무·수양버들·벚꽃이 줄기와 잎 층으로 갈라진다(`shots/bellwater-river.jpg`, `shots/bellwater-storehouse.jpg`).

7. **건물에 지붕 두께·처마·받침이 약하다.** 체스 섬 건물은 칸 위에서 형태가 뭉개진다(`CHESS_SURVEY.md:65`). Bellwater 창고는 기와 두께, 처마, 돌 기초, 계단이 카메라에서 구분된다(`shots/bellwater-storehouse.jpg`). 가져올 것은 그 실루엣 순서이고, 일본 양식은 아니다(`mengto/build-hybrid-game-assets.md:33` “use references for visual grammar, then create new identity”).

8. **보카 카메라는 화분을 클로즈업한다.** 시야각 40°, 거리 7~30(`farm-scene.js:270`, `farm-scene.js:278`). 섬 오른쪽·아래가 잘리고 세로 조작 막대가 섬을 가린다(`shots/voca-farm-sheet.jpg`). Bellwater는 낮은 3/4 뷰에 세계가 화면의 대부분이고 UI는 가는 유리 막대다(`shots/bellwater-river.jpg`). 체스 섬 시야각은 이미 24°다(`islandScene.ts:404`).

## 할 일

공통 레시피다. 순서는 화면에서 먼저 드러나는 값싼 것부터. 게이트 숫자와 저장 스키마는 그대로 둔다.

1. **빛 비율만 낮춘다.** 도구: three.js 코드. **먼저: 보카.** 반구광을 태양보다 분명히 낮추고, 색은 지금의 따뜻한 키(`0xffe2b8`)를 유지한다. 체스 섬은 빛줄기 강도를 낮춘다. 후처리 패스는 더하지 않는다. 보카는 후처리가 없고(`VOCA_SURVEY.md:21`), 체스 섬은 `OutlineEffect`가 이미 `renderer.render`를 두 번 부른다(`islandScene.ts:401`, `islandScene.ts:1768`). 비용: 콜 ±0, 삼각형 ±0, 용량 ±0, GPU 0. 측정: 같은 샷에서 그늘 픽셀과 양지 픽셀의 명도 비. 전후는 보카 `farm-shots`, 체스 `scorecard_capture`. 근거: `author-game-levels`는 로컬 광원에 발광체를 붙이라고 하고(`mengto/author-game-levels.md:41`), 장식 효과는 기기별로 줄인다(`mengto/build-mobile-threejs-games.md:20`).

2. **접촉 그늘을 정점색으로 굽는다.** 도구: Blender 헤드리스 1회, three.js `vertexColors`. **먼저: 체스 섬** (`renderer.shadowMap.enabled = false`, `islandScene.ts:398`). 그다음 보카(FX일 때만 1024² PCFSoft, `farm-scene.js:266`, `farm-scene.js:274`). 런타임 그림자 패스는 켜지 않는다. 공식 예제는 정점색을 메시 속성으로 그린다. MIT. https://github.com/mrdoob/three.js/blob/dev/examples/webgl_geometry_colors.html https://github.com/mrdoob/three.js/blob/master/LICENSE 비용: 콜 ±0, 삼각형 ±0, 텍스처 ±0. 굽기 GPU는 분 단위 **추정**. 측정: 건물·나무 발밑 명도가 시트에서 구분되는지, 콜·삼각형은 같은 장면으로 재측정. 근거: “the pass cost a draw per caster” (`islandScene.ts:396-397`).

3. **땅 색을 세 축척으로 나눈다.** 도구: three.js 정점색 또는 저해상도 마스크 + Poly Haven CC0 1k + KTX2. **먼저: 보카** 원판. 체스 섬은 같은 마스크로 칸 경계를 흐린다. 물가·길·경사 이유는 스킬 문장 그대로 둔다(`mengto/texture-3d-game-landscapes.md:9`, `:17`). three.js 공식 스플랫맵 예제는 **확인 못함**. 포럼·개인 풀 저장소 코드는 라이선스 원문을 못 열어 복사하지 않는다. 비용 **추정**: 콜 ±0(땅 재질 교체), 삼각형 ±0, 1k 디퓨즈 jpg 한 장이 약 0.65MB(`aerial_grass_rock` API, 아래). KTX2 뒤 용량은 다시 잰다. GPU 0. 측정: 스킬의 검사 그대로, 낮은 해에서 한 바퀴 돌고 줌아웃해 타일 반복·가장자리 풀이 바위에 붙는지(`mengto/texture-3d-game-landscapes.md:23-25`). 콜·텍스처 수 전후.

4. **전이 띠만 인스턴스 카드로 깐다.** 도구: three.js `InstancedMesh` + 정점 바람. **먼저: 보카** 돌 링. 다음: 체스 섬 칸 가장자리. 화면 전체에 수천 장을 깔지 않고, 물가·링·칸 경계에만 교차 카드 수백 장. 공식 예제는 인스턴스 경로의 GPU 드로우콜을 1로 표시한다. MIT. https://github.com/mrdoob/three.js/blob/dev/examples/webgl_instancing_performance.html https://threejs.org/examples/webgl_instancing_performance.html 체스 섬은 이미 풀 잎 3,780개 × 8삼각형 = 30,240이다(`CHESS_SURVEY.md:87`). 비용 **추정**: 콜 +1, 카드 400 × 4삼각형 = 1,600, 용량은 카드 텍스처 1장. 진짜 비용은 알파 오버드로. 측정: 폰 프레임 시간과 콜. 장식이 예산을 넘으면 카드 수부터 줄인다(`mengto/build-mobile-threejs-games.md:20`).

5. **수면은 있는 평면의 프래그먼트만 살린다.** 도구: three.js 셰이더. **먼저: 보카**, 바다를 카메라 안으로 올려 섬 가장자리가 물에 닿게 한 뒤, 가장자리는 땅 정점색을 젖은 색으로 어둡게 한다(항목 3과 같은 마스크). 체스 판은 이미 있는 물 셰이더에 노멀 스크롤만 넣는다. 세그먼트는 늘리지 않는다(`CHESS_SURVEY.md:15` 정점 변위 없음). 공식 바다 예제 `webgl_shaders_ocean`은 `Water`가 512 반사 타깃을 쓴다. https://github.com/mrdoob/three.js/blob/master/examples/webgl_shaders_ocean.html 그 반사 패스는 이 레시피에 넣지 않는다. 깊이 텍스처로 물가를 지우는 패턴은 공식 예제가 있다. MIT. https://github.com/mrdoob/three.js/blob/dev/examples/webgl_depth_texture.html 화면 크기 타깃이 한 장 더 생기므로 보카에서는 프레임 시간을 본 뒤에만 켠다. 비용 **추정**: 정점색 물가는 콜 ±0. 깊이 페이드는 풀스크린 패스 +1, 390×844·DPR 2에서 16비트 깊이 약 2.6MB. 측정: 섬 가장자리가 수면과 한 줄로 만나는지, 콜·프레임 시간.

6. **나무 실루엣을 2~3종 잎 카드로 가른다.** 도구: Blender 헤드리스로 줄기 로우폴리 + 잎 카드, three.js 인스턴스 1콜. **먼저: 체스 섬.** 보카 사과나무는 캐노피 가장자리만 카드로 깨뜨린다. TRELLIS로 나무마다 다시 만들지 않는다. 산호 4종이 원본 밀도로 67만 삼각형(43%)을 먹은 전례가 있다(`CHESS_SURVEY.md:85`). 비용 **추정**: 콜 +1, 삼각형 수천, GLB는 소품 게이트(3k 삼각형 / 300KB) 안. GPU는 베이크만, 락으로. 측정: 시트에서 실루엣이 두 종류 이상인지, 삼각형 전후.

7. **받침과 계단만 절차 기하로 붙인다.** 도구: three.js. **먼저: 체스 건물.** 기존 TRELLIS 메시에 받침·계단을 붙이고, 문은 그대로 둔다(`mengto/site-3d-game-structures.md:19` “Keep the door location stable when the design allows it.”). 보카 소품은 항목 4의 발밑 카드로 끝낸다. 일본 지붕·나마코벽은 만들지 않는다. 비용 **추정**: 병합하면 콜 ±0, 건물당 삼각형 수백, 700KB 건물 게이트 안. GPU 0. 측정: 게임 카메라에서 받침이 땅에 닿는지, 문 높이가 막히지 않는지.

8. **구운 라이트맵은 기기에서 매 프레임 돌리지 않는다.** 공식 예제 `ProgressiveLightMap`은 존재하고 MIT다. 해상도 상수 1024, 방향광 8개로 프레임마다 누적한다. https://github.com/mrdoob/three.js/blob/dev/examples/webgl_shadowmap_progressive.html https://threejs.org/examples/webgl_shadowmap_progressive.html 레시피는 Blender에서 한 번 굽고 정점색(항목 2)으로 실어 런타임 누적을 끈다. **먼저: 체스 섬.** 비용: 런타임 콜 ±0. 예제를 그대로 두면 그림자 패스가 매 프레임 남는다. 측정: 같은 장면에서 프레임 시간.

9. **넣기 전후에 같은 장면을 다시 잰다.** 도구: 이미 있는 `scorecard_capture`(체스), `farm-shots`(보카). 두 게임 공통, 각 항목마다. 기록할 것: 기기, 뷰포트, 카메라, 콜, 삼각형, 텍스처 수, 프레임 시간. 근거: “Measure before changing behavior, then validate the same gameplay path after every optimization.” (`mengto/optimize-threejs-games.md:8`). 체스 첫 화면 JS gzip은 398/400이다(`CHESS_SURVEY.md:40`). 셰이더 문자열이 그 청크에 들어가면 상한을 넘긴다. 빌드 gzip을 같이 잰다.

## 하지 말 것

1. **Bellwater 풀 수천 장, 큰 그림자 맵, 고해상 텍스처를 그대로 넣기.** 영상은 데스크톱 고사양이다(`VIDEO_ANALYSIS.md:59`). 보카 레이스는 문서 예산 150콜을 이미 넘긴 상태다(`VOCA_SURVEY.md:33`).

2. **`Water` 반사 바다, 런타임 `ProgressiveLightMap`, 체스 섬 라이브 그림자 맵.** 위 예제들이 그 비용을 코드에 적어 둔다. 체스 주석은 캐스터마다 드로우가 든다고 한다(`islandScene.ts:396-397`).

3. **일본 마을 양식, Tripo, Meshy.** 문법만 가져온다(`VIDEO_ANALYSIS.md:62`, `mengto/build-hybrid-game-assets.md:33`). 유료 생성기는 브리프에서 제외다.

4. **Flow·Grok 출력을 약관 확인 없이 인게임 텍스처나 스토어 스크린샷으로 넣기.** 아래 외부 확인. 한국 Flow 계정은 Ultra 20x가 아니면 가시 워터마크가 붙는다.

5. **체스 11-30 계획을 조용히 깨기.** 그 계획은 “픽셀 통계 올리려 소품·입자 더하기”와 “새 모델”을 하지 않겠다고 적혀 있다(`CHESS_SURVEY.md:55`). 잎 카드·전이 띠는 그 문장과 부딪힌다. 대표 승인 전에는 체스에 카드 수를 올리지 않는다.

## 틀릴 수 있는 곳

1. **Flow의 “소유권을 주장하지 않는다”를 스토어 게임 에셋 허가로 읽은 것.** 도움말은 그 문장만 인용하고, 게임·앱 스토어를 따로 말하지 않는다.

2. **물가 깊이 패스와 스플랫의 폰 비용.** 둘 다 이 저장소에서 재기 전의 **추정**이다. 보카 문서도 병목을 콜로 보기도 하고 픽셀로 보기도 한다(`VOCA_SURVEY.md:33`).

3. **체스 섬 접촉 점(`islandScene.ts:397` 주석)이 이미 있어서 정점색 AO가 시트에서 티가 안 날 수 있다.** 접촉 점 구현 본문은 열지 않았다. 주석과 `shots/chess-desk-sheet.jpg`만 봤다.

## 대표에게 물어야 할 것

1. Google Flow 생성물과, 그 콘셉트로 이미 만든 TRELLIS 메시를 광고·스토어에 계속 쓸지. 약관은 소유권 미주장을 말하고, 생성물을 사람이 만든 것처럼 보이게 하는 것을 금지한다. 한국 계정은 가시 워터마크가 기본이다.
2. Grok Imagine을 인게임 텍스처로 쓸지, 홍보 영상으로만 쓸지. FAQ는 이미지의 상업 사용을 허용하고 표기를 요청한다. 영상과 워터마크 제거는 확인 못함.
3. 체스 11-30 계획의 “소품·입자·새 모델 안 함”을 이 레시피(잎 카드, 전이 띠)가 깨도 되는지. 게이트 숫자 변경은 승인이 필요하다.
4. 적용 순서. 표시만 해 두었다. 보카는 빛·땅 색·돌 링·수면, 체스 섬은 정점색 접촉·나무 실루엣·받침.

## 외부 확인

**1. MengTo game-development 안의 Bellwater 자료**

루트 README가 Bellwater Post Town에서 온 스킬을 다섯 개로 적는다. “From Bellwater Post Town: 3D structures, Glass game UI, Game sound effects, 3D landscape textures, 3D build animation.” https://github.com/MengTo/Skills/blob/main/README.md

그 다섯 폴더는 2026-12-03 contents API 기준으로 `SKILL.md`와 `LICENSE`뿐이다. 데모 HTML, 스크린샷, 제작 글은 없다.

- https://github.com/MengTo/Skills/tree/main/agent-skills/game-development/site-3d-game-structures
- https://github.com/MengTo/Skills/tree/main/agent-skills/game-development/design-glass-game-hud
- https://github.com/MengTo/Skills/tree/main/agent-skills/game-development/author-game-foley
- https://github.com/MengTo/Skills/tree/main/agent-skills/game-development/texture-3d-game-landscapes
- https://github.com/MengTo/Skills/tree/main/agent-skills/game-development/animate-3d-construction

같은 폴더의 데모로 README가 가리키는 것은 `game-dev-character-model/demo`의 히로인 확인 컷이다. 마을 데모가 아니다. https://github.com/MengTo/Skills/blob/main/README.md

MengTo의 마을 글은 도구 이름과 스킬 링크만 있다. 조명·풀·물·후처리 설명은 본문과 이 스레드에서 가져온 답글에 없다. https://x.com/MengTo/status/2127674297443623209 본문: “It’s all built in code with Astra 6.2, with Tripo 3D for the characters, ElevenLabs for music, and the Earshot skill for sound effects. I open-sourced the skills.”

개울 글(2026-11-22)은 물 스킬을 링크하지만 `agent-skills/3d/3d-ultra-realistic-water`이고 game-development 폴더가 아니다. Bellwater 제작기이기도 하지 않다. https://x.com/MengTo/status/2124548934270161077

**2. 상업 사용 약관**

Google Flow 도움말, “Can I use outputs of these tools for commercial purposes?” https://support.google.com/flow/answer/16353333 답은 약관으로 보낸다. “Some of our services allow you to generate original content. Google won't claim ownership over that content.” 같은 문장이 이용약관(시행 2026-07-30, 이번에 열린 페이지는 한국 버전)에 있다. https://policies.google.com/terms 게임 에셋·앱 스토어를 허용한다는 별도 문장은 **확인 못함**.

같은 도움말: Veo·Omni·Nano Banana 출력에는 보이지 않는 SynthID가 들어가고, 인도·한국·베트남에서는 Google One AI Ultra 20x가 아니면 가시 워터마크가 자동으로 붙는다. 약관은 생성형 AI 결과물을 사람이 만든 것처럼 보이게 하는 것도 금지한다.

Grok 소비자 FAQ(2025-05-12, `x.ai/legal/faq`가 이 주소로 넘어감). https://spacexsi.com/legal/faq “You own the Inputs and Outputs. You are free to use Grok’s Outputs (including generated images) from your conversations as you wish, including for commercial use.” 표기는 브랜드 가이드를 따르라고 하고, 링크는 https://x.ai/legal 이다. FAQ 본문은 이미지를 말하고, 영상 출력과 워터마크 제거 금지는 이 페이지에서 **확인 못함**. `https://docs.grok.com/docs/grok/faq`는 404였다.

**3. 모바일에서 싸게 내는 공개 기법**

| 기법 | 확인한 공개 예제 | 라이선스 | 대략 비용 |
|---|---|---|---|
| 인스턴스 카드 + 정점 바람 | `InstancedMesh`. 예제가 인스턴스 경로를 GPU 드로우콜 1로 표시. https://threejs.org/examples/webgl_instancing_performance.html | three.js MIT | 콜 +1. 삼각형은 카드 수 × 4 **추정**. 비용의 본체는 알파 오버드로 |
| 정적 그림자 | 런타임 누적 예제 https://threejs.org/examples/webgl_shadowmap_progressive.html 라이트맵 1024, 방향광 8. 기기에서는 끄고 Blender로 한 번만 굽기 | three.js MIT | 구운 정점색이면 런타임 콜 ±0. 매 프레임 누적은 그림자 패스가 남음 |
| 정점색 AO | https://threejs.org/examples/webgl_geometry_colors.html | three.js MIT | 텍스처 ±0, 콜 ±0 |
| 지형 스플랫맵 | three.js 공식 예제 **확인 못함**. 절차는 MIT 스킬 문장(`texture-3d-game-landscapes.md:17`) | 우리가 작성 | 땅 재질 교체 시 콜 ±0 **추정**. 타일 텍스처 2장 |
| 물가 깊이 페이드 | 깊이 텍스처를 읽어 쓰는 예제 https://threejs.org/examples/webgl_depth_texture.html | three.js MIT | 화면 크기 깊이 타깃 + 풀스크린 패스. 폰에서는 프레임 시간 확인 후 |

풀 카드 셰이더를 담은 개인 저장소(포럼 피들, Grassworks 등)는 라이선스 원문을 확인하지 못해 레시피에서 뺐다.

**4. Poly Haven**

에셋은 CC0다. “You can use our assets for any purpose, including commercial work.” 출처 표기 의무 없음. 판매 제품에 넣어도 된다. https://polyhaven.com/license https://polyhaven.com/faq

제작 기준의 최소 해상도는 8192×8192다. https://docs.polyhaven.com/en/technical-standards/textures 사이트는 텍스처를 “at least 8k”라고 소개한다. https://polyhaven.com/ 모바일 권장 해상도 문장은 **확인 못함**.

받는 크기는 1k·2k·4k·8k가 있다. `aerial_grass_rock` 디퓨즈 jpg는 API 기준 1k 666,655바이트, 8k 27,893,471바이트. https://api.polyhaven.com/files/aerial_grass_rock 배에 실을 때는 1k(타일이 반복되면 512로 한 번 더 줄인 뒤)를 KTX2로 넣는 쪽이 이 예산에 맞다. 이 해상도 선택은 Poly Haven의 권고가 아니라 파일 크기에서 나온 **추정**이다.
