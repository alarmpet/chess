# CREDITS — 출처와 라이선스

이 게임에 들어간 남의 코드·에셋과, 우리가 만든 에셋을 무엇으로 만들었는지 적는다. 저장소 규칙(CLAUDE.md 「라이선스·외부 코드」): MIT·Apache·CC0 를 가져오면 파일 머리와 여기에 적는다. GPL·AGPL·CC-BY-NC 는 읽고 구조만 배우며 코드·에셋을 복사하지 않는다.
처음 만든 날 2026-11-10(방향 계획서 DR-0b). 라이선스는 `node_modules/<이름>/package.json` 과 각 팩의 `pack.json` `credits` 에서 확인했다.

## 실행에 쓰는 라이브러리 (배포 번들에 들어감)

| 이름 | 판 | 라이선스 | 쓰는 곳 |
| :-- | :-- | :-- | :-- |
| three | 0.170.0 | MIT | 3D 장면 전체 |
| chess.js | 1.4.0 | BSD-2-Clause | 규칙 심판(`src/rules/referee.js`), AI 수 생성 |
| react · react-dom | 19.3.1 | MIT | 화면(UI) |

## 에셋

| 묶음 | 출처 | 라이선스 · 비고 |
| :-- | :-- | :-- |
| `public/packs/legend/` 기물 성장·별빛 외형, 소품 | 리마스터 기본 모델의 체형·리그를 Blender에서 종별로 조정하고 별빛 텍스처를 제작. 소품은 `tools/make_prop.py`로 제작 | 자체 에셋 · [성장 외형 검증](docs/qa/2026-11-23-growth-looks/README.md) |
| `public/packs/legend/town/` 건물 · `sea/` 바다 생물 | 우리가 만듦: Google Flow 콘셉트 → 로컬 TRELLIS → `tools/make_building.py` | 자체 에셋. Flow 이용 약관의 산출물 조항은 출시 전에 다시 확인한다(재 보지 않았다) |
| `public/packs/legend/` 예비 두 발 동물(wolf · zebra · unicorn …) | `D:\study-game` 의 우리 캐릭터 | 자체 에셋. 지금 게임에서 쓰지 않아 배포(`dist`)에서 뺀다(`tools/prune_dist.mjs`) |
| `public/packs/legend/cards/` 카드 그림 | 우리가 만듦(로컬 생성) | 자체 에셋 |
| `public/packs/legend/board-walnut.png` 체스판·슬롯머신 나뭇결 | Blender 절차적 노이즈와 `tools/bake_board_wood.py`로 제작 | 자체 텍스처 |
| `public/packs/legend/slot/` 슬롯 초상 5종 | 내장 ImageGen으로 만든 자체 동물 원화의 얼굴과 기물 표식을 잘라 WebP로 변환 | [제작 기준 및 원화](docs/plans/2026-11-22-diorama-upgrade-plan.md) |
| `public/packs/legend/` 기물 기본 모델 6종(사자·호랑이·코뿔소·판다·캥거루·미어캣) | 자체 ImageGen 원화 → 로컬 TRELLIS → Blender 메시 감량·리그·왕국색 | [전체 검증](docs/qa/2026-11-23-animal-cast/README.md) · [호랑이 퀸 검증](docs/qa/2026-11-23-tiger-queen/README.md) |
| `public/packs/savanna/` 네 발 동물(시험용 대체 팩, `?pack=savanna`) | Quaternius Animated Animal Pack (poly.pizza) | **CC0** |
| `public/packs/cathedral/` 석상(대체 팩) | 초기 프로토타입 | 출처를 다시 확인해야 한다(이 문서를 만들 때 확인하지 못했다) |
| 소리 대부분 | `src/audio/recipes.js` 의 합성 레시피 | 오디오 파일이 아니다 — 라이선스 대상 없음 |
| 계약전 음원 6개 | `public/audio/*.ogg`(릴 솟음·멈춤·마지막 멈춤, 매치 포인트, 승리·패배 스팅어) | ElevenLabs 웹 앱의 효과음 생성으로 직접 만든 것(2026-11-12, 프롬프트는 `audio/manifest.json`). **생성 당시 요금제의 상업 이용 조건은 확인하지 않았다** — 공개 배포 전에 계정의 요금제를 확인한다 |
| 결정타 스펙터클 음원 7개 | `public/audio/spec-*.ogg`(기 모으기 · 여섯 동물의 원소) | ElevenLabs 웹 앱의 효과음 화면에서 직접 만든 것(2026-11-24, 사용자 계정 · 모델 v3 · 프롬프트는 `audio/manifest.json` 의 `spectacle`). 이용 약관 1(c)(2026-10-09 판): 유료 요금제는 상업 이용 가능, 무료 요금제는 비상업만. 사용자 계정은 **Starter(유료)** — 2026-11-24 구독 화면에서 확인 |

<!-- polyfork:start -->

### Polyfork 모델 (CC BY 4.0, 출처 표기 — `tools/import_polyfork.py` 가 다시 쓴다)

| 우리 파일 | 쓰는 곳 | 원본 · credit | 고친 것 |
| :-- | :-- | :-- | :-- |
| `isle/pf/furn-pf-beehive.glb` | 발전소 방 · 벌통 | Beehive by Polyfork (https://polyfork.dev/asset/beehive-2e70bf), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-candle.glb` | 쉼터 방 · 촛불 등 | Table Candle Lantern by Polyfork (https://polyfork.dev/asset/table-candle-lantern-a7b5af), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-crate.glb` | 장터 방 · 나무 상자 | Wooden Crate by Polyfork (https://polyfork.dev/asset/wooden-crate-e46521), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-farm-lantern.glb` | 발전소 방 · 등 | Farm Lantern by Polyfork (https://polyfork.dev/asset/farm-lantern-747dc8), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-feed-sack.glb` | 물레방아 방 · 곡물 포대 | Feed Sack by Polyfork (https://polyfork.dev/asset/feed-sack-c84641), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-firewood.glb` | 물레방아 방 · 장작더미 | Firewood Stack by Polyfork (https://polyfork.dev/asset/firewood-stack-810f49), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-layer-cake.glb` | 빵집 방 · 층층 케이크 | Layer Cake by Polyfork (https://polyfork.dev/asset/layer-cake-45d142), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-menu-board.glb` | 빵집 방 · 칠판 메뉴판 | Chalkboard Menu Board by Polyfork (https://polyfork.dev/asset/chalkboard-menu-board-a24d9d), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-milk-churn.glb` | 물레방아 방 · 우유통 | Milk Churn by Polyfork (https://polyfork.dev/asset/milk-churn-895735), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-olive-tree.glb` | 쉼터 방 · 올리브 화분 | Potted Olive Tree by Polyfork (https://polyfork.dev/asset/potted-olive-tree-7eee05), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-pastry-case.glb` | 빵집 방 · 빵 유리 진열대 | Pastry Display Case by Polyfork (https://polyfork.dev/asset/pastry-display-case-8bcce5), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-produce.glb` | 장터 방 · 과일 바구니 | Basket of Produce by Polyfork (https://polyfork.dev/asset/basket-of-produce-7420cf), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-shrub.glb` | 온천 방 · 화분 | Potted Shrub by Polyfork (https://polyfork.dev/asset/potted-shrub-43bd21), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/furn-pf-watering-can.glb` | 온천 방 · 물뿌리개 | Watering Can by Polyfork (https://polyfork.dev/asset/watering-can-b22758), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-arch.glb` | 섬 소품 꽃 아치 | Vine Pergola Run by Polyfork (https://polyfork.dev/asset/vine-pergola-run-6e5929), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-bench.glb` | 섬 소품 벤치 | Park Bench by Polyfork (https://polyfork.dev/asset/park-bench-3059dc), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-birdhouse.glb` | 섬 소품 새집 | Birdhouse Post by Polyfork (https://polyfork.dev/asset/birdhouse-post-66d6c1), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-flowerbed.glb` | 섬 소품 꽃밭 | Flower Bed by Polyfork (https://polyfork.dev/asset/flower-bed-708e73), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-fountain.glb` | 섬 소품 분수 | Plaza Fountain by Polyfork (https://polyfork.dev/asset/plaza-fountain-5a5f6e), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-lantern.glb` | 섬 소품 등불 | Seafront Lamp Post by Polyfork (https://polyfork.dev/asset/seafront-lamp-post-28bada), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-signpost.glb` | 섬 소품 표지판 | Signpost by Polyfork (https://polyfork.dev/asset/signpost-0bf523), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/prop-statue.glb` | 섬 소품 왕관 동상(사자) | Guardian Lion Statue by Polyfork (https://polyfork.dev/asset/guardian-lion-statue-5bde18), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/tree-apple.glb` | 과수원 사과나무(ME-2) | Apple Tree by Polyfork (https://polyfork.dev/asset/apple-tree-ef0ba0), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/tree-grape.glb` | 과수원 포도 덩굴(ME-2, 베리 덤불을 씀) | Berry Bush by Polyfork (https://polyfork.dev/asset/berry-bush-ee4812), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/tree-orange.glb` | 과수원 귤나무(ME-2) | Fruit tree by Polyfork (https://polyfork.dev/asset/fruit-tree-4bb1af), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |
| `isle/pf/tree-peach.glb` | 과수원 복숭아나무(ME-2) | Orchard Peach Tree by Polyfork (https://polyfork.dev/asset/orchard-peach-tree-d20545), CC BY 4.0 | 뼈 · 애니메이션 · 뼈 표시 도형 뺌, 메시 하나로 합침, 칸 크기로 줄임 |

<!-- polyfork:end -->

## 개발용 에이전트 스킬 (배포 번들에 들어가지 않음)

`.claude/skills/threejs-*` — 2026-11-30 에 받아 넣은 three.js 게임 제작 스킬. 문서(SKILL.md · references)와 점수표 기준 그림 3장, VFX 예제 TS(읽기용, `tsconfig` 의 `src` 밖)만 옮겼다. 원문의 `scripts/`(검사기 · 생성기 · 스캐폴드)는 넣지 않았고 실행하지 않았다. 각 SKILL.md 머리에 출처와 이 저장소의 우선 규칙을 붙였다. [조사 기록](docs/research/2026-11-30-threejs-skills/README.md).

| 묶음 | 출처 | 라이선스 |
| :-- | :-- | :-- |
| game-director · gameplay-systems · aaa-graphics-builder · aaa-vfx-builder · game-ui-designer · debug-profiler · qa-release | [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) `8cbda8b` | MIT © 2026 Majid Manzarpour — `.claude/skills/LICENSE-threejs-game-skills.txt` |
| performance · postprocessing · shaders · animation | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) `0e18186` | MIT © 2026 CloudAI-X — `.claude/skills/LICENSE-threejs-skills.txt` |
| `mengto-` 일곱(site-3d-game-structures · texture-3d-game-landscapes · animate-3d-construction · design-glass-game-hud · optimize-threejs-games · build-mobile-threejs-games · build-game-audio-feedback), 2026-12-03 섬 꾸미기 | [MengTo/Skills](https://github.com/MengTo/Skills) `agent-skills/game-development` `d84065d` | MIT © 2026 Meng To — 폴더마다 `LICENSE`(원본에 없던 셋은 저장소 루트 LICENSE 를 복사). `agents/` 폴더는 원문 그대로, 실행하지 않는다 |
| `tools/pixel_metrics.py` 의 통계 정의 | threejs-game-skills `inspect-threejs-canvas.mjs` 의 `computePixelMetrics` 를 읽고 파이썬으로 다시 씀 | MIT(위와 같음) |

## 읽고 구조만 배운 것 (코드를 가져오지 않음)

조사 기록: `docs/research/2026-11-10-direction/C-oss-rea.md`, `docs/research/2026-11-04-farm-oss-rea/`, `docs/research/2026-11-03-village-detail-rea/`.
lichess lila(AGPL-3.0) · chessground(GPL-3.0) · Fairy-Stockfish(GPL-3.0) · Trimps(GPL-2.0) · Kittens Game(상업·파생 금지) · CSSLab/maia-chess(GPL-3.0) — 모두 구조·수치만 기록했다.
Glicko-2 는 공개된 논문 수식을 직접 구현했다(`src/rank/glicko2.js`).

## 데이터 (넣기로 정했으나 아직 안 넣음)

- lichess 퍼즐 데이터베이스 — CC0(기획서 §10-14). 낚시 판(DR-4)에서 쓸 때 여기에 판과 날짜를 적는다.
