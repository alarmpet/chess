### 1. 도입 후보 (최대 6개, 값어치 순)

**1. 언어를 바꾸지 않고, 탐색이 `chess.js` 합법 수 생성을 두 번·통째로 부르는 낭비를 줄인다**

- **무엇을.** `ordered()` 가 매 노드마다 `_moves({ legal: true })` 로 **모든** 합법 수를 만든 뒤 정렬한다. 정적 탐색 `quiesce` 는 그 목록에서 잡기·승급만 쓰고 나머지를 버린다. `blind > 0` 경로의 `searchSeen` 은 같은 국면에서 합법 수를 **두 번** 만든다.
- **어디에.** `src/rules/ai.js:205-207` (`ordered`), `210-216` (`quiesce` 가 `ordered` 뒤 `CAPTURE | PROMOTION` 만 남김), `273-277` (`searchSeen` 이 `_moves({ legal: true })` 한 뒤 `seenReplies` → 다시 `ordered`). 합법 필터 자체는 `node_modules/chess.js/src/chess.ts:1636-1649` 에서 유사합법 수마다 `_makeMove` · `_isKingAttacked` · `_undoMove` 를 돈다. 워커는 `src/rules/aiWorker.js:4-14` 가 같은 `chooseMove` 를 부른다.
- **왜.** 원문은 안쪽 작은 함수가 아니라 바깥 일을 한 덩어리로 보라고 한다: 「fast-anything ports the outermost loop it can, not the tiny function called inside it, so the app crosses into Rust once instead of millions of times.」(`.reports/consult-fast-anything/src/README.md:77`). 오늘 Node 프로파일에서 그 바깥 일의 본체는 이미 `chess.js` 수 생성이다. 그 호출을 노드마다 한 번씩 더 하는 것은 언어를 바꾸기 전에 줄일 수 있는 같은 5%다.
- **재는 방법.** 같은 FEN·같은 `opts`(난이도 `normal` / `hard`, `blind` 0과 >0을 갈라)로 `chooseMove` 전후 중앙값·p90. 오늘 기준선은 계약전 6판 201수 `normal`에서 중앙 46.9ms · p90 96ms · 최대 224ms다. 화면 쪽은 FN-5와 같이 워커 생각 시간(7단계)만 따로 잰다 — 프레임 시간과 섞지 않는다.
- **비용과 위험.** `legal: false` 로 바꾸면 왕이 남는 수가 점수로 들어간다. `evaluate`/`score` 는 왕 잡힘을 따로 보지 않는다(`ai.js:41-81`). 계약·조커 칸(`make`/`hillLost`)과 맞물리면 판정이 달라질 수 있다. 오늘 계약전 프로파일은 `blind` 기본값 0이라(`pickMove` `ai.js:332`, 엔진 일일 계약 분기는 `wizardChessEngine.js:5545`) `searchSeen` 이중 호출은 그 6판에 안 들어 있다. 자유 대국 1·2·3·5단계만 `strength.js:10-14` 에서 `blind > 0` 이다.

**2. 엔진이 첫 화면에서 `chooseMove` 를 정적으로 끌어오지 않게 한다**

- **무엇을.** 워커가 살아 있으면 탐색은 `aiWorker.js` 조각에서만 돈다. 그런데 엔진이 `chooseMove` 를 정적 import 해서, 워커 실패·`?aisync=1`·대본 이탈 폴백 때문에 탐색 모듈이 첫 화면 그래프에 남는다.
- **어디에.** `src/wizardChessEngine.js:10` (`import { chooseMove, positionKey } from './rules/ai.js'`), 폴백 `5556-5559` · `5625-5627`, 대본 이탈 `6107`. `positionKey` 는 `ai.js:292` 한 줄이라 탐색·`chess.js` 가 필요 없다. 번들 문은 `tools/bundle_gate.mjs:16,57-58` — 첫 화면 JS gzip 상한 400KB. `package.json` 에 Rust/WASM 도구는 없다.
- **왜.** 원문은 느린 조각만 옮기고 나머지는 그대로 두라고 한다: 「Don't rewrite it in Rust. Rewrite the 5% that's slow.」(README.md:5). 첫 화면 여유 4KB 에서는 「옮길 5%」보다 「첫 화면에 넣지 않을 5%」가 먼저다. 같은 저장소는 이미 누를 때만 여는 화면을 늦게 받는다(`src/App.tsx:13-22`).
- **재는 방법.** `npm run build` 뒤 `gate:bundle` 의 `첫 화면 JS gzip` 한 줄. 워커 조각이 늦게 받는 JS 쪽으로 남는지, 폴백 경로(`?aisync=1`)가 첫 AI 수 전에 동적 import 를 끝내는지만 본다. 이 항목은 프레임 ms 를 기대로 두지 않는다.
- **비용과 위험.** `chooseSmartAIMove` 폴백이 첫 수에서 모듈을 기다리면 `?aisync=1` 비교 경로가 한 번 더 끊길 수 있다. Vite 가 `ai.js` 를 공유 청크로 빼는지 오늘은 빌드하지 않아 **확인하지 못했다**. FN-5 기록은 워커 조각 `aiWorker-*.js` 39KB(chess.js 포함), 당시 첫 화면 382KB 그대로(`docs/qa/2026-11-11-fn5.md:13`).

**3. (조건이 열릴 때만) 워커 안에서 `chooseMove` 한 호출을 WASM 한 번의 진입으로 옮긴다**

- **무엇을.** `_moves`·`evaluate`·`ordered` 가 아니라 `chooseMove(fen, opts) → {from,to,promotion}` 전체를 한 WASM 함수로 둔다. 화면 스레드는 지금처럼 `postMessage` 만 한다(`wizardChessEngine.js:5617-5622`, `aiWorker.js:6-14`).
- **어디에.** 바깥 루프는 `ai.js:317-326` (`chooseMove`) → `332-368` (`pickMove`) → `225-238` (`search`) → `210-223` (`quiesce`). 단계 깊이는 `ai.js:29-33` 과 `strength.js:9-16`(7단계는 `hard`, 깊이 3).
- **왜.** README.md:77 과 CHANGELOG.md:109: 「Ports the outermost hot loop, with the helpers it calls, so the app crosses into Rust once instead of per call.」 TypeScript 예도 안쪽 `levenshtein` 가 아니라 `findDuplicates` 를 포팅한다(`examples_fuzzy-dedupe-ts_fuzzy.ts:22-29`, `examples_fuzzy-dedupe-ts_reference_lib.rs:15-24`).
- **재는 방법 — 이 안을 열 측정.** 실제 휴대폰에서 7단계(깊이 3) 워커 생각 시간 중앙값·p90(화면 스레드 long task 가 아니라 워커). 그 값이 `AI_DELAY_MS`(90, `wizardChessEngine.js:2510-2512`)와 말 이동 연출보다 길어서 수가 늦게 출발하는 것이 보일 때만 이 안을 연다. 데스크 `normal` 중앙 46.9ms 는 이 문을 열지 않는다. GPU 폰 뷰 17~22ms · 데스크 16~18ms 도 이 안의 성공 조건이 아니다.
- **비용과 위험.** fast-anything 의 JS 연결은 napi-rs 라 브라우저에 그대로 못 넣는다(통합자가 이미 앎). WASM 은 손 이식이다. `package.json` 에 `wasm-pack`/`wasm-bindgen` 이 없고, 이 PC 의 Rust 툴체인은 **확인하지 않았다**. `bundle_gate.mjs` 는 `dist/assets` 의 `.js`·`.css` 만 더한다 — `.wasm` 은 지금 문에 안 잡힌다. 로더 JS 가 `index.html` 의 script·modulepreload 에 붙으면 첫 화면 여유 4KB 를 넘는다. 워커 첫 수는 WASM 컴파일·instantiate 를 기다린다. `chooseMove` 는 모듈 전역 `ctx`(`ai.js:88`)와 `rand()`(`355,360`)를 쓴다. 원문은 「It ports top-level, deterministic functions that take plain data」(README.md:106) 이고, 비결정 헬퍼는 이식 순위에서 뺀다(CHANGELOG.md:17, 0.8.5). 시드가 있는 오늘의 계약(`ai.js:320-322`)은 빌드마다 같은 수여야 한다.

---

### 2. 도입하지 말 것 (최대 4개)

**1. fast-anything CLI 로 게임 런타임을 스캔·교체하기.** 대표 부하를 「앱을 돌리는 명령」으로 잡으라고 한다: 「using the command the user runs their app with (a representative workload, not the test suite)」(SKILL.md:12-13). 브라우저 앱의 그 명령은 Vite 체스 장면이다. JS 바인딩은 「JavaScript / TypeScript (Node 22+, Bun, Deno 2+ …) | napi-rs」(README.md:96). 화면 루프에 붙일 연결이 원문에 없다.

**2. `evaluate` · `_moves` · `ordered` 만 WASM 으로 빼기.** 원문이 안쪽 `levenshtein` 를 포팅하면 끝에서 1.9× 만 남는다고 쓴다(README.md:77). 우리 탐색은 노드마다 그 안쪽을 수천 번 부른다. JS↔WASM 경계를 노드마다 열면 원문이 막는 「calling into Rust costs more than the work saved」(README.md:59) 가 그대로 해당한다. `evaluate` 는 오늘 Node 자기 시간 2.1% 로, 원문 기준 「Skip anything under 2% of the run」(SKILL.md:15) 에도 걸린다.

**3. 프레임 루프·three.js 그리기를 Rust 로 옮기기.** `stepScene` 의 측정된 끝은 GPU 타이머로 `drawFrame` 을 감싼다(`wizardChessEngine.js:8591-8596`). 헤드리스 GPU 는 폰 뷰 17~22ms, 데스크 16~18ms 다. 원문 결과 표는 퍼지 중복·만델브로 CPU 배치다(README.md:65-76). 그 표를 장면 프레임에 적용할 전제가 원문에 없다.

**4. 첫 화면 번들에 WASM 로더를 넣는 것, 그리고 지금 꺼 둔 손과 뇌 조언자를 이 일로 고치는 것.** 첫 화면 상한은 gzip 400KB(`bundle_gate.mjs:16`)이고 여유는 4KB 다. `HAND_BRAIN_ENABLED = false`(`src/cards/teamPlay.js:8-11`)라 `adviseKind`(`handBrain.js:29-32`)는 지금 빌드가 화면을 빼 둔 경로다.

---

### 3. 글 · 원문 자체의 약점

원문은 브라우저 런타임을 언어 목록에 넣지 않는다. JS 는 Node/Bun/Deno + napi-rs 뿐이다(README.md:96). 예제 포팅(`examples_fuzzy-dedupe-ts_reference_lib.rs:4-5`)도 `napi_derive` 다. 「전체를 Rust 로 재작성하지 말고 느린 5%만」은 CPU 배치 앱의 문장이다(README.md:5,21). 60fps 장면 + 워커 AI 라는 전제는 없다.

수치 표는 「Real runs on an i5-10500, Windows 11」(README.md:63) 이고, 지시서대로 우리 실측이 아니다. TypeScript 퍼지 중복 20×(README.md:68)를 체스 탐색에 옮겨 적을 근거가 원문에 없다.

스캔 규칙과 우리 코드가 어긋난다. 「deterministic functions」(README.md:106)인데 `pickMove` 는 `rand()` 로 점수에 노이즈를 넣고 실수를 고른다(`ai.js:355,360`). 계약 탐색은 모듈 전역 `ctx` 에 기대다(`ai.js:88,318,324`). CHANGELOG 0.8.5 는 비결정 헬퍼를 이식 순위에서 뺀다. 원문 도구가 `chooseMove` 를 「port it」으로 찍을지 **실행해 보지 않았다**.

「Skip anything under 2% of the run」(SKILL.md:15) 의 *run* 이 모호하다. Node 에서 AI끼리 6판을 돌리면 `chess.js` 가 83.7% 다. 브라우저에서 워커가 켜진 판은 화면 스레드 long task 가 0이었다(`docs/qa/2026-11-11-fn5.md:19`). 같은 5%가 앱마다 다른 스레드에 있다. 원문은 그 구분을 하지 않는다.

저장소는 2026-11-21 생성이라고 지시되었고, 받은 원문에 브라우저·WASM 경로가 없다. 3일 된 도구의 자체 측정을 게이트 삼기에는 재현 조건이 예제 `node app.ts` 한 종류에 가깝다(`examples_fuzzy-dedupe-ts_app.ts:2-3`).

---

### 4. 네 답에서 가장 약한 주장 하나와, 그것을 무엇으로 확인하면 되는지

가장 약한 주장: **항목 1의 과잉 `_moves({ legal: true })` 가 워커 생각 시간의 눈에 띄는 몫이다.** 오늘 프로파일은 `_moves` 28.5% 를 함수 이름으로만 보여 준다. `quiesce` 가 버린 조용한 수가 그 28.5% 의 얼마인지는 세지 않았다. 깊이 2와 깊이 3, 중간 국면과 끝 국면에서 비율이 다를 수 있다.

확인: `ordered`/`search`/`quiesce`/`searchSeen` 호출마다 `_moves` 횟수와 반환 길이·잡기 비율을 세는 카운터를 `ai.js` 에 잠깐 넣고, 오늘과 같은 계약전 6판 + 7단계 한 판을 워커에서 재생한다. 그 다음에야 항목 1을 「할 일」로 올릴지 정한다. 그 카운터가 「거의 다 쓰이는 합법 수」를 가리키면, 언어를 바꾸지 않는 정리도, WASM 도, 브라우저 체감(90ms 연출 지연 + 말 이동)을 바꿀 근거가 지금은 없다.
