---
name: threejs-gameplay-systems
description: "Build and iterate playable Three.js game systems: starter scaffold, architecture, design briefs, core loops, level and encounter design, entities, input, camera, collision and physics, scoring, objectives, and kinesthetic game feel (hitstop, trauma shake, FOV punch, squash-stretch). Use for first playable slices, new Vite/TS/Three.js setups, mechanics, physics, and feel; not for custom 3D VFX shaders (threejs-aaa-vfx-builder) or art/lighting passes (threejs-aaa-graphics-builder). 한국어 요청: 타격감 · 멈춤 · 화면 흔들림 · 손맛, 「잡는 맛이 없어」."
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

# Three.js Gameplay Systems

Create or evolve a playable browser game loop with clear ownership, responsive controls, deterministic update order, and a space that shapes player decisions.

Resolve `<this-skill-dir>` and local references from the actual loaded skill file; resolve sibling skills beside it before using runner-discovered alternatives.

## References

| File | Read it when |
| --- | --- |
| `references/game-feel.md` | tuning feel, juice, impact, hitstop, screenshake, or claiming polished gameplay |
| `references/genre-design.md` | designing levels, arenas, tracks, waves, holes, puzzles, encounters, or difficulty curves |
| `references/physics-engine-selection.md` | adding or changing physics, collision-heavy gameplay, vehicles, rolling balls, character controllers, sensors, moving platforms |

## Start here

```bash
python3 <this-skill-dir>/scripts/create_threejs_game.py ./my-game
```

Copies `assets/threejs-vite-game/`, rewrites the project name, and gives the game its own visual test and canvas inspector. `--force` copies into a non-empty directory, overwriting files that collide with the scaffold and leaving everything else in place.

## Design first

For broad game creation or a substantial design change, write three short artifacts or update the existing ones. A narrow mechanic fix uses the existing design and preserves unrelated systems:

**Design brief.** Player promise (the fantasy in one sentence) · target feeling · primary verb · secondary verbs · what the player repeats every 5–30 seconds · what changes across 1–5 minutes · how they lose, learn, and restart · what is rewarded and what creates risk · what a better player does differently · how the next decision is communicated · non-goals for this slice.

**Core loop contract.** `Player does [verb] to achieve [objective] while [pressure] creates risk; success gives [reward], failure causes [cost/retry].` Then prove each clause in code: the verb is mapped to real input, the objective is visible in world or HUD, pressure exists inside the first playable minute, reward changes state rather than only visuals, failure teaches what happened, and restart is fast enough to invite another attempt.

**Level or encounter plan.** Spatial format · what the camera can and cannot see · player start, first decision, first threat, first reward · landmarks · how challenge escalates every 20–60 seconds or per wave/hole/lap · recovery beats · how hazards are telegraphed · which pieces are modular or parameterized.

"Explore a cool scene" is not a design brief. A brief needs decisions, pressure, feedback, and consequence.

## Build

1. Inspect existing structure, scripts, dependencies, loop, input, camera, entities, state, UI, diagnostics.
2. Keep small ownership boundaries: `core`, `game`, `entities`, `systems`, `assets`, `ui`, `tests`.
3. Implement in playable increments — input, state, entity, collision, feedback, HUD and audio hooks, diagnostics — so something is playable at every step.
   Establish one representative encounter at the intended camera scale with the actual hero and feedback before expanding content. Enemy, reward, and prop variety should serve the genre's decisions, not a universal asset quota.
4. Tune feel: movement, acceleration, camera follow and FOV, hitstop, impact feedback, cooldowns, difficulty, restart.
5. Keep hot paths allocation-light and update order explicit.
6. Route all gameplay randomness through the scaffold's seeded RNG so the deterministic test hooks keep working.

For coordinated work, define input intents, entity/asset interfaces, and events before delegating independent modules. Report changed behavior and local checks to the lead, who owns the consolidated browser pass. When a user changes requirements, update the existing brief and pending tasks instead of restarting completed work.

Gameplay code emits typed gameplay events (cast, impact, pickup, boost, hit, fail); `threejs-aaa-vfx-builder` consumes them for layered 3D/optical VFX and `threejs-audio-generator` produces the synced runtime audio matrix.

## Stack

TypeScript, Vite, Three.js modules, `three/addons/...` for official controls, loaders, and post-processing. `lil-gui` for live-tuned constants. Web Audio for runtime playback. Physics engine choice, timestep, and collider strategy follow `references/physics-engine-selection.md` — Rapier by default when the game needs real simulation.

## What goes wrong

A static demo instead of a playable loop · mechanics bolted onto a scene that was built first · a core loop described but never proven through real input, pressure, reward, and fail/retry · a track or arena that decorates rather than shapes decisions · a mechanic that compiles but no input can trigger · camera and controls that lag or hide the next decision · state changes that never reach UI, audio, or VFX · abstractions built before any mechanic needed them.

## Report

Behavior and controls, the three design artifacts for broad builds, architecture choices and tuned values, changed files, and what you saw when you played it. Note the physics engine, timestep, and collider strategy when physics is in scope.
