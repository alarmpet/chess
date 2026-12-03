## 1. 지금 코드에서 모드를 나타내는 방식

현재는 하나의 `mode` 값이 아니라 서로 다른 상태의 조합이다.

| 구분 | 현재 표현 | 한 선택값으로 묶을 때 |
|---|---|---|
| 선호 규칙 | 계약전 저장값 `wildcrown.contract.v1`의 `on`; 기본값은 켬. `?lab=contract`, `?lab=classic`이 접속 중 이를 덮어쓴다 (`src/rules/contractGame.js:161`, `src/rules/contractGame.js:163`, `src/wizardChessEngine.js:1343`, `src/wizardChessEngine.js:1347`). | 기존 `on=false/true`를 각각 클래식/하이브리드로 옮기는 저장값 이관이 필요하다. |
| 소환전 | `?lab=summon`에서 만든 상수 `summonLab`; `wildcrown.summon.v1`은 선호 모드가 아니라 시험 판수·레버 기록이다 (`src/wizardChessEngine.js:1344`, `src/wizardChessEngine.js:1346`, `src/rules/summonGame.js:111`, `src/rules/summonGame.js:112`). | URL 시험 스위치와 저장 선호값을 구별하고, 새 판에 적용할 **선호 모드**와 진행 중 판의 **확정 모드**를 따로 둬야 한다. |
| 진행 중 규칙 | 계약전은 `contract` 세트, 소환전은 `summonArmy`·`summonState`, 혼자/친구 대전은 별도 `gameMode`로 판단한다 (`src/wizardChessEngine.js:1349`, `src/wizardChessEngine.js:1350`, `src/wizardChessEngine.js:1437`, `src/wizardChessEngine.js:7895`). | `gameMode`는 대전 상대 구분으로 남기고, 판을 열 때 확정한 규칙값으로 배치·판정·AI·보상을 분기한다. 메뉴 변경이 진행 중 판의 규칙을 바꾸지 않게 한다. |
| 메뉴 | 「놀이 방식」은 계약전 켬/끔 단추이며 `setContractLab`이 저장한다 (`src/App.tsx:290`, `src/App.tsx:291`, `src/App.tsx:108`, `src/wizardChessEngine.js:7811`, `src/wizardChessEngine.js:7815`). | 단추와 엔진 API를 세 선택값으로 바꾸고, 오늘의 계약 단추는 하이브리드에서만 노출한다 (`src/App.tsx:294`, `src/wizardChessEngine.js:1579`). |

판 시작의 실제 분기는 소환전 배치 `src/wizardChessEngine.js:4020`, 계약 세트 선정 `src/wizardChessEngine.js:4048`, 오늘의 계약 선정 `src/wizardChessEngine.js:4053`에 흩어져 있다. 선택값을 도입할 때 이 세 곳과 판 시작 사건의 `contract` 불리언(`src/wizardChessEngine.js:3990`)을 함께 바꿔야 카드 층도 규칙을 식별한다.

## 2. 소환전을 시험 스위치 밖으로 꺼낼 때

가장 먼저 고칠 것은 **판 기록의 정체성과 재생**이다. `resume.v1`은 표준 시작판에서 수 목록만 재생하고, 소환 군단·증원·레버를 저장하지 않는다 (`src/rules/resume.js:18`, `src/rules/resume.js:24`, `src/rules/resume.js:62`, `src/rules/resume.js:63`). 소환전은 저장과 되돌리기를 막아 두었다 (`src/wizardChessEngine.js:4297`, `src/wizardChessEngine.js:4282`). 더구나 시작할 때 기존 저장판을 모드 구별 없이 읽는다. 기존 클래식/계약 저장판이 있는 채 `?lab=summon`으로 들어가면 소환판을 차린 뒤 그 저장판을 복원할 수 있는 경로다 (`src/wizardChessEngine.js:8636`, `src/wizardChessEngine.js:8643`, `src/wizardChessEngine.js:8644`). 저장판에 확정 모드·군단·반수별 증원 기록을 넣고, 오래된 `v1` 판은 원래 규칙으로 재생해야 한다. 증원 후 `syncRefereeFromBoard()`가 심판을 다시 적재하는 경로도 있어, 단순 수 목록만 늘리는 것으로는 부족하다 (`src/wizardChessEngine.js:1421`, `src/wizardChessEngine.js:2490`, `src/rules/referee.js:102`).

계획서 §5의 일곱 항목을 현재 코드와 대조하면 다음과 같다.

| 항목 | 1단계 상태와 남은 일 |
|---|---|
| ① 이어 하기·되돌리기 | **남음.** 둘 다 차단됐다 (`src/wizardChessEngine.js:4282`, `src/wizardChessEngine.js:4297`). |
| ② 드로우콜 게이트 | **남음.** 게이트는 `?lab=classic`으로 열고 기물 32개를 요구한다. 소환전 중반 증원 장면을 별도로 재야 한다 (`tools/drawcall_gate.mjs:84`, `tools/drawcall_gate.mjs:119`). |
| ③ 중반 레버 중 AI 보류 | **부분 해결.** 예약 함수는 `summonBusy`를 본다. 그러나 첫 수 슬롯 보류는 여전히 `!moveHistory.length` 조건이고, 예약 타이머·AI 답 적용·직접 수 실행에는 공통 `summonBusy` 검사가 없다 (`src/wizardChessEngine.js:5754`, `src/wizardChessEngine.js:5755`, `src/wizardChessEngine.js:5614`, `src/wizardChessEngine.js:5763`, `src/wizardChessEngine.js:5605`, `src/wizardChessEngine.js:4681`). |
| ④ `debugBusy` | **남음.** 여기에 `summonBusy`가 없다. 현재 전용 검증 스크립트가 `debugSummon().busy`를 추가 확인해 우회한다 (`src/wizardChessEngine.js:7673`, `docs/qa/2026-11-21-summon-lab/verify-summon.mjs:61`). |
| ⑤ 증원 중 입력 잠금 | **부분 해결.** 판 탭은 막고, 레버 중 `summonBusy`도 세운다. 엔진의 직접 수 실행 입구까지 같은 잠금을 적용해야 한다 (`src/wizardChessEngine.js:6901`, `src/wizardChessEngine.js:1400`, `src/wizardChessEngine.js:4681`). |
| ⑥ 기물 얹기·심판 동기화 | **구현됐으나 규칙 보존은 남음.** 증원 말 생성과 심판 적재가 있다. 칸만으로 FEN을 만들면 앙파상 정보는 `-`가 된다 (`src/wizardChessEngine.js:1408`, `src/wizardChessEngine.js:1421`, `src/rules/referee.js:21`). |
| ⑦ 3D 기계의 첫 화면 비용 | **1단계에서는 회피.** 소환 HUD는 동적 import의 DOM 화면이다. 3D 기계를 추가한다면 첫 화면 번들·드로우콜을 다시 재야 한다 (`src/wizardChessEngine.js:1359`, `src/fx/summonHud.js:10`, `tools/drawcall_gate.mjs:119`). |

다른 연결점도 공개 전에 정책과 구현이 필요하다.

- **오늘의 계약·친구 대전:** 오늘의 계약은 계약 세트와 날짜별 AI 시드를 전제로 하며 `contractLab`에서만 시작한다 (`src/rules/dailyContract.js:34`, `src/rules/dailyContract.js:41`, `src/wizardChessEngine.js:1579`). 친구 대전은 표준 수 목록으로 방을 복원하고 수만 전송한다 (`src/wizardChessEngine.js:7893`, `src/wizardChessEngine.js:7901`, `src/wizardChessEngine.js:4828`). 소환전을 친구 대전으로 열려면 군단·레버·증원을 양쪽에 동기화하는 별도 규약이 필요하다.
- **카드·도토리·실력:** 현재 소환전은 종료 보고를 바로 빠져나가 `gamefinished`와 `contractfinished`를 보내지 않는다 (`src/wizardChessEngine.js:974`, `src/wizardChessEngine.js:1007`, `src/wizardChessEngine.js:1012`). 따라서 카드 주머니 마감과 마을 정산 경로가 없다 (`src/cards/CardLayer.tsx:299`, `src/cards/CardLayer.tsx:334`, `src/App.tsx:88`, `src/App.tsx:93`). 자유 대국의 실력 점수는 `gamefinished`를 듣고 갱신하므로, 종료 사건을 단순 재사용하면 소환전이 그 점수에 섞인다 (`src/RivalLadder.tsx:77`, `src/RivalLadder.tsx:92`). 모드별 종료 사건 또는 명시적 모드 필터와 보상 정책을 먼저 정해야 한다. 긴 기권 경로도 `finishSummon`을 부르지 않아 시험 기록의 완료 수와 어긋날 수 있다 (`src/wizardChessEngine.js:7433`, `src/wizardChessEngine.js:7454`, `src/wizardChessEngine.js:1429`).
- **검증:** 1단계 화면 기록은 데스크·폰의 판 차리기, 레버, 판 끝을 검증했다고 적는다. 검증 스크립트 자체는 `?lab=summon`에 고정돼 있고, 계획서의 사람 시험 통과 조건은 아직 측정되지 않았다 (`docs/qa/2026-11-21-summon-lab.md:34`, `docs/qa/2026-11-21-summon-lab.md:51`, `docs/qa/2026-11-21-summon-lab/verify-summon.mjs:11`).

## 3. “빠르기”를 재는 봇 시뮬

`sim.mjs`는 `need`·`layout`·레버 방식·게이지·반수 상한을 인자로 받고, 승패 이유, 무승부, 반수 중앙값과 p90, 첫 잡기, 레버·증원 횟수, 실행 초를 낸다 (`docs/research/2026-11-21-summon-sim/sim.mjs:14`, `docs/research/2026-11-21-summon-sim/sim.mjs:20`, `docs/research/2026-11-21-summon-sim/sim.mjs:176`, `docs/research/2026-11-21-summon-sim/sim.mjs:184`, `docs/research/2026-11-21-summon-sim/sim.mjs:189`). 군단 크기는 현재 말 다섯으로 고정이고, AI는 제품 코드가 아닌 `proto/ai.js` 사본이다 (`docs/research/2026-11-21-summon-sim/sim.mjs:11`, `docs/research/2026-11-21-summon-sim/sim.mjs:23`, `docs/research/2026-11-21-summon-sim/README.md:3`). **사람의 생각 시간, 실제 한 판 분수, 릴·이동·결정타 연출 시간은 이 시뮬로 알 수 없다.** 제품의 군단 릴은 1.5초, 레버 릴은 1초로 별도 구현돼 있다 (`src/fx/summonHud.js:7`, `src/fx/summonHud.js:8`).

제안하는 측정 순서는 다음과 같다.

1. 현재 제품 규칙을 기준군으로 고정하고, 같은 AI·색 교환·복수 시드에서 **시작 배치 `near/far` × 보석 2/3 × 상한 32/48**을 먼저 비교한다. 군단별 중앙값뿐 아니라 p90, 첫 잡기, 상한 종료율, 무승부율, 레버 횟수를 함께 낸다. 기존 실행기는 배치·보석을 훑지만 상한은 48로 고정해 돌린다 (`docs/research/2026-11-21-summon-sim/run.mjs:14`, `docs/research/2026-11-21-summon-sim/sim.mjs:20`).
2. **군단 크기 3/5/7**은 새 배치·군단 생성 규칙을 명시한 뒤 별도 비교한다. 크기만 바꾸며 말 종류와 전력을 함께 바꾸면 원인을 구별할 수 없으므로, 각 군단의 구성과 대칭성을 결과에 기록한다. 현재 제품 군단은 다섯 마리로 고정돼 있다 (`src/rules/summonGame.js:12`, `src/rules/summonGame.js:39`).
3. 통과 조건 후보는 *동일 조건의 기존 소환전보다 반수 중앙값과 p90이 모두 줄 것*, *상한 종료·무승부가 늘지 않을 것*, *첫 잡기와 판당 레버 횟수가 지나치게 줄지 않을 것*이다. 클래식·계약전과의 반수 비교는 같은 봇·같은 측정 정의의 기준군을 받은 뒤에만 판단한다. 화면에서 `gamestarted`부터 종료까지 걸린 실제 시간도 별도로 기록해야 한다 (`src/wizardChessEngine.js:3990`, `src/wizardChessEngine.js:6672`).
4. 실행 시간은 현재 기록의 **8,400판에 약 4분 30초, 20프로세스**를 기준으로 어림한다 (`docs/research/2026-11-21-summon-sim/README.md:21`, `docs/research/2026-11-21-summon-sim/README.md:82`, `docs/research/2026-11-21-summon-sim/run.mjs:34`). 위 후보의 첫 축소 실험은 같은 PC에서 수분 단위로 예상하지만, 군단 크기가 탐색량을 바꾸므로 실제 실행 초를 각 실험 결과에 남긴다.

## 4. PR 순서

| 순서 | 스토리와 각 측정 |
|---|---|
| PR 1: 시뮬 | ① 매개변수·군단 크기 확장 → 기준군과 동일 설정 재현 검사. ② 배치·보석·상한·크기 실험 → 반수 중앙값·p90·종료 이유 보고. |
| PR 2: 모드 상태 | ① 단일 선택값과 기존 `contract.on` 이관 → 기존 저장값별 새로고침 결과 검사. ② 진행 중 판의 모드 고정, 오늘의 계약·친구 대전 경계 → 각 전환 뒤 배치·규칙 검사. |
| PR 3: 판 무결성 | ① 군단·증원·레버를 포함한 이어 하기 → 새로고침 전후 FEN·잡기 수 일치. ② 되돌리기와 심판 정보 복원 → 증원 전후 합법 수·앙파상 회귀 검사. ③ 레버 중 입력·AI 잠금 → 릴 도는 동안 0수, 끝난 뒤 정상 1수 검사. |
| PR 4: 정산과 게이트 | ① 모드별 카드·도토리·실력 종료 처리 → 판당 정산 정확히 한 번, 다른 모드 점수 불변 검사. ② 기권·세션 기록 → 끝난 판과 버린 판의 기록 일치. ③ 소환전 드로우콜 장면과 데스크·폰 검증 → 중반 레버와 착지의 드로우콜·GPU 시간·입력 차단 기록. |

## 5. 하지 말아야 할 구현 넷

1. `classicOn`·`contractOn`·`summonOn` 같은 독립 불리언 세 개로 규칙을 표현하지 않는다. 현재도 `contractLab`과 `summonLab`의 상호 배제가 별도 코드에 의존한다 (`src/wizardChessEngine.js:1346`, `src/wizardChessEngine.js:1347`).
2. 기존 `wildcrown.contract.v1.on`을 무시하고 새 기본값만 저장하지 않는다. 이미 메뉴 선택이 그 키에 남는다 (`src/wizardChessEngine.js:7815`).
3. 소환전 결과를 그대로 `gamefinished`로 보내지 않는다. 그 사건은 마을 정산·카드 마감·자유 대국 실력 갱신을 함께 작동시킨다 (`src/App.tsx:88`, `src/cards/CardLayer.tsx:335`, `src/RivalLadder.tsx:92`).
4. 수 목록만으로 소환전을 이어 하게 만들거나, DOM 탭 잠금만 믿고 공개하지 않는다. 증원은 심판을 다시 적재하며 직접 수 실행 경로에는 `summonBusy` 검사가 없다 (`src/wizardChessEngine.js:1421`, `src/rules/resume.js:63`, `src/wizardChessEngine.js:4681`).

**가장 약한 주장:** 축소 봇 실험이 “수분 단위”라는 실행 시간 어림이다. 같은 PC에서 제안한 실험 한 묶음을 실행해 셀별 `sec`와 전체 경과 시간을 기록하면 확인할 수 있다 (`docs/research/2026-11-21-summon-sim/sim.mjs:189`).
