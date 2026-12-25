## 1. 맡은 게임 해부

다른 축인 Islands & Trains의 무목표 샌드박스(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:51`)와 달리, 맡은 세 게임은 **방·물건·액자 배치 자체가 서사와 주인의 흔적을 들려주는 구조**다.

### Momento
- **(a) 핵심 고리 한 줄:** 어린 시절 꿈의 장난감을 고르는 작은 결정으로 시작해, 방마다 배경과 주제가 바뀌는 공간에서 물건을 만지고 구석구석 뒤지며 추억의 물건을 들고 어른이 된다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:33-34`, `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:39`).
- **(b) 화면 · 카메라 · 그림 구성:** 손으로 그린 2D(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:40`). `refs/3.webp`에서 초록 벽 전체에 크고 작은 액자가 걸려 있고, 깬 방은 방 내부 그림이 선명하며 안 깬 방은 흐린 유리로 가려져 있고 노란 덩굴이 액자 사이를 잇는다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:42-44`). `refs/3.webp`의 열린 액자 테두리 바깥 작은 선반에는 책 · 작은 액자 · 로켓 모형 · 인형 같은 그 방의 대표 소품이 하나씩 얹혀 있다.
- **(c) 플레이어를 붙잡는 장치 하나:** 물건 선택이 일회성 장식으로 끝나지 않고 평생의 이야기 길과 새 결말로 이어지며, 이야기 모드에서 모은 물건·가구를 창작 모드에서 다시 꾸미는 데 쓴다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:36-38`).
- **(d) 우리 게임에 맞지 않는 것 하나:** 끝에서 처음으로 돌아가 다른 결말을 보는 분기 회차 서사(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:37`). 우리 게임은 체스 한 판이 끝나면 7개 군도와 기념물이 누적되는 구조(`src/village/archipelago.js:2-5`, `src/village/keepsakes.js:3-4`)라 회차 초기화·서사 분기와 맞지 않는다.

### Urban Jungle
- **(a) 핵심 고리 한 줄:** 물 주기·벌레 관리·타이머 없이 작은 아파트의 여러 자리에 식물을 옮겨 놓아 아늑함과 모양이 가장 좋은 배치를 찾고, 그 결과로 새 식물을 연다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:64-66`).
- **(b) 화면 · 카메라 · 그림 구성:** 벽 두 면을 잘라 낸 단면 방을 비스듬히 위에서 보는 파스텔 톤 3/4 구도이며 복층 방도 있다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:70-72`). `refs/5.webp`에서는 창가·벽난로·식탁·소파 옆 등 가구 위와 바닥에 화분이 촘촘하고 바깥에 생울타리·이웃집이 살짝 보인다. `refs/7.webp`의 어두운 복층 방에서는 침대 옆 램프·스탠드·액자 조명이 따뜻한 빛의 초점을 만들고 캣타워·가습기가 놓여 있다.
- **(c) 플레이어를 붙잡는 장치 하나:** 실패·유지보수 압박 없이 「어디에 두면 더 아늑한가」를 옮겨 보며 푸는 부드러운 자리 퍼즐과, 등·가습기·고양이 쓰다듬기 같은 즉각적인 만지기 반응(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:65-68`).
- **(d) 우리 게임에 맞지 않는 것 하나:** 벽 두 면을 잘라 낸 실내 복층 단면 방 자체(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:71-72`). 우리 섬은 바다 밑 돔 안 8×8 야외 디오라마(`src/village/islandScene.ts:603-629`)이며, 별도 실내 방 씬을 추가하면 새 진행 축과 드로우콜 상한(`CONSTRAINTS.md:24`)에 부딪친다.

### Fairytale Furnishing
- **(a) 핵심 고리 한 줄:** 공주의 탑·영웅의 오두막·마녀의 집 같은 동화 인물의 빈 집에 가구와 물건을 놓아 주인이 누구인지 드러내고, 꾸미면 새 물건과 다음 칸이 열린다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:76-78`).
- **(b) 화면 · 카메라 · 그림 구성:** `refs/6.webp`에서 앞면을 잘라 낸 2층 저택(인형의 집 단면) 정면 구도로 방 여섯이 한 화면에 보이며, 왼쪽 세로에 원형 가구 종류 단추만 한 줄로 서 있다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:83-85`). `refs/6.webp`의 각 방은 벽지·바닥(체크무늬 주방, 왕좌 홀, 스테인드글라스 식당 등)과 천장 조명이 달라 방의 용도와 주인이 즉시 읽힌다.
- **(c) 플레이어를 붙잡는 장치 하나:** 서두름이나 어려운 과제 없이 주인의 정체성을 가구로 채워 넣고, 이미 연 칸에도 언제든 다시 들어가 다른 스타일로 고칠 수 있는 무부담 재꾸미기(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:79-80`).
- **(d) 우리 게임에 맞지 않는 것 하나:** 목표·점수 없이 빈 집만 채우는 단독 샌드박스 진행과 AI 생성 배경 그림(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:80`, `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:82`). 우리 게임은 체스 판 끝 보상이 섬을 돌리는 시계(`src/village/economy.js:30`)이고, 생성 이미지는 게임 텍스처로 직접 쓰지 않는 규칙(`docs/plans/2026-12-03-island-decor-quality-plan.md:47`, `docs/plans/2026-12-03-island-decor-quality-plan.md:108`)이 있다.

---

## 2. 재해석 제안 (최대 4개)

### 제안 1. 어울림 자리 미리보기와 만지는 소품
- **어느 게임의 어떤 방식을 → 우리 무엇으로 바꾸나:** Urban Jungle의 「물 주기·타이머 없이 여러 자리를 바꿔 보며 아늑한 자리를 찾아 새 식물을 여는 배치 퍼즐 + 등·가습기 만지기」(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:65-68`)를, 우리 섬의 **소품 배치(`placeProp`) + 기존 꾸밈 점수(`decorScore` → 매대 레벨 해금) + 3D 소품 탭 반응**으로 바꾼다.
  - 새 점수·새 재화 없이, 소품 8종(`PROPS`)이 체스판에서 생긴 **발자국 길(`villageTiles`) · 나무(`v.map.trees`) · 건물 문 앞(+z 이웃) · 입주자 영향권(`influenceSquares`)** 과 맞닿으면 기존 `decorScore`에 어울림 가점(예: +5)을 더한다. (`src/village/zones.js:2`의 구역 강제 없음 원칙과 충돌하지 않게 구역 조건은 쓰지 않고, 플레이어가 만든 체스·건물 배치만 본다.)
  - 소품을 들었을 때 기존 2색 오버레이(`setOverlay`)로 놓을 수 있는 칸(노랑)과 어울림 보너스 칸(연두)을 함께 비춘다. 어울리지 않는 칸에도 자유롭게 놓을 수 있고 언제든 `storeProp`으로 회수해 옮겨 볼 수 있다.
  - 놓인 소품을 탭하면 등불(`lantern`)은 불빛 켜기/끄기, 분수(`fountain`)는 기존 버블 효과(`burstBubbles`)로 물보라가 튀는 만지기 반응을 준다.
- **플레이어가 한 판 끝에 섬에서 보는 것(순서):**
  1. 판 끝 보상으로 도토리·방문 선물 소품을 받고 섬에 들어온다.
  2. 보관함에서 소품을 선택하면 섬 8×8 바닥에 빈 칸(노랑)과 어울림 칸(연두 — 예: 방금 밟힌 길 옆의 등불 자리, 입주자 영향권 안의 꽃밭 자리)이 뜬다.
  3. 연두 칸에 소품을 놓으면 꾸밈 점수 칩(`#village-decor`)이 기본점 + 어울림 가점만큼 오르고, 임계치에 닿으면 매대 레벨이 올라 새 상위 소품 확률이 열린다.
  4. 놓인 등불·분수를 다시 누르면 빛·물보라가 반응하고 기존 소품 카드(`#village-prop`)가 뜬다.
- **기존 코드/계획과의 연결:**
  - 현재 위치 무관 합산: `src/village/economy.js:727-741` (`DECOR_POINTS`, `decorScore`, `scoreLevel`, `shelfLevel`)
  - 소품 배치·회수: `src/village/economy.js:600-617` (`placeProp`, `storeProp`), 발자국·나무: `src/village/roster.js:84-88`, `src/village/roster.js:114-124`, 영향권: `src/village/economy.js:72-87` (`influenceSquares`)
  - 배치 중 오버레이: `src/VillageView.tsx:285-295`, 2색 오버레이 엔진: `src/village/islandScene.ts:2225-2244` (`setOverlay`)
  - 소품 탭·등불·버블 재사용: `src/VillageView.tsx:161-163`, `src/VillageView.tsx:476-485`, `src/village/islandScene.ts:971-988`, `src/village/islandScene.ts:1825-1846` (`burstBubbles`)
  - 기존 계획 충돌: 없음(구역 강제 없음 `src/village/zones.js:2`, 새 진행 축 금지 `docs/plans/2026-11-30-keepsake-decision.md:8` 모두 준수).
- **측정 하나:** 봇 시뮬레이션(기존 경제 시뮬 방식): 무작위 칸에 소품을 놓는 봇 vs 어울림 칸 우선 배치 봇이 매대 Lv.2~Lv.5(`SCORE_LEVELS`)에 도달하는 판 수 차이 측정 + 브라우저 캡처(소품 선택 시 2색 오버레이, 분수·등불 탭 반응).
- **드로우콜 · 번들 · 작업량 짐작:**
  - 드로우콜: **+0 추정**(기존 `overlay` · `burstMesh` · `glows` 재사용. 재 보지 않았다).
  - 번들: 첫 화면 JS +0KB(어울림 판정 순수 함수를 `src/village/` 지연 조각에 두고 `VillageView.tsx`에서만 호출. 지연 조각 +2~3KB 추정, 재 보지 않았다).
  - 작업량: PR 1개(스토리 3개: 어울림 규칙·테스트 / 2색 미리보기 / 등불·분수 만지기 반응), 약 1일.
- **가장 약한 곳 하나:** 지금 소품 외형(`makeOldDecor`, `src/village/islandScene.ts:966-1014`)이 기본 도형이라, 자리를 맞춰 놓아도 「아늑해졌다」는 시각 보상이 약할 수 있다(화질 계획 C5 전이 소품과 맞물려야 체감이 커진다).

---

### 제안 2. 주인을 보여 주는 마당 소품 (일꾼 계획 W2/V2 보완)
- **어느 게임의 어떤 방식을 → 우리 무엇으로 바꾸나:** Fairytale Furnishing의 「빈 집에 가구·물건을 놓아 주인이 어떤 인물인지 한눈에 보여 주는 방식」(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:76`)을, 우리 섬의 **건물 입주(`moveIn`) 시 자동 배치되는 동물 직업별 마당 소품**으로 바꾼다.
  - 현재 건물에 입주하면 영웅 등급(`tenantRarity === 3`)일 때만 지붕 위에 팔면체 별이 돌 뿐(`src/village/islandScene.ts:1094-1099`), 어떤 동물이 주인인지 건물 외관에 드러나지 않는다. 업그레이드 부품(`src/village/upgrades.js:7-11`)도 모든 건물에 동일한 3종만 붙는다.
  - 일꾼 계획 W2의 「일꾼 손 도구(V2)」(`docs/plans/2026-12-03-worker-island-plan.md:76`)를 건물 마당으로 보태어, 6종 동물 직업(`src/village/workers.js:7-14` `JOBS`)에 맞는 정점 색 저폴리 마당 소품 1개씩(농부 당근 상자 · 배달부 우체통 · 정원사 대나무 화분 · 건축가 목재 더미 · 반장 도면대 · 촌장 작은 깃대)을 기존 업그레이드 부품이 쓰지 않는 건물 앞 빈 모서리에 놓는다. 입주(`moveIn`)하면 즉시 나타나고 내보내기(`moveOut`)하면 사라진다.
- **플레이어가 한 판 끝에 섬에서 보는 것(순서):**
  1. 잡은 말로 새 동물 카드를 얻어 섬에 들어온다.
  2. 빈 건물(예: 빵집)을 눌러 입주 패널(`#village-panel`)에서 캥거루 카드를 고른다(`moveIn`).
  3. 건물 앞 빈 모서리에 우체통이 즉시 놓여, 일꾼이 걸어 나가 자리를 비워도 건물만 보고 「캥거루 배달부가 사는 빵집」임이 드러난다.
  4. 다른 동물로 바꾸면 마당 소품도 새 주인의 직업 소품으로 바뀐다.
- **기존 코드/계획과의 연결:**
  - 입주·퇴거 규칙: `src/village/economy.js:407-417` (`moveIn`, `moveOut`), 입주 UI: `src/VillageView.tsx:757-800`
  - 동물 6종 직업표: `src/village/workers.js:7-14` (`JOBS`)
  - 건물 부품 배치 좌표·로더 패턴: `src/village/upgrades.js:7-11` (`UPGRADE_PARTS`), `src/village/islandScene.ts:1053-1083` (`drawUpgradeParts`), 건물 그리기: `src/village/islandScene.ts:1085-1122` (`placeBuilding`)
  - 드로우콜 절감 병합 패턴: `src/village/islandScene.ts:1500-1539` (`mergeGeometries` 정점 색 한 메시)
  - **기존 계획과의 충돌 명시:** 새 저폴리 모델 6개가 필요해 `docs/plans/2026-11-30-keepsake-decision.md:69`의 「새 모델 없음」과 부딪치지만, 12-03 대표 결재 `p-20261203T214124-3cf2ef`로 섬 한정 새 모델이 승인되어 있다(`docs/plans/2026-12-03-island-decor-quality-plan.md:132`). 일꾼 계획 W2(콜 +12~20 추정, `docs/plans/2026-12-03-worker-island-plan.md:112`)와 예산이 겹치므로, 마당 소품 6종을 `keepsakes` 방식처럼 정점 색 한 메시로 합쳐 **총 +1콜**로 묶어야 한다.
- **측정 하나:** LLM 대리 시험(블라인드 캡처): 기본 섬 카메라에서 입주자 동물을 잠시 숨긴 건물 6채 그림을 보여 주고, 3명 중 몇 명이 마당 소품만으로 건물 주인 직업(농부·배달부·정원사 등)을 맞추는지 측정 + `npm run gate:drawcalls:village` ≤150 확인.
- **드로우콜 · 번들 · 작업량 짐작:**
  - 드로우콜: `mergeGeometries` 정점 색 한 메시 적용 시 **+1콜 추정**(종류별 `InstancedMesh`면 최대 +6콜. 재 보지 않았다).
  - 번들: 첫 화면 JS +0KB(섬 지연 조각 +1~2KB, GLB 6개는 `public/packs/legend/isle/` 정적 자산. 재 보지 않았다).
  - 작업량: PR 1개(스토리 3개: Blender 헤드리스 소품 6종 생성 / `upgrades.js`급 순수 매핑·테스트 / `islandScene.ts` 병합 렌더), 약 1~1.5일.
- **가장 약한 곳 하나:** `UPGRADE_PARTS` 3종(`planter` · `shed` · `banner`)이 이미 건물 둘레 세 모서리를 쓰므로(`src/village/upgrades.js:8-10`), 3단계 업그레이드 건물에서 네 번째 모서리(`-x, -z` 쪽)는 기본 카메라 뒤쪽에 가려 잘 안 보일 위험이 있다(실제 배치 좌표는 캡처로 확인 필요).

---

### 제안 3. 군도 기억 액자 벽과 지난 섬 다시 꾸미기
- **어느 게임의 어떤 방식을 → 우리 무엇으로 바꾸나:** Momento의 「초록 벽에 걸린 액자 하나하나가 방 한 칸이고, 깬 방은 선명한 그림 + 테두리 선반의 대표 물건, 안 깬 방은 흐린 유리, 덩굴이 액자를 잇는 진행 벽 + 창작 모드 재꾸미기」(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:38`, `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:42-44`, `refs/3.webp`)와 Fairytale Furnishing의 「연 칸에 언제든 다시 들어가 다른 스타일로 고치기」(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:79`)를, 우리 **군도 지도(`#arch-panel`) + 지난 섬 보기(`viewing`) + 기념물 보존**으로 바꾼다.
  - 현재 저장소에는 누락이 둘 있다: ① `archiveIsland` (`src/village/archipelago.js:62-73`)와 `sanitizeArch` (`src/village/archipelago.js:34-40`)가 `built` · `decor`만 저장하고 `v.keep`(기념물)을 저장하지 않으며, 지난 섬 보기(`src/VillageView.tsx:620`)도 기념물을 비운 채 그린다. ② `PHOTOS_MAX`가 6이라(`src/village/store.ts:25`) 7번째 왕관 섬 사진이 첫 섬 사진을 밀어낸다.
  - 이를 고치며 군도 지도 모달(`#arch-panel`)을 **7섬 액자 벽**으로 재구성한다: 끝낸 섬은 스냅샷 사진이 꽉 찬 액자 + 아래 모서리에 그 섬의 대표 기념물(가장 값진 잡기 아이콘·좌표)이 선반 배지로 얹히고, 안 간 섬은 흐린 유리 실루엣, 섬과 섬 사이는 물결·해초 줄(SVG)로 잇는다.
  - 끝낸 섬의 「보기」(`src/VillageView.tsx:617-622`)에서 건물 경제·특산물(`giveSpecialties`)은 건드리지 않은 채, **소품 배치·회수(`placeProp`/`storeProp`)와 그 섬 기념물의 「그 수 다시 보기」(`replayKeepsake`)만** 열어 준다.
  - 추가로 다음 섬으로 떠날 때(`startNewIsland`), 지금 섬의 기념물 중 플레이어가 고른 **대표 추억 1개**만 새 섬에 「지난 섬에서 들고 온 기념물」로 함께 가져가게 한다(Momento의 「추억 물건을 들고 다음 시기로 간다」 `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:33`).
- **플레이어가 한 판 끝에 섬에서 보는 것(순서):**
  1. 8번째 건물을 완성하고 군도 지도(`#village-map`)를 연다.
  2. 방금 끝낸 섬이 선명한 스냅샷 액자로 걸리고, 액자 아래 선반에 그 섬의 대표 기념물 배지가 꽂히며, 물결 줄이 다음 후보 섬(흐린 유리 액자들)으로 이어진다.
  3. 다음 섬으로 떠나기 전 가져갈 추억 기념물 1개를 골라 새 섬으로 이동하면, 새 섬 첫 화면에 지난 섬에서 들고 온 기념물 1개가 서 있다.
  4. 나중에 언제든 군도 벽에서 지난 섬 액자를 눌러 들어가, 보관함 소품을 옮겨 꾸미거나 그 섬 기념물의 「그 수 다시 보기」를 재생한다.
- **기존 코드/계획과의 연결:**
  - 군도 아카이브·위생 검사: `src/village/archipelago.js:30-42` (`sanitizeArch`), `src/village/archipelago.js:62-73` (`archiveIsland`), `src/village/archipelago.js:99-111` (`giveSpecialties`)
  - 새 섬 시작 시 `v.keep` 정리·이월 지점: `src/village/economy.js:433-452` (`startNewIsland`)
  - 스냅샷 상한 6→7: `src/village/store.ts:25` (`PHOTOS_MAX`), `src/village/store.ts:35-37` (`addIslandPhoto`)
  - 군도 UI · 읽기 전용 잠금 해제 지점: `src/VillageView.tsx:156`, `src/VillageView.tsx:197`, `src/VillageView.tsx:203`, `src/VillageView.tsx:567-632`, 스타일: `src/village/archipelago.css:4-17`
  - 기존 계획 충돌: 없음(새 진행 축을 만들지 않고 기존 군도 7섬 + 기념물 + 보관함 소품을 연결). 단, 지난 섬에서 회수한 소품이 현재 섬 보관함(`v.stash`)과 공유되므로 `decorScore`가 현재 섬 기준인지 지난 섬은 장식 전용인지 경계를 분명히 해야 한다(지난 섬 재꾸미기는 `decorScore`·경제에 영향 없음으로 고정).
- **측정 하나:** 단위 테스트 + 브라우저 캡처: ① 해초 섬 완성 → 대표 기념물 1개 이월 → 지난 섬 `arch.done[0].keep` 보존 및 스냅샷 7장 유지 검증 테스트 ② 지난 섬 재입장 후 소품 이동 · `replayKeepsake` 동작 및 경제 수치(`coins` · `gifts`) 불변 브라우저 확인.
- **드로우콜 · 번들 · 작업량 짐작:**
  - 드로우콜: **+0**(3D 장면 추가 없음, 순수 DOM/CSS 및 기존 `islandScene.ts` 재사용. 재 보지 않았다).
  - 번들: 첫 화면 JS +0KB(`VillageView.tsx` · `archipelago.css` 지연 조각에 +2~4KB 추정. 단, `localStorage`의 `wildcrown.islands.v1` 사진이 6→7장이 되어 저장 용량이 약 1장분 증가 — 재 보지 않았다).
  - 작업량: PR 1개(스토리 3개: `archipelago.js`/`startNewIsland` 기념물 보존·이월 + `PHOTOS_MAX=7` / 액자 벽 CSS·SVG 연결선 / 지난 섬 소품 재꾸미기·기념물 재생), 약 1.5일.
- **가장 약한 곳 하나:** 군도 첫 완성까지 20~26판(`src/village/economy.js:576`)이 걸리므로, 초반 1~10판 플레이어는 이 액자 벽과 지난 섬 재꾸미기를 바로 만나지 못한다.

---

### 제안 4. 기념물 한 수 발자국 빛길과 일꾼 흔적 카드 (일꾼 계획 W3 보완)
- **어느 게임의 어떤 방식을 → 우리 무엇으로 바꾸나:** Momento의 「만지는 세계 · 방 구석구석을 눌러 보기보다 많은 이야기와 숨은 단서를 여는 방식」(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:34`, `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:39`)을, 우리 섬의 **기념물 탭 시 출발 칸(`from`)→잡은 칸(`to`) 빛길 표시 + 일꾼 흔적(W3) 통합 검사**로 바꾼다.
  - 현재 기념물 데이터에는 `from` · `to` · `piece` · `kind` 가 이미 다 들어 있지만(`src/village/keepsakes.js:39`, `src/village/keepsakes.js:91`), 기념물을 탭했을 때 `src/VillageView.tsx:166`은 잡은 칸 하나(`at`)만 칠하고 출발 칸과 이동 궤적을 보여 주지 않는다.
  - 기념물을 탭하면 기존 `setOverlay`로 출발 칸(`m.from`)과 이동 경로 칸을 노랑, 잡은 칸(`m.to`)을 흰색으로 잇고, 그 수를 둔 동물(`m.piece`)과 같은 종의 `actors`가 섬에 있으면 그 칸 쪽으로 고개를 돌리며 `Cheer` + `burstBubbles`로 반응한다.
  - 나아가 일꾼 계획 W3에서 고급 일꾼이 영향 칸에 남기는 「직업의 흔적(판다가 심은 꽃 · 코뿔소가 깐 길)」(`docs/plans/2026-12-03-worker-island-plan.md:55`)은 현재 계획상 판 끝 3초 표시 후 사라져(`docs/plans/2026-12-03-worker-island-plan.md:68`) 나중에 눌러 봐도 누가 남겼는지 모른다. 흔적 칸도 기념물과 같은 탭 검사로 연결해, 누르면 일꾼 집 칸(`origin`) ↔ 흔적 칸을 잇고 누가 몇 판째에 남긴 흔적인지 카드에 보여 준다.
- **플레이어가 한 판 끝에 섬에서 보는 것(순서):**
  1. 판 끝 알림을 눌러 섬에 들어오면 카메라가 방금 선 기념물 칸으로 다가간다(`focus`).
  2. 기념물을 누르면 섬 8×8 바닥 위에 「어느 칸에서 출발해 어느 칸을 잡았는지」 2색 발자국 빛길이 깔리고, 섬의 같은 동물 일꾼이 반응하며, 기념물 카드와 「그 수 다시 보기 ▶」 단추가 뜬다.
  3. W3 구현 뒤에는 고급 일꾼이 남긴 꽃·길 칸을 눌러도 어느 건물 일꾼이 남긴 흔적인지 같은 빛길과 카드로 바로 읽힌다.
- **기존 코드/계획과의 연결:**
  - `from` · `to` 저장 필드: `src/village/keepsakes.js:39`, `src/village/keepsakes.js:91`, 카드 글: `src/village/keepsakeText.js:15-26`
  - 현재 1칸만 밝히는 탭 처리: `src/VillageView.tsx:164-166`, 카드 UI: `src/VillageView.tsx:449-475`
  - 3색 오버레이 및 `actors` 환호·버블: `src/village/islandScene.ts:1866-1874`, `src/village/islandScene.ts:2225-2244` (`setOverlay`)
  - 일꾼 계획 W3 측정과 직접 연결: `docs/plans/2026-12-03-worker-island-plan.md:55`, `docs/plans/2026-12-03-worker-island-plan.md:68`, `docs/plans/2026-12-03-worker-island-plan.md:128` (W3 LLM 대리 시험 「이 꽃은 왜 여기 생겼나?」)
  - 기존 계획 충돌: 없음. 일꾼 계획 W3의 「3초 뒤 사라지는 표시」 약점을 보완한다.
- **측정 하나:** LLM 대리 시험(기념물 결정 문서 `docs/plans/2026-11-30-keepsake-decision.md:67` 및 일꾼 계획 `docs/plans/2026-12-03-worker-island-plan.md:128` 항목 재사용): 기념물/흔적 칸을 탭한 섬 캡처를 처음 보는 역할 3명에게 보여 주고, 몇 명이 「어디에서 어디로 잡은 수 / 어느 일꾼이 심은 흔적」인지 정확히 답하는지 측정.
- **드로우콜 · 번들 · 작업량 짐작:**
  - 드로우콜: **+0**(기존 `overlay` · `actors` · `burstMesh` 재사용. 재 보지 않았다).
  - 번들: 첫 화면 JS +0KB(섬 지연 조각 +1KB 미만 추정. 재 보지 않았다).
  - 작업량: 기념물 빛길·동물 반응만 먼저 넣으면 PR 1개(스토리 2개), 반나절~1일. 일꾼 흔적 연동은 W3 PR에 포함.
- **가장 약한 곳 하나:** 잡은 칸이 건물에 막혀 옆 칸으로 밀려난 기념물(`moved: true`, `src/village/keepsakes.js:87`, `src/village/keepsakes.js:102`)은 서 있는 칸(`k.sq`)과 실제 잡은 칸(`m.at`)이 달라 빛길 끝점과 기념물 위치가 어긋나 헷갈릴 수 있다(서 있는 칸과 실제 잡은 칸의 시각 구분이 필요).

---

## 3. 하지 말아야 할 것 (최대 4개)

1. **건물 내부 단면 방 · 인형의 집 뷰를 따로 만들기 (Urban Jungle · Fairytale Furnishing 직수입 금지)**
   - **이유:** 두 게임은 벽을 잘라 낸 실내 단면이 핵심 화면이지만(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:71-72`, `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:84`), 우리 섬은 8×8 야외 돔 디오라마(`src/village/islandScene.ts:603-629`)다. 건물마다 실내 방과 실내 가구 세트를 따로 만들면 「새 진행 축을 늘리지 않는다」는 결정(`docs/plans/2026-11-30-keepsake-decision.md:8`)을 정면으로 깨고, 드로우콜(≤150)과 전체 JS 번들(533/600KB) 예산(`CONSTRAINTS.md:14`, `CONSTRAINTS.md:24`)을 압박한다.
2. **분기 엔딩 · 회차 초기화 서사 넣기 (Momento 직수입 금지)**
   - **이유:** Momento는 끝에서 처음으로 돌아가 다른 결말과 이야기 길을 보는 구조지만(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:36-37`), 우리 게임은 체스 한 판마다 군도와 기념물이 지워지지 않고 쌓이는 구조다(`src/village/keepsakes.js:3-4`, `src/village/archipelago.js:2-5`). 서사 분기·초기화를 넣으면 축적감이 깨지고 긴 텍스트·분기 작성 부담만 커진다.
3. **물 주기 · 청소 · 시들기 · 어울림 감점 같은 유지보수/벌칙 규칙 넣기**
   - **이유:** Urban Jungle이 700건 90% 매우 긍정을 받은 바탕에 「물 주기 · 벌레 관리 · 타이머 없음」이 있고(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:62`, `docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:66`), Fairytale Furnishing도 「서두르게 하거나 어려운 과제를 주지 않는다」(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:80`). 우리 원칙 역시 「판 끝이 시계, 접속 안 해도 손해 없음」(`src/village/economy.js:30`, `src/village/economy.js:633`, `docs/plans/2026-12-03-worker-island-plan.md:116`)이므로 어울림 자리는 반드시 **선택적 가점**이어야지 감점·배치 금지로 만들면 안 된다.
4. **AI 생성 배경 이미지를 섬·군도 화면 에셋으로 직접 넣기 (Fairytale Furnishing 방식 금지)**
   - **이유:** Fairytale Furnishing은 배경 그림에 AI를 썼지만(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:82`), 우리 화질 계획(`docs/plans/2026-12-03-island-decor-quality-plan.md:47`, `docs/plans/2026-12-03-island-decor-quality-plan.md:108`)은 약관·워터마크 문제로 생성 이미지를 게임 텍스처로 직접 쓰지 않는다. 군도 액자 벽도 AI 일러스트 대신 기존 `island.current?.photo()` (`src/VillageView.tsx:581`)와 `IslandPic` (`src/VillageView.tsx:27-51`)을 써야 한다.

---

## 4. 셋 중 하나만 먼저 한다면 무엇, 왜

**제안 1 「어울림 자리 미리보기와 만지는 소품」을 가장 먼저 한다.**

1. **초반부터 모든 플레이어가 매 판 끝마다 겪는다:** 제안 3(군도 액자 벽)은 첫 섬을 완성하는 20~26판 뒤에야 본격적으로 열리지만(`src/village/economy.js:576`), 소품 배치와 매대 레벨은 초반부터 열린다.
2. **예산·의존성 리스크가 0이다:** 새 3D 모델이 필요 없고, 기존 `setOverlay` · `burstBubbles` · `glows` · `decorScore`를 그대로 써서 드로우콜 +0, 첫 화면 번들 +0KB(399/400KB 유지)로 바로 붙는다. 일꾼 계획 W2(길·걷기)나 화질 계획 C단계 모델 작업을 기다릴 필요가 없다.
3. **체스 판과 섬 꾸미기를 하나의 공간 퍼즐로 묶는다:** 지금 `placeProp` · `decorScore`(`src/village/economy.js:600-608`, `src/village/economy.js:730-734`)는 소품을 아무 칸에나 올려두는 단순 진열대다. 체스 발자국 길·나무·입주자 영향권을 어울림 조건으로 쓰면 「방금 둔 체스 판이 만든 지형 위에 소품을 가장 아늑한 자리에 놓아 새 소품을 여는」 Urban Jungle식 재미가 우리 세계 문법 그대로 살아난다.
4. **측정이 가장 깔끔하다:** 봇 시뮬레이션으로 매대 레벨 도달 판 수 차이를 즉시 재고, 브라우저 캡처로 2색 미리보기와 만지기 반응을 바로 검증할 수 있다.

---

## 5. 내가 확인하지 못한 것

- **세 게임의 실제 플레이 감각과 내부 수치:** `FACTS.md`에도 적혀 있듯 세 게임을 직접 해 보지 않았고 플레이 영상도 보지 않았다(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:4`). 특히 Momento의 액자 해금 조건(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:45`)과 Urban Jungle의 빛·아늑함 계산식(`docs/research/agent-rounds/2026-12-04-cozy-builder-games/FACTS.md:69`)은 상점 페이지에 없어 확인하지 못했다.
- **제안 1~4의 실제 드로우콜 · 번들 증가치 · 프레임 시간:** 모두 코드 구조 기반 추정이며, 실제 빌드(`npm run gate:bundle`)와 헤드리스 Chrome 드로우콜 게이트(`npm run gate:drawcalls:village`)로 재 보지 않았다.
- **제안 1의 `decorScore` 어울림 가점 균형:** 어울림 가점을 +5로 두었을 때 `SCORE_LEVELS = [0, 40, 90, 160, 260]`(`src/village/economy.js:729`) 대비 매대 레벨 상승이 지나치게 빨라지지는 않는지 봇 시뮬레이션으로 재 보지 않았다.
- **제안 2의 마당 소품 가시성과 겹침:** 기존 `UPGRADE_PARTS` 3종(`src/village/upgrades.js:7-11`)이 모두 붙은 3단계 건물 칸에서 네 번째 모서리 마당 소품이 기본 카메라 각도(피치 0.5)에 가리지 않고, 옆 칸 나무·건물과 겹치지 않는지는 렌더 캡처로 확인하지 못했다.
- **제안 3의 `localStorage` 용량:** `wildcrown.islands.v1` 사진 상한을 6에서 7로 늘리고(`src/village/store.ts:25`) `arch.done[].keep`을 함께 저장할 때, 모바일 브라우저 `localStorage` 한도 안에서 안정적으로 저장되는지 실측하지 않았다.
- **실제 사람 반응:** 사람 시험은 아직 0회이므로, 어울림 미리보기나 기념물 빛길이 실제 플레이어에게 「내 이야기가 담긴 섬」으로 체감되는지는 사람 시험 전까지 확인할 수 없다.
