# 지시서 — fast-anything(긱뉴스 37645)에서 WILD CROWN 이 가져올 것

너는 독립 검토자다. 다른 검토자의 답은 볼 수 없다. **한국어**로 답한다. 파일을 고치지 말고 읽기만 한다. 명령을 실행해 저장소 상태를 바꾸지 않는다.

## 대상 글
- 긱뉴스: 「Fast-Anything: 전체를 Rust 로 재작성하지 말고, 느린 5%만 재작성하라」(2026-11-23). 원문 저장소 https://github.com/EL4CTEO/fast-anything (MIT, 2026-11-21 생성 — 3일 된 저장소, 별 3,274).
- **원문은 이 폴더에 있다. 요약이 아니라 원문을 읽어라**: `D:/chess/.reports/consult-fast-anything/src/README.md` · `SKILL.md` · `CHANGELOG.md` · `commands_fast.md` · `examples_fuzzy-dedupe-ts_app.ts` · `examples_fuzzy-dedupe-ts_fuzzy.ts` · `examples_fuzzy-dedupe-ts_reference_lib.rs`. 저장소의 `src/*.rs`(도구 본체)는 받지 않았다.
- 성능 수치는 전부 그 프로젝트의 자체 측정이다. 우리가 확인한 것은 없다.

## 우리 프로젝트 (저장소 `D:/chess`)
- WILD CROWN: 브라우저에서 도는 three.js 동물 3D 체스 웹 게임(Vite, JS/TS). 규칙은 `D:/chess/CLAUDE.md`, 열린 항목은 `D:/chess/docs/STATUS.md`.
- 체스 규칙은 npm `chess.js`(남의 라이브러리)를 `src/rules/referee.js` 가 감싼다. AI 는 `src/rules/ai.js`(368줄, `chooseMove`)이고 브라우저에서는 Web Worker 로 돈다(`src/wizardChessEngine.js:5584`, `src/rules/aiWorker.js`).
- 테스트: `npm test` 415개 약 10초, `npm run test:slow`(300판 시뮬 `test/slow/roster-sim.test.mjs`) 약 150초. 화면 검증은 `docs/qa/*/verify-*.mjs`(헤드리스 Chrome CDP)이고 GPU 시간은 연출 켬/끔 판을 번갈아 재서 중앙값을 견준다.
- 게이트: `npm run gate:bundle`(첫 화면 JS gzip 상한 400KB, **지금 396KB — 여유 4KB**) · `gate:drawcalls`(≤100) · `gate:assets`.

## 오늘(2026-11-24) 잰 것 — 이 숫자만 실측이다
- Node 에서 AI 끼리 계약전 6판(201수, 난이도 normal): 총 10.1초. `chooseMove` 한 번 중앙 46.9ms · p90 96ms · 최대 224ms (데스크 PC).
- 같은 실행의 CPU 프로파일(자기 시간): **chess.js 83.7%**(`_moves` 28.5% · `_makeMove` 14.7% · `_movePiece` 14.5% · `_undoMove` 13.5% · `_clear` 4.5%), `src/rules/ai.js` 13.0%(`ordered` 6.7% · `evaluate` 2.1%), GC 2.9%.
- 체스 장면의 GPU 프레임 시간은 헤드리스 측정으로 폰 뷰 17~22ms, 데스크 16~18ms. 과거 기록(메모)은 「GPU 병목」이다.

## 재 보지 않은 것 — 전제로 삼지 마라
- 폰 실기기에서 AI 한 수가 얼마나 걸리는지.
- 느린 테스트 150초 · 퍼즐 생성(`tools/crown_puzzles.mjs`)의 시간이 어디서 나가는지.
- 브라우저 메인 스레드의 JS 시간 분포(프레임 안에서 무엇이 느린지).
- fast-anything 을 실제로 설치 · 실행해 본 적 없다. Rust 도구 체인이 이 PC 에 있는지도 확인하지 않았다.

## 통합자가 이미 아는 것 — 다시 내지 마라
1. fast-anything 의 JS 연결은 napi-rs(Node 네이티브 모듈)라 브라우저 번들에는 그대로 못 넣는다.
2. 「기록한 실제 호출을 재생해 대조」 · 「경계/축소 파생 입력」 · 「맞아도 호출당 느리면 켜지 않음」 · 「한 블록으로 넣고 빼기 + 환경 변수로 끄기」 · 「바깥 반복문을 통째로 이식」이 이 글의 다섯 가지 방법이라는 것.
3. 우리 AI 의 JS 시간 대부분이 chess.js 수 생성이라는 것(위 프로파일).

## 답의 형식 (이 순서, 이 제목)
### 1. 도입 후보 (최대 6개, 값어치 순)
항목마다: **무엇을** · **우리 저장소의 어디에**(`파일:줄` 을 실제로 열어 보고 적는다) · **왜**(글의 어느 대목 — 원문 파일에서 글자 그대로 짧게 인용) · **재는 방법**(도입 전후를 숫자로 가를 측정 하나) · **비용과 위험**.
### 2. 도입하지 말 것 (최대 4개) — 이유와 근거.
### 3. 글 · 원문 자체의 약점 (과장 · 빠진 조건 · 우리에게 안 맞는 전제). 원문 인용 필수.
### 4. 네 답에서 가장 약한 주장 하나와, 그것을 무엇으로 확인하면 되는지.

## 규칙
- **인용은 파일에 있는 글자 그대로.** 없는 문장 · 없는 파일 · 없는 줄 번호를 대면 그 항목 전체를 버린다. 확인하지 못한 것은 「확인하지 못했다」고 적는다.
- 저장소 사실(「X 가 Y 를 한다」)은 파일을 열어 확인한 것만 적고 `파일:줄` 을 붙인다.
- 라이브러리 · 도구 · 수치 · 출처를 지어내지 마라. 기억에서 꺼낸 것은 「기억, 미확인」으로 표시한다.
- 「현재대로 두기」도 정상 답이다. 증거가 바꾸라고 하지 않으면 바꾸자고 하지 마라.
- 점수 · 등급을 매기지 마라.
