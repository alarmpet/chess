## 1. 한 줄 판정
**C (섞기 — 영토는 체스 한 판으로 되찾고, 내 섬 하나를 수도로 꾸민다)**를 고른다. 대표가 바란 「다마구찌 같은 애착」([BRIEF.md:7](file:///D:/chess/docs/research/agent-rounds/2026-10-30-footprint-village/BRIEF.md#L7))과 체스 승부의 목표감을, 어린이를 해치는 약탈·손실·새 전투 규칙 없이 한 줄로 묶는 유일한 안이기 때문이다.

**플레이어 마음(다마구찌 애착) 기준 비교:**
- **A(꾸미기 그대로)**: 패배가 안 아프고([economy.js:303](file:///D:/chess/src/village/economy.js#L303)) 방 꾸미기([desk-shelter-room.jpg](file:///D:/chess/docs/qa/2026-12-04-room-decor/desk-shelter-room.jpg))가 다마구찌 감성에 맞다. 그러나 19~29판마다 정든 섬을 읽기 전용으로 남겨 두고 새 섬을 다시 짓게 해([STATUS.md:221](file:///D:/chess/docs/STATUS.md#L221), [archipelago.js:64-87](file:///D:/chess/src/village/archipelago.js#L64-L87), [archipelago-plan.md:55](file:///D:/chess/docs/plans/2026-11-16-archipelago-plan.md#L55)) 애착이 끊기며, 섬이 판으로 돌아오지 않아([brutal-review/README.md:88](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L88)) 「왜 다음 판을 두는가」가 약하다.
- **B(삼국지식 침략·방어)**: 영토를 잃거나 습격당하면 어린이에게 상실감과 접속 압박을 주고 두 번째 전략 규칙이 얹힌다([footprint-village-plan.md:30-31](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L30-L31)). 동물이 돌볼 친구가 아니라 소모 병력이 되어 따뜻한 점토 수중 섬([desk-island.jpg](file:///D:/chess/docs/qa/2026-12-04-island-look/after/desk-island.jpg))과 정서가 충돌한다.
- **C(체스로 영토 해방 + 수도 1개 꾸미기)**: **수도 섬은 하나**로 고정해 집·방·일꾼·기념물에 정을 계속 쌓고, 이미 있는 군도 6섬([archipelago.js:10-22](file:///D:/chess/src/village/archipelago.js#L10-L22))을 「체스 한 판으로 되찾는 영토」로 전환한다. 영토를 잃지 않으니 져도 마음이 꺾이지 않고, 어린이는 「새 동물 친구를 구해 방을 꾸며 주기」, 어른은 「6섬 수호자 돌파 + 수도 8×8 행마 배치」로 함께 즐길 수 있다.

---

## 2. 지금 이어지는가
**아니오(기계적 보상만 반쪽 이어져 있고, 세계관과 플레이어 마음은 끊겨 있다).**
- **세계관 단절**: 체스판은 「사바나 vs 밀림, 이기면 왕관이 넘어간다」([PLAN.md:16-17](file:///D:/chess/docs/PLAN.md#L16-L17))에서 「해의 왕국 w / 달의 왕국 b」([PLAN.md:93,141](file:///D:/chess/docs/PLAN.md#L93))로 바뀌었지만, 섬은 「체스판 밑 투명 돔 수중 마을」([atlantis-village-plan.md:1,5](file:///D:/chess/docs/plans/2026-11-05-atlantis-village-plan.md#L1-L5))이고 라이벌은 적국이 아니라 소품을 놓고 가는 방문객이다([economy.js:648-675](file:///D:/chess/src/village/economy.js#L648-L675)). 왕관 대결이 왜 바닷속 빵집·산호 쉼터와 이어지는지 서사가 없다.
- **체스→섬의 기본 모드 누락**: 일반 판 `settleGame`은 나무·메이트 깃발·의뢰·바다 손님·슬롯별 MVP 하트를 주지만([economy.js:304-339](file:///D:/chess/src/village/economy.js#L304-L339)), 기본 모드인 왕관 계약전([STATUS.md:225](file:///D:/chess/docs/STATUS.md#L225))은 `settleContract`·`settleContractWork`로 도토리·공방 진도·발자국·수확만 주고 의뢰·방문·바다 손님·나무·메이트 깃발·슬롯별 MVP 하트가 빠진다([economy.js:342-374](file:///D:/chess/src/village/economy.js#L342-L374)).
- **섬→체스는 외형뿐**: 섬이 판에 주는 것은 하트 외형 단계와 판 둘레 해안선뿐이다([App.tsx:153-178](file:///D:/chess/src/App.tsx#L153-L178)). 규칙·AI·상대는 달라지지 않으며([footprint-village-plan.md:19](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L19)), 「지금은 섬 → 판으로 돌아오는 길이 없다」([STATUS.md:255](file:///D:/chess/docs/STATUS.md#L255), [brutal-review/README.md:88](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L88)).

---

## 3. 고른 안의 모양 (다섯 걸음)
1. **영토 해방전 한 판(체스)**: 군도 지도에서 수도와 붙은 동물 섬(예: 판다 섬)을 골라 기존 체스/계약전 한 판을 둔다(새 전투 규칙 0; 구조 참고: 거점 공성을 본게임 1대1 대결로 해결 https://www.gamezebo.com/reviews/puzzle-quest-challenge-of-the-warlords-review/ · 붙은 영토 순차 개방 https://community.gemsofwar.com/t/kingdom-domination/406). 이기면 그 섬이 해방돼 내 깃발이 꽂히고, 그 동물의 첫 일꾼 카드와 특산물 항로가 열린다. **져도 영토를 잃지 않고** 패배 도토리([economy.js:11](file:///D:/chess/src/village/economy.js#L11))·발자국·잡은 자리 기념물([keepsakes.js:78-100](file:///D:/chess/src/village/keepsakes.js#L78-L100))은 그대로 수도에 쌓인다.
2. **수도(내 섬 하나)로 돌아오기**: 판 끝이 시계([economy.js:30](file:///D:/chess/src/village/economy.js#L30))이므로, 방금 잡은 칸에 기념물이 돋고 해방된 섬들의 특산물과 일꾼 수확이 한 번에 도착한다.
3. **돌보기와 방 꾸미기(다마구찌 1분)**: 데려온 동물을 건물에 입주시키고 방 안 가구를 배치하며([rooms.js:23-69](file:///D:/chess/src/village/rooms.js#L23-L69)) 쓰다듬어 하트를 올린다. 이사 없이 한 수도에 계속 쌓이므로 「내가 판다 섬에서 구해 와 차려 준 방」이라는 애착이 남는다.
4. **기억 되짚기(선택)**: 방금 선 기념물을 눌러 「내 캥거루가 f6에서 잡은 자리」를 보고, 원하면 그 수를 다시 둔다([keepsakes.js:2-4](file:///D:/chess/src/village/keepsakes.js#L2-L4), [STATUS.md:245](file:///D:/chess/docs/STATUS.md#L245)).
5. **지도에서 다음 출정**: 수도의 지도 단추에서 아직 묶인 이웃 섬을 고르거나 일꾼의 한 줄 부탁(의뢰)을 안고 체스판으로 돌아간다. 판의 해안선은 출정한 섬으로 바뀌고([App.tsx:153-160](file:///D:/chess/src/App.tsx#L153-L160)), 수도에서 키운 말의 외형이 그대로 출전한다([App.tsx:164-178](file:///D:/chess/src/App.tsx#L164-L178)).

---

## 4. 세계관 문장
> **달의 왕국에 가라앉은 바닷속 일곱 동물 섬을 체스 한 판씩으로 되찾아, 구해 온 동물 친구들과 사자 왕관의 수도 섬을 함께 가꾸는 이야기.**

---

## 5. 버릴 것 · 합칠 것
현재 섬 화면([desk-island.jpg](file:///D:/chess/docs/qa/2026-12-04-island-look/after/desk-island.jpg)) 상단에만 자원·지표 6개(도토리·곡물·빵·꾸밈·손님·쓰다듬기)와 우측 아이콘 10개가 몰려 있고, 전체 진행 축이 여덟([brutal-review/README.md:312](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L312)), 시스템이 25개 넘는다([brutal-review/README.md:37-39](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L37-L39)). **영토 해방 지도를 새 축으로 얹지 않고, 기존 축을 합치고 덜어 전체 축을 줄인다.**
- **합치기 — 「군도 7섬 이사」 + 「라이벌·계약전 사다리」 → 「군도 해방 지도 1개」**: 19~29판마다 새 빈 섬을 다시 짓는 반복([STATUS.md:221](file:///D:/chess/docs/STATUS.md#L221), [archipelago.js:64-87](file:///D:/chess/src/village/archipelago.js#L64-L87))을 없애고 수도를 1개로 고정한다. 나머지 6섬은 사다리 상대가 지키는 해방 영토로 통합하고, 해방 뒤엔 특산물만 수도로 보낸다([archipelago.js:10-18](file:///D:/chess/src/village/archipelago.js#L10-L18)).
- **합치기 — 「공방(진도·부품)」 + 「곡물→빵→장터 3단 환전」 + 「소품 매대」 → 「도토리·하트 직접 꾸미기」**: 밭→곡물→부품→소품/가구([workshop.js:1-15](file:///D:/chess/src/village/workshop.js#L1-L15), [rooms.js:7](file:///D:/chess/src/village/rooms.js#L7))와 곡물→빵→장터([economy.js:230-264](file:///D:/chess/src/village/economy.js#L230-L264))는 다마구찌 돌봄보다 재고 관리를 강요한다. 중간 자원(곡물·빵·부품·진도)을 걷어내고 건물·일꾼은 바로 **도토리·하트·꾸밈**만 낳게 압축한다.
- **버리기 — 「구역 5종」**: 바닥 색과 이름 한 줄일 뿐 규칙이 없어([zones.js:2,5-11](file:///D:/chess/src/village/zones.js#L2)) 화면 소음만 늘린다.
- **합치기 — 「라이벌 방문 · 바다 손님 · 사진첩 · 증명서」 & 「모드별 정산 분리」**: 라이벌 방문([economy.js:648-675](file:///D:/chess/src/village/economy.js#L648-L675))은 해방한 섬의 수호 동물이 수도에 놀러 오는 연출로 합치고, 사진첩·증명서는 「왕국 일지」 한 창으로 묶는다. 계약전과 일반 판의 정산 차이([economy.js:342-374](file:///D:/chess/src/village/economy.js#L342-L374))를 없애 어느 모드로 둬도 똑같이 수도가 자라게 한다.

---

## 6. 틀릴 수 있는 곳 셋과 재는 방법
사람 시험 0명([STATUS.md:248](file:///D:/chess/docs/STATUS.md#L248))이고, 꾸미기 대 전략 메타의 리텐션 차이는 공개 자료로 확인되지 않았다([FACTS-external.md:53](file:///D:/chess/docs/research/agent-rounds/2026-12-04-meta-direction/FACTS-external.md#L53)).
1. **「체스 영토 해방」이 A(꾸미기 그대로)보다 다음 판 동기를 실제로 높이는가?**
   - *틀릴 수 있는 까닭*: 플레이어가 체스만 빨리 두고 싶어 지도 선택을 귀찮아하거나, 7섬 해방 뒤 목표가 끊겨 이탈할 수 있다.
   - *재는 방법*: **사람 시험**(어린이 포함 8~10명, 각 15~20분) — A안과 C안을 비교해 자발적 다음 판 수, 섬 체류 시간, 「다음에 뭐 하고 싶어?」 응답을 잰다.
2. **수도 1개(8×8)가 너무 빨리 차거나 해방전 난이도가 어린이를 막지 않는가?**
   - *틀릴 수 있는 까닭*: 60판에 기념물만 35칸을 차지하므로([keepsake-decision.md:51](file:///D:/chess/docs/plans/2026-11-30-keepsake-decision.md#L51)) 한 수도에 건물·소품·기념물이 금방 꽉 찰 수 있고, 수호자 난이도가 높으면 어린이가 연패로 좌절한다.
   - *재는 방법*: **봇 시뮬** — 약·보통·강 봇 100판씩 돌려 8×8 빈 칸 고갈 시점, 기념물 밀림 비율, 6섬 해방 판 수와 최대 연패 길이를 잰다.
3. **어린이가 「체스판 = 섬 해방전, 바닷속 수도 = 구해 온 동물의 집」을 설명 없이 이해하는가?**
   - *틀릴 수 있는 까닭*: 기존 LLM 대리 시험에서도 어린이는 보통 체스 목표와 조커를 못 맞혔다([STATUS.md:248](file:///D:/chess/docs/STATUS.md#L248)).
   - *재는 방법*: **LLM 대리 시험**으로 지도→대국→수도 3장만 보고 「이 판을 왜 두나?」 정답률을 먼저 거른 뒤, **사람 시험** 첫 3분 무설명 관찰로 확인한다.

---

## 7. 하지 않을 것
- **영토 상실 · 습격 · 방어전**: 「습격·손실이 접속 압박이 되고 두 번째 규칙이 생긴다」([footprint-village-plan.md:31](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L31)). 어린이가 자고 일어났더니 내 섬을 빼앗긴 경험은 다마구찌 애착을 깬다.
- **섬 성장이 주는 체스 전투력·능력치 버프**: 「체스 수와 판정은 절대 바뀌지 않는다」([footprint-village-plan.md:19](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L19)), 별도 전투력은 표시 원칙과 어린이 기준에 어긋난다([footprint-village-plan.md:30](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L30)).
- **실시간 짓기 타이머 · 유료 가속 · 결제 압박**: 「판 끝이 시계」([economy.js:30](file:///D:/chess/src/village/economy.js#L30))를 유지한다. 방치 재화·타이머는 대국 대신 수금만 하게 만들고([footprint-village-plan.md:32](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L32)) 어린이 게임에 과금 압박을 끌어들인다.
- **사람 시험 전 대규모 병력·무한 확장 추가**: 출시 전 플레이어 0명에 이미 시스템이 25개 넘는다([brutal-review/README.md:37-39](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L37-L39)).

---

## 8. 내 판정에서 가장 약한 결정
**「섬 → 체스 연결을 여전히 외형·배경·출정 목표에만 묶고, 판 안의 효용을 0으로 둔 결정」**이다.
체스 공정성과 어린이 기준([footprint-village-plan.md:19,30](file:///D:/chess/docs/plans/2026-10-30-footprint-village-plan.md#L19))을 지키려 이렇게 정했지만, 수도 방을 정성껏 꾸미고 일꾼 등급을 올려도([workers.js:20-25](file:///D:/chess/src/village/workers.js#L20-L25)) 판 안의 유불리는 전혀 안 바뀐다. 「성장이 본게임에 돌아오지 않는다」([brutal-review/README.md:88](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L88))는 답답함이 「영토 해방 서사 + 외형」만으로 해소될지는 사람 시험 전까지 증명되지 않았다. 만약 사람 시험에서 어른·숙련층이 「수도를 키울 이유가 약하다」고 답하면, 랭크 밖 해방전에 한해 등대 정보 힌트([brutal-review/README.md:239-242](file:///D:/chess/docs/research/2026-11-19-brutal-review/README.md#L239-L242)) 같은 비전투 보조 1종을 조건부로 재검토해야 한다.
