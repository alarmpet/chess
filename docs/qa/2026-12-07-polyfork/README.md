# Polyfork 에셋 — 와일드 크라운에 넣을 만한 것 확인 (2026-12-07)

대표: 「polyfork 에서 참조해서 게임에 넣을만한 에셋들 확인해봐 그대로 활용하거나 아니면 화풍에 안맞으면 조금 변경하거나 아님 다시 생성해서라도」 · 「D:\tools\polyfork\pf.py 이 문서 먼저 확인해」

- 도구는 `D:\tools\polyfork\pf.py` 다. 아재타워 공용이고, 색인 3,906개 · 키트 58개다.
- 타워 계획은 `D:/control/docs/plans/2026-12-07-polypork-plan.md` §5 「와일드 크라운 — 섬 꾸미기 소품」이다.

## 먼저 정할 것 — 라이선스(저장소가 공개)
- **무료 메시는 고르는 두 길이 있다.**
  - CC BY 4.0: credit 한 줄을 남긴다.
  - Polyfork 라이선스: 표기는 없어도 되지만 **파일 재배포가 금지된다.**
- 우리 저장소는 공개라 GLB 를 커밋하면 재배포가 된다. 그래서 **CC BY 길만 쓸 수 있고, `CREDITS.md` 에 모델마다 한 줄**을 적어야 한다.
- 받은 8개는 모두 「… by Polyfork (https://polyfork.dev/asset/…), CC BY 4.0」이다.
- **이 층 CLAUDE.md 는 MIT · Apache · CC0 만 「가져올 때」로 적고 있다.** CC BY 4.0 을 허용 목록에 넣는 것은 대표 결정이다.
  - 그래서 이번에는 받은 GLB 를 저장소에 넣지 않았다. 시험 뒤 `public/packs/legend/pf-trial` 은 지웠다.
- 사이트 썸네일 · 렌더는 Polyfork 라이선스뿐이다. 썸네일 시트(`D:\tools\polyfork\thumbs\_sheet_*.jpg`)는 저장소에 넣지 않는다.

## 본 것
- **키트 시트 여섯**: Coral Reef · Cozy Farm · Storybook Sandbox · Modern Restaurant Cafe · Coast and Boardwalk · Medieval Village.
- **받아서 우리 섬에 세워 본 것 여덟**(`pf.py get`, 한 번에 하나씩, `D:/tmp/polyfork-trial`): 돌 우물 · 벌통 · 호박 · 놀이공원 가로등 · 뇌산호 · 사슴뿔산호 · 항아리 · 케이크 받침.
  - 섬 화면에서 우리 건물 · 벤치 · 꽃밭 · 장터 옆에 세웠다(새로 단 확인용 `debugPlaceGlb`).
  - → [in-game-side-by-side.jpg](in-game-side-by-side.jpg)

## 잰 것
| | 우리 섬 모델(isle b · f · u) | Polyfork 여덟 |
| :-- | --: | --: |
| 평균 채도(화면 색) | 0.510 | 0.505 |
| 평균 밝기 | 0.697 | 0.717 |
| 만듦새 | 정점 색 · 재질 하나 · 둥근 모서리 · 점토 얼룩 | **정점 색 · 재질 1개(케이크 받침 2) · 텍스처 없음** · 평면 면 |
| 삼각형 | 섬 건물 약 3k~10k | 소품 200~1,400 · 큰 것 2,700~3,800 |
| 파일 | 섬 건물 100KB~1MB | 50~115KB |

- **색은 거의 같다.** 다시 칠할 필요는 작다.
- 다른 점은 둘이다.
  - 모서리: 우리는 둥글리고, 그쪽은 평면 면이다. 화면 줌에서는 거의 안 갈린다.
  - **드로우콜:** 모델마다 프리미티브가 1~7개라, 따로 놓으면 놓은 수만큼 콜이 는다.
- 섬에서 견준 그림에서는 벌통 · 산호 · 항아리 · 호박이 우리 소품과 같은 장난감 화풍으로 읽혔다.
  - 케이크 받침은 그 크기에서 도토리처럼 보였다.

## 분류 — 그대로 · 조금 고쳐서 · 다시 만들기
**그대로(+ 메시 합치기)** — 색이 맞고 우리 세계와 이어진다
| 쓰임 | 후보(id) |
| :-- | :-- |
| 돔 둘레 · 바다 손님 자리의 산호 · 바다 소품 | brain-coral-head-7db21a · staghorn-coral-422d23 · table-coral-193fa6 · tube-sponge-df576b · sea-fan-bafd49 · pillar-coral-b6deba · soft-coral-tree-450af0 · clay-amphora-098d94 · admiralty-anchor-bd6882 · encrusted-cargo-crate-ce0760 |
| 밭 · 특산물 작물 | corn-crop-b71f2f · wheat-crop-7e08e6 · pumpkin-crop-7de137 · staked-tomato-crop-588b3d · strawberry-crop-6bec33 · turnip-crop-a5b3b7 · sunflower-80ce15 |
| 섬 소품 늘리기(지금 소품 8종 옆) | beehive-2e70bf · stone-well-b2dfcd · signpost-0bf523 · farm-lantern-747dc8 · flower-bed-708e73 · hay-bale-079e8c · wheelbarrow-0f8406 · mushroom-cluster-f2e3ba · park-bench-3059dc |
| 방 가구(R3 목록 늘리기) | basket-of-produce-7420cf · watering-can-b22758 · feed-sack-c84641 · milk-churn-895735 · firewood-stack-810f49 · potting-bench-3a85ec · hanging-plant-basket-66a002 · table-herb-pot-3c0cf4 · chalkboard-menu-board-a24d9d · pastry-display-case-8bcce5 |

**조금 고쳐서** — 모양은 맞는데 우리 쪽에 맞춰야 한다
- **명소 다섯의 바탕**(대표 결정 「나머지 다섯 모델」에 붙일 후보)
  - 미어캣 해바라기 풍차 ← windpump-tower-1633a9 + sunflower
  - 판다 대나무 정원 ← chinese-hexagonal-pavilion-09d04e + bamboo-grove-clump-7c747d
  - 호랑이 축제 광장 ← carousel-39cbc8 / swing-chair-ride-fc55fc
  - 사자 왕관 성 ← fairy-tale-palace-keep-1e5165
  - 캥거루 조개 우체국 ← telegraph-and-post-office-71d3ff
  - 고칠 것: 진영색(해 · 달)으로 다시 칠한다. 왕관 · 동물 장식을 더한다. 단계 높이(STAGE_CUTS)를 다시 잰다.
- 케이크 받침처럼 작게 놓으면 뭉개지는 것은 크기를 키우거나 빼다.
- 공통: 여러 프리미티브를 한 메시로 합친다. 섬은 종류마다 InstancedMesh 나 합친 메시 하나로 그린다(마당 소품 · 업그레이드 부품처럼). 그래야 드로우콜 상한(섬 150)을 지킨다.

**다시 만들기 · 쓰지 않기**
- **체스 말 · 섬 주민(동물 · 사람 캐릭터):** 자체 원화 · 왕국색 · 성장 외형이 핵심이다. Polyfork 동물은 네 발 사실 비율이라 화풍이 다르다. 쓰지 않는다(타워 계획과 같은 판정).
- **카페 키트의 현대 기계**(에스프레소 · 냉장고 · POS)는 바닷속 점토 마을에 안 맞는다.
- 지금 우리 건물 여덟 · 방 여섯은 이미 자체 Kit 이라 바꾸지 않는다.

## 넣는다면 — 절차(대표 승인 뒤)
1. `pf.py get <id> --dir D:/tmp/polyfork-in --meta`(하나씩 받는다).
2. Blender 한 장 스크립트(새로 만들 것 `tools/adapt_polyfork.py`): 불러오기 → 뼈 표시 Icosphere 지우기 → 메시 합치기 → 칸 단위 크기 → (명소면 진영색 다시 칠하기) → `public/packs/legend/isle/pf-<id>.glb`.
3. `CREDITS.md` 에 「<이름> by Polyfork (<주소>), CC BY 4.0 — 고친 것: …」 한 줄.
4. 섬에서 드로우콜 · 삼각형 전후를 잰다. `gate:assets` 는 `legend/isle` 을 아직 세지 않는다(결재함에 올라 있음).

## 재 보지 않은 것
- 폰 화면, 밤 팔레트, 바닷속 안개 속에서 산호가 어떻게 보이는지.
- 명소 후보를 진영색으로 다시 칠했을 때의 모습.
- 첫 시험 그림에서 그 동물의 명소로 읽히는지(LLM 대리 시험).

---

# 넣었다 — 첫 묶음 (2026-12-07, 대표 「그럼 넣고 크레딧 화면도 만들어 … 최대한 적극 활용해서 진행해」)

## 규칙
- `CLAUDE.md` 「라이선스·외부 코드」에 **CC BY 4.0 에셋(출처 표기)** 을 더했다.
  - 모델마다 credit · 고친 것을 `credits.json` · `CREDITS.md` · 게임 안 「만든 사람들」에 남긴다.
  - 받을 때는 하나씩 받고, `.mjs` CDN 은 쓰지 않는다. Polyfork 라이선스 길도 쓰지 않는다. 체스 말 · 주민은 자체 제작이다.

## 도구
- `tools/import_polyfork.py` + `tools/polyfork_blend.py` + `tools/polyfork_manifest.json`.
- 순서: `pf.py get --meta` 로 하나씩 받는다 → Blender 로 아래처럼 고친다 → `public/packs/legend/isle/pf/<as>.glb`.
  - 뼈 · 애니메이션 · 뼈 표시 도형을 뺀다.
  - 메시 하나로 합친다(재질 하나: 정점 색 → 바탕색, 섬 Kit 과 같다).
  - 칸 단위 높이 · 바닥 폭에 맞춘다.
- credit 줄이 「CC BY 4.0」이 아니면 들이지 않는다.
- `credits.json` 과 `CREDITS.md` 의 Polyfork 절(표시 사이)을 다시 쓴다.

## 넣은 것 22개(1.7MB)
| 자리 | 모델 |
| :-- | :-- |
| **섬 소품 여덟을 모두 바꿈** | 벤치 · 분수 · 꽃밭 · 표지판 · 등불(바닷가 가로등) · 새집 · 꽃 아치(덩굴 정자) · 왕관 동상(사자 석상). 예전에는 코드로 만든 기본 도형(`makeOldDecor`)이었다. 못 읽으면 그 도형으로 돌아간다 |
| **방 가구 14** | 빵집: 빵 유리 진열대(2×1) · 칠판 메뉴판(벽) · 층층 케이크<br>쉼터: 올리브 화분 · 촛불 등<br>장터: 과일 바구니 · 나무 상자<br>물레방아: 곡물 포대 · 우유통 · 장작더미(2×1, 벽)<br>발전소: 등 · 벌통<br>온천: 물뿌리개 · 화분 |

- 방 가구는 R3 목록과 같은 규칙을 따른다: 공방에서 만들기, 어울림 점수, 단골 가구, 저장.
- 소품은 경제 · 매대 · 손님 규칙을 바꾸지 않았다. 모양만 바꿨다(첫 화면 번들 그대로).
- **뺀 것:** 케이크 받침. 합칠 때 유리 뚜껑이 불투명 갈색이 되어 도토리처럼 보였다(`bakery-room-pf.png` 앞쪽). 층층 케이크로 바꿨다.

## 게임 안 「만든 사람들」
- 설정 맨 아래 「만든 사람들」 → 라이브러리(three.js MIT · chess.js BSD-2 · React MIT), Polyfork 모델 22줄(credit · 쓰는 곳 · 고친 것), 효과음 출처가 나온다.
- 설정 패널은 늦게 받는 조각이고, 목록은 `credits.json` 을 연 뒤에 읽는다. 그래서 첫 화면 번들은 그대로 399KB 다.
- 처음에는 밝은 상자에 밝은 글자라 읽기 어려웠다. 어두운 반투명으로 바꿨다. → [credits-screen.png](credits-screen.png)

## 본 것 · 잰 것
- 소품 여덟이 모두 Polyfork 모델로 섰다(`pf-*` 메시 8). → [props-island.jpg](props-island.jpg) · [props-close.jpg](props-close.jpg)
- **섬 드로우콜 106 → 94**(소품 하나가 메시 하나), 삼각형 704,448.
- 빵집 방에 진열대 · 칠판 · 케이크가 섰다. → [bakery-room-pf.png](bakery-room-pf.png)
- 테스트 518(+3 `test/polyfork.test.mjs`): 쓰는 모델마다 파일 · CC BY credit · CREDITS.md 줄이 있는지.
- lint 0 · 첫 화면 399/400KB · 에셋 게이트 · 하한선 통과. 시험 저장은 되돌렸다.

## 재 보지 않은 것 · 다음
- 폰 화면, 밤 팔레트에서 소품, 방 안 나머지 다섯 방의 새 가구 그림. 방향(앞 +z)이 맞는지는 빵집 셋만 봤다.
- 왕관 동상은 흰 돌 사자다. 금빛 · 왕관을 더할지 보고 정한다.
- 다음 묶음 후보:
  - 마당 소품(직업 소품)을 Polyfork 로 바꾸기
  - 명소 다섯의 바탕(풍차 · 정자 · 회전목마 · 성 · 우체국)
  - 돔 둘레 산호
  - 밭 작물
