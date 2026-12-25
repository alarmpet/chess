# WILD CROWN — 저장소 규칙 (초안 2026-11-04)

귀여운 동물 3D 체스 웹 게임. 사자가 다스리는 백색 왕국과 흑색 왕국이 체스판에서 맞붙고, 판이 끝나면 카드와 도토리로 섬을 키운다.
근거 문서: [docs/PLAN.md](docs/PLAN.md)(기획서) · [docs/STATUS.md](docs/STATUS.md)(열린 항목 한 곳) · [docs/plans/](docs/plans/)(결정 기록) · [docs/research/](docs/research/)(조사·라운드).
세션은 `docs/STATUS.md` 를 먼저 읽고 시작한다.

## 응답·작업 규칙

- 응답·주석·문서는 **한국어**. 코드·경로·식별자는 원문. 영어가 많은 긴 글은 쓰지 않는다.
- **커밋·푸시는 사용자가 「커밋」「푸시」라고 말할 때만** 한다. 계획서·코드를 고친 뒤 스스로 커밋하지 않는다.
- 사실은 저장소·공식 문서에서 확인한 것만 적고, 재지 않은 것은 「재 보지 않았다」로 표시한다.
- 화면·소리가 바뀌는 작업은 브라우저로 실제로 보고, 캡처 또는 기록을 `docs/qa/` 에 남긴다. 테스트 통과만으로 끝내지 않는다.
- 기능 하나에는 측정 하나(봇 시뮬레이션 또는 사람 시험). 재지 못하는 기능은 스토리로 올리지 않는다.
- PR 하나는 스토리(계획서 단계) 3개 이하.

## 라이선스·외부 코드

- **GPL · AGPL · CC-BY-NC** 저장소의 코드·에셋은 복사하지 않는다. 읽고 구조만 배운다.
- 내려받은 저장소의 코드는 **실행하지 않는다**(읽기만). 권한 분류기가 막으면 우회하지 않는다.
- 치트·트레이너 저장소는 내려받지 않는다.
- MIT·Apache·CC0 를 가져올 때는 파일 머리에 출처와 고지를 남기고 `CREDITS.md` 에 적는다.
- **CC BY 4.0 에셋(출처 표기)도 쓴다**(대표 12-07). 모델마다 credit 한 줄과 고친 것을 `public/packs/legend/isle/pf/credits.json` · `CREDITS.md` · 게임 안 「만든 사람들」 화면에 남긴다. Polyfork(polyfork.dev)는 `D:/tools/polyfork/pf.py get <id> --meta` 로 **쓸 때 하나씩** 받고 `python tools/import_polyfork.py` 로 들인다 — 카탈로그 통째로 받기 · `.mjs` 를 CDN 에서 불러오기 · 「Polyfork 라이선스」 길(재배포 금지라 공개 저장소에 안 맞다)은 쓰지 않는다. 체스 말 · 섬 주민(동물 · 사람 캐릭터)은 자체 제작만.

## 이 PC 에서만

- `main` 에는 다른 PC 의 다른 게임 작업이 섞여 온 적이 있다(기획서 §10-18). **이 PC 에서 만든 것만 이 게임**이다. 병합 전에 커밋 출처를 확인한다. 원본은 `archive/other-pc-games` 브랜치.
- C: 여유가 적다. 모델·캐시·가상환경·데이터는 **D:** (`D:\hf-cache`, `D:\tools`, `D:\tmp\pip-cache`).
- GPU 8GB 라 ComfyUI 와 TRELLIS 를 동시에 돌리지 않는다.

## 명령

```bash
npm run dev        # Vite, 3000 포트 (.claude/launch.json 의 dev)
npm test           # 빠른 테스트 441개, 약 7초
npm run test:slow  # 300판 시뮬 + AI 기록-재생 전체 묶음, 약 160초 (CI 에서 돈다)
node tools/ai_golden.mjs replay   # AI 기록-재생(`test/fixtures/ai-golden*.json`). AI 를 일부러 바꿨을 때만 record 로 다시 만들고 몇 건이 왜 달라졌는지 적는다 — 기록은 손으로 고치지 않는다
npm run build      # vite build → dist/
npm run lint       # tsc --noEmit, 오류 0 (CI 포함)
npm run gate:assets   # GLB 삼각형·본·텍스처·크기·pack.json 참조 (--report 로 표)
npm run gate:bundle   # 빌드 뒤 JS/CSS gzip 상한 (끝 값 3 = dist 에 옛 빌드가 섞였다 — 다시 빌드)
npm run gate:drawcalls # 빌드 뒤 헤드리스 Chrome 으로 초기 국면·잡기 세 칸·계약전 첫 화면 드로우콜 ≤ 100 (DRAWCALL_URL 로 떠 있는 서버 사용 가능)
```

동물 말(기본 기물 · 성장 외형) 제작의 **정본은 `~/.codex/skills/wild-crown-character-pipeline`**(2026-11-26 사용자 결정 — 로컬 TRELLIS → `tools/prepare_legend_piece.py` → `tools/build_looks.py --remaster-growth`). `~/.claude/skills/chess-character-pipeline` 은 건물 · 바다 소품(`tools/make_building.py`)과 멈춤 감시 · 렌더 확인 요령으로 남고, 그 안의 `tools/make_biped.py` 순서는 옛 절차라 새 말에 쓰지 않는다. 긴 작업은 산출물이 늘어나는지로 감시한다.

## 운영 콘솔 · 에이전트 배선 (2026-11-27 판, [계획](docs/plans/2026-11-26-ops-console-plan.md) · [기록](docs/qa/2026-11-27-agent-console.md))

```bash
npm run console          # http://127.0.0.1:8766/ — 오피스 · 현황 · 검사 줄 · 조직도 · 결재함 · 일정 · 업무 일지 · 브리핑 · 규칙집 (python bin/console.py --open, 읽기 전용, 이 PC 에서만)
npm run inbox            # 대표가 결재함에 남긴 「고쳐 줘」 (python bin/console.py inbox)
python bin/console.py check <lint|test|golden|assets|bundle|drawcalls>   # 검사를 돌리고 결과를 콘솔 기록에 남긴다(끝 값은 검사의 끝 값)
python bin/console.py post "제목" --detail "…" --sev high|mid|low        # 대표 결정이 필요한 것을 결재함에 올린다
npm run floor            # 하한선 검사(python bin/quality_gate.py): 테스트 약화 · 삼킨 오류 · 게이트 숫자 변경을 diff 에서 잡는다. --tests 로 npm test 까지
npm run test:console     # 콘솔 · 하한선 검사의 파이썬 테스트 59개
npm run round -- <폴더>  # 세 모델 라운드 실행기(agy · grok · codex): 통합자의 r1-claude.md 가 먼저 있어야 돈다. 답만 골라 r1-*.md 로, 인용 판정까지
# LLM 체인이 모두 한도면 D:\tools\llm-free last_resort — 전역 CLAUDE.md 「LLM 한도 폴백」 (run-round.mjs 가 한도로 막힌 모델 자리를 채우고 engine 을 r1-<모델>.md · round.json 에 남긴다. LLM 가상 플레이어는 무료로 바꾸지 않고 그 판을 건너뛴다)
node tools/agents/citations.mjs <답.md>     # 답의 파일:줄 이 실제로 있는가(있다는 것만 본다 — 내용 대조는 통합자의 일)
node tools/gpu_lock.mjs run <이름> -- <명령>  # GPU 를 쓰는 작업은 이것으로 감싼다(권고 락: 이 락을 거친 작업끼리만 막는다)
npm run console:old      # 11-26 의 Node 콘솔(tools/console, 8770): 「검사 돌리기」 버튼이 있다. 결재 기록은 docs/console/ 로 따로 — 새 콘솔이 읽지 않는다
```

세션 규칙:
- **주마다 복기**(타워 N-20261217-6 · 한 주 월~일이 단위, 편 이름 `2026-w51` 꼴): 그 주 첫 세션은 `python -X utf8 D:/control/work_retro.py brief --floor chess` 를 돌려 지난 주 숙제 · 자주 나온 지적 · 먼저 열 문서 · 30일 안 쓴 층 스킬을 보고 해당 문서를 실제로 연다. 일을 나눠 맡길 때는 담당(어느 에이전트 · 모델 · 스킬)을 먼저 말하고, 범용 에이전트만 부르기 전에 「안 쓴 스킬」 목록을 한 번 본다. 대표가 지적하면 그 자리에서 고치기 → 도구 · 시험 고치기 → `docs/STATUS.md` 한 줄 → 관련 스킬 한 줄. 출시 · 큰 기능을 넘기기 전이나 주의 마지막 세션에는 `retro --floor chess --episode <이번 주>` 총평을 대표에게 그대로 보인다(잘한 것만 고르지 않는다). 복기 도구는 읽기만 — 층에서 고치지 않는다.
- 세션을 열면 `docs/STATUS.md` 다음에 `npm run inbox` — 대표의 「고쳐 줘」를 읽고, 규칙 · 스킬 · 테스트에 반영한 뒤 `python bin/console.py resolve <id> --note "…"` 로 닫는다. 닫기 전까지 그 건은 결재함에 「고치는 중」으로 남는다 — 고치지 않고 닫지 않는다.
- 대표 결정이 필요한 것은 대화에만 두지 않고 `python bin/console.py post` 로 결재함에 올린다.
- 대표가 **이 대화에서** 결재 건을 분명히 승인하거나 고쳐 달라고 하면, 일을 하기 전에 기록으로 닫는다(2026-11-29 · 통합 타워와 어긋나지 않게): `python -X utf8 D:\control\tower.py inbox chess` 로 결재 id 를 찾고 `python -X utf8 D:\control\tower.py decide chess <결재id> approve|fix --note "대표가 한 말 그대로"`. 대표의 말이 없으면 쓰지 않는다 — 추측 · 묵시적 동의 · 스스로의 판단으로 적지 않는다. 게이트 · 문턱값 변경 승인은 여기 해당하지 않는다(대표가 콘솔에서 직접).
- 100KB 넘는 로그 · JSON · 라운드 기록은 통째로 Read 하지 말고 `mcp__context-mode__ctx_execute` 로 요약 스크립트를 돌려 결과만 받는다. 개수 세기는 `ctx_search` 상위 5건이 아니라 `ctx_execute` 안에서 전수 집계한다(타워 N-20261215-13 · MCP 만, 훅 없음). `ctx_execute` · `ctx_batch` 는 자동 허용 목록에 넣지 않는다. 이상하면 `claude mcp remove context-mode -s local`.
- 코드 변경을 끝냈다고 말하기 전에 `npm run floor`. **실패를 게이트 · 기대값 · 문턱값을 고쳐서 없애지 않는다** — 원인을 고치거나 대표 승인을 받는다. 숫자는 [CONSTRAINTS.md](CONSTRAINTS.md).
- 검사는 `python bin/console.py check <이름>` 으로 돌려야 콘솔의 검사 줄에 남는다(그때의 커밋과 지금이 다르면 「예전 결과」로 보인다).
- 커밋한 뒤에는 `check lint · test · golden · assets · bundle` 을 다시 돌려 검사 줄을 지금 커밋에 맞춘다(약 1분). 드로우콜은 화면을 바꿨을 때 돌린다(타워 N-20261203-19).
- 화면 작업을 시작할 때 맞는 스킬을 이름으로 부른다: 셰이더 `threejs-shaders` · 깨짐이나 느림 `threejs-debug-profiler` · HUD 와 메뉴 `threejs-game-ui-designer` · 동작 `threejs-animation`. 역할별 짝은 `console/org.json` 의 `skills`(타워 N-20261203-19).
- 조직도는 `console/org.json`(맡은 일 22개). 일을 늘리거나 바꾸면 이 파일만 고치고, **상태를 재는 판정**은 `bin/console.py` 의 `probes()` 에 함께 넣는다. 재지 못하는 일은 초록으로 칠하지 않는다(회색 「기록만」).
- 콘솔은 읽기만 한다. 쓰는 곳은 `data/console/` 하나(결재 `decisions.jsonl` · 받은함 `inbox.json` 은 커밋, 검사 결과는 커밋하지 않는다). 화면의 버튼은 기록만 하고, 커밋 · 푸시 · 배포 · 원격 DB · 검사 실행을 하지 않는다. `.env.local` 을 읽지 않는다.
- 바탕화면 「WILD CROWN 운영 콘솔」(`pythonw bin\console.py --open`)을 더블클릭하면 서버를 띄우고 화면을 연다. 이미 떠 있으면 화면만 열고, `bin/console.py` · `console/*` 가 바뀌었으면(`/api/ping` 의 `ver`) 옛 서버를 끄고 새로 띄운다.

## 구조

| 경로 | 내용 |
| :--- | :--- |
| `src/wizardChessEngine.js` | 체스 장면·안무·카메라 (6,300줄, 단일 파일) |
| `src/rules/` | `chess.js` 심판 `referee.js`, AI, 이어 하기. 왕관 러시 `crownRush.js`(규칙) · `crownRushData.js`(만든 파일 — `PUZZLE_RUSH=1 node tools/crown_puzzles.mjs 450 9100 120`), 화면은 `src/fx/rushBar.js`, 시작은 `wizardChess.startRush()` |
| `src/village/` | 섬 경제 `economy.js`, 장면 `islandScene.ts`, 저장 |
| `src/cards/` | 카드 주머니·도감 |
| `src/fx/`, `src/audio/` | 효과·바다·소리. 왕관 슬롯머신은 `src/fx/slotMachine.js`(DOM, 레버를 기다린다 — 검증 스크립트는 `wizardChess.pullLever()` 로 당긴다. 멈춘 뒤 4초 동안 「이대로 · 잠금 · 다시 돌리기」를 고른다 — `slotKeep()` · `slotLock(i)` · `slotRespin()`, 판 수 2 미만이면 없다). 걸기(판 키우기)는 `declareWager()` · `wagerOpen()`. 차례 상한에서 보석이 같으면 조커 낙하 연장(`src/rules/contractGame.js` `hillState`, 검증 국면은 `docs/qa/2026-11-19-joker-drop/gen-fixtures.mjs`). 오늘의 계약은 `src/rules/dailyContract.js`(날짜 시드 → 세트 · AI 시드 · 칸 줄 · 공유 글), 시작은 `wizardChess.startDaily()`, 상태 `dailyState()`, 내보내기 `shareDaily()` — AI 를 고치면 같은 날의 판이 빌드마다 달라진다. 슬롯 소환전(시험)은 `?lab=summon` — 규칙 `src/rules/summonGame.js`, 화면 `src/fx/summonHud.js`, 상태 `debugSummon()`, 레버 `summonPull()`. 3대 3 소환전(시험)은 `?lab=trio` — 빈 판에 같은 말 셋씩 · 킹과 증원 없음 · 둘 먼저 잡으면 승리 · 25반수 뒤 조커 낙하. 규칙 `src/rules/trioGame.js`, 화면 `src/fx/trioHud.js`(세 칸 릴 · 점수판 — 위쪽 단추 줄 아래 끝을 재서 붙는다), 상태 `debugTrio()`, 검증 `docs/qa/2026-11-24-trio/verify-trio.mjs`. 기념물의 「그 수 다시 보기」는 `wizardChess.replayKeepsake({ moves, color, set, line })`(퍼즐 `kind: 'memory'` — AI 쉼 · 입력 막힘 · 이어 하기 안 씀, 두는 판이 있으면 `keepsakeBusy()` 가 거절). 킹 없는 판은 `openFen`(`src/rules/referee.js`)으로 연다 — `new Chess(fen)` 은 던진다. 도파민 사다리 · 필살기는 `src/fx/fxLadder.js`(한 수의 계단 0~4, 순수) · `src/fx/finisherFx.js`(늦게 받는 효과 묶음, 메시 넷), 상태 `debugLadder()`, 연출만 끄기 `setLadderFx(false)`(같은 장면 견주기용). 결정타 동안 결과 창은 `body.fx-hold` 로 1.9초 가린다 — 결과 창을 기다리는 검증은 그만큼 늦게 본다. 결정타 스펙터클은 `src/fx/spectacleFx.js`(늦게 받는 묶음, 메시 다섯, 2.6초 · 시간의 순수 함수) — 어느 시각이든 멈춰 그리기 `debugSpectacle(kind, { at, from, t })`(`null` 로 끔), 잡기 결정타는 타격 0.55초 전에 기를 모으기 시작한다(`preChargeSpectacle`), 켜져 있으면 결과 창은 타격 약 3.1초 뒤에 열린다. 효과음 `public/audio/spec-*.ogg` 는 ElevenLabs 웹 앱의 효과음 화면에서 만든다(사용자 지시 11-24: API 키가 아니라 콘솔에서 — 프롬프트는 `audio/manifest.json` 의 `spectacle`, 절차는 `docs/qa/2026-11-23-spectacle.md`) |
| `src/packs/packManifest.js` | 팩 매니페스트 로더·검사기 |
| `src/net/`, `src/rank/`, `worker/` | 친구 대전 전송·기기 신분, 랭크 보고·Glicko-2, Cloudflare Worker `/api/rank` + D1 |
| `public/packs/legend/` | 동물·건물·소품 GLB, `pack.json` |
| `tools/` | Blender·TRELLIS 파이썬 도구 |
| `test/*.test.mjs` | 규칙·경제·팩 테스트 |
| `docs/stories/` | 열린 작업 단위(예정) |

## 저장 키

`localStorage`: `wildcrown.resume.v1`(이어 하기) · `wildcrown.pouch.v1`(카드 주머니) · `wildcrown.identity.v1`(기기 익명 서명 키, 랭크) · `wildcrown.skill.v1`(AI 판 실력 점수·단계, DR-M1) · `wildcrown.rush.v1`(왕관 러시 최고 기록 · 횟수) · `wildcrown.daily.v1`(오늘의 계약: 날마다 첫 판의 기록 60일치 · 연속 일수) · `wildcrown.summon.v1`(소환전 시험 기록: 연 판 · 끝난 판 · 한 판 더 `again` · 레버 횟수) · `wildcrown.trio.v1`(3대 3 시험 기록: 연 판 · 끝난 판 · `again` · 끝난 까닭) · `wildcrown.contract.v1`(계약전 전용 기록과 상대 사다리 `rung`, 다시 돌리기 · 걸기 횟수 `offered` · `respun` · `wagerSeen` · `wagered` · `wagerWon`, 비긴 판이 쌓은 판돈 `pot`, 연습 표시 `practice`, 기본이 켬이고 메뉴에서 끄면 `on=false`, 시험 스위치 `?lab=contract`(늘 켬, 첫 연습 자동 열기 없음) · `?lab=classic`(이 접속만 보통 체스), SC-1·IR-1) · 마을 저장 `wildcrown.village.v1` 의 `keep`(잡은 칸의 기념물: 칸 · 종류 · 크기 · 그 수의 기보, `src/village/keepsakes.js`) · `keptKeys`(받은 판 열쇠) · 마을·카드·설정 스토어(`wildcrown.fx.v1` 의 `post:false` 면 화면 보정 끔, 시험 스위치 `?post=0|1`). 시험으로 저장을 건드렸으면 시험 전으로 되돌린다.
