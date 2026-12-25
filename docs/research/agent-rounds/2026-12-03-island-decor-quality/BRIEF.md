# BRIEF — 두 게임의 「섬 꾸미기」 퀄리티 끌어올리기 계획 (1라운드 · 독립 판정)

너는 세 모델(grok · agy 두 모델 · codex) 중 하나다. 서로의 답은 보지 못한다. 통합자(Claude)가 모든 사실 주장을 저장소 · 원문에서 대조하고, 확인된 것만 쓴다. **저장소를 수정하지 마라. 읽기만 한다.**

## 대표(사용자) 요청 원문
「https://www.youtube.com/shorts/hEwQS3oQ9dk 이 영상 대본과 깃허브 오픈소스와 이미지까지 아주 자세히 분석해서 우리 체스게임이랑 보카라이더 프로젝트에서 섬 꾸미기?에 참조하고 적극적으로 활용해서 이 영상의 게임처럼 퀄리티 확 끌어올리게 계획서 작성해 우리 게임 꾸미기 먼저 자세히 파악하고 우리 게임들 꾸미기? 너무 허접해.. trellis + blender + three.js , 구글플로우에서 이미지나 영상 , 그록에서도 이미지 ,영상 생성도 가능하고 모든 자원 활용해서 퀄리티좀 끌어올리게 해 llm 협업해서 자세히 분석 및 계획해봐」

## 자료 (모두 D:\tmp\round-decor\ 안 — 통합자가 직접 받아 보고 잰 것)
- `VIDEO_ANALYSIS.md` — 영상 받아쓰기 · 저장소 대조(MengTo/Skills MIT ★8,986 · earshot MIT) · 원본 1280×720 프레임에서 본 「퀄리티의 정체」 9가지.
- `mengto/*.md` — MengTo/Skills `agent-skills/game-development` 의 스킬 원문 8개 + README + LICENSE(MIT). 커밋 d84065d.
- `CHESS_SURVEY.md` — 와일드 크라운(D:/chess, three r170 · React 19 · Vite) 꾸미기 현황 + 실측(콜 · 삼각형 · 삼각형 출처 분해).
- `VOCA_SURVEY.md` — 보카라이더(D:/study-game, three 0.185 · Capacitor 8 모바일) 농장 군도 현황 + 실측.
- `shots/` — `bellwater-sheet.jpg`(원본 20칸 접촉 시트) · `bellwater-river.jpg` · `bellwater-storehouse.jpg` · `chess-desk-sheet.jpg`(섬 | 판, 1440×900 반으로) · `chess-phone-sheet.jpg` · `voca-farm-sheet.jpg`(빈 섬 | 채운 섬 | 들판섬, 폰 390×844). 원본 크기 그림은 `shots/chess/*.jpg`, `shots/voca/farm/*.png`.
- `r1-claude.md` 는 **읽지 마라**(통합자 판정 — 앵커링 방지).

## 쓸 수 있는 자원 (이 PC, 실측 확인됨)
- 로컬 TRELLIS v1 이미지→3D (`D:/trellis-local`, :7960, GPU 8GB RTX 4060 Laptop 을 거의 다 씀 → 공용 GPU 락 `python D:/tools/gpu-lock/gpu_lock.py run <이름> -- <명령>`). 한 번에 물체 하나.
- Blender 5.2 — 헤드리스 파이썬 파이프라인(두 저장소 모두 tools/*.py 로 이미 씀) + 창으로 열면 MCP `blender`(look 으로 여러 각도 렌더를 보고 고침, Poly Haven CC0 검색 · 가져오기). 유료 생성기(Meshy · Tripo 등)는 쓰지 않는다.
- three.js 스킬(전역 `threejs-aaa-graphics-builder` · `threejs-aaa-vfx-builder` · `fable-showcase-playbook`, 체스 저장소 `.claude/skills/threejs-*`, 보카 `.claude/skills/threejs-quality-pass`).
- Google Flow(이미지 · 영상, 대표 계정 브라우저) · Grok Imagine(이미지 · 영상, 약 20장 뒤 사용 한도). 두 게임 모두 수익화(광고 · 스토어)라 **상업 사용 가능한 것만** — 생성물 약관은 확인 대상.
- `D:/tools/ktx/4.4.2`(KTX2 압축) · `D:/tools/gltf-validator`(GLB 규격 검사) · Sonniss 효과음 창고.
- 영상 속 Tripo 3D · ElevenLabs 는 유료라 쓰지 않는다.

## 제약 (원문 요지 — 저장소 문서에서 옮김)
- 체스: 드로우콜 판 ≤100 · 섬 ≤150 (`tools/drawcall_gate.mjs:13`), 에셋 게이트(소품 3k 삼각형/300KB, 건물 16k/700KB, 바다 14k/800KB), 첫 화면 JS gzip ≤400KB(현재 398). 게이트 숫자 변경은 대표 승인. 최신 계획(`docs/plans/2026-11-30-threejs-skills-upgrade-plan.md`)은 「픽셀 통계 올리려 소품 · 입자 더하기」와 「새 모델」을 하지 않을 것으로 적었다 — 이 계획과 부딪히면 부딪힌다고 적어라.
- 보카: 모바일 우선. 섬 문서 예산 「지금 보는 섬 ≤45콜, 평소 ≤65」 · FARM-G1 「채운 섬 ≤120콜 · 삼각형 ≤60,000」. 레이스는 150콜 예산 초과 상태. `farm-rules.js` 와 id 계약 고정. 저장 스키마 · 코인 건드리지 않음.
- 둘 다 같은 8GB GPU 하나. GPL · AGPL · CC-BY-NC 복사 금지.

## 할 일 — 네 배정은 맨 아래 「배정」 절에 있다
배정 자료를 읽고 아래 형식으로 답하라. 배정 밖 자료는 필요하면 읽어도 되지만 배정 자료를 우선한다.

### 답 형식 (마크다운, 한국어)
1. **진단 (최대 8개)** — 「허접해 보이는 이유」를 화면 근거로. 각 항목: 무엇이 · 어디서 보이나(그림 파일 이름) · 왜(코드 근거가 있으면 `파일:줄`). Bellwater 의 어떤 시각 문법과 대비되는지.
2. **할 일 목록 (우선순위 순, 최대 12개)** — 각 항목: 무엇을 · 어느 도구로(TRELLIS / Blender 헤드리스 / Blender MCP / three.js 코드 / Flow / Grok / KTX2 …) · 예상 비용(드로우콜 ±, 삼각형 ±, 용량 ±, GPU 시간) · 측정 방법(전후로 무엇을 잴지) · 근거(MengTo 스킬 문장 또는 저장소 `파일:줄`).
3. **하지 말 것 (최대 5개)** — 이유와 함께.
4. **틀릴 수 있는 곳 3개** — 네 판단 중 가장 약한 것.
5. **대표에게 물어야 할 것** — 대표만 정할 수 있는 것만.

## 규칙
- **인용은 글자 그대로.** `파일:줄` 을 대면 그 줄에 그 내용이 있어야 한다. 없는 줄 · 없는 문장을 인용하면 그 항목 전체를 버린다.
- 수치는 자료에 있는 실측이거나 「추정」이라고 적는다. 지어낸 측정값 금지.
- 저장소 · 라이브러리 · 도구 · 라이선스를 지어내지 마라. 모르면 「확인 못함」.
- 통합자가 이미 찾은 것은 다시 길게 설명하지 마라: ① 체스 산호 4종이 67만 삼각형(43%) ② 보카 섬 삼각형이 상한 6만의 2배 ③ 체스 섬 그림자 맵 꺼짐 · OutlineEffect ④ 보카 섬 배경에 원경 없음. 이 위에서 **새것**을 찾아라.
- 일본풍 마을(Bellwater 의 정체성)을 베끼자는 제안은 하지 마라 — 「구도 · 밀도 · 전이 · 빛」 문법만.
