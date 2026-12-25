읽기 전용 명령(cat · sed -n · grep · rg · ls)만 허용한다. 파일을 수정하거나 만들지 마라. 스킬을 부르지 마라 — 아래 브리핑에 바로 답하라.

먼저 `cat D:/tmp/round-decor/BRIEF.md` 로 브리핑을 읽고 그 형식대로 한국어로 답하라.

## 배정 (codex) — 에셋 파이프라인 · 코드 사실 검증 담당
1. `D:/tmp/round-decor/CHESS_SURVEY.md` 와 `D:/tmp/round-decor/VOCA_SURVEY.md` 의 `파일:줄` 주장 중 **10개 이상을 실제 파일에서 확인**하고, 틀린 것을 표로 적어라(맞음 / 틀림 / 줄 어긋남).
2. 두 저장소의 기존 에셋 도구를 읽고(체스: `D:/chess/tools/make_building.py` · `make_prop.py` · `asset_gate.mjs` · `drawcall_gate.mjs` · `scorecard_capture.mjs`; 보카: `D:/study-game/tools/optimize-glb.mjs` · `D:/study-game/tools/qa/farm-shots.mjs` · `D:/study-game/src/farm/farm-scene.js`), 다음 파이프라인을 **이미 있는 도구를 최대한 재사용해서** 설계하라:
   - 산호 · 소품 · 건물 삼각형 다이어트(Blender Decimate 또는 meshoptimizer) → gltf-validator → KTX2(`D:/tools/ktx/4.4.2/bin/ktx.exe` · `toktx.exe`) → 게이트.
   - 섬 지형 메시 + 정점색/텍스처 AO · 그림자 굽기(Blender 헤드리스 스크립트) → GLB.
   - 풀 다발 · 돌 · 꽃 InstancedMesh 산포(어느 파일 어디에 붙이나 — 체스 `src/village/islandScene.ts`, 보카 `src/farm/farm-scene.js`).
   각 단계에 **실제로 부를 명령**과 **입출력 경로**, 기존 게이트로 잴 수 있는 것을 적어라.
3. 그 밖에는 BRIEF 의 답 형식을 따른다. 진단은 코드 근거 위주로.
4. 그림이 첨부돼 있으면 보고, 없으면 surveys 의 관찰만 써라.
