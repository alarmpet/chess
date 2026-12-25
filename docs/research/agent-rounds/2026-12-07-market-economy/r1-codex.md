## 1. 한 줄 판정

**섬에서 지불할 자원은 도토리와 공방 부품 두 개로 정한다.** 기존 일곱 중 곡물·빵은 과일·가공품과 한 창고에 묶고, 하트는 말의 성장 기록, 카드는 일꾼 명부, 별가루는 카드 진열대 전용으로 둔다. 새로 만드는 것은 과수원과 NPC 주문이며 새 통화는 없다. [FACTS.md:3–21](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/FACTS.md:3)

스타크래프트에서 가져올 구조는 기본 자원과 별도 산지 자원의 조합이다. 일본판 리니지M 가이드에서 가져올 구조는 같은 거래에서도 거래 대금과 등록 비용의 통화가 다르다는 점이다. 우리 게임에서는 **기본 건물은 도토리로, 상급 제작은 판을 끝내야 생기는 부품까지** 요구한다. 아래 제안의 가격·주기·봇 가정·목표는 모두 **시작값 추정**이다. [Blizzard 자원 가이드](https://news.blizzard.com/en-us/article/4488900/game-guide-resources) · [일본판 리니지M 거래소 가이드](https://appmedia.jp/lineagem/3411853)

## 2. 재화표

| 자원 | 들어오는 곳 | 쓰는 곳과 교환 방향 |
|---|---|---|
| 도토리 `v.coins` | 일반전 결과, 계약 정산, NPC 매입·주문, 일부 섬 특산물 | 섬의 건축·쇼핑·주문 제작에 사용. 곡물은 양방향 매매하되 매수가가 더 높다. 부품 직접 환전은 없다. |
| 공방 부품 `v.workshop.parts` | **공방 `produceParts` 한 곳**. 곡물 1과 작업 진도 1을 써서 부품 2 생산 | 상급 설비·가구·명소의 제작비. 완성품으로만 나가며 분해·환매는 없다. |
| 창고 재고 | 밭의 곡물, 과수원의 과일, 빵집의 빵·파이, 가공한 포도즙 | 음식·공방·주문에 사용. 원료→가공품은 한 방향. 곡물 외에는 NPC에 판매만 한다. |
| 하트 `v.hearts[말]` | MVP·쉼터·온천 등 | 해당 말의 외형 성장에 누적. 차감·환전 없음. |
| 카드 `col.cards` | 잡기·승리·빈손 위로 보상 등 | 도감에서 건물에 일꾼으로 배치. 합성은 상위 카드로 한 방향, 초과분 일부는 별가루로 한 방향. |
| 별가루 `col.dust` | 초과 희귀·영웅 카드 | 카드 진열대 확장 전용. 섬 자원으로 환전하지 않는다. |

현재 코뿔소 섬은 부품을 직접 준다. **공방을 유일한 산지로 만들려면 이 지급 경로까지 바꿔야 한다.** 코뿔소 특산물을 판당 작업 진도 0.5로 바꾸면 곡물과 선반 여유가 있을 때 장기 평균 부품 1개에 해당한다. 기존 보유 부품은 그대로 인정한다. [src/village/archipelago.js:14](D:/chess/src/village/archipelago.js:14) · [src/village/archipelago.js:103–113](D:/chess/src/village/archipelago.js:103) · [src/village/workshop.js:65–76](D:/chess/src/village/workshop.js:65) · [FACTS.md:6–12](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/FACTS.md:6)

## 3. 둘 다 필요 / 둘 중 하나

| 대상 | 제안 결제 규칙 |
|---|---|
| 기본 건물인 밭 | 첫 섬 도토리 20. 기존 여덟 건물의 기본 건축에는 부품을 붙이지 않는다. |
| 과수원 추가 포도덩굴 | 도토리 25 **또는** 부품 4. 첫 사과나무는 무료다. |
| 야외 소품인 벤치 | 도토리 15에 주문 구매 **또는** 부품 4로 제작. 같은 벤치가 보관함에 들어간다. |
| 실내 가구인 과일 진열장 | 도토리 25 **그리고** 부품 8. 만든 뒤 가구 주머니에서 배치한다. |
| 가공 설비인 포도 압착기 | 도토리 40 **그리고** 부품 6. 포도는 설비 없이도 판매할 수 있다. |
| 명소인 등대의 새 등실 장식 | 도토리 100 **그리고** 부품 12. 기존 등대의 장인·건축 조건과 이미 낸 비용은 보존한다. |

`buildingCost/startBuild`의 기존 숫자 반환 경로는 유지한다. 신규 품목은 결제안 배열로 두고 `craftProp`, `craftFurniture`, 신규 `plantTree`가 선택한 **한 안**의 잔액·자리·건축 예비금을 모두 검사한 뒤 한 번만 차감한다. 상급 전용품은 기존 도토리 매대의 추첨 목록에서도 제외해야 관문이 성립한다. [src/village/economy.js:389–408](D:/chess/src/village/economy.js:389) · [src/village/workshop.js:92–111](D:/chess/src/village/workshop.js:92) · [src/village/rooms.js:317–345](D:/chess/src/village/rooms.js:317) · [src/village/landmarks.js:25–55](D:/chess/src/village/landmarks.js:25)

## 4. 과수원과 농장

첫 사과나무는 밭이나 카드가 없어도 자라는 전용 화단에 둔다. 사과는 심은 뒤 **1판 새순 → 2판 꽃 → 3판 첫 열매**, 이후 2판마다 수확한다. 포도는 **1판 새순 → 3판 꽃 → 4판 첫 송이**, 이후 3판마다 수확한다. 기본 수확은 1개, 밭에 미어캣 농부가 입주해 있으면 2개다. 기존 입주자를 참조하므로 카드 한 장을 두 자리에 배치할 필요가 없다. 체스판에 잡기 흔적으로 생기는 장식 나무는 별개다. [src/village/workers.js:7–14](D:/chess/src/village/workers.js:7) · [src/village/economy.js:411–439](D:/chess/src/village/economy.js:411) · [FACTS.md:23–25](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/FACTS.md:23)

저장은 `v.orchard.plots[] = {species, age, ripeQty}`로 한다. 익은 열매는 딸 때까지 남고, 창고가 차면 나무에서 기다린다. `collectFruit`는 옮긴 수량만 차감하며 수확이 끝나야 다음 주기가 시작된다. 빵집은 예약한 사과 1+곡물 1로 파이 1, 압착기는 포도 2로 포도즙 1을 판 끝에 만든다. 가공은 설비당 판당 한 번이며 예약 재료는 기존 빵 생산과 장터 자동 판매보다 먼저 확보한다. [src/village/economy.js:233–265](D:/chess/src/village/economy.js:233)

## 5. NPC 시장과 차익 검산

품목의 기준가 `b`를 곡물 2, 빵 8, 사과 10, 포도 12, 파이 18, 포도즙 25로 둔다. 해초 섬은 사과, 판다 섬은 포도즙을 선호하는 식으로 테마마다 수요표를 둔다. `h`는 선호하면 2, 아니면 0이다. `s`는 직전 두 판 동안 그 섬 NPC에 판 해당 품목 수량으로 주문 납품도 포함한다. 현재 판의 호가는 고정하고 다음 정산에서 갱신한다. [src/village/archipelago.js:9–20](D:/chess/src/village/archipelago.js:9) · [src/village/economy.js:24–25](D:/chess/src/village/economy.js:24)

- **NPC 매입 단가** `P = floor(b × (10+h−min(2,s))/10)`. 사과 선호 섬에서 최근 판매가 0·1·2개 이상이면 각각 12·11·10도토리다.
- **주문**은 현재 생산 가능한 품목에서 한 건을 제시한다. 예를 들어 파이 2개의 납품가는 발주 시점의 `2 × min(P+1, floor(1.3b))`로 고정한다. 수락한 주문은 기한 없이 유지하고 완료한 다음 판에 새 주문을 연다. `v.market.order`에 ID·품목·수량·총액을 저장한다.
- **판당 시장 수입 예시.** 사과 선호 섬에서 첫 수확 이후 한 그루의 열매를 전부 즉시 판다고 가정한다. 농부를 둔 강한 봇은 `2개 × 10 / 2판 = 10`, 농부가 없는 약한 봇은 `1개 × 11 / 2판 = 5.5`도토리/판이다. 두 봇의 농부 조건을 맞추면 시장 수입도 같다. 승률 자체에는 가격 효과가 없다.
- **재판매 상한.** NPC 소매가는 `A = ceil(1.5b)`다. 섬·날짜·주문을 바꿔도 같은 품목 한 개의 차익은 `floor(1.3b)−A < 0`이다. 곡물은 3에 사서 최대 2에 판다. `buyGrain`과 기존 장터 자동 판매도 같은 가격표를 쓴다. 기존 빵과 신규 가공품은 이익을 낼 수 있지만 설비의 판당 처리량이 유한하다. 판을 추가하지 않으면 재가공 가능한 횟수도 늘지 않는다. [src/village/workshop.js:80–88](D:/chess/src/village/workshop.js:80) · [src/village/economy.js:242–265](D:/chess/src/village/economy.js:242)

## 6. 체스 보상과 약한 플레이어의 경로

일반전 기본 도토리는 승·무·패 **30·20·15**다. 카드를 켠 보상 대상 판에서는 잡기로 일꾼 카드를 모으고, 승리하면 사자 카드, 빈손으로 끝내면 위로 카드가 들어온다. 일반전에서 직접 체크메이트하면 마지막 칸에 깃발도 남는다. 계약전은 결과 도토리와 해당 미션·현상금·도장·퀘스트·반격 몫을 기존 정산으로 지급한다. 과수원은 일반 `settleGame`과 기권을 거른 `settleContractWork`에서 각각 한 번 자라게 한다. 계약 도토리를 지급하는 `settleContract`에서 다시 자라게 하면 안 된다. [src/village/economy.js:307–325](D:/chess/src/village/economy.js:307) · [src/village/economy.js:347–378](D:/chess/src/village/economy.js:347) · [src/cards/CardLayer.tsx:294–309](D:/chess/src/cards/CardLayer.tsx:294) · [src/cards/acornTally.js:16–24](D:/chess/src/cards/acornTally.js:16)

**가스 역할을 하는 부품의 판당 기대 수입**은 승률보다 모드와 곡물 공급으로 결정한다. 공방 수령 후, 특산물 전, 곡물·선반 여유 충분, 기권 없음으로 두자. 일반전 비율이 `q`면 장기 평균은 `2 × [q + 0.5(1−q)] = 1+q`개/판이다. 일반·계약을 절반씩 두면 승률 80%인 강한 봇과 30%인 약한 봇 **모두 1.5개/판**, 전패해도 같다. 반면 무승부 없는 일반전 기본 도토리 기대값은 각각 **27과 19.5/판**이다. 공방을 못 받았거나 곡물이 떨어지면 실제 부품 생산은 0일 수 있다. 첫 사과 수확을 공방보다 앞에 보장하는 이유다. [src/village/workshop.js:10–16](D:/chess/src/village/workshop.js:10) · [src/village/workshop.js:45–74](D:/chess/src/village/workshop.js:45) · [src/village/economy.js:12](D:/chess/src/village/economy.js:12)

## 7. 도토리의 끝없는 사용처

**내가 꾸민 장면을 영구 보관하는 전시 앨범**을 둔다. 첫 장은 무료, 이후 한 장마다 도토리 100으로 현재 배치·가구 색·직접 붙인 이름을 기록한다. 같은 방도 ‘사과 수확 잔치’, ‘겨울 찻집’처럼 다시 꾸며 별도 보관한다. 복원할 때는 보유 물품만 재배치해 가구 복제를 막는다. 장당 결제이고 유지비가 없어 쉬었다 돌아와도 전시는 남는다. 기존 봇에서 여덟 건물 이후 도토리가 매대 소품에 몰린 관측에 대응하는 선택형 지출이다. [FACTS.md:27–33](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/FACTS.md:27)

## 8. 봇으로 잴 것

| 지표 | 시작 목표 |
|---|---|
| 일반·계약 반반, 곡물 충분, 공방 수령 후 실제 부품/판 | 강·약 각각 1.45~1.55. 곡물 부족·선반 포화로 멈춘 판은 별도 집계 |
| 전패·무포획·농부 없음, 기본 사과 첫 수확 가능 시점 | 100%가 3번째 완주 직후 |
| 첫 섬 건물 여덟 완성, 기존 강한 봇 정책 | 중앙값 18~22판, p90 ≤24판. 기존 측정은 중앙값 19, p90 21 |
| 섬 이동·주문·재접속을 섞은 동일품 매매 | 왕복 순익 최댓값 ≤0, 동일 주문 중복 지급 0건 |
| 여덟 건물 이후 30판, 전시를 선택하는 꾸미기 봇 | 전시 지출이 같은 기간 총 도토리 수입의 20~40% |

기존 기준선은 강한 봇 40회의 결과다. 위 목표는 이번에 실행한 결과가 아니며, 사람 시험은 0명이다. [baseline-sim.txt:1–2](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/baseline-sim.txt:1) · [FACTS.md:33](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/FACTS.md:33)

## 9. 구현 순서와 단계별 측정

1. **저장 호환과 정산부터.** 키 `wildcrown.village.v1`와 내부 `v:2`를 유지한다. `sanitizeVillage`에서 기존 `fromV1` 처리 뒤 `orchard`, `produce`, `market`, `exhibits`의 누락분만 초기화한다. 곡물·빵은 창고 화면에서만 통합하고 기존 키를 유지한다. 카드 키와 `closePouch`도 유지한다. `startNewIsland`에서는 과수원·과일·수락 주문을 승계한다. **측정:** 구저장 로드→저장→재로드에서 기존 잔액·카드·가구·명소 불일치 0건. [src/village/economy.js:104–167](D:/chess/src/village/economy.js:104) · [src/village/economy.js:447–470](D:/chess/src/village/economy.js:447) · [src/cards/economy.js:173–179](D:/chess/src/cards/economy.js:173)
2. **첫 사과와 공방 결제.** 완주 시 과수원을 갱신하고, 공방·방에 두 가지 결제 규칙을 연결한다. **측정:** 전패 봇 첫 수확 3판.
3. **NPC 시장과 주문.** 결제 명령마다 같은 저장 키에 쓰기 잠금을 걸고 최신 상태를 다시 읽는다. 재고 차감·잔액 증가·주문 완료를 한 번에 저장한 뒤 성공을 표시한다. 기존 최근 20개 정산 ID의 한계를 보완해, 신규 생산은 시작 시 발급한 단조 증가 판 번호와 마지막 처리 번호로 재전송을 거른다. **측정:** 같은 납품·판 종료를 두 탭에서 반복해도 초과 지급 0건. [src/village/store.ts:5–15](D:/chess/src/village/store.ts:5) · [src/village/store.ts:53–69](D:/chess/src/village/store.ts:53) · [src/village/economy.js:307–312](D:/chess/src/village/economy.js:307)
4. **전시 앨범.** 전시 저장·미리보기·보유품 재배치를 연결한다. **측정:** 건물 완성 후 전시 지출 비중 20~40%.

## 10. 하지 않을 것과 가장 약한 결정

결제·유료 가속·실시간 성장·플레이어 간 거래·패배 차감·유지비·랭크 및 친구 대전 능력 보정은 도입하지 않는다. 외부 게임에서는 자원의 역할만 참고한다. [FACTS.md:35–40](D:/chess/docs/research/agent-rounds/2026-12-07-market-economy/FACTS.md:35)

**가장 약한 결정은 전시 한 장의 가격 100도토리다.** 전시를 사도록 만든 봇은 그 가격을 감당할 수 있는지만 보여 준다. 아이가 완성한 방을 직접 다시 열어 보고, 두 번째 장면도 남기고 싶어 하는지는 사람 시험에서 확인해야 한다.
