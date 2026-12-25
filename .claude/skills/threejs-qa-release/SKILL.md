---
name: threejs-qa-release
description: "Verify and release Three.js browser games: playtest QA, automated bot playtests, mobile and responsive checks, production builds, static-hosting base paths, debug gating, bundle review, screenshots, visual regression baselines, canvas-pixel inspection with measured metrics, and release risk reports."
---

> **출처**: [majidmanzarpour/threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills) 커밋 `8cbda8b`(2026-11-30 받음) · MIT © 2026 Majid Manzarpour — 전문은 `../LICENSE-threejs-game-skills.txt`. 본문은 원문 그대로다.
>
> **WILD CROWN 에서 쓸 때(이 머리말이 본문보다 먼저다)**
> - 이 저장소의 `CLAUDE.md` · `CONSTRAINTS.md` 가 이 스킬보다 우선한다. 커밋 · 푸시는 대표가 말할 때만, 응답은 한국어.
> - 원문의 `scripts/`(검사기 · 생성기 · 스캐폴드)는 **설치하지 않았고 실행하지 않는다**(받은 저장소 코드는 읽기만). 같은 일은 우리 도구로: 화면 검사 `npm run gate:drawcalls` · `tools/` 의 검증 스크립트 · `docs/qa/` 기록.
> - 외부 생성 API(Tripo · Gemini · ElevenLabs API 키)는 쓰지 않는다. 말 · 건물은 로컬 TRELLIS(`wild-crown-character-pipeline`), 효과음은 ElevenLabs 웹 화면(대표 지시 11-24).
> - 숫자(드로우콜 100/150 · 번들 400KB 등)는 `CONSTRAINTS.md` 의 값이 정본이다. 원문의 예산표는 출발값으로만 읽는다. 게이트를 고쳐 통과시키지 않는다.
> - `artifacts/` 대신 `docs/qa/<날짜>-<주제>/` 에 증거를 남긴다. 이 게임은 퍼즐(체스)이다 — 점수표의 Enemies/Rewards 는 「상대 말 · 잡기 보상」으로 읽고, 장르에 없는 적 · 전리품을 지어내지 않는다.
> - 계획: `docs/plans/2026-11-30-threejs-skills-upgrade-plan.md`.

# Three.js QA Release

Prove the game works the way a player will meet it, then prepare a shippable build with its known risks.

Resolve `<this-skill-dir>` and local references from the actual loaded skill file; resolve sibling skills beside it before using runner-discovered alternatives. Run the inspector from the game project with its npm dependencies installed.

## References

| File | Read it when |
| --- | --- |
| `references/release-checks.md` | mobile verification, production release, performance evidence, or release-failure traps |
| `references/visual-test-harness.md` | screenshot baselines, visual regression, UI or generated-asset regression protection |
| `references/playtest-bot.md` | release-ready gameplay claims, difficulty and fairness checks, or a loop never driven by scripted input |

## QA pass

For a complete game use the full pass below. For narrow edits select checks covering the affected behavior, states, and target viewports. Reuse valid specialist evidence from the same code revision; the lead owns one consolidated pass. Repeat only after relevant changes, failures, or unresolved concerns. An explicit desktop-only scope does not require adding mobile gameplay.

1. Install dependencies, run build and typecheck, start the dev or preview server.
2. Open the browser target and capture console, page, and network errors.
3. Confirm non-blank, visually varied canvas pixels.
4. Capture active play on each target viewport (desktop and mobile by default), not just the title screen.
   - 새 · 바뀐 모델(동물 말 · 섬 건물 · 소품 · 필살기 효과)이 있으면 캡처를 직접 열어 두 번 본다: 1배에서 한 물건으로 읽히는가(「이게 뭐냐」에 한 낱말), 4배로 키운 자른 그림에서 빈 면 · 빈 구석 · 맨 회색 면이 없는가. 빈 면은 미완성이다. 4배 컷은 `docs/qa/` 기록에 함께 남긴다(타워 스킬 교환 X16, 출처 blender-short).
5. Exercise the main input, objective progression, fail and retry, and whatever changed most recently.
6. Check HUD text fit, safe areas, touch targets, and responsive layout.
7. When audio changed: user-gesture unlock, SFX triggers, ambience loop start and stop, pause and restart cleanup, mute and volume, decode errors.
8. Decide on a visual test harness. For premium, release-ready, UI-heavy, or generated-asset work a harness is usually worth it; say so either way.
9. Run the bot playtest (`tests/bot-playtest.template.ts` in scaffold games) for release-ready gameplay claims and report its metrics JSON.
10. When animation or signature multi-phase VFX changed, capture a short unpaused sequence and inspect locomotion, clip transitions, feet, rig deformation, VFX anticipation → impact → aftermath timing, selective bloom readability, and attack/contact sync using `references/visual-test-harness.md`.

Screenshots alone do not cover gameplay changes.

## Canvas inspector

```bash
node <this-skill-dir>/scripts/inspect-threejs-canvas.mjs --manifest artifacts/evidence.json --url http://127.0.0.1:5188 --seed 42
```

Declare the pass's viewport/state pairs in `artifacts/evidence.json` first, with a fresh run ID; the format and the test-hook contract are in `threejs-game-director/references/evidence-manifest.md`. One command captures every declared pair in a single browser and prints one line per capture: PASS/FAIL, GPU, pixel metrics, over-budget rows, error counts, and the report and screenshot paths. Open a report file only when its line needs more detail. Include all requested states; do not remove a failing slot to make the manifest pass. For a one-off check, `--state <name> [--mobile]` captures a single view, and omitting `--state` checks only the current view. Scaffold games have their own copy as `npm run inspect:canvas`.

The metrics are the Measured Evidence for the visual scorecard in `threejs-aaa-graphics-builder/references/visual-scorecard.md`. Over-budget rows need a documented tradeoff, and blank-canvas or error conditions exit non-zero.

## Release pass

Inspect package scripts, Vite config, base path, and public assets → gate debug UI, logging, and test helpers → run the production build and preview it on a static server → check the built output on target viewports → review bundle and large assets → document the deploy command, host assumptions, and residual risks.

## Report

Lead with the result and unresolved defects. Put the detailed commands, manifest, captures, motion evidence, controls exercised, issues fixed, and deployment notes in the project's evidence report. Include the harness decision and bot metrics when in scope. Return the artifact path to the lead; passing pixels and acknowledged state hooks do not establish aesthetic quality or successful gameplay by themselves.
