# 세션 지시문 — 섬(아틀란티스 마을) 꾸미기 퀄리티 (2026-12-03)

> 이 문서를 **D:\chess 세션**에 그대로 붙여 넣거나 「`docs/plans/2026-12-03-island-decor-session-brief.md` 대로 진행해」라고 말하면 된다.
> 계획 본문은 `docs/plans/2026-12-03-island-decor-quality-plan.md`(개정 1)다. 근거 원문은 `docs/research/agent-rounds/2026-12-03-island-decor-quality/` 에 있다.

## 대표가 원하는 것
「체스판이 아니라 **섬 꾸미기 서브게임**을 영상(Bellwater) 속 게임처럼 아주 퀄리티 높게.」
- 대상: `src/village/islandScene.ts` · `src/village/undersea.ts`(마을 섬 장면).
- **범위 밖:** 체스판 장면(`wizardChessEngine.js` · `seaBiome` · `openSea` · `horizonIsland` · 판 postFx · TS-5~8)과 공유 `src/fx/reefLife.js`. 판 화면이 1픽셀이라도 바뀌면 안 된다.

## 먼저 읽을 것 (이 순서)
1. 이 저장소의 `CLAUDE.md` · `AGENTS.md` · `docs/STATUS.md` 맨 위
2. 계획 본문 `docs/plans/2026-12-03-island-decor-quality-plan.md` 전부
3. 라운드 `README.md`(대조표 · 버린 주장)와 `VIDEO_ANALYSIS.md`
4. 영상 스킬 원문 `docs/research/agent-rounds/2026-12-03-island-decor-quality/mengto/*.md`

## 0단계 — 영상 오픈소스(MengTo/Skills, MIT) 설치
- 출처: https://github.com/MengTo/Skills, 커밋 `d84065d6b19f4a2cf69b550e342d651a82411840`. 사본이 `D:/tmp/mengto/skills/agent-skills/game-development/` 에 있다.
- 스킬마다 `SKILL.md` 와 `LICENSE` 가 들어 있다. 폴더째 `.claude/skills/` 로 복사해 기존 `threejs-*` 옆에 둔다.
- 섬 작업에 쓰는 7개만 복사한다:
  - `site-3d-game-structures`
  - `texture-3d-game-landscapes`
  - `animate-3d-construction`
  - `design-glass-game-hud`
  - `optimize-threejs-games`
  - `build-mobile-threejs-games`
  - `build-game-audio-feedback`

```bash
SRC=D:/tmp/mengto/skills/agent-skills/game-development
for s in site-3d-game-structures texture-3d-game-landscapes animate-3d-construction design-glass-game-hud optimize-threejs-games build-mobile-threejs-games build-game-audio-feedback; do cp -r "$SRC/$s" .claude/skills/; done
```
- `D:/tmp` 사본이 없으면 위 주소에서 같은 커밋을 다시 받는다(`git clone` 후 `git checkout d84065d`).
- `CREDITS.md`(없으면 지금 쓰는 출처 기록 파일)에 「MengTo/Skills game-development 7종, MIT, © 2026 Meng To, 커밋 d84065d」를 한 줄 넣는다.
- 일본풍 양식은 가져오지 않는다(문법만). 유료 생성기(Tripo · Meshy)와 ElevenLabs 는 쓰지 않는다.

## 진행 순서와 멈출 곳
| 단계 | 내용(계획 §3) | 대표 승인 |
|---|---|---|
| 0 | **목표 그림**: Flow 이미지(크레딧 0) 1장 + Grok 2~3장. `flow-browser-ops` 스킬, ego-browser. 결과를 `docs/concepts/2026-12-03-island-target/` 에 두고 **대표에게 고르게 한 뒤 멈춘다** | 고르기 필요 |
| A | A1 섬 전용 저폴리 산호 `*_isle.glb`(`tools/keepuv_low.py` → gltf-validator, `undersea.ts` `populate(load)` 에 이름을 바꿔 주는 로더). A2 초점 정리 | 불필요 |
| B | B1 점유 칸 가장자리 풀 · 돌, B2 길 잇기, B3 정적 그림자(폰은 A/B), B4 AO, B5 해 하나 | 불필요 |
| C | 흙 단면 외곽 · 나무 3종 · 건축 키트 · **짓기 연출(drawRange)** · 전이 소품 키트 · 해저 폐허 · 살아 있는 섬 | **필요** — 11-30 계획 「새 모델 없음」의 섬 한정 예외(계획 §6 확인 1). 답을 받기 전에는 A · B 까지만 한다 |
| D | 폰 섬 HUD 한 줄 칩 + 아래 툴바 | 불필요 |

- 단계마다 끝나면 측정과 그림을 남기고 대표에게 짧게 보고한다. 다음 단계로 넘어가도 된다(C 만 예외).
- 윤곽선(OutlineEffect) 유지 여부와 Flow · Grok 생성물 쓰임새는 0단계 그림을 고를 때 함께 묻는다(계획 §6 확인 2 · 3).

## 측정 · 게이트 (단계마다)
- `SCORE_GPU=1 node tools/scorecard_capture.mjs`: 섬 장면, 데스크 1440×900 · 폰 390×844, 시드 7.
- `npm run gate:drawcalls:village`(≤150), `npm run gate:assets`, `npm run build && node tools/bundle_gate.mjs`(≤400KB · 지금 398).
- `npm run gate:drawcalls`(판 ≤100)는 **판이 그대로인지** 확인하는 용도로 돌린다. 판 수치가 기준선과 같아야 한다.
- 끝에 `npm run floor`.
- 전후 그림은 `docs/qa/<날짜>-island-decor/` 에 목표 그림과 나란히 둔다.
- 기준선(12-03): 섬 고정 저장 119콜 · 1,370,998 tri, 새 저장 41콜 · 1,040,716 tri.
- GPU 를 쓰는 측정 · 생성(TRELLIS · 렌더)은 `python D:/tools/gpu-lock/gpu_lock.py run <이름> -- …` 로 감싼다.

## 도구
- **Blender 5.2 헤드리스**: 모든 모델 · 감량 · AO 굽기. `tools/keepuv_low.py` · `make_building.py` · `make_prop.py` 를 확장한다.
- **Blender MCP**: 창을 열면 `mcp__blender__look` 으로 여러 각도에서 본다. Poly Haven 은 CC0 만 쓴다.
- **로컬 TRELLIS**: 개성 소품만(`chess-character-pipeline` · `trellis` 절차). 건물 본체 · 지형 · 나무에는 쓰지 않는다.
- **three.js**: 저장소 스킬 `threejs-*` 와 위에서 설치한 MengTo 7종.
- **에셋 처리**: `D:/tools/ktx`, `D:/tools/gltf-validator/…/gltf_validator.exe`. 도구 위치는 `D:/tools/REGISTRY.json` 에 있다.

## 하지 말 것
- 64칸을 지형 GLB 하나로 합치기(피킹이 `:1690` 인스턴스 번호에 묶여 있다).
- 공유 산호 GLB · `reefLife.js` 를 고쳐 판까지 바뀌게 하기.
- 게이트 숫자 올리기.
- Flow · Grok 그림을 텍스처로 직접 쓰기.
- 감량 없이 TRELLIS 결과 넣기.
- **커밋 · 푸시는 대표가 「커밋」이라고 할 때만**(CLAUDE.md:10).

## 끝 보고
- 단계별로 무엇을 바꿨는지(파일:줄)를 적는다.
- 측정 전후표: 콜 · tri · 번들 · 판 불변 확인.
- 목표 그림 옆 전후 그림 경로.
- 아직 남은 것과 대표 결재 대기 항목.
