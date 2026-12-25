**먼저 체스는 산호 원본을 줄이고, 보카는 빈 슬롯에 그리는 메시를 바꾸는 편이 효과적이다.** 체스 섬에는 풀·꽃·자갈 인스턴스와 길 마모 셰이더가 이미 있다. 보카의 빈 섬은 실제로 비어 있지 않다. 나무·우물·일꾼의 완성 메시를 복제하고 재질만 청사진으로 바꾼다. 두 게임 모두 새 소품을 만들기 전에 개선할 여지가 크다.

첨부된 `chess-desk-sheet.jpg`와 `voca-farm-sheet.jpg`를 직접 보고, 지정된 도구 8개와 관련 소스·GLB 헤더를 읽었다. Blender·빌드·캡처·게이트는 실행하지 않았고 파일도 만들거나 수정하지 않았다. 아래 명령은 **후속 구현용**이다. 성능 수치는 조사자가 남긴 캡처, 이번에 파일에서 계산한 값, 목표·추정을 구분했다.

## 1. 진단

| 화면에서 보이는 문제 | 코드에서 확인한 원인과 Bellwater에서 가져올 문법 |
|---|---|
| **체스 섬의 앞쪽은 흙 단면보다 칸마다 잘린 블록으로 읽힌다.** `chess-desk-sheet.jpg` 왼쪽 앞 모서리에서 특히 뚜렷하다. | 윗면은 폭 `0.985`, 흙은 폭 `0.97`인 둥근 상자를 각각 64번 그린다. 이미 길 마모·포석 셰이더가 있어 무늬만 추가해도 외곽 실루엣은 그대로다. Bellwater의 둑처럼 **재질이 만나는 경계**를 만들 자리는 8×8 안쪽보다 노출된 흙 단면이다. [윗면과 흙의 형상](D:/chess/src/village/islandScene.ts:469) · [흙 메시](D:/chess/src/village/islandScene.ts:492) · [기존 포석 처리](D:/chess/src/village/islandScene.ts:128) |
| **체스는 땅에 이미 풀이 많은데도 건물과 길의 관계가 약하다.** 같은 그림에서 건물 앞과 빈 칸의 짧은 풀이 비슷한 크기로 보인다. | 풀은 칸당 최대 60장이고, 꽃·자갈·덤불·돌도 이미 배치한다. 지금 필요한 변화는 같은 수량을 출입구 옆, 길의 바깥쪽, 흙과 돌의 접점에 모아 **통행하는 곳과 자라는 곳**을 구별하는 것이다. [풀 수량](D:/chess/src/village/islandScene.ts:70) · [기존 세 배치의 등록](D:/chess/src/village/islandScene.ts:1200) · [돌의 가장자리 배치](D:/chess/src/village/islandScene.ts:1214) |
| **보카의 빈 섬은 내용이 잘 안 보이는데 그리기 비용은 크다.** `voca-farm-sheet.jpg` 왼쪽에서 읽히는 표지는 점선 원과 희미한 윤곽이다. | `none`은 완성 모델을 복제한 뒤 반투명 재질로 바꾼다. GLB 인덱스에서 직접 계산하면 빈 거점의 청사진은 나무 `5,999 × 3` + 우물 `13,900` + 일꾼 `8,000` = **39,897삼각형**이다. 섬 받침과 점선은 이 합에서 빠져 있다. Bellwater의 건축 단계처럼 **아직 없는 것은 터의 윤곽으로**, 지은 뒤에는 본래 실루엣으로 보여줄 근거다. [재질 교체](D:/study-game/src/farm/farm-scene.js:48) · [빈 나무 단계](D:/study-game/src/farm/farm-scene.js:146) · [우물·일꾼 배치](D:/study-game/src/farm/farm-scene.js:154) |
| **보카의 돌 테두리와 밭 사이에 흙·풀의 전이가 약하다.** `voca-farm-sheet.jpg` 오른쪽에서 검은 밭의 직선 경계와 연두색 지면이 바로 만난다. | 현재 `island.glb`에는 `TEXCOORD_0`과 WebP `baseColorTexture`가 있고 `COLOR_0`은 없다. 이미 있는 지면 텍스처에 돌 밑 틈·닳은 흙을 구울 수 있다. 배치는 광선으로 실제 지표 높이를 구하므로, 밭 바닥 높이를 눈대중으로 다시 맞출 필요도 없다. [섬 GLB](D:/study-game/assets/farm/island.glb) · [지표 높이 계산](D:/study-game/src/farm/farm-scene.js:131) |

### 조사 문서의 파일·줄 대조

| 조사 문서의 주장 | 판정 | 실제 파일에서 확인한 내용 |
|---|---|---|
| 체스 조사 10행, 판 DPR 상한 2·PCFSoft·그림자 자동 갱신 끔·노출 1.24 | 맞음 | [wizardChessEngine.js:86](D:/chess/src/wizardChessEngine.js:86)부터 92행까지 일치한다. |
| 체스 조사 11행, 키 라이트 그림자 2048² | 맞음 | [wizardChessEngine.js:274](D:/chess/src/wizardChessEngine.js:274)와 다음 줄에서 가로·세로를 각각 설정한다. |
| 체스 조사 16행, `openSea.js:93`의 Hoskins 주석 | 맞음 | [openSea.js:93](D:/chess/src/fx/openSea.js:93)에 해당 문구가 있다. |
| 같은 주장, `undersea.ts:6`의 라이선스 확인 전 미사용 주석 | **줄 어긋남** | 정확한 위치는 [undersea.ts:5](D:/chess/src/village/undersea.ts:5)다. |
| 체스 조사 17행, 후처리 기본값 | 맞음 | AO `0.8`, bloom `0.4`, 임계값 `1.5`, 채도 `1.14`, 대비 `0.2`, 비네트 `0.3`이 [postFx.js:12](D:/chess/src/fx/postFx.js:12)부터 나온다. |
| 체스 조사 21행, 섬 DPR 1.5·그림자 끔·윤곽 두께 0.0024 | 맞음 | [islandScene.ts:394](D:/chess/src/village/islandScene.ts:394)부터 401행까지 일치한다. |
| 같은 행, “모든 메시를 두 번 그린다” | **틀림** | 장면을 두 번 순회해도 모든 메시가 두 번 그리기 호출을 내지는 않는다. 풀·꽃·땅 재질에 `NO_OUTLINE`을 설정하고 효과 구현도 `visible:false`를 따른다. [제외 설정](D:/chess/src/village/islandScene.ts:21) · [꽃 재질 적용](D:/chess/src/village/islandScene.ts:487) · [OutlineEffect.js:335](D:/chess/node_modules/three/examples/jsm/effects/OutlineEffect.js:335) |
| 체스 조사 38행, 판 100콜·섬 150콜 | 맞음 | [drawcall_gate.mjs:13](D:/chess/tools/drawcall_gate.mjs:13)의 기본값이다. |
| 체스 조사 39행, 기물·소품·건물·바다의 개별 상한 | 맞음 | [asset_gate.mjs:15](D:/chess/tools/asset_gate.mjs:15)부터 18행까지 일치한다. 합계의 정확한 상수는 [120,000KB](D:/chess/tools/asset_gate.mjs:22)이고, 지정 폴더 바로 아래 `.glb`만 합산한다. |
| 보카 조사 6행, `?world=1` 진입 조건 | 맞음 | [farm-panel.js:8](D:/study-game/src/farm/farm-panel.js:8)에서 `world`가 문자열 `1`인지 검사한다. |
| 보카 조사 13행, 저전력 렌더러·DPR 2·노출 1.25·FX 조건부 그림자 | 맞음 | [farm-scene.js:262](D:/study-game/src/farm/farm-scene.js:262)부터 266행까지 일치한다. |
| 보카 조사 15~17행, 안개 30~80·FOV 40·반구광 2.2·직사광 2.4·바다 y −9 | 맞음 | [farm-scene.js:269](D:/study-game/src/farm/farm-scene.js:269)부터 276행까지 일치한다. |
| 보카 조사 20행, 점선 원 병합 1콜 | 맞음, **원 하나 기준** | 점 18개를 원 하나로 병합한다. 빈 섬 전체의 원을 한 번에 병합하는 구현은 아니다. [원 생성](D:/study-game/src/farm/farm-scene.js:59) · [나무마다 원 배치](D:/study-game/src/farm/farm-scene.js:150) |
| 보카 조사 33행, 성능 계획 `:10`에 텍스처 예산 40도 명시 | **줄 어긋남** | 10행에는 호출·지오메트리·삼각형 예산이 있다. 텍스처 40은 [성능 계획:249](D:/study-game/docs/research/2026-11-30-threejs-skills-plan.md:249)에 나온다. |
| 보카 조사 53행, 섬 지면을 “단색 연두(정점색)”로 설명 | **틀림** | 화면의 색이 평탄하다는 관찰은 타당하다. 실제 [island.glb](D:/study-game/assets/farm/island.glb)의 primitive 속성은 `POSITION`, `TEXCOORD_0`이고 재질은 WebP 색 텍스처를 참조한다. |
| 보카 조사 57행, 온실이 “회색 청사진 그대로” | **틀림** | 현재 색은 `0x9fd8ff`, 불투명도 `0.38`이다. 온실은 항상 `none`으로 놓인다. 남은 문제는 색상보다 작은 화면에서 형태와 용도를 읽기 어렵다는 점이다. [재질](D:/study-game/src/farm/farm-scene.js:30) · [온실 상태](D:/study-game/src/farm/farm-scene.js:184) |

## 2. 할 일 목록

표의 증감은 **추정 또는 설계 목표**다. GPU 시간은 기존 로그에서 확인되지 않아 분 단위 수치를 붙이지 않았다. 에셋 감량·굽기·인코딩은 아래처럼 CPU 경로를 쓸 수 있다. 이번 순서에서는 TRELLIS 재생성이 필요 없다.

| 순위 | 작업과 도구 | 예상 비용과 판정 방법 |
|---|---|---|
| 1 | 두 게임의 기존 캡처로 기준선 고정. 체스는 판·완성 섬, 보카는 빈 거점·채운 거점·들판을 각각 비교한다. | 콘텐츠 증감 0. 체스는 같은 GPU·시드, 보카는 같은 슬롯 상태로 캡처한다. 보카 원본 기록은 빈 섬 `14콜 / 64,663tri`, 채운 섬 `19 / 144,194`, 들판 `19 / 130,694`다. [체스 시드와 화면 규격](D:/chess/tools/scorecard_capture.mjs:19) · [보카 원본 info.json](D:/tmp/round-decor/shots/voca/farm/info.json:2) |
| 2 | 체스 `brain`, `staghorn`부터 기존 UV를 유지해 감량한다. 시험 목표는 각각 2,000·2,500tri. 부채 끝이나 가지 사이의 빈 공간이 무너지면 해당 종만 목표를 올린다. | 같은 배치·재질이면 콜 ±0 예상. 조사 배치 20·24개를 적용할 때 두 종에서만 **약 419,888tri 절감 추정**. 파일 KB는 전후 측정. 폰 기본 줌과 데스크 확대로 가지 사이가 막히는지 확인한다. [종별 수량](D:/chess/src/fx/reefLife.js:18) · [인스턴스 생성](D:/chess/src/fx/reefLife.js:167) · [Decimate](D:/chess/tools/keepuv_low.py:56) |
| 3 | 보카 `none`에는 저폴리 청사진을 쓰고 `recent`·`faded`는 기존 단계와 ID를 유지한다. 이어 우물·받침·밭을 개별 감량한다. | 빈 거점의 청사진 5개를 각 200tri 이내로 만들면 **해당 형상에서 약 38,897tri 절감 추정**, 같은 primitive 수면 본 패스 콜 ±0. 상시 청사진인 온실 원본도 **15,198tri**다. 채운 섬은 별도로 84,194tri를 줄여야 60,000에 닿으므로 빈 슬롯 개선만으로 통과 처리하지 않는다. [상태 처리](D:/study-game/src/farm/farm-scene.js:48) · [온실 배치](D:/study-game/src/farm/farm-scene.js:184) · [FARM-G1 상한](D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md:63) |
| 4 | 체스 `house`와 `bell` 한 개씩으로 건물·소품 감량 경로를 검증한다. 건물은 처마·문 폭, 소품은 착용한 상태의 윤곽을 기준으로 삼는다. | 시험 목표 `house` 6,000tri, `bell` 1,200tri. 콜 ±0 예상, 실제 tri·KB는 파일 게이트로 측정한다. 두 개가 통과한 후 같은 범주에 확대한다. [건물 원본 UV 경로](D:/chess/tools/make_building.py:35) · [소품 베이크·패킹 경로](D:/chess/tools/make_prop.py:35) |
| 5 | 섬 지형은 **체스에서 흙 외곽만 교체**, **보카에서 기존 섬 받침의 실루엣과 재질을 수정**한다. 바뀌지 않는 돌 틈·턱 밑은 AO를 굽고, 이동·해제되는 물체의 그늘은 런타임에 남긴다. | 체스는 기존 흙 1배치를 단일 재질 외곽 1개로 바꾸면 본 패스 콜 ±0 목표. 보카도 단일 받침 교체로 ±0 목표. 보카 받침 원본 **11,998tri**, 시험 목표 4,000tri. 정점색은 텍스처 추가 0장, 아틀라스 방식은 기존 색 텍스처 교체 우선. [체스 흙 등록](D:/chess/src/village/islandScene.ts:520) · [보카 받침 배치](D:/study-game/src/farm/farm-scene.js:126) · [AO 베이커 출력 계약](D:/study-game/tools/blender/bake_ao.py:92) |
| 6 | 풀·꽃·돌을 체스에서는 기존 배치 안에서 재분포한다. 보카에서는 섬 로컬 좌표로 세 종류를 묶고, 슬롯과 다리 진입부를 비운다. | 체스는 기존 수량 안에서 콜·tri ±0 목표. 보카는 보이는 섬당 본 패스 최대 +3콜 추정. 예시로 풀 36다발×4tri, 돌 12개×12tri, 꽃 12개×4tri면 **+336tri/섬**이다. 그림자 캐스팅은 끄고 열린 두 섬·비행 중 최고치까지 측정한다. [체스 기존 배치](D:/chess/src/village/islandScene.ts:1100) · [보카 인스턴스 행렬 예제](D:/study-game/src/farm/farm-scene.js:197) |
| 7 | KTX2는 색 텍스처 하나부터 검증한다. 이후 AO 등 데이터 텍스처로 넓히고, 최종 GLB·로더·배포본을 함께 검사한다. | tri·콜 ±0 목표. 디스크 KB는 JPEG/WebP보다 커질 수도 있다. GLB 크기, 트랜스코더 전송량, 첫 화면 JS gzip, 실제 기기 업로드·프레임 시간을 따로 기록한다. [체스 이미지 치수 판독](D:/chess/tools/asset_gate.mjs:34) · [보카 로더](D:/study-game/src/farm/farm-scene.js:111) · [체스 번들 예산](D:/chess/tools/bundle_gate.mjs:5) |

### 실행 경로 A · 산호, 건물, 소품 감량 → 검증 → KTX2

아래 PowerShell 예시는 후속 작업에서 준비할 빈 스테이징 폴더 `D:/tmp/round-decor/work`를 쓴다. 체스 `make_building.py`와 `make_prop.py`는 결과를 곧바로 `public/packs/legend`에 복사하므로, 비교 단계에서는 그 안의 **감량 도구만** 직접 호출한다. 승인된 원본 raw가 있으면 첫 입력을 raw로 바꿔 세대 손실을 줄인다.

```powershell
$w = 'D:/tmp/round-decor/work'
$c = 'D:/chess'
$v = 'D:/study-game'
$val = 'D:/tools/gltf-validator/2.0.0-dev.3.10/gltf_validator.exe'
$ktx = 'D:/tools/ktx/4.4.2/bin'
$bl = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'

python "$c/tools/keepuv_low.py" "$c/public/packs/legend/sea/brain.glb" "$w/brain.low.glb" --tri 2000 --tex 512
python "$c/tools/keepuv_low.py" "$c/public/packs/legend/sea/staghorn.glb" "$w/staghorn.low.glb" --tri 2500 --tex 512
python "$c/tools/keepuv_low.py" "$c/public/packs/legend/town/house.glb" "$w/house.low.glb" --tri 6000 --tex 768
node "$v/tools/legend/pack-statue.mjs" "$c/public/packs/legend/items/bell.glb" "$w/bell.low.glb" 1200 88 512
node "$v/tools/legend/pack-statue.mjs" "$v/assets/farm/well.glb" "$w/well.low.glb" 3500 88 512
node "$v/tools/legend/pack-statue.mjs" "$v/assets/farm/island.glb" "$w/farm-island.low.glb" 4000 88 512

& $val -o "$w/brain.low.glb"
```

- `keepuv_low.py`는 UV 경계를 용접한 뒤 Decimate하고 JPEG로 내보낸다. 물체를 높이 2·바닥 피벗으로 정규화하므로 **섬 전체나 소켓 좌표를 그대로 보존해야 하는 에셋**에 일괄 적용하면 안 된다. `pack-statue.mjs`는 실제 `simplify()`를 호출하지만 오차 제한이 있어 목표 tri에 정확히 도달한다는 보장은 없다. 각 중간 GLB에 위 validator를 반복해 JSON의 `issues.numErrors`를 확인한다. [정규화](D:/chess/tools/keepuv_low.py:38) · [JPEG 출력](D:/chess/tools/keepuv_low.py:73) · [meshoptimizer 오차와 목표 비율](D:/study-game/tools/legend/pack-statue.mjs:17) · [validator 호출 형식](D:/tools/REGISTRY.json:17)
- 보카 `tools/optimize-glb.mjs`는 `dedup → prune → quantize`를 수행하고 `EXT_meshopt_compression`이 있는 파일은 건너뛴다. 이는 배포본 `dist`의 후처리다. 삼각형 감량은 앞 단계에서 끝내고, 보카의 통상 `npm run build`가 이 후처리를 수행하게 둔다. [실제 변환 목록](D:/study-game/tools/optimize-glb.mjs:30) · [빌드 연결](D:/study-game/package.json:11)

**KTX2 포장 예시.** `brain.low.glb`는 위 도구가 JPEG를 내장한 단일 색 텍스처 샘플이다. 다음은 보카에 이미 설치된 `@gltf-transform/core`와 `extensions`를 사용한다. 입력·출력 폴더는 `$w`, Node 명령의 작업 디렉터리는 `D:/study-game`이다. 텍스처를 꺼내 압축한 뒤 **원래 재질이 참조하던 텍스처에 다시 넣어** 최종 GLB를 만든다.

```powershell
Set-Location D:/study-game
node --input-type=module -e "import {NodeIO} from '@gltf-transform/core'; import {writeFileSync} from 'node:fs'; const d=await new NodeIO().read('$w/brain.low.glb'); const t=d.getRoot().listMaterials()[0].getBaseColorTexture(); writeFileSync('$w/brain-color.jpg',t.getImage());"
& "$ktx/toktx.exe" --t2 --encode etc1s --genmipmap --assign_oetf srgb "$w/brain-color.ktx2" "$w/brain-color.jpg"
& "$ktx/ktx.exe" validate --gltf-basisu "$w/brain-color.ktx2"
node --input-type=module -e "import {NodeIO} from '@gltf-transform/core'; import {ALL_EXTENSIONS,KHRTextureBasisu} from '@gltf-transform/extensions'; import {readFileSync} from 'node:fs'; const io=new NodeIO().registerExtensions(ALL_EXTENSIONS); const d=await io.read('$w/brain.low.glb'); d.createExtension(KHRTextureBasisu).setRequired(true); d.getRoot().listMaterials()[0].getBaseColorTexture().setImage(readFileSync('$w/brain-color.ktx2')).setMimeType('image/ktx2'); await io.write('$w/brain.final.glb',d);"
& $val -o "$w/brain.final.glb"
```

`bell`과 보카 에셋에는 WebP가 있어 위 JPEG 추출 예시를 그대로 복사하면 안 된다. 기존 WebP를 PNG로 디코드하거나 손실 압축 전 원본을 사용한다. 여러 재질은 사용 슬롯을 열거해 색·발광은 sRGB, AO·거칠기·노멀은 linear로 처리한다. AO 시안의 실제 인코딩 명령은 `& "$ktx/toktx.exe" --t2 --encode uastc --genmipmap --assign_oetf linear "$w/terrain-ao.ktx2" "$w/terrain-ao.png"`이다. 사용이 끝난 WebP 확장 의존성도 정리한 뒤 최종 GLB를 재검증한다. 정점색 전용 GLB에는 압축할 이미지가 없다. [toktx 입력 형식](D:/tools/ktx/4.4.2/share/man/man1/toktx.1:8) · [슬롯 열거 API](D:/study-game/node_modules/@gltf-transform/functions/src/list-texture-slots.ts:13) · [BasisU 포장 API](D:/study-game/node_modules/@gltf-transform/extensions/src/khr-texture-basisu/texture-basisu.ts:146)

**적용 전 필수 연결은 두 가지다.** 체스 판·섬, 보카 농장 각각의 `GLTFLoader`에 해당 렌더러로 `detectSupport(renderer)`한 `KTX2Loader`를 연결하고, 각 프로젝트의 three 버전에 맞는 Basis 트랜스코더 JS/WASM을 제공한다. 체스는 첫 화면 gzip 여유가 작으므로 로더 도입 후 번들 게이트를 다시 잰다. 또한 체스 에셋 게이트의 `imageDims()`는 현재 WebP·PNG·JPEG만 판독한다. KTX2 헤더의 너비·높이 판독을 추가하기 전에는 `ktx info`로 치수를 별도 대조해야 한다. 기존 게이트 통과만으로 텍스처 상한을 증명할 수 없다. [체스 판 로더](D:/chess/src/wizardChessEngine.js:919) · [체스 섬 로더](D:/chess/src/village/islandScene.ts:567) · [보카 농장 로더](D:/study-game/src/farm/farm-scene.js:111) · [로더 미설정 시 오류](D:/chess/node_modules/three/examples/jsm/loaders/GLTFLoader.js:1413) · [치수 판독 실패 처리](D:/chess/tools/asset_gate.mjs:73)

### 실행 경로 B · 섬 지형과 그림자 굽기

| 대상 | 입력 → 출력과 구현 위치 |
|---|---|
| 체스 | 새로 제작할 **외곽 흙 단면**만 단일 메시로 만든다. 위쪽 칸의 높이, 마모 셰이더, 선택 오버레이와 `caps.instanceId → squares[]` 대응을 보존한다. 기존 `soil`을 대체하고 좌표가 겹치는 흙을 남기지 않는다. 최종 도입 후보 경로 `D:/chess/public/packs/legend/town/island-rim.glb`는 기존 건물 게이트의 검사 범위 안이다. [기존 흙·윗면 등록](D:/chess/src/village/islandScene.ts:520) · [칸 선택 계약](D:/chess/src/village/islandScene.ts:1690) |
| 보카 | `D:/study-game/assets/farm/island.glb` → 스테이징 `farm-island.low.glb` → 돌 틈 AO·흙 전이가 들어간 `farm-island.final.glb` → 검증 뒤 기존 `assets/farm/island.glb` 경로에 적용한다. 받침은 거점과 들판이 공유하며 들판에서는 회전한다. 지면에는 고정 돌·턱의 그늘만 굽고, 우물·나무·NPC의 방향성 그림자는 기존 FX와 함께 시험한다. [거점 회전](D:/study-game/src/farm/farm-scene.js:143) · [들판 회전](D:/study-game/src/farm/farm-scene.js:170) · [현재 해의 위치](D:/study-game/src/farm/farm-scene.js:282) |

**정점색 경로에는 실행 가능한 기존 베이커가 있다.** 새 외곽의 정점에 흙·암반 색을 먼저 칠하고 `chess-rim.mesh.glb`로 내보낸 뒤 다음 명령을 쓴다. 아래 샘플 수·강도·거리는 **시험 설정**이다.

```powershell
& $bl --background --python-exit-code 1 --python "$v/tools/blender/bake_ao.py" -- --input "$w/chess-rim.mesh.glb" --output "$w/chess-rim.ao.glb" --samples 32 --strength 0.45 --distance 0.25
& $val -o "$w/chess-rim.ao.glb"
```

이 베이커는 Cycles **CPU**에서 AO를 정점색에 곱하고 `export_materials="NONE"`으로 내보낸다. 따라서 보카의 현재 WebP 지형에 그대로 실행하면 색 재질을 잃는다. **재질 보존형 텍스처·그림자 베이크는 신규 구현분**이다. 후속 스크립트의 호출 계약은 아래처럼 작게 잡는다. 기존 `bake_ao.py`의 장면 초기화·Cycles 설정을 재사용하고, 겹치지 않는 베이크 UV에 고정 형상의 AO와 고정광 그림자 마스크를 각각 굽는다. 색과 AO를 별도 슬롯으로 내보내거나 색에 한 번만 합성한다. 보카에서는 색 텍스처·UV·재질을 보존하고, 체스 낮·밤 또는 보카 들판 회전에서 광원과 어긋나는 긴 그림자는 제외한다. [CPU 설정](D:/study-game/tools/blender/bake_ao.py:39) · [AO 곱셈](D:/study-game/tools/blender/bake_ao.py:77) · [재질 제외 출력](D:/study-game/tools/blender/bake_ao.py:92)

```powershell
# 제안하는 신규 스크립트. 현재 저장소에는 이 명령의 구현이 없다.
& $bl --background --python-exit-code 1 --python "$v/tools/blender/bake_island_ground.py" -- --input "$w/farm-island.low.glb" --output "$w/farm-island.baked.glb" --ao "$w/terrain-ao.png" --shadow "$w/terrain-shadow.png" --size 512
& $val -o "$w/farm-island.baked.glb"
```

### 실행 경로 C · 풀·돌·꽃 산포와 최종 게이트

- **체스**는 `drawGround(v)`가 만드는 `pebbles`, `flowers`, `tufts`의 행렬을 채우는 위치를 바꾼다. `occupied`, 칸별 마모와 기존 시드를 그대로 사용한다. 굵은 돌은 `drawNature()`의 `stones`와 `edgeSpot()`에서 재배치한다. 출입구 정면에는 길을 남기고 양옆에 풀을 모으면 수량·재질·호출 수를 늘리지 않고도 차이가 난다. [drawGround 진입점](D:/chess/src/village/islandScene.ts:1093) · [세 배치 등록](D:/chess/src/village/islandScene.ts:1200) · [자연물 제외 칸](D:/chess/src/village/islandScene.ts:1206)
- **보카**는 `islandBase()` 안의 `groundY(x,z)`를 배치 함수와 산포 함수가 공유하게 한다. `buildHome()`·`buildField()`가 슬롯을 모두 배치한 뒤 같은 섬 그룹에 풀·돌·꽃 `InstancedMesh`를 종류별 한 개씩 붙인다. 밭·점선·NPC·수레·다리 입구를 제외하고, 시드는 섬 ID로 고정한다. `update()`가 월드를 재생성하므로 기하·재질은 장면 수명 동안 공유하고 교체되는 인스턴스 버퍼는 정리한다. 현재 `rebuild()`의 이전 월드 정리는 스프라이트에 집중돼 있다. 탭 왕복 후 `info().geometries`가 계속 늘지 않는지도 본다. [높이 광선](D:/study-game/src/farm/farm-scene.js:134) · [들판 슬롯과 피킹](D:/study-game/src/farm/farm-scene.js:177) · [월드 재생성](D:/study-game/src/farm/farm-scene.js:290) · [통계](D:/study-game/src/farm/farm-scene.js:348)

아래 명령은 **적용 전과 후보 적용 후 각각** 실행한다. `before`를 `after`로 바꿔 출력을 분리한다. 체스 에셋 게이트는 스테이징의 임의 GLB를 읽지 않으므로, 후속 작업용 체크아웃의 실제 `public/packs/legend/{sea,items,town}` 경로에 후보를 연결한 뒤 실행해야 한다. 보카 캡처도 소스 트리의 `assets/farm`을 제공하므로 `dist`만 바꿔서는 비교되지 않는다. [체스 검사 범위](D:/chess/tools/asset_gate.mjs:82) · [보카 캡처 서버의 탐색 순서](D:/study-game/tools/qa/farm-shots.mjs:22)

```powershell
Set-Location D:/chess
node tools/asset_gate.mjs --report
node tools/asset_gate.mjs
npm run build
node tools/bundle_gate.mjs
node tools/drawcall_gate.mjs
node tools/drawcall_gate.mjs --village
$env:SCORE_GPU = '1'
$env:SCORE_OUT = "$w/chess-before"
python D:/tools/gpu-lock/gpu_lock.py run chess-score -- node tools/scorecard_capture.mjs

Set-Location D:/study-game
node tools/qa/farm-shots.mjs "$w/voca-before" 8801
python -X utf8 tools/qa/farm-sheet.py "$w/voca-before"
npm run build
python bin/quality_gate.py
```

**판정 기준.** 체스 `asset_gate`는 파일별 tri·KB·본·판독 가능한 이미지 치수를, `drawcall_gate`는 판 100·섬 150콜을 판정한다. `scorecard_capture`의 `metrics.json`은 판의 콜·tri·기하·텍스처를 기록하지만 섬 항목은 **콜·tri 두 값**이다. 보카 `farm-shots`는 `info.json`을 기록할 뿐 60,000tri 초과로 실패시키지 않는다. 채운 섬 `≤120콜·≤60,000tri`, 새 텍스처 합 `≤1MB`를 결과와 직접 대조하고 `fallback: []`, 오류·404도 확인한다. `≤45콜`은 현재 보는 섬에 대한 설계 제안, `≤65콜`은 평소 목표다. 최종 KTX2 후보는 **빌드된 배포본에서도** 실제 모델 로드와 칸 선택·NPC 탭을 확인해야 한다. [체스 판 지표](D:/chess/tools/scorecard_capture.mjs:87) · [섬 지표](D:/chess/tools/scorecard_capture.mjs:175) · [보카 결과 저장](D:/study-game/tools/qa/farm-shots.mjs:72) · [보카 품질 상한](D:/study-game/tools/assets/workorders/2026-12-02-AGY-FARM-UI.md:63) · [군도 설계 목표](D:/study-game/tools/research/2026-12-02-word-rpg/plan.md:234)

## 3. 하지 말 것

1. **체스의 64개 선택 칸을 지형 GLB 하나로 합치지 않는다.** 현재 피킹은 `caps`의 인스턴스 번호로 칸을 찾는다. 외곽만 교체하면 기존 선택·건설 동작을 유지할 수 있다. [칸 선택](D:/chess/src/village/islandScene.ts:1690)
2. **보카 단어 상태, 레시피 ID, 저장 스키마·코인에 장식 상태를 추가하지 않는다.** 청사진·산포는 기존 상태와 섬 ID에서 파생할 수 있다. [현재 단계 선택](D:/study-game/src/farm/farm-scene.js:145)
3. **텍스처가 있는 보카 섬을 정점색 전용 베이커에 바로 통과시키지 않는다.** 현재 베이커는 의도적으로 재질을 제외한다. [내보내기 옵션](D:/study-game/tools/blender/bake_ao.py:92)
4. **체스의 새 지형 모델이나 입자 증설을 기존 계획에 묵시적으로 끼워 넣지 않는다.** 기존 메시 감량과 인스턴스 재배치는 바로 비교할 수 있다. 새 외곽 GLB는 11월 30일 계획의 “새 모델 · 외부 API 없음”과 충돌한다. [계획 39행](D:/chess/docs/plans/2026-11-30-threejs-skills-upgrade-plan.md:39)
5. **KTX2 파일 크기나 에뮬레이션 캡처만으로 모바일 성능 향상을 선언하지 않는다.** 보카 캡처는 데스크톱 Chromium의 iPhone 13 프로필이다. 실제 폰의 첫 열기·섬 전환 프레임 시간은 별도 측정 대상이다. [캡처 환경](D:/study-game/tools/qa/farm-shots.mjs:34)

## 4. 틀릴 수 있는 곳 3개

1. **산호의 감량 허용치.** `2,000/2,500tri`는 시험 목표다. 특히 가지산호의 빈 공간이 폰에서 뭉개지면 `staghorn` 목표를 올리고 둥근 `brain`에서 더 줄이는 편이 낫다.
2. **메시 절감량과 프레임 절감량의 관계.** 보카 청사진 `39,897tri`는 실제 파일과 배치에서 계산한 형상 합이다. 카메라 가시성·그림자 패스·열린 이웃 섬에 따라 `renderer.info`의 차이는 달라진다. 채운 섬과 들판이 같은 비용을 보일 것이라고 가정하면 안 된다.
3. **AO 방식의 시각적 이득.** 첨부 시트는 축소 화면이다. 낮은 해상도에서 정점색만으로 돌 밑이 충분히 읽힐지, 텍스처 AO가 필요한지는 미확인이다. 같은 시점에서 원본·정점색·텍스처 시안 세 장을 비교해야 결정할 수 있다.

## 5. 대표에게 물어야 할 것

**체스 마을에 한해 11월 30일 계획의 ‘새 모델 없음’에 예외를 두고, 기존 흙 블록을 대체하는 외곽 지형 GLB 1개를 허용할 것인가?** 이 결정은 체스 외곽 교체에만 필요하다. 산호·건물·소품 감량, 기존 풀 재배치, 보카 청사진 경량화와 지면 재질 개선은 독립적으로 진행할 수 있다.