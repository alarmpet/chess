---
name: threejs-game-ui-designer
description: "Design premium Three.js game UI: HUDs, menus, overlays, pause/win/lose screens, settings, icon controls, touch UI, typography, responsive layout, safe areas, text fit, and UI/world cohesion. Use for HUD and overlay layout or styling; not for 3D scene rendering, shaders, or VFX (threejs-aaa-graphics-builder, threejs-aaa-vfx-builder). 한국어 요청: HUD · 메뉴 · 결과 창 · 설정 화면, 「눈에 안 띄어」 · 「UI 가 허접해」 · 「글자가 잘려」."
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

# Three.js Game UI Designer

Make game UI intentional, readable, responsive, and specific to the genre.

Resolve `<this-skill-dir>` from the actual loaded skill file; resolve sibling skills beside it before runner-discovered alternatives.

Preserve the user's requested scope and style. For a narrow HUD fix, retain the existing design and check the changed state and target viewports. For a complete UI pass, use the full workflow below. Mobile input is required when mobile is a target, not because a desktop-only game has UI.

## Reference

`references/ui-patterns.md` — hierarchy and required states, HUD zones, menus, touch controls, responsive constraints, style cohesion, and state wiring. Read it before designing HUDs, menus, overlays, touch controls, or responsive layout.

Load `threejs-image-generator` when logos, icons, GUI art, faction marks, menu backgrounds, or 2D HUD assets would raise the quality. `threejs-3d-generator` only for genuine 3D menu objects and diegetic props, not flat HUD elements.

## Workflow

1. Capture desktop and mobile screenshots of what exists.
2. Inventory the UI states: gameplay, pause, settings, fail and retry, win or milestone, loading, touch controls.
3. Set the hierarchy: survival and status, then objective, then feedback, then flavor.
4. Replace utility stat cards with authored clusters, meters, badges, icons, alerts, and modal states.
5. Use stable dimensions, safe-area padding, text-fit constraints, and hover/pressed/focus/disabled states.
6. Wire UI to game state rather than duplicating game rules inside UI code.
7. Check text fit and overlap with the longest likely values, safe areas, touch targets, and real state changes on both viewports.

## What goes wrong

A generic dashboard of stat cards · UI covering the player, threats, or the next decision · text that shifts and clips on mobile · decorative panels that reduce readability · touch controls that look right but emit no intents.

## Report

UI intent and states covered, files changed, target-viewport screenshots, text-fit and overlap findings, safe-area and touch-target evidence where applicable, and remaining risks. Feed these results into the lead's consolidated pass rather than rerunning unchanged game-wide checks.
