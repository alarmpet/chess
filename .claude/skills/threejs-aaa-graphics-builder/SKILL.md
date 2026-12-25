---
name: threejs-aaa-graphics-builder
description: "Upgrade Three.js games from prototype visuals to premium browser graphics: art-direction critique, procedural hero/world model kits, PBR material and texture libraries, lighting and shadows, surface shaders (onBeforeCompile, skies, HDR bloom), LOD/instancing, render budgets, and the 10-category visual scorecard. Use when scenes look basic or need authored geometry, materials, lighting, or scoring; delegate complex combat, ability, spell, explosion, trail, and optical impact VFX to threejs-aaa-vfx-builder."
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

# Three.js AAA Graphics Builder

Own the production graphics pass: turn basic screenshots into authored, high-density, performance-aware visuals.

Resolve `<this-skill-dir>` from the actual loaded skill file; resolve sibling skills beside it before runner-discovered alternatives.

## References

Load each reference when entering that sub-task — do not load all four before forms exist:

| File | Read it when |
| --- | --- |
| `references/authoring-recipes.md` | building hero, obstacle, reward, world-kit, or prop models; setting up lighting, tone mapping, shadows, fog, or graphics architecture |
| `references/technical-art.md` | setting render budgets, shared material kits, instancing/LOD, or cleaning up imported GLB/FBX assets |
| `references/shader-cookbook.md` | writing PBR materials, `onBeforeCompile` surface shaders, skies, or `HalfFloatType` bloom post-processing (`three ^0.184`) |
| `references/visual-scorecard.md` | scoring active-play screenshots or making any premium/AAA/showcase claim |

For a broad graphics pass, start with `authoring-recipes.md` + `technical-art.md`, load `shader-cookbook.md` during material/post authoring, and load `visual-scorecard.md` when scoring. A narrow edit loads only its relevant reference; user style and scope always override recipe defaults.

## Core rule

Glow does not make primitives look AAA. Build authored forms first, then materials, then lighting, then effects — in that order.

## Workflow

1. Capture or inspect active-play screenshots on the target viewports when a playable scene exists.
2. For an existing game, score the affected views and pick the weakest surfaces. For a new game, establish art direction, camera scale, material roles, and the hero target first; do not invent a before screenshot.
3. Add the graphics architecture the game is missing: material library, procedural textures and decals, model factories, world prop kit, render pipeline, diagnostics.
4. Choose a source per high-value surface: procedural Three.js, a `threejs-image-generator` reference or texture, a `threejs-3d-generator` model, or an image-to-3D hybrid chain. Run the credential probe when external generation is in scope.
   Inspect the concept/model before dependent generation or rigging. Finish one representative playable scene with actual assets and feedback before expanding the content kit.
5. Upgrade every weak visible surface, not only the hero: hazards, rewards, ground and track, foreground props, background layers, telegraphs, material variation.
6. Add lighting, `RoomEnvironment` IBL, tone mapping, and selective `HalfFloatType` HDR render polish once authored forms exist.
7. Delegate event-driven combat, ability, spell, weapon, shield, explosion, trail, and optical impact VFX to `threejs-aaa-vfx-builder` (keep lightweight pickup/state cues within budget for small arcade games).
8. Re-score against the calibration anchors, citing the inspector's measured metrics. Keep going until every premium category is at least 2, or name the exact blocker.

## Asset sourcing

When external generation is in scope, run `threejs-game-director/scripts/probe_asset_credentials.sh` first; explicitly procedural art needs no probe. With keys set, generate the hero surfaces (player, character, creature, boss, vehicle, ship, building, weapon, signature prop, hero environment piece) and high-value 2D (skies, backgrounds, texture and trim references, decals, faction marks, icons, GUI and title art, image-to-3D inputs), unless the user restricted art to procedural or ruled out external services. Procedural Three.js handles repeated props, kits, collision proxies, VFX geometry, and instanced volume. Handle failures with `threejs-game-director/references/asset-recovery.md`; a single timeout is not evidence that generation is unavailable.

For animated assets inspect motion as well as silhouettes: locomotion, blend transitions, foot contacts, hit timing, and secondary motion in real gameplay. A focused independent critique may identify defects after a substantial pass; the lead remains responsible for the final score and integration.

## Report

Score before and after with one line of evidence per category, the surfaces you upgraded, files changed, screenshots, renderer diagnostics against the budget table, generated asset paths and task IDs, and what is still weak. Include imported-asset diagnostics (scale, bounds, collision proxy, clips) when generated 3D was used.
