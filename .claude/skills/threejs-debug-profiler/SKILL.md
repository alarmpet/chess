---
name: threejs-debug-profiler
description: "Debug and profile Three.js browser games: blank canvases, HDR bloom NaN blackouts, composer/depth feedback bugs, render and runtime errors, asset and audio loading, animation/retargeting bugs, resize, mobile input, plus performance profiling of draw calls, triangles, textures, memory, shader/VFX/post-processing cost, and bundle size. Use when diagnosing defects or optimizing frame times; not for greenfield feature authoring. 한국어 요청: 「화면이 검게 나와」 · 「깨져」 · 「끊겨」 · 드로우콜 · 셰이더 NaN 원인 찾기."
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

# Three.js Debug Profiler

Find root causes and optimize measured bottlenecks without breaking playability.

Resolve `<this-skill-dir>` from the actual loaded skill file; resolve sibling skills beside it before runner-discovered alternatives.

Follow the changed behavior's scope. Reuse the lead's existing reproduction and evidence; verify the affected path after a fix. A passing focused check only needs broader testing when shared behavior changed or an unresolved risk warrants it. Return measurements and defects to the lead for the consolidated verification pass.

## Reference

`references/debug-playbook.md` — ordered triage for blank canvas, asset and audio loading, loop/animation/physics, input and mobile, the profiling sequence, and the `__THREE_GAME_DIAGNOSTICS__` shape. Read it when debugging or profiling anything non-obvious.

## Debug

Reproduce first, with the same command and URL the user had, and read the console, page, and network errors. Find the module that owns the failure (renderer, loop, camera, scene, assets, audio, input, physics, UI, or base path), fix the root cause there, and retest the exact broken path. The playbook's triage order covers the common causes, such as more than one active loop, a canvas whose display size doesn't match its drawing buffer, and wrong delta units.

## Profile

Profile the production preview when user-facing performance matters. Baseline one fixed scenario, classify the bottleneck (CPU, GPU draw, fragment, vertex, memory, or network), change one thing, and re-measure the same scenario, confirming visuals and playability held. The playbook lists the metrics to baseline and the optimizations in order of payoff.

## Report

Lead with the root cause or the measured bottleneck. Then files changed, baseline and post metrics, commands, screenshots, the broken path retested, and residual risks.

「없다」 · 「재현 안 됨」이라고 쓸 때는 찾아본 범위를 같이 적는다 — 커밋, URL · 시험 스위치(`?lab=…`), 뷰포트, 국면 · AI 시드 · 판 수, 본 로그(`python bin/console.py check` 결과가 「예전 결과」가 아닌지, CI 면 잡이 실제로 돌았는지 steps 수). 표본 하나(한 판 · 한 시드 · 한 화면)로 「재현 안 됨」을 판정하지 않는다(타워 스킬 교환 X15, 출처 az-review).
