# 보카라이더 농장 군도(`?world=1`) 퀄리티 끌어올리기 분석 · 계획서 (agy-neon)

> 기준: `D:/study-game` 현 코드([farm-scene.js](file:///D:/study-game/src/farm/farm-scene.js), [farm-panel.js](file:///D:/study-game/src/farm/farm-panel.js)), 계획서 v4([plan.md](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md)), 지시서([2026-12-02-AGY-FARM-UI.md](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md)), 실측 시트(`voca-farm-sheet.jpg`, `3-filled.png`, `5-field.png`) 및 Bellwater 원본 프레임(`bellwater-sheet.jpg`, `bellwater-storehouse.jpg`) 대조. 통합자가 이미 지적한 항목(삼각형 상한 2배 초과, 원경 부재)은 반복 설명하지 않고, 그 아래 숨은 코드·시각 원인과 새 해법 위주로 적는다.

---

## 1. 진단 (8개)

### ① 우측 세로 조작 막대(`#fw-ctl`)의 CSS 잔존 버그가 섬 핵심 물체를 가림
- **어디서 보이나**: `voca-farm-sheet.jpg`, `3-filled.png`, `5-field.png`
- **무엇이 / 왜**: 가로 바 시절의 `transform:translateX(-50%)`가 [farm-panel.js:22](file:///D:/study-game/src/farm/farm-panel.js#L22)에 그대로 남은 채 [farm-panel.js:57](file:///D:/study-game/src/farm/farm-panel.js#L57)에서 `flex-direction:column`만 덮어써, 반투명 세로 알약 막대가 우측 가장자리에서 안쪽으로 밀려 들어와 있다. 그 결과 `3-filled.png`에서는 우물 절반과 다리 입구를, `5-field.png`에서는 할머니 NPC 앞쪽과 돌 테두리 오른쪽 전체를 정면으로 가린다. 동시에 `#fw-stage`(`flex:0 0 62%`, [farm-panel.js:21](file:///D:/study-game/src/farm/farm-panel.js#L21)) 하단을 `#fw-isl`(`bottom:12px`, [farm-panel.js:53](file:///D:/study-game/src/farm/farm-panel.js#L53))과 `#fw-side`(`margin-top:-18px`, [farm-panel.js:25](file:///D:/study-game/src/farm/farm-panel.js#L25))가 겹쳐 먹어 섬 하단 받침이 잘린다.
- **Bellwater 대비**: `bellwater-storehouse.jpg`는 HUD가 상·하단 얇은 1줄(세계가 화면의 약 90%)이며 플레이 영역을 덮지 않는다([build-mobile-threejs-games.md:16](file:///D:/tmp/round-decor/mengto/build-mobile-threejs-games.md#L16)).

### ② 환경광 과다 + 높은 태양 + 재질 일괄 무광 강제로 입체감과 재질 대비가 소멸
- **어디서 보이나**: `3-filled.png`(우물 지붕·나무 밑둥은 어둡게 뭉개지고 바닥과 돌은 하얗게 들뜸), `5-field.png`(채소밭 나무틀 내부 암부 뭉개짐, 그림자 경계 흐림)
- **무엇이 / 왜**:
  - [farm-scene.js:271-274](file:///D:/study-game/src/farm/farm-scene.js#L271-L274): `HemisphereLight(..., 2.2)`가 `DirectionalLight(..., 2.4)`와 거의 1:1이라 양지·음지 명암비가 붕괴했고, [farm-scene.js:265](file:///D:/study-game/src/farm/farm-scene.js#L265)의 `toneMappingExposure = 1.25`까지 겹쳐 바닥 연두와 돌 윗면이 뜬다.
  - [farm-scene.js:282](file:///D:/study-game/src/farm/farm-scene.js#L282): 태양 위치가 `(o.x + 7, o.y + 12, o.z + 5)`로 높은 각도(약 54° 추정)이고 `shadow.radius = 4`라 발밑 접지 그림자가 옅다.
  - [farm-scene.js:117](file:///D:/study-game/src/farm/farm-scene.js#L117): 환경맵(`scene.environment`) 부재로 TRELLIS 모델이 검게 보이자 모든 메시에 `metalness = 0`, `roughness = Math.max(0.75, ...)`를 일괄 강제했다. 그 결과 돌·흙·잎·사과·우물·목재가 모두 동일한 무광 점토처럼 평준화됐다.
- **Bellwater 대비**: `bellwater-storehouse.jpg`는 낮은 각도의 단일 따뜻한 태양 + 약한 환경광으로 처마·나무 밑에 짙은 AO와 방향 그림자를 깔고, 기와(은은한 스페큘러) vs 회벽(무광) vs 물(반사)의 거칠기 차이를 분명히 나눈다.

### ③ TRELLIS 「이중 잔디 쟁반」·단점 광선 접지·최장변 축척이 만드는 장난감 나열감
- **어디서 보이나**: `3-filled.png`(사과나무 3그루 밑에 둥근 잔디 쟁반이 섬 바닥 위에 또 얹힘), `5-field.png`(허수아비 밑 원형 쟁반 + 할머니 대비 거대한 허수아비 비례 + 채소밭 네모 틀의 어색한 안착)
- **무엇이 / 왜**:
  - [farm-scene.js:33-44](file:///D:/study-game/src/farm/farm-scene.js#L33-L44): `normalize()`가 `target / Math.max(size.x, size.y, size.z || 1)`([farm-scene.js:37](file:///D:/study-game/src/farm/farm-scene.js#L37))로 모델별 최장변만 맞춰, 가로형 모델(`veg: 2.6`, `greenhouse: 2.8`)과 세로형 모델(`farmer: 1.6`, `scarecrow: 1.9`, [farm-scene.js:26](file:///D:/study-game/src/farm/farm-scene.js#L26)) 사이의 인체·건축 비례가 틀어진다.
  - [farm-scene.js:134-135](file:///D:/study-game/src/farm/farm-scene.js#L134-L135): `groundY(x, z)`가 중심 **한 점**만 아래로 광선 판정해 배치하므로, 넓은 사각 발자국(채소밭)이나 TRELLIS 자체 잔디 쟁반 가장자리가 지면 굴곡과 맞물리지 않고 "놓인" 느낌을 준다.
- **Bellwater 대비**: `bellwater-storehouse.jpg`는 건물 하단 돌 받침(plinth)+계단+모서리 잡초 다발로 지면과 건물이 하나로 이어지며, [site-3d-game-structures.md:14,21](file:///D:/tmp/round-decor/mengto/site-3d-game-structures.md#L14)의 다점 발자국 접지·주민 옆 실축척 검수 문법을 따른다.

### ④ 동일 화분형 받침 재사용 + 지면 3축척(색 덩어리·길·발 디테일)과 전이 소품 전무
- **어디서 보이나**: `3-filled.png`와 `5-field.png` 비교 시 두 섬이 완전히 같은 돌 테두리 원판(`rotY`만 0 vs 1.9 회전)이고, 물체 사이 섬 면적 절반 이상이 무늬 없는 단색 연두 평지다.
- **무엇이 / 왜**: [farm-scene.js:126-130,143,170](file:///D:/study-game/src/farm/farm-scene.js#L126-L130)에서 거점·들판 모두 `M.island` 1종을 쓰고, [farm-scene.js:139-187](file:///D:/study-game/src/farm/farm-scene.js#L139-L187)에 흙길·징검돌·풀 다발·들꽃·울타리 등 동선·경계 전이 소품이 0개다.
- **Bellwater 대비**: `bellwater-sheet.jpg`는 평평한 단색 초록 면이 전혀 없다. 물가(돌 줄+키 큰 풀 띠), 통행로(징검돌+흙 얼룩), 건물 둘레(잡초·화분) 등 [texture-3d-game-landscapes.md:11-17](file:///D:/tmp/round-decor/mengto/texture-3d-game-landscapes.md#L11-L17)의 3축척 분리와 경계 전이가 밀도를 만든다.

### ⑤ 카메라·바다·다리 기하가 어긋나 「군도」 공간감이 깨짐
- **어디서 보이나**: `3-filled.png` 오른쪽 끝에 갈색 판자 1조각, `5-field.png` 왼쪽 끝에 판자 2조각만 삐져나오고, 바다는 세 장 모두 화면에 안 보인다. `5-field.png` 우상단의 온실 구름은 회색 얼룩처럼 애매하게 잘린다.
- **무엇이 / 왜**:
  - [farm-scene.js:15,270,276](file:///D:/study-game/src/farm/farm-scene.js#L15): `VIEW.pos = (0, 7.6, 14)`, FOV 40에서 `SIZE.island = 10`이 390px 폭에 꽉 차고, 바다 `CircleGeometry(90, 48)`는 `y = -9`라 시야 아래로 벗어난다.
  - [farm-scene.js:190-208](file:///D:/study-game/src/farm/farm-scene.js#L190-L208): 다리가 `BoxGeometry(1.5, 0.12, 0.42)` 판자 나열뿐이고 교대(abutment)·들보·난간이 없으며, 중심 거리 `4.6`([farm-scene.js:193](file:///D:/study-game/src/farm/farm-scene.js#L193))에서 시작해 반지름 ~5인 돌 테두리 벽에 박혀 보인다.
- **Bellwater 대비**: `bellwater-sheet.jpg`(2행 3·4칸)의 다리는 양쪽 둑에 안착한 교대와 아치 들보·난간이 수면 위로 이어지고, 카메라가 물·둑·건물의 연결을 한 프레임에 담는다([site-3d-game-structures.md:15](file:///D:/tmp/round-decor/mengto/site-3d-game-structures.md#L15)).

### ⑥ 청사진(`none`)의 배경 동화 + 이질적인 OS 이모지 말풍선(`👁️`)
- **어디서 보이나**: `voca-farm-sheet.jpg` 왼쪽(빈 섬 겹침 뭉개짐), `5-field.png` 우상단(온실·곡물밭 청사진이 하늘색 배경에 녹아 거의 식별 불가), `3-filled.png`(농부 머리 위 거대한 `👁️` 말풍선)
- **무엇이 / 왜**:
  - [farm-scene.js:30](file:///D:/study-game/src/farm/farm-scene.js#L30): `BLUEPRINT`가 음영·테두리 없는 `MeshBasicMaterial({ color: 0x9fd8ff, opacity: 0.38, depthWrite: false })`인데, 하늘 배경([farm-scene.js:254](file:///D:/study-game/src/farm/farm-scene.js#L254))도 `#9fd3ff → #d7ecff`라 명도·색상이 겹친다.
  - [farm-scene.js:71-80](file:///D:/study-game/src/farm/farm-scene.js#L71-L80): `bubble()`이 `56px sans-serif` 시스템 이모지를 `depthTest: false` 대형 스프라이트(`scale 1.8×0.9`)로 띄워 3D 세계의 톤을 깨뜨린다.
- **Bellwater 대비**: `bellwater-storehouse.jpg`의 월드 고정 인스펙터는 어두운 반투명 틴트 + 가는 테두리로 밝은 배경에서도 선명히 분리되면서 크기가 절제돼 있다.

### ⑦ 3D↔패널 단절 + 건설/수확 연출 부재(정적 팝인)
- **어디서 보이나**: `3-filled.png`, `5-field.png` 및 코드 전반
- **무엇이 / 왜**:
  - 상시 움직임은 농부 제자리 점프([farm-scene.js:325](file:///D:/study-game/src/farm/farm-scene.js#L325)) 하나뿐이다.
  - `playOpen()`([farm-scene.js:336-344](file:///D:/study-game/src/farm/farm-scene.js#L336-L344))은 구름이 사라진 순간 `fieldG.visible = true`([farm-scene.js:342](file:///D:/study-game/src/farm/farm-scene.js#L342))로 새 섬이 갑자기 팝인되고, 단어 완성 시에도 단계별 건설 없이 `rebuild()`로 즉시 교체된다.
  - [farm-scene.js:139-165](file:///D:/study-game/src/farm/farm-scene.js#L139-L165)의 거점섬 물체에는 `userData.pick`이 하나도 없고(들판섬 3개만 존재, [farm-scene.js:181,183,185](file:///D:/study-game/src/farm/farm-scene.js#L181)), [farm-panel.js:142-156](file:///D:/study-game/src/farm/farm-panel.js#L142-L156)에서 칩·탭을 눌러도 3D 포커스·강조가 없다([2026-12-02-AGY-FARM-UI.md:25](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L25) 결함 #5 미해결).
- **Bellwater 대비**: `bellwater-sheet.jpg`는 건설 단계 조립, 흐르는 물 파문, 선택 건물과 연결된 인스펙터로 "반응하는 미니어처"를 구현한다([animate-3d-construction.md:9,19](file:///D:/tmp/round-decor/mengto/animate-3d-construction.md#L9)).

### ⑧ 군도 LOD 미적용(전 섬 풀 GLB 동시 상주) + 탭 클릭마다 GPU 자원 누수
- **어디서 보이나**: 코드 결함 + `VOCA_SURVEY.md:40-44` 실측(채운 거점 144,194 tri / 들판 130,694 tri)
- **무엇이 / 왜**:
  - [farm-scene.js:113](file:///D:/study-game/src/farm/farm-scene.js#L113)이 열리지 않은 섬 포함 `FARM_MODELS` 12종을 열자마자 전부 로드하고, [farm-scene.js:227-235](file:///D:/study-game/src/farm/farm-scene.js#L227-L235)의 `buildWorld()`가 `open.field === true`일 때 **거점섬과 들판섬 둘 다 풀 GLB로 씬에 동시 상주**시킨다([plan.md:234](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L234) "지금 보는 섬만 실제 GLB · 이웃 최대 2섬은 병합 저폴리" 규칙 미구현).
  - 더 치명적으로, [farm-panel.js:140,150](file:///D:/study-game/src/farm/farm-panel.js#L140)에서 **레시피 탭을 누를 때마다** `render()` → `scene.update()` → `rebuild()`([farm-scene.js:290-294](file:///D:/study-game/src/farm/farm-scene.js#L290-L294))가 돌며, `rebuild()`가 Sprite만 dispose([farm-scene.js:292](file:///D:/study-game/src/farm/farm-scene.js#L292))하고 `dottedRing`·`bridge`·`cloudPuff` 지오메트리와 `BLUEPRINT`·`faded` 복제 재질을 버려 GPU 메모리가 클릭마다 누적된다.
- **Bellwater 대비**: [build-mobile-threejs-games.md:20](file:///D:/tmp/round-decor/mengto/build-mobile-threejs-games.md#L20)의 장기 세션·저사양 모바일 QA 기준 위반.

---

## 2. 할 일 목록 (우선순위 순, 12개)

> **기존 계획·지시서와의 정합성 주석**: 아래 계획은 **계획서 v4([plan.md](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md) §13 — 군도 6섬 · 다리 비행 · 활성 섬만 GLB)**와 완전히 맞물린다. 단, 초기 지시서([2026-12-02-AGY-FARM-UI.md:40,49](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L40))의 **"이번 묶음 GLB 0"** 조건과는 **부딪힌다** — 이미 2026-12-03 그래픽 1차([plan.md:201,240](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L201))에서 GLB 12종이 들어왔으므로, 코드 도형으로 되돌리지 않고 **현 GLB를 정비·감량 + 지형/식생/조명 보강**으로 개정하는 전제다.

### 1. 군도 지연 로드·이웃 저폴리 전환 + `rebuild()` 누수 제거 + 과다 GLB 재패킹
- **무엇을**: ① 현재 포커스 섬만 풀 GLB 로드, 이웃 최대 2섬은 병합 저폴리 프록시(1~2콜), 잠긴 섬은 구름 1콜, 나머지 해제([plan.md:234](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L234)). ② `farm-panel.js` 탭 전환 시 3D 전체 `rebuild()` 호출 차단 + 상태 변경 시 diff 갱신 및 이전 절차 지오메트리/재질 완전 dispose. ③ `pack-statue`(meshoptimizer)로 고폴리 GLB(`island`, `tree3`, `grain`, `veg`) 재감량 및 KTX2 텍스처 변환 검토.
- **도구**: three.js 코드 + `pack-statue`(meshoptimizer) + `D:/tools/ktx/4.4.2` + `D:/tools/gltf-validator`
- **예상 비용**: 드로우콜 **−2~+1**(19 → 17~20 추정) / 삼각형 **−70,000~−90,000(추정, 144k → 50~60k 이하 회복)** / 용량 **−30~50%(추정)** / GPU 시간 **0분**(CPU 처리 수 분)
- **측정 방법**: `node tools/qa/farm-shots.mjs`의 `info.json`(`calls`, `triangles`, `geometries`, `textures`) 전후 비교 + 탭 20회 왕복 후 `geometries` 증가 0 확인.
- **근거**: [plan.md:234](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L234), [farm-scene.js:113,227-235,290-294](file:///D:/study-game/src/farm/farm-scene.js#L113), [farm-panel.js:140,150](file:///D:/study-game/src/farm/farm-panel.js#L140), [2026-12-02-AGY-FARM-UI.md:64](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L64), [build-mobile-threejs-games.md:20](file:///D:/tmp/round-decor/mengto/build-mobile-threejs-games.md#L20) (`"Test ... long sessions"`).

### 2. `#fw-ctl` 가림 버그 수정 + 디오라마 카메라·바다 높이 재프레이밍
- **무엇을**: ① [farm-panel.js:22](file:///D:/study-game/src/farm/farm-panel.js#L22)의 `transform:translateX(-50%)` 제거, 우측 안전 여백(`right:8px`)으로 밀착·컴팩트화(터치 목표 ≥44px 유지). ② `VIEW`([farm-scene.js:15](file:///D:/study-game/src/farm/farm-scene.js#L15))를 FOV 34~36(망원 디오라마 톤) + 소폭 후퇴 구도로 조정하고, 바다 높이([farm-scene.js:276](file:///D:/study-game/src/farm/farm-scene.js#L276))를 `y = -9`에서 `-3.2~-4.0`(추정)으로 올려 기본 샷에 섬·바다·다리 입구·이웃 섬 실루엣이 자연스럽게 걸리게 한다.
- **도구**: three.js 코드 + CSS([farm-panel.js](file:///D:/study-game/src/farm/farm-panel.js))
- **예상 비용**: 드로우콜 **±0** / 삼각형 **±0** / 용량 **0KB** / GPU 시간 **0**
- **측정 방법**: `farm-shots.mjs`(390×844) 전후 스크린샷에서 `#fw-ctl`과 주요 물체 겹침 0, 바다·다리 가시성, 버튼 최소 44px 실측.
- **근거**: [farm-panel.js:21-22,53,57](file:///D:/study-game/src/farm/farm-panel.js#L21-L22), [farm-scene.js:15,270,276](file:///D:/study-game/src/farm/farm-scene.js#L15), [build-mobile-threejs-games.md:12,16](file:///D:/tmp/round-decor/mengto/build-mobile-threejs-games.md#L12) (`"Keep controls out of unsafe areas ... legible without covering the playfield"`).

### 3. 오후 사광 조명 재설계 + 경량 절차 PMREM 환경맵 + 재질 거칠기 분화
- **무엇을**: ① `HemisphereLight` 강도를 `2.2` → `0.7~0.9`(추정)로 낮추고 태양을 낮은 오후 각도(예: `(11, 8.5, 6)` 추정)로 이동, `toneMappingExposure` `1.25` → `1.0~1.1`(추정) 조정. ② 레이스의 `src/render/lighting.js` 방식 경량 절차 PMREM 환경맵(외부 HDRI 0KB)을 `scene.environment`에 연결해, [farm-scene.js:117](file:///D:/study-game/src/farm/farm-scene.js#L117)의 일괄 `roughness ≥ 0.75`를 풀고 재질군별(돌·흙 0.85 / 잎·목재 0.65 / 사과·유리·물 0.2~0.35) 스페큘러 대비를 복원. ③ 정적 시 `shadowMap.autoUpdate = false`(변경·카메라 이동 시에만 `needsUpdate = true`)로 전환해 폰 GPU 부하 절감.
- **도구**: three.js 코드([farm-scene.js](file:///D:/study-game/src/farm/farm-scene.js))
- **예상 비용**: 드로우콜 **±0** / 삼각형 **±0** / 용량 **0KB** / GPU 시간 **0** (정적 그림자 캐시로 폰 프레임타임 절감 추정)
- **측정 방법**: 전후 시트 양지·음지 대비 확인 + `?fwfx=0` 스위치 정상 해제 + 콘솔/셰이더 경고 0.
- **근거**: [farm-scene.js:117,265,271-275,282](file:///D:/study-game/src/farm/farm-scene.js#L117), [VOCA_SURVEY.md:29](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L29), [texture-3d-game-landscapes.md:25](file:///D:/tmp/round-decor/mengto/texture-3d-game-landscapes.md#L25) (`"Orbit a shoreline at low sun"`).

### 4. 「화분형 돌 테두리」 탈피 — 자연 단층·해안 디오라마 섬 받침 재제작 (거점/들판 분화)
- **무엇을**: 동일 `island.glb` 회전 재사용을 끝내고, 윗면 완만한 굴곡·불규칙 돌 턱·흘러내리는 잔디 가장자리·층진 흙/암반 절벽·물가 젖은 바위 띠를 갖춘 디오라마 섬을 거점용(부드러운 언덕+우물 터)과 들판용(밭 단차 둑) 2종으로 제작. AO를 버텍스/텍스처에 굽고 `pack-statue`로 섬당 3,500~5,000 tri(현재 12,000 tri 대비 절반 이하)로 맞춘다. *(Blender Decimate 미사용)*
- **도구**: Blender MCP(다각도 `look` 검수) + Blender 헤드리스 + `pack-statue`(meshoptimizer) + `gltf-validator` *(참고 원화 필요 시 Flow, 상업 약관 확인 조건)*
- **예상 비용**: 드로우콜 **±0**(섬 1콜 유지) / 삼각형 **−7,000~−8,500/섬(추정)** / 용량 **−80~150KB/섬(추정)** / GPU 시간 **0분**(Blender 직접 모델링 기준; TRELLIS 보조 시 섬당 2~5분 추정, `gpu_lock.py` 직렬)
- **측정 방법**: `gltf-validator` 0오류 + Blender 4방위 렌더 검수 + `farm-shots.mjs` 시트 육안 판정.
- **근거**: [2026-12-02-AGY-FARM-UI.md:21](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L21), [plan.md:172,237](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L172), [texture-3d-game-landscapes.md:9,17](file:///D:/tmp/round-decor/mengto/texture-3d-game-landscapes.md#L9) (`"Use terrain height relative to the waterline for the wet bank, slope for exposed rock, traffic for the path"`).

### 5. 3축척 지면 텍스처·동선(흙길·그늘 AO·물가 띠) 적용
- **무엇을**: 단색 연두 바닥을 없애기 위해 ① 섬 축척: 다리 입구→우물→나무/밭→NPC를 잇는 흙길과 나무 밑 어두운 AO 얼룩 ② 구역 축척: 저주파 잔디 색조 변주(레이스 PL1 `onBeforeCompile` 방식 응용) ③ 발 축척: 미세 잔디 결·잔자갈 러프니스/노멀(줌아웃 시 필터링으로 반짝임 억제)을 캔버스 절차 텍스처 또는 Blender 베이크 맵(512²~1024²)으로 입힌다.
- **도구**: Blender 베이크(AO/스플랫) 또는 three.js CanvasTexture + `onBeforeCompile` + KTX2(`D:/tools/ktx/4.4.2`)
- **예상 비용**: 드로우콜 **±0** / 삼각형 **±0** / 용량 **+80~220KB(추정, 새 텍스처 합 ≤1MB 예산 내)** / GPU 시간 **0**
- **측정 방법**: 낮은 해 궤도 회전 + 최대 줌아웃 캡처에서 타일 반복·반짝이는 자갈 0 확인 + 텍스처 합 ≤1MB([2026-12-02-AGY-FARM-UI.md:65](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L65)).
- **근거**: [texture-3d-game-landscapes.md:11-17,25](file:///D:/tmp/round-decor/mengto/texture-3d-game-landscapes.md#L11-L17) (`"Separate three scales of detail"`), [VOCA_SURVEY.md:31](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L31).

### 6. 인스턴스 식생·전이 소품(풀 다발·들꽃·징검돌·울타리) 밀도 주입
- **무엇을**: 나무 밑둥·우물 둘레·밭 모서리·길 가장자리·섬 테두리에 저폴리 풀 다발 120~180개, 작은 들꽃·돌·징검돌 60~90개, 목재 말뚝/울타리를 **종류별 `InstancedMesh` 3~4개**로 집중 배치(경계 전이 위주)하고, 미세 바람 흔들림(`?fwfx=0`·`REDUCED` 시 정지)을 넣는다.
- **도구**: Blender 헤드리스(저폴리 키트, 각 12~40 tri) + three.js 코드(`InstancedMesh` + 경량 vertex sway)
- **예상 비용**: 드로우콜 **+3~+4**(20 → 23~24, 단일 섬 예산 ≤45 여유) / 삼각형 **+3,500~+5,500(추정)** / 용량 **+30~60KB(추정)** / GPU 시간 **0**
- **측정 방법**: `info().calls` ≤ 45 · `info().triangles` ≤ 60,000 + `3-filled.png`/`5-field.png` 대비 빈 초록 면적 축소 확인.
- **근거**: [VIDEO_ANALYSIS.md:48-49,59](file:///D:/tmp/round-decor/VIDEO_ANALYSIS.md#L48-L49), [plan.md:87](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L87), [2026-12-02-AGY-FARM-UI.md:63](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L63).

### 7. 기존 TRELLIS GLB 12종 Blender 스케일 라인업·이중 쟁반 제거·다점 접지
- **무엇을**: ① 12종 GLB를 Blender에서 `farmer(1.6)` 옆에 일렬로 세워 실축척(허수아비·할머니·우물·채소밭·수레·나무·온실)을 통일하고, [farm-scene.js:37](file:///D:/study-game/src/farm/farm-scene.js#L37) 최장변 자동 정규화의 비례 왜곡을 제거. ② 사과나무·허수아비 하단의 TRELLIS 원형 잔디 쟁반을 잘라내고, 하단 받침/스커트가 땅속으로 5~10cm 묻히게 피벗 조정. ③ `islandBase`([farm-scene.js:134](file:///D:/study-game/src/farm/farm-scene.js#L134))를 발자국 4~5점 샘플링(최저점 기준 안착 + 바닥 수평 유지)으로 개선.
- **도구**: Blender MCP(`look` 검수) + Blender 헤드리스 + `pack-statue` + `gltf-validator` + three.js 코드
- **예상 비용**: 드로우콜 **±0** / 삼각형 **−15,000~−25,000(추정)** / 용량 **−300~500KB(추정)** / GPU 시간 **0분**(편집 기준; 절단면 불량 1~2종만 TRELLIS 재생성 시 각 2~5분 추정, `gpu_lock.py`)
- **측정 방법**: Blender 스케일 라인업 렌더 1장 + `farm-shots.mjs`에서 이중 쟁반·공중 틈새 0 확인 + `gltf-validator` 통과.
- **근거**: [site-3d-game-structures.md:9,14,21](file:///D:/tmp/round-decor/mengto/site-3d-game-structures.md#L9) (`"inspect its axes, ground pivot and real extent next to a resident"`, `"sample several points around the footprint. Keep the floor level and let the plinth meet the ground"`), [farm-scene.js:26,37,134](file:///D:/study-game/src/farm/farm-scene.js#L26).

### 8. 살아 있는 바다 셰이더 + 해안 거품 링 + 구름·원경 군도 실루엣 레이어
- **무엇을**: ① 바다 평면([farm-scene.js:276](file:///D:/study-game/src/farm/farm-scene.js#L276))을 경량 커스텀 물 셰이더(완만한 2파동·태양 반짝임 점·깊이 색 그라데이션, `?fwfx=0` 시 단색 폴백)로 교체하고 섬 수면 경계에 반투명 거품/파문 링 추가. ② 저폴리 구름 `InstancedMesh`(1콜, 느린 표류) + 먼 수평선 군도 실루엣 병합 메시(1콜) + 안개 색과 하늘 하단 색(`#fde3c4`↔`#e6f0ff`) 일치화로 경계선 이질감 제거.
- **도구**: three.js 코드(경량 `ShaderMaterial`/`onBeforeCompile` + `InstancedMesh`)
- **예상 비용**: 드로우콜 **+3**(거품 링 1 + 구름 1 + 원경 실루엣 1) / 삼각형 **+1,500~+3,000(추정)** / 용량 **+0~20KB** / GPU 시간 **0**
- **측정 방법**: `farm-shots.mjs` 기본·회전 뷰에서 물 반짝임·해안 링·원경 가시성 확인 + `?fwfx=0` 시 0 오버헤드 검증.
- **근거**: [VIDEO_ANALYSIS.md:51](file:///D:/tmp/round-decor/VIDEO_ANALYSIS.md#L51), [farm-scene.js:254,269,276](file:///D:/study-game/src/farm/farm-scene.js#L254), [2026-12-02-AGY-FARM-UI.md:21](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L21).

### 9. 다리 구조화(교대·들보·난간) + 단일 시계 건설/개방 애니메이션
- **무엇을**: ① [farm-scene.js:190-208](file:///D:/study-game/src/farm/farm-scene.js#L190-L208)의 부유 판자에 양 끝 돌/목재 교대(abutment)·지지 들보·말뚝 난간 추가(2콜). ② `playOpen()`([farm-scene.js:336-344](file:///D:/study-game/src/farm/farm-scene.js#L336-L344))을 단일 정규화 시계(0→1)로 재작성: 구름 걷힘 → 교대 착지 → 들보 → 판자 순차 깔림 → 난간·새 섬 솟아오름(팝인 제거). ③ 단어 완성 시 새로 나타나는 물체도 단일 시계 기반 등장 연출(단일 병합 GLB는 높이순 삼각형 `drawRange` 또는 탄성 솟아오름+먼지 링, 부품 분리 건물은 기초→벽→지붕 순차 조립) 적용. `REDUCED` 시 즉시 t=1.
- **도구**: Blender 헤드리스(다리 키트) + three.js 코드(`src/farm/farm-fx.js` 분리)
- **예상 비용**: 드로우콜 **+2~+3** / 삼각형 **+800~+1,800(추정)** / 용량 **+20~40KB(추정)** / GPU 시간 **0**
- **측정 방법**: t=0.25·0.5·0.99·1.0 정지 프레임 캡처로 공중 부유/관통 없음 + 최종 프레임과 정적 로드 상태(그림자·피킹) 일치 + `prefers-reduced-motion` 즉시 완료 검증.
- **근거**: [animate-3d-construction.md:9,13,15,19,23](file:///D:/tmp/round-decor/mengto/animate-3d-construction.md#L9) (`"seat the abutments and span the gap with beams before laying the deck"`, `"Drive every stage from one normalized build clock"`), [plan.md:227](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L227).

### 10. 청사진·흐림·말풍선 시각 언어 개편 + 3D↔패널 양방향 연동
- **무엇을**: ① `BLUEPRINT`([farm-scene.js:30](file:///D:/study-game/src/farm/farm-scene.js#L30))를 프레넬 발광 테두리 + 짙은 남청 틴트 + 바닥 점선 원 + 작은 ❔ 고대비 배지로 교체해 밝은 하늘·풀밭 모두에서 실루엣 확보. `faded`는 반투명 대신 저채도 흐린 색으로 청사진과 구분. ② 대형 OS 이모지 말풍선([farm-scene.js:71-80](file:///D:/study-game/src/farm/farm-scene.js#L71-L80))을 절제된 반투명 글라스 배지로 교체. ③ 거점섬 물체([farm-scene.js:139-165](file:///D:/study-game/src/farm/farm-scene.js#L139-L165))에도 `userData.pick` 추가, 패널 칩·탭 클릭 ↔ 3D 카메라 포커스·1초 반짝 양방향 연동 구현(기존 DOM id·`data-*` 계약 불변).
- **도구**: three.js 코드 + [farm-panel.js](file:///D:/study-game/src/farm/farm-panel.js)
- **예상 비용**: 드로우콜 **+1~+2** / 삼각형 **+100~+300(추정)** / 용량 **+10KB(캔버스 텍스처)** / GPU 시간 **0**
- **측정 방법**: 빈 섬/들판섬 시트에서 온실·곡물밭 청사진 실루엣 식별성 확인 + 3D↔패널 양방향 클릭 테스트 + `npm test` 통과.
- **근거**: [farm-scene.js:30,53-54,71-80,139-165](file:///D:/study-game/src/farm/farm-scene.js#L30), [2026-12-02-AGY-FARM-UI.md:22,25,53](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L22).

### 11. 수확·완벽 반짝이 VFX + 건설/수확 효과음(Sonniss / earshot)
- **무엇을**: ① 수확 시 밭에서 조각이 튀어 `#fw-frag`로 날아가는 연출(0.8초), 완벽(✨) 밭 위 은은한 반짝이 `Points`/`InstancedMesh`(1콜), 터치 지점 물결 링. ② 다리 판자 착지·건설 완료·수확 효과음을 보유 Sonniss 창고 또는 `earshot`(MIT) 절차 합성으로 추가(모바일 첫 터치 오디오 잠금 해제 대응, 건설 시계 마커 통과 시에만 재생).
- **도구**: three.js 코드(`farm-fx.js`) + CSS + Sonniss SFX / earshot(MIT)
- **예상 비용**: 드로우콜 **+1** / 삼각형 **+200(추정)** / 용량 **+30~80KB(추정)** / GPU 시간 **0**
- **측정 방법**: `?fwfx=0`·`prefers-reduced-motion` 시 연출 0 + 모바일 오디오 잠금 환경 콘솔 오류 0 + 프레임 드롭 여부 실측.
- **근거**: [2026-12-02-AGY-FARM-UI.md:27,67-68](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L27), [animate-3d-construction.md:19](file:///D:/tmp/round-decor/mengto/animate-3d-construction.md#L19), [build-mobile-threejs-games.md:20](file:///D:/tmp/round-decor/mengto/build-mobile-threejs-games.md#L20), [VIDEO_ANALYSIS.md:34,60](file:///D:/tmp/round-decor/VIDEO_ANALYSIS.md#L34).

### 12. 다음 확장(거점 집 3단 · 온실섬) 표준 에셋 파이프라인 확립 + `src/credits.js` 출처 기록
- **무엇을**: [plan.md:212-214,237](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L212-L214)의 거점 집 3단·온실섬 에셋부터 "Flow(또는 약관 확인 후 Grok Imagine) 정면 3/4·단색 배경·받침 없음 원화(업그레이드마다 카메라에서 구분되는 실루엣 변화 1개) → 공용 GPU 락(`gpu_lock.py`) 로컬 TRELLIS 1건씩 → Blender MCP/헤드리스 축·피벗·농부 비례 정렬 & 부품 분리(기초/벽/지붕) → `pack-statue` 감량 → KTX2 → `gltf-validator`"를 고정 절차로 삼고, 누락된 기존 12종 포함 모든 농장 에셋 출처를 `src/credits.js`에 기록한다.
- **도구**: Google Flow / (약관 확인 후) Grok Imagine → 로컬 TRELLIS(`gpu_lock.py`) → Blender MCP/헤드리스 → `pack-statue` → `D:/tools/ktx/4.4.2` → `D:/tools/gltf-validator`
- **예상 비용**: 드로우콜 **활성 섬당 +1~+3** / 삼각형 **건물당 3,000~6,000(추정)** / 용량 **건물당 150~300KB(추정)** / GPU 시간 **모델당 TRELLIS 2~5분(추정, 8GB GPU 직렬)**
- **측정 방법**: 모델별 `gltf-validator` 0오류 + 삼각형/용량 게이트 + Blender 스케일 라인업 1장 + `src/credits.js` 항목 대조.
- **근거**: [plan.md:86,172,212-214,237](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L86), [VOCA_SURVEY.md:26](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L26), [site-3d-game-structures.md:19,21](file:///D:/tmp/round-decor/mengto/site-3d-game-structures.md#L19), [BRIEF.md:17-21](file:///D:/tmp/round-decor/BRIEF.md#L17-L21).

---

## 3. 하지 말 것 (5개)

1. **군도 6섬을 Bellwater식 단일 거대 평지 마을로 합치거나 자유 배치·주민 자율 보행/길찾기를 넣지 말 것** — [plan.md:209,230](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L209) (계획서 v4: 군도 6섬·고정 자리 격자 탭·걷기 탐색/미니맵 금지)와 정면 충돌하며, 모바일 한 손/시니어 조작성과 45~65콜 예산을 무너뜨린다.
2. **Bellwater의 일본풍 건축 양식 복제 및 데스크톱급 고비용 그래픽(풀 수천 장 · 실시간 후처리 블룸/DOF · 2048+ 그림자) 직수입 금지** — 보카라이더는 전 연령 영단어 농장 정체성이자 모바일 우선 앱이다([VOCA_SURVEY.md:30,37](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L30)). "구도·밀도·전이·빛" 문법만 인스턴싱·베이크로 경량 이식한다.
3. **Blender Decimate로 GLB 감량 금지 · 유료 생성기(Tripo · Meshy · ElevenLabs) 사용 금지** — Decimate는 이미 폐기된 결정이며([plan.md:172](file:///D:/study-game/tools/research/2026-12-02-word-rpg/plan.md#L172)), 감량은 `pack-statue`(meshoptimizer)만 쓴다. 유료 SaaS는 규칙상 배제([BRIEF.md:18,22](file:///D:/tmp/round-decor/BRIEF.md#L18)).
4. **상업 약관 미확인 Flow/Grok 생성 이미지를 그대로 2D 텍스처·배경에 배포하거나 `src/credits.js` 출처 없이 에셋 추가 금지** — 수익화(광고·스토어) 프로젝트이며([BRIEF.md:20](file:///D:/tmp/round-decor/BRIEF.md#L20)), 현재 농장 GLB 12종도 `src/credits.js`가 비어 있다([VOCA_SURVEY.md:26](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L26)).
5. **`farm-rules.js`·DOM/API 계약(`#fw-btn`, `#fw-ov`, `#fw-harvest`, `data-w` 등)·`main.js`·저장 스키마·코인 연동 수정 금지** — [2026-12-02-AGY-FARM-UI.md:51-55](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L51-L55) 및 [BRIEF.md:26](file:///D:/tmp/round-decor/BRIEF.md#L26)의 고정 계약 위반이며 `tools/qa/farm-shots.mjs`와 기존 테스트를 깨뜨린다.

---

## 4. 틀릴 수 있는 곳 3개

1. **모바일 실기(Flip5 등) 병목이 삼각형 수인지, 풀 카드 오버드로우/셰이더 필레이트인지 아직 모름** — 농장 화면의 실기 fps는 아직 한 번도 재지 않았고([VOCA_SURVEY.md:45](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L45)), 레이스 쪽 문서도 드로우콜 vs 픽셀 병목 결론이 엇갈린다([VOCA_SURVEY.md:33](file:///D:/tmp/round-decor/VOCA_SURVEY.md#L33)). 삼각형을 60k 이하로 줄여도 알파 컷아웃(`alphaTest`) 풀 카드 150~200장을 넣으면 모바일 타일 GPU에서 오버드로우가 튈 수 있다 → 불투명 저폴리 풀 다발(카드 알파 0)과 비교해 Flip5에서 먼저 실측해야 한다.
2. **기존 TRELLIS GLB 12종이 Blender 후가공(쟁반 제거·부품 분리)에 깨끗하게 버틸지 불확실** — TRELLIS v1 출력은 비정형 삼각형 메시와 단일 UV 아틀라스인 경우가 많아, 밑둥 쟁반을 자르거나 지붕을 분리할 때 절단면 UV가 찢어져 오히려 Blender 직접 모델링이나 프롬프트 재정비 후 재생성이 더 빠를 수 있다(특히 단순 구조인 `island`, `well`, `veg` 등).
3. **세로 390×844 상단 62% 창에서 원경(바다·다리·이웃 섬)을 넣으려 카메라를 빼면 소품 가독성과 터치 편의가 떨어질 수 있음** — 지시서 최우선순위는 `① 폰 프레임 ② 가독성(시니어)`([2026-12-02-AGY-FARM-UI.md:58](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md#L58))이다. Bellwater(가로 16:9 데스크톱)의 원경 구도를 세로 폰에 무리하게 맞추면 농부·사과가 깨알처럼 작아질 수 있으므로, 기본 뷰는 현재 섬 중심 + 가장자리 바다·다리 입구만 살짝 보이는 선에서 실기 A/B로 절충해야 한다.

---

## 5. 대표에게 물어야 할 것

1. **섬 받침 교체 및 지시서 개정 승인**: 현재 화분형 돌 테두리 `island.glb`를 **자연 절벽·해안·계단식 밭 둑 디오라마 섬**으로 새로 교체할지, 그리고 [2026-12-02-AGY-FARM-UI.md](file:///D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md)의 "GLB 0" 조건을 현 GLB 정비 + Blender 혼합 방향으로 공식 개정할지.
2. **Google Flow · Grok Imagine 생성물의 상업적 이용 약관 최종 확인**: 광고·스토어 수익화 빌드에 Flow/Grok 원화 기반 TRELLIS→Blender 재가공 에셋을 포함해도 되는지(대표 계정 요금제 약관 기준), 또 Grok Imagine(약 20장 한도)을 영웅 소품 원화 보조로 쓸지 배제할지.
3. **3D 영역 확장(하단 카드 접기) 도입 여부**: 현재 고정 62% 3D / 38% 패널([farm-panel.js:21](file:///D:/study-game/src/farm/farm-panel.js#L21))을 유지하고 `#fw-ctl` 위치만 고칠지, 아니면 **하단 레시피 카드를 접을 수 있는 시트**(기본 3D 75%+, 탭 시 펼침)로 바꿔 세계를 더 크게 보여줄지(시니어 즉시 가독성 vs 3D 감상 비중 결정).
4. **모바일 실기 프레임 목표 및 품질 티어 도입 여부**: 메타 화면(농장)에서 폰 실기 60fps를 엄수할지 30fps까지 허용할지, 또 저사양/고사양 2단계 품질 티어(물 셰이더·풀 인스턴스 수·그림자 해상도 차등)를 넣을지 단일 프리셋으로 갈지.
5. **농장 전용 효과음 도입 범위**: 다리 개방·건설·수확에 Sonniss 창고 / `earshot`(MIT) 효과음을 새로 붙일지, 기존 레이스 효과음만 재사용할지.
