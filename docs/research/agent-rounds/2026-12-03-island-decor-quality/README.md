# 2026-12-03 섬 꾸미기 퀄리티 라운드 (와일드 크라운 · 보카라이더 공통)

대표 요청: 찐AI 쇼츠(Bellwater · MengTo/Skills)를 분석해 두 게임의 「섬 꾸미기」 퀄리티를 끌어올리는 계획. 이 라운드는 **계획까지**다(코드 · 에셋 변경 없음, 커밋 없음).

## 방법
1. 통합자(Claude Opus 5.5)가 직접: 쇼츠 46초(받아쓰기 = 로컬 faster-whisper, 유튜브 자막 429) + 제작자 원본 X 영상 1280×720 프레임, MengTo/Skills `agent-skills/game-development` 원문(MIT, 커밋 d84065d) 읽기, 두 저장소 조사(하위 조사 에이전트 2 + 통합자 줄 대조), 실측 캡처(체스 `scorecard_capture.mjs` SCORE_GPU=1 · 보카 `tools/qa/farm-shots.mjs`), 삼각형 출처 분해(scene.traverse).
2. 통합자 독립 판정 `r1-claude.md` 를 셋을 읽기 전에 씀.
3. 1라운드 독립 판정 4건 — 입력을 갈라 줌:
   | 모델 | 배정 | 실행 | 결과 |
   |---|---|---|---|
   | grok-4.7 | 영상 · 외부 사실(약관 · 공개 기법 · Poly Haven) | `--allow Read/Grep/Glob/WebFetch/WebSearch --deny Write/Edit/Bash` | `r1-grok.md` 19.6KB 완주 |
   | agy gemini-4-hydrogen-high | 체스 섬 · 판 배경 | `--add-dir` 2, 셸 금지 프롬프트 | `r1-agy-hydrogen.md` 25.6KB 완주 |
   | agy gemini-4-neon-high | 보카 농장 군도 | 같음 | `r1-agy-neon.md` 36KB 완주 |
   | codex (gpt-6.2-astra, 배너 확인) | 에셋 파이프라인 + 조사 문서 줄 대조, 그림 2장 `-i` | `exec -s read-only` | `r1-codex.md` 18KB(에코 · 중복 제거) |
   2라운드는 돌리지 않았다 — 갈린 쟁점을 통합자가 실측으로 끊었다(아래).
4. 모든 `파일:줄` · 수치 · 외부 URL 을 통합자가 다시 열어 대조.

## 대조표 — 확인된 것 (채택)
| 주장 | 낸 모델 | 대조 결과 |
|---|---|---|
| 보카 `#fw-ctl` 에 가로 막대 시절 `transform:translateX(-50%)` 가 남아(`farm-panel.js:22`) 세로 막대(`:57`)가 섬 안쪽으로 밀려 물체를 가림 | agy-neon | ✔ 두 줄 모두 확인 |
| 보카 `rebuild()` 가 스프라이트만 dispose(`farm-scene.js:292`) — 탭마다 월드 재생성 | agy-neon · codex | ✔ 코드 확인. 누적량은 미측정 |
| 보카 `normalize()` 가 최장변만 맞춤(`farm-scene.js:37`) → 모델 간 비례 틀어짐 | agy-neon | ✔ |
| 보카 군도 「지금 보는 섬만 GLB」 규칙 미구현 — `open.field` 면 두 섬 다 상주(`farm-scene.js:227-235`) | agy-neon | ✔ |
| 보카 감량은 Blender Decimate 폐기 · pack-statue(meshoptimizer)만(`plan.md:172` → DECISIONS.md:375) | agy-neon | ✔ 표 행 확인 |
| 보카 지시서 「이번 묶음 GLB 0」(`AGY-FARM-UI.md:40,49`)과 현재(GLB 12종) 충돌 | agy-neon | ✔ |
| 보카 `island.glb` 은 정점색이 아니라 TEXCOORD_0 + WebP 텍스처 | codex | ✔ gltf-transform 로 읽음 — **통합자 조사 문서가 틀렸다** |
| 보카 빈 거점 청사진 = 나무 5,999×3 + 우물 13,900 + 일꾼 8,000 = 39,897 tri | codex | ✔ GLB 삼각형 직접 셈과 일치 |
| 체스 섬 OutlineEffect 가 「모든 메시를 두 번」 그리지 않는다 — 풀 · 꽃 · 땅 · 돌 · 배지 등 18곳 `NO_OUTLINE` | codex | ✔ `islandScene.ts:21` + 473~993 — **통합자 조사 문서가 틀렸다** |
| 체스 섬 풀 칸당 최대 60장(`islandScene.ts:70`), 칸 윗면 0.985 · 흙 0.97 RoundedBox(`:469`, `:492`) | codex | ✔ |
| 체스 섬 점유 칸은 풀 · 꽃 · 자갈 생성을 건너뜀(`islandScene.ts:1135`) | agy-hydrogen | ✔ |
| 체스 섬 건물 성장 = 5% 확대뿐(`:625`) · 성문 고립(`:1366`) · 나무 잎색 2개(`:1264`) · 낮엔 국소광 전부 끔(`:1617`) · 빛줄기 낮 0.55(`undersea.ts:26`) 가산 | agy-hydrogen | ✔ 모두 확인 |
| 체스 섬은 postFx 를 쓰지 않고 `outline.render` 만(`:1845`, `:1995`) | agy-hydrogen | ✔ |
| 체스 산호 · 물고기 `glowing()` 이 텍스처를 그대로 emissiveMap, 0.42~0.72(`reefLife.js:14-16, 59-64`) | agy-hydrogen | ✔ |
| 체스 먼 섬 `MeshLambertMaterial({vertexColors, flatShading:true})`(`horizonIsland.js:11`) | agy-hydrogen | ✔ |
| 도구 실재: 체스 `tools/keepuv_low.py --tri --tex`, 보카 `tools/legend/pack-statue.mjs <src> <out> <tri> [q] [px]`, 보카 `tools/blender/bake_ao.py`(정점색 전용, 재질 없이 내보냄) | codex | ✔ 셋 다 확인 |
| Flow 도움말: 상업 사용은 약관으로 보냄 · 「Google won't claim ownership」 · 한국은 Ultra 20x 아니면 가시 워터마크 자동(프로필 메뉴 토글) | grok | ✔ support.google.com/flow/answer/16353333 |
| Grok FAQ: 「You own the Inputs and Outputs … including for commercial use」, 표기 요청(브랜드 가이드), 운영 SpaceXSI | grok | ✔ spacexsi.com/legal/faq (x.ai/legal/faq 는 403) |
| MengTo 폴더 5개(Bellwater 출신 스킬)는 SKILL.md + LICENSE 뿐 — 데모 · 스크린샷 없음 | grok | ✔ 통합자 클론에서도 2파일씩 |
| Poly Haven CC0, 상업 가능 · 표기 불필요 | grok | ✔(공지 문구, 다시 열지 않음 — 널리 알려진 사실) |

## 대조표 — 버리거나 고친 것
| 주장 | 낸 쪽 | 왜 |
|---|---|---|
| 「OutlineEffect 가 모든 메시를 두 번 그린다」 | **통합자**(CHESS_SURVEY) | 틀림 — NO_OUTLINE 18곳. 윤곽이 붙는 건 건물 · 동물 등 일부 |
| 「보카 섬 땅은 정점색 단색」 | **통합자**(VOCA_SURVEY) · 그걸 받아 쓴 grok 진단 1 | 틀림 — WebP 텍스처. 「평평해 보인다」는 관찰은 유지 |
| 「보카 돌 테두리 원판은 받침대로 읽힌다 → 언덕섬으로 다시」 | **통합자**(r1-claude) · agy-neon 할 일 4 | **방향 틀림** — 대표가 정한 목표 그림 `refs/2026-12-03-farm/1-island.webp`(Flow)가 바로 「돌 테두리 둥근 받침 + 흙 단면 · 뿌리 + 풀 · 흙길 · 울타리 · 상자」다. 지시서 `AGY-FARM-UI.md:46` 「둥근 받침 위 작은 세계」. 테두리는 유지하고 그 그림과의 차이를 메운다 |
| 「보카 청사진이 회색 그대로」 | 통합자 | 틀림 — 0x9fd8ff 하늘색 0.38. 문제는 색이 아니라 하늘 배경과 겹쳐 안 보임(agy-neon ⑥) |
| 「체스 섬 OutlineEffect 를 없애면 콜 −20~−40」 | agy-hydrogen | 근거 없음 — 윤곽 대상이 일부뿐. 섬 실측 119콜에서 윤곽 몫은 재야 안다(판정 보류 + 재는 법: `?outline=0` 같은 스위치로 `renderCalls()` 전후) |
| 「작은 섬(makeIslet) 인스턴싱으로 판 콜 −20~−40」 | agy-hydrogen | 과대 — 판 전체 실측 67콜 중 기물 32. biome 에 보이는 메시 87개가 있지만 대부분 화면 밖 컬링. 절감 상한 ~25 추정 |
| 「산호 800~1,500 tri 로」 | agy-hydrogen | 가지산호가 뭉개질 위험 — codex 의 「brain 2,000 · staghorn 2,500 시험 목표, 폰에서 가지 사이 확인」을 채택 |
| 「undersea.ts:6」 | 통합자 | 줄 어긋남 — 5행(codex 지적) |
| 「성능 계획 :10 에 텍스처 40」 | 조사 에이전트 → 통합자 | 줄 어긋남 — 249행(codex 지적) |
| grok 진단 5 「체스 물에 정점 변위 없음 → 노멀 스크롤 추가」 | grok | 관찰은 맞지만 대표가 11-05 「파도도 안 치고」를 이미 고쳤다(openSea.js:139 너울 · 흰 파도). 할 일에서 뺌 |

## 통합자 혼자 찾은 것 (실측)
- **보카 농장 GLB 12개 전부 NORMAL 속성이 없다**(POSITION · TEXCOORD_0 만). three r185 는 법선이 없으면 `flatShading` 으로 그린다(`node_modules/three/src/renderers/webgl/WebGLPrograms.js:317-319`) → 나무 캐노피 · 섬 · 우물이 **각진 면으로** 보이는 원인. pack-statue 단계에서 법선이 빠진다(체스 GLB 28개는 전부 NORMAL 있음). 고치는 비용: 콜 0 · 삼각형 0 · GLB 용량 소폭 +.
- 체스 판 장면 삼각형 1,557,953 중 산호 4종 671,888(43%), 기물 502,000. 체스 건물 GLB 10개는 각 ~12,000.
- 보카 농장 GLB 삼각형: island 11,998 · well 13,900 · greenhouse 15,198 · veg 11,945 · grain 11,756 · cart 8,774 · tree3 8,673 · farmer 8,000 · scarecrow 6,397 · grandma 6,000 · tree2 5,999 · tree1 3,000. 텍스처 전부 1024² WebP.
- 보카 레이스 `tools/render-metrics.mjs` 는 결과 파일을 남기지 않고 끝났다(이번 라운드에선 원인 미조사).

## 모델별 성격 (이번 라운드)
- **codex**: 가장 정확(인용 14건 이상 대조 통과, 통합자 오류 4건 지적). 「새 모델 없음」 계획과의 충돌을 가장 엄격히 지켰다.
- **agy-neon**: 혼자 찾은 결함이 가장 많다(CSS 가림 · rebuild 누수 · 비례 · 군도 LOD). 단, 통합자의 「테두리」 오판을 받아 섬 재제작을 제안.
- **agy-hydrogen**: 줄 인용 전부 맞음. 콜 절감 추정이 둘 다 과대.
- **grok**: 외부 사실(약관 · URL)이 정확. 통합자 조사 문서의 오류(정점색)를 그대로 받아 씀.

## 이 폴더의 파일
`BRIEF.md`(공통 지시서) · `P_*.md`(모델별 배정) · `run-*.cmd`(실행 형태) · `r1-*.md`(판정 원문, codex 는 프롬프트 에코 · 중복 제거) · `VIDEO_ANALYSIS.md` · `CHESS_SURVEY.md` · `VOCA_SURVEY.md` · `mengto/`(MengTo/Skills 원문 사본, MIT — LICENSE 포함) · `img/`(우리 게임 접촉 시트 — Bellwater 프레임은 제3자 영상이라 저장소에 넣지 않고 `D:/tmp/round-decor/shots/bellwater-*.jpg` 에만 둔다 — 조사 문서의 `shots/…` 경로는 라운드 당시 `D:/tmp/round-decor/shots/`, 원본 크기 캡처는 저장소에 넣지 않았다).
원본 영상 · 프레임은 `D:/tmp/watch-hEwQS3oQ9dk/`(저장소 밖).
