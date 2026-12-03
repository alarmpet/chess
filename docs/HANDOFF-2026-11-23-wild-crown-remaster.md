# WILD CROWN 리마스터 인수인계

2026-11-23 · `D:/chess`

왕관 계약전의 슬롯과 HUD, 섬 위 체스판, 동물 기물 여섯 종의 기본·성장 외형, 일반 타격과 계약 결정타를 개편했다. 제작 빌드의 브라우저 검증까지 마쳤다. 다음 확인은 연결된 Galaxy Z Flip5에서 최신 빌드를 플레이하는 것과 외부 중계로 친구 대전을 연결하는 것이다.

작업은 `feat/phase-0a-pack-manifest`의 `54ea3cc` 이후 로컬 작업 트리에 있다. 이번 리마스터는 커밋·푸시·배포하지 않았다. 작업 트리에는 앞선 라운드의 QA 캡처 변경도 섞여 있다. 변경을 옮길 때 코드·에셋·QA를 `git status --short`와 `git diff`로 확인한다. 저장소 규칙과 기존 작업 상태는 [CLAUDE.md](../CLAUDE.md)와 [STATUS.md](STATUS.md)에 있다.

## 적용한 작업

| 영역 | 적용 내용 | 근거 |
| --- | --- | --- |
| 레퍼런스와 설계 | 22.55초 레퍼런스에서 공격 예고, 주 형상, 타점, 여운의 순서와 소리 강약을 프레임별로 분석했다. WILD CROWN 원화와 실제 체스의 수·타점·보석을 기준으로 연출을 설계했다. | [공격 연출 계획](plans/2026-11-22-attack-direction-plan.md) · [ImageGen 콘셉트](plans/2026-11-22-attack-direction-concept.png) |
| 슬롯과 UI | 황동·청록·나무 슬롯과 320×320 초상 5개를 적용했다. 당기기·건너뛰기·잠금·다시 돌리기의 버튼과 포커스를 정리했다. 계약·소환 HUD, 결과창, 메뉴, 카드 도감, 마을에 공통 색과 표면을 적용했다. | [화면 개편 계획](plans/2026-11-22-diorama-upgrade-plan.md) · [슬롯과 화면 QA](qa/2026-11-22-diorama/README.md) |
| 체스판과 섬 | Blender로 구운 월넛 나뭇결을 둥근 Three.js 보드 테두리에 입혔다. 왕국별 조명과 받침 색, 수평선 안개를 조정했다. | [데스크톱 보드](qa/2026-11-22-diorama/desk-board.jpg) · [모바일 뷰포트](qa/2026-11-22-diorama/phone-board.jpg) |
| 기본 3D 기물 | ImageGen 원화 → 로컬 TRELLIS → Blender 메시 감량·리깅·클립·왕국색 순으로 미어캣 폰, 캥거루 나이트, 판다 비숍, 코뿔소 룩, 호랑이 퀸, 사자 킹을 교체했다. 게임용 12개와 제작용 6개를 적용했다. 사자의 `Roar`와 미어캣의 `Lookout`을 유지했다. | [호랑이 퀸 제작](qa/2026-11-23-tiger-queen/README.md) · [기본 기물 전체 QA](qa/2026-11-23-animal-cast/README.md) |
| 성장 외형 | 자람·의젓함 체형과 휴지 자세를 종마다 조정했다. 동작의 위치 키를 보정하고, 의젓함 표면에 별빛 점과 발광 텍스처를 구웠다. 성장 3단계에 게임용 36개와 제작용 18개를 적용했다. | [성장 외형과 렌더](qa/2026-11-23-growth-looks/README.md) · [54개 GLB 검증](qa/2026-11-23-growth-looks/asset-checks.json) |
| 일반 타격과 수 결과 | 여섯 종의 잡기 문양과 Web Audio 타격음을 적용했다. 체크는 위협 칸 표시, 메이트는 왕관 인장과 다시보기, 승급은 고른 기물의 인장과 상승음으로 구분했다. 터치·펜은 손을 뗄 때 오디오를 활성화한다. | [타격·체크·메이트·승급 QA](qa/2026-11-23-combat-effects/README.md) · [실제 플레이 GIF](qa/2026-11-23-combat-effects/combat-effects.gif) |
| 계약전 결정타 | 미어캣의 발자국과 별, 판다의 옥빛 잎, 코뿔소의 균열, 사자의 갈기 충격파를 추가했다. 호랑이의 발톱과 캥거루의 번개까지 여섯 종을 검증했다. 마지막 보석 이동과 착지음 → 사자 포효 → `왕관 완성`과 보상 순으로 재생한다. | [결정타 QA](qa/2026-11-23-final-finishers/README.md) · [26초 실제 플레이 영상 · 무음](qa/2026-11-23-final-finishers/finishers.mp4) |

## 변경 지점

| 작업할 부분 | 코드와 에셋 |
| --- | --- |
| UI와 재질 | [App.tsx](../src/App.tsx), [styles.css](../src/styles.css), [slotMachine.js](../src/fx/slotMachine.js), [contractHud.js](../src/fx/contractHud.js), [summonHud.js](../src/fx/summonHud.js), [horizonIsland.js](../src/fx/horizonIsland.js). [슬롯 초상](../public/packs/legend/slot/)과 [월넛 PNG](../public/packs/legend/board-walnut.png)는 전설 팩에 있다. [보드 텍스처 생성](../tools/bake_board_wood.py) |
| 타격과 사운드 | [signatureFx.js](../src/fx/signatureFx.js), [impactTier.js](../src/fx/impactTier.js), [recipes.js](../src/audio/recipes.js), [sfx.js](../src/audio/sfx.js). 수·잡기·결과 이벤트 연결은 [wizardChessEngine.js](../src/wizardChessEngine.js)에 있다. |
| 계약 승리 연출 | [fxLadder.js](../src/fx/fxLadder.js)의 `contractMoveCue()`가 연출 단계와 실제 보석 증가량을 계산한다. [finisherFx.js](../src/fx/finisherFx.js)는 기존 렌더 메시 4개를 공유한다. HUD로 보낼 수 없는 마지막 보석은 판 위 왕관으로 보낸다. 모션 줄이기에서는 큰 연출을 생략하고, 효과 끄기나 새 판 등 전환 시 `clearFinisherFx()`가 예약과 결과창 대기를 정리한다. |
| 기물 로딩과 제작 | 모델·역할·클립 계약은 [pack.json](../public/packs/legend/pack.json)이다. 기본 파일은 `<species>.glb`, `<species>_w.glb`, `<species>_b.glb`다. 성장 단계는 `_s2`, `_s3`, `_s4`를 왕국 접미사 앞에 붙인다. [기본 후보 생성](../tools/prepare_legend_piece.py) · [성장 빌드](../tools/build_looks.py) · [성장 리그](../tools/grow_legend_piece.py) · [클립 보존](../tools/growth_clip_data.py) · [에셋 크레딧](../CREDITS.md) |

## 빌드와 검증을 재현하기

`D:/chess`에서 실행한다. 제작 빌드가 필요하면 `npm run build`가 끝난 뒤 프리뷰를 연다. 빌드가 `dist/`를 다시 쓰는 동안 실행 중인 브라우저에서 지연 로딩 청크가 404를 반환할 수 있다.

```powershell
npm run lint
npm test
npm run test:slow
npm run gate:assets
npm run build
npm run gate:bundle
npm run gate:drawcalls
npm run gate:drawcalls:village
```

- 이번 검증은 빠른 테스트 **415개**, 느린 테스트 **1개(300판)**, 타입 검사, 제작 빌드, 에셋·번들·체스·마을 드로우콜 게이트를 통과했다. 에셋은 GLB 125개, 합계 101,416KB였다. 번들 게이트의 첫 화면 JS와 CSS는 각각 gzip 395KB와 11.9KB였다. [CI 명령](../.github/workflows/ci.yml) · [결정타 QA](qa/2026-11-23-final-finishers/README.md)
- 슬롯 회귀 **22/22**, 타격·체크·메이트·승급 등 **11개**, 결정타 **6개**와 모션 줄이기·효과 끄기 **2개**를 브라우저에서 확인했다. 터치 검증은 데스크톱 Chrome의 390×844 에뮬레이션으로 진행했다. 결정타 본 검증은 최대 86콜, 영상 캡처는 최대 92콜이었다. 체스 상한은 100콜이다. 마을은 건물 8채에서 121/150콜을 기록했다. 마을 게이트가 초기 로딩 중 버튼을 누르던 문제도 수정했다. [슬롯 결과](qa/2026-11-22-diorama/result-slot-flow.json) · [일반 전투 결과](qa/2026-11-23-combat-effects/browser-result.json) · [결정타 결과](qa/2026-11-23-final-finishers/result.json) · [드로우콜 게이트](../tools/drawcall_gate.mjs)
- 성장 GLB는 양 진영에서 36개가 로드됐고 높이와 공격 클립을 확인했다. Android 브라우저에서는 아직 재지 않았다. 데스크톱의 렌더 로그에 섬 셰이더 `f_islandEdge` 초기화 경고 2건이 있었다. [성장 로드 기록](qa/2026-11-23-growth-looks/web-result.json)
- 되감기로 17반수를 15반수로 되돌렸을 때 예약 효과와 HUD 요소가 0이었다. `BroadcastChannel`을 사용한 로컬 친선 대전은 `e4 d5 exd5 Qxd5`, 손님 탭 새로고침 복귀, 기권 결과까지 동기화했다. [회귀 기록](qa/2026-11-23-final-finishers/regression.json)

### 결정타 한 수 재현

`npm run preview`로 시작한 뒤 이 PC의 브라우저에서 `http://127.0.0.1:3000/?lab=contract`를 연다. `3012`는 검증 당시 별도로 띄웠던 PC 프리뷰 포트다. 아래 저장 주입은 **비어 있는 테스트 브라우저 프로필**에서 실행한다. 페이지가 다시 열리면 흑 미어캣으로 `b5`에서 `a4`를 눌러 `bxa4`를 실행한다.

```javascript
const moves = 'd2d4 b8c6 g1f3 e7e6 b1c3 g8f6 e2e4 d7d5 e4e5 f6e4 c3e4 d5e4 f1b5 d8d5 b5a4 b7b5 h1f1'
  .split(' ').map((move) => ({ from: move.slice(0, 2), to: move.slice(2) }));
localStorage.setItem('wildcrown.resume.v1', JSON.stringify({
  v: 1, gameId: 24125, color: 'b', rivalId: null, moves, contract: 'p3nb'
}));
localStorage.setItem('wildcrown.contract.v1', JSON.stringify({
  v: 1, on: true, games: 6, win: 0, loss: 0, draw: 0, byReason: {},
  last: null, rung: 2, lossRun: 0, practice: 1, pot: 0
}));
location.reload();
```

`window.wizardChess.debugHistory()`에서 마지막 수가 `bxa4`, `debugLadder()`에서 `last.step`이 4인지 본다. `fx.lastProof`의 `launchedAt`, `landedAt`, `roaredAt` 순서와 `debugSounds().recent`의 `gemLand`를 확인한다. 폰 터치 좌표가 필요하면 `debugSquareClient(r, c)`의 CSS 좌표와 실제 터치 좌표를 함께 확인한다. 이 PC에는 여섯 전체 국면과 해당 검증 스크립트가 `D:/tmp/wildcrown-finishers/fixtures.json`과 `verify.mjs`에 남아 있다. 저장소에 보존한 증거는 [결정타 QA 폴더](qa/2026-11-23-final-finishers/)에 있다.

### 모델 후보 만들기

Blender 5.2와 로컬 TRELLIS를 사용한다. 같은 PC의 스킬은 `C:/Users/petbl/.codex/skills/wild-crown-character-pipeline/SKILL.md`다. 리마스터 원화는 [원화 폴더](concepts/remaster-2026-11-23/)와 [호랑이 모델링 원화](plans/2026-11-22-tiger-queen-model-reference.png)에 있다.

```powershell
python tools/prepare_legend_piece.py tiger --raw D:/tmp/cast/tiger-raw.glb --work D:/tmp/cast/candidates
python tools/build_looks.py tiger --remaster-growth D:/tmp/cast/tiger-growth
```

첫 명령의 원본 경로는 보유한 TRELLIS GLB로 바꾼다. 두 번째 명령은 현재 팩의 기본 호랑이에서 성장 GLB 9개를 작업 폴더에 만든다. 종 이름을 생략하면 기본 여섯 종을 처리한다. 앞·옆·뒤와 걷기·공격·피격, 본 이름, 클립 타이밍, 바닥 접지를 확인한 뒤 단계별 파일을 교체한다. 교체 전 기본 기물과 성장 기물의 백업은 이 PC의 `D:/tmp/wildcrown-cast-2026-11-23/before`와 `D:/tmp/wildcrown-growth-2026-11-23/before`에 있다. [기본 모델 제작 로그](qa/2026-11-23-animal-cast/candidate-assets.json) · [성장 재현 기록](qa/2026-11-23-growth-looks/README.md)

## 이어서 할 작업

1. **Galaxy Z Flip5 실기기.** USB 디버깅에서 `adb get-state`가 `device`를 반환했고, 모델 `SM-F731N`, Android 17, Chrome 158을 확인했다. 자동 승인 검토에서 USB 포트 연결과 Wi‑Fi 테스트 서버 실행을 차단해 최신 `dist/`를 폰 Chrome에서 열지 못했다. 접근 가능한 테스트 빌드가 준비되면 한 손 터치로 슬롯 잠금·선택, 보통 잡기, 결정타의 HUD 착지와 포효, 첫 터치 소리, 모션 줄이기, 성장 모델 로딩을 확인한다. 과거 실기기에서 캔버스와 주소창 높이 차이로 탭 좌표가 어긋난 사례가 있다. [이전 실기기 기록](qa/2026-11-05-phone.md)
2. **외부 친구 대전.** 현재 설정된 Supabase Realtime 호스트는 서로 다른 Chrome 프로필에서 `ERR_NAME_NOT_RESOLVED`를 반환했다. 시스템 DNS와 `1.1.1.1`에서도 이름 조회가 실패했다. 정상 중계 주소가 확보되면 별도 브라우저 또는 두 기기에서 초대 링크, 양쪽 잡기, 재접속, 기권 결과를 확인한다. 전송 설정은 [transport.js](../src/net/transport.js)의 `VITE_WC_REALTIME_URL`과 `VITE_WC_REALTIME_KEY`로 들어간다. [대전 회귀 기록](qa/2026-11-23-final-finishers/regression.json)
3. **사람 플레이 비교.** 계획서에 적힌 타점·승리 이유의 이해도와 반복 플레이의 시각 피로는 사람을 대상으로 재 보지 않았다. 여섯 결정타 영상과 고정 국면을 비교에 쓸 수 있다. [검증 기준](plans/2026-11-22-attack-direction-plan.md#6-합격표)
