### 1. 한 줄 판정

**D — 섬을 ‘다음 체스판의 부탁을 받는 마을’로 만들자.** 체스에서 둔 수가 이미 섬에 남으므로, 지금 가장 값싸게 검증할 변화는 섬에서 다음 판의 목적을 보고 바로 두게 하는 것이다. [src/village/economy.js:362](D:/chess/src/village/economy.js:362) · [src/VillageView.tsx:503](D:/chess/src/VillageView.tsx:503)

### 2. 지금 이어지는가

**예. 세계관과 판의 결과는 이어진다.** 해와 달 두 왕국은 같은 여섯 동물을 쓰고, 체스판 섬 바로 아래 투명 돔에 수중 마을이 있다. 일반 판을 끝내면 기보가 나무·깃발·MVP 하트와 건물 의뢰 결과로 남는다. 기본 왕관 계약전에서도 기권하지 않고 끝내면 내 수가 섬의 발자국이 되고, 짓던 건물이 열리며 일꾼이 수확한다. [docs/PLAN.md:93](D:/chess/docs/PLAN.md:93) · [docs/PLAN.md:141](D:/chess/docs/PLAN.md:141) · [아틀란티스 계획:5](D:/chess/docs/plans/2026-11-05-atlantis-village-plan.md:5) · [src/village/economy.js:304](D:/chess/src/village/economy.js:304) · [src/village/economy.js:366](D:/chess/src/village/economy.js:366)

**반대 방향도 일부 이어진다.** 섬에서 돌아오면 해안선과 말 외형이 바뀐다. 건물은 “다음 판에 이 동물을 잡아 주세요”라고 부탁하고, 기념물을 누르면 그 수를 판에서 다시 볼 수도 있다. 다만 기본 계약전은 건물 의뢰를 정산하지 않고, 섬의 ‘두러 가기’는 섬을 닫는다. 11월 기록의 “돌아오는 길이 없다”는 말은 지금은 **기본 모드에서 섬의 부탁을 받아 새 판을 시작하는 길이 비어 있다**고 좁혀 읽는 게 정확하다. [FACTS.md:23](D:/chess/docs/research/agent-rounds/2026-12-04-meta-direction/FACTS.md:23) · [src/App.tsx:153](D:/chess/src/App.tsx:153) · [src/VillageView.tsx:503](D:/chess/src/VillageView.tsx:503) · [src/VillageView.tsx:532](D:/chess/src/VillageView.tsx:532) · [src/VillageView.tsx:549](D:/chess/src/VillageView.tsx:549) · [src/village/economy.js:358](D:/chess/src/village/economy.js:358)

외부 사례도 두 선택을 구분하는 데 도움이 된다. *Royal Match*는 레벨에서 얻은 별로 성을 꾸민다. *Gems of War* 4.5는 지도에서 다음 왕국을 누르면 어느 퀘스트를 끝내야 열리는지 보여 줬다. 여기서 가져올 설계는 **다음에 할 일을 장소에서 읽을 수 있게 하는 것**이다. 어느 구조가 더 오래 붙잡는지는 이번 조사에서 비교 자료를 찾지 못했고, 우리 게임의 사람 시험도 0명이다. [Dream Games 공식 도움말](https://dreamgames.helpshift.com/hc/en/3-royal-match/faq/3-how-do-i-play-royal-match/) · [Gems of War 공식 4.5 기록](https://gemsofwar.com/?p=18931) · [FACTS-external.md:52](D:/chess/docs/research/agent-rounds/2026-12-04-meta-direction/FACTS-external.md:52) · [docs/STATUS.md:248](D:/chess/docs/STATUS.md:248)

### 3. 고른 안의 모양

1. **한 판을 끝낸다.** 결과창에 이번 판에서 실제로 생긴 일 하나를 보여 준다. 예를 들어 “짓던 집이 열렸어요”를 누르면 그 집으로 내려간다.
2. **섬에서 결과를 확인한다.** 내 말이 지나간 발자국을 보고, 원하면 집에 들어가 가구 하나를 놓는다. 출항은 꾸미기를 건너뛰어도 가능하다.
3. **마을에서 다음 부탁을 읽는다.** 기본 계약 모드라면 주민이 ‘오늘의 계약’에 실제로 들어 있는 표적을 보여 준다. 클래식에서 건물 의뢰가 있으면 “다음 판에 캥거루를 잡아 주세요”처럼 그 부탁을 보여 준다. 한 번에 목표 하나만 내민다.
4. **‘이 판 두기’를 누른다.** 미리 본 목표로 1인 판을 시작한다. 오늘의 계약을 이미 뒀다면 누르기 전에 ‘다시 두기 · 연습’이라고 표시한다. [src/rules/dailyContract.js:33](D:/chess/src/rules/dailyContract.js:33) · [src/rules/dailyContract.js:108](D:/chess/src/rules/dailyContract.js:108)

### 4. 세계관 문장

**해와 달의 동물들이 사자 왕관을 걸고 체스판에서 한 판을 두면, 그 발자국은 판 아래 바닷속 섬의 길이 되고, 길 끝에 사는 주민이 다음 판의 부탁을 건넨다.**

### 5. 버릴 것 · 합칠 것과 구현 범위

| 자리 | 지금 코드로 가능한 일과 필요한 변경 |
|---|---|
| 군도 | 해초 섬에서 동물 섬을 거쳐 왕관 섬에 닿는 일곱 섬이 이미 있다. 기존 지도를 쓴다. **C를 미루는 구체적 이유**는 현재 다음 섬으로 가면 건물을 비우고 방 가구를 주머니로 옮기기 때문이다. 한 판으로 영토를 얻고 같은 수도를 계속 꾸미려면 무엇을 보존할지부터 다시 설계해야 한다. [src/village/archipelago.js:19](D:/chess/src/village/archipelago.js:19) · [src/village/archipelago.js:63](D:/chess/src/village/archipelago.js:63) · [src/village/economy.js:438](D:/chess/src/village/economy.js:438) |
| 정산과 방 | 일반 판은 `settleGame`, 계약전은 기존 `settleContract`와 `settleContractWork`가 한 번씩 맡는다. 계약 종료 화면이 이미 받은 `harvest`·`opened`를 섬 요약에도 전달하는 것이 변경점이다. 라이벌은 소품을 두고 가는 방문객으로 두고, 방은 기존 가구 배치와 어울림 점수를 쓴다. [src/village/store.ts:53](D:/chess/src/village/store.ts:53) · [src/App.tsx:111](D:/chess/src/App.tsx:111) · [src/village/economy.js:648](D:/chess/src/village/economy.js:648) · [src/village/rooms.js:171](D:/chess/src/village/rooms.js:171) · [src/village/rooms.js:216](D:/chess/src/village/rooms.js:216) |
| 부탁과 출항 | 섬 첫 화면의 ‘두러 가기’와 별도 의뢰 안내를 **목표 하나와 시작 버튼 하나**로 합친다. 일반 판의 의뢰는 기존처럼 기보에서 정산한다. 기본 모드는 `dailyState().set`으로 목표를 읽고 기존 `startDaily()`를 호출한다. 계약 승패와 날짜·반수별 AI 시드는 기존 함수가 맡는다. 새 재화·경험치·의뢰 보상은 0개다. [src/VillageView.tsx:503](D:/chess/src/VillageView.tsx:503) · [src/village/economy.js:289](D:/chess/src/village/economy.js:289) · [src/rules/contractGame.js:68](D:/chess/src/rules/contractGame.js:68) · [src/rules/dailyContract.js:33](D:/chess/src/rules/dailyContract.js:33) · [src/wizardChessEngine.js:7631](D:/chess/src/wizardChessEngine.js:7631) |
| 랭크·친구·AI 회귀 | 섬 출항은 1인용에서만 노출한다. 온라인 방에서는 기존 ‘체스로’로 진행 중인 대국에 돌아간다. 엔진에서도 1인 모드 검사와 중단 확인을 통과한 요청만 시작한다. 섬 데이터를 대전 메시지·승패 판정·AI 입력에 넣지 않는다. 구현 뒤에는 같은 날짜·같은 수순의 메뉴 출발과 섬 출발을 대조하고, 기존 `test/fixtures/ai-golden*.json` 두 묶음을 재기록 없이 재생해 불일치 0건을 확인한다. [src/wizardChessEngine.js:1703](D:/chess/src/wizardChessEngine.js:1703) · [src/wizardChessEngine.js:5683](D:/chess/src/wizardChessEngine.js:5683) · [src/net/matchCore.js:108](D:/chess/src/net/matchCore.js:108) · [test/aiGolden.test.mjs:11](D:/chess/test/aiGolden.test.mjs:11) · [전체 재생 시험:10](D:/chess/test/slow/ai-golden-full.test.mjs:10) |

### 6. 틀릴 수 있는 곳 셋과 재는 방법

| 틀릴 수 있는 판단 | 판정을 바꿀 시험 |
|---|---|
| 어린이가 발자국과 부탁을 보면 양방향 연결을 이해한다. | **사람 시험.** 첫 판 직후 설명 없이 “섬에서 무엇이 달라졌어?”, 출항 직전 “다음 판에서 뭘 하면 돼?”를 묻는다. 두 답을 따로 기록한다. 버튼만 찾고 원인을 설명하지 못하면 문구와 화면 위치를 고친다. |
| 다음 부탁만으로 한 판 더 둘 이유가 충분하다. | **사람 시험.** 같은 보상·같은 체스 난이도로 A, D, 손실 없는 C 시제품을 무작위 배정한다. 자유 플레이에서 자발적으로 두 번째 판을 시작한 비율과 멈춘 이유를 본다. C에서만 재출항이 늘고 아이들이 목적지도 설명하면 C를 다시 고른다. |
| 출항을 붙여도 섬의 성장 속도와 판의 공정성이 보존된다. | **봇 시뮬.** 동일 저장·날짜·수순으로 메뉴 출발과 섬 출발을 짝지어 AI 응수, 수확, 완공, 기권·중복 종료 정산을 비교한다. 차이가 하나라도 나면 원인을 고친다. 기존 ‘보통 168판’은 봇의 군도 완주 참고값으로만 쓴다. [docs/STATUS.md:221](D:/chess/docs/STATUS.md:221) |

### 7. 하지 않을 것

**B의 병력 양성, 오프라인 침략, 영토 상실, 유료 방어는 도입하지 않는다.** 앞선 설계가 지적한 비용은 구체적이다. 별도 전투력은 어린이에게 체스말 자체가 강해졌다고 읽힐 수 있고, 접속하지 않은 동안의 손실은 섬을 지키려고 돌아오게 한다. D에서 시험하려는 동기는 주민의 부탁을 보고 스스로 한 판 더 두는지다. [발자국 마을 계획:30](D:/chess/docs/plans/2026-10-30-footprint-village-plan.md:30)

### 8. 가장 약한 결정

**주민이 건넬 첫 부탁으로 ‘오늘의 계약’을 택한 점**이다. 구현은 작지만 같은 날에는 어느 섬에서든 같은 계약이 나온다. 주민을 눌러도 메뉴를 다시 연 것처럼 느껴질 수 있다. 사람 시험에서 아이가 다음 판의 표적은 기억하면서 “왜 이 섬에서 출발했어?”에는 답하지 못한다면, 군도를 늘리기 전에 이미 자기 건물과 연결된 클래식 의뢰부터 시험하겠다. 이번 판정은 저장소와 공개 원문을 읽어 내렸으며 게임·봇·테스트는 실행하지 않았다. [src/rules/dailyContract.js:21](D:/chess/src/rules/dailyContract.js:21) · [src/village/economy.js:289](D:/chess/src/village/economy.js:289)
