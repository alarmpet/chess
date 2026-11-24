### 1. 도입 후보 (최대 6개, 값어치 순)

#### 후보 1. AI 착수 및 평가 결정의 골든 마스터(기록-재생) 회귀 하네스
- **무엇을**: 대표 대국(계약전 및 일반 대국)에서 발생하는 실제 `chooseMove` 및 `rootScores` 입력(FEN, contract, history, seed)과 출력(선택 수, 후보 수별 점수) 500건을 JSON 피크스처(`test/fixtures/ai-golden-replay.json`)로 기록해 두고, AI나 규칙 코드를 수정할 때 이전 구현과 100% 동일한 출력을 내는지 검증하는 회귀 테스트(`test/aiReplay.test.mjs`)를 도입한다.
- **우리 저장소의 어디에**: 
  - `src/rules/ai.js:298-306` (`export function rootScores(fen, { depth = 2 } = {})`)
  - `src/rules/ai.js:317-326` (`export function chooseMove(fen, opts = {})`)
  - `test/ai.test.mjs:9-46` (현재 5개 단위 테스트만 존재하는 곳)
- **왜**:
  - `D:/chess/.reports/consult-fast-anything/src/README.md:23`: `"proves the port gives the same results on real recorded calls, and swaps it in."`
  - `D:/chess/.reports/consult-fast-anything/src/SKILL.md:22-23`: `"Verify: fast-anything verify <id> builds in release mode and replays every recorded call. On mismatch, read the failing call, fix, verify again. Never edit the recordings."`
- **재는 방법**: 골든 국면 500건 재생 시 출력(선택 수 및 루트 점수) 불일치 건수(목표: 0건, 의도된 알고리즘 수정 시 명시적 피크스처 갱신 전까지 CI 실패).
- **비용과 위험**:
  - 비용: 피크스처 파일(약 60~100KB) 추가 및 `npm test` 시 약 0.5~0.8초의 실행 시간 추가.
  - 위험: AI 탐색 깊이나 평가 함수(`evaluate`)를 의도적으로 개선할 때 모든 불일치가 실패로 잡히므로, 개선 시마다 기준 스냅샷을 갱신(`--update-snapshot`)해야 하는 관리 비용이 발생한다.

---

#### 후보 2. "오늘의 계약(Daily Contract)" 대국 결정론 동결 스냅샷 게이트
- **무엇을**: `CLAUDE.md:52`에 명시된 문제(「AI 를 고치면 같은 날의 판이 빌드마다 달라진다」)를 통제하기 위해, 고정된 30개 날짜 키의 `dailySeed`에서 파생되는 30반수 대국 전체 기보(착수 목록, `dailyCells` 결과 한 줄)를 고정 스냅샷으로 저장해 두고, CI 빌드 단계에서 대조 검증하는 테스트를 구축한다.
- **우리 저장소의 어디에**:
  - `src/rules/dailyContract.js:41-43` (`export function dailyMoveSeed(key, ply)`)
  - `src/rules/dailyContract.js:76-79` (`export function dailyRecord(key, set, moves, color, end, need = null)`)
  - `test/dailyContract.test.mjs:94-112` (`test('AI 는 같은 시드면 같은 수를 둔다...'`)
- **왜**:
  - `D:/chess/.reports/consult-fast-anything/src/README.md:59`: `"Nothing is enabled until every case matches: same values (floats within 1e-9), errors where the original errors."`
  - `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:25`: `"build and enable require the Rust sources that passed verify (#67, #64)."`
- **재는 방법**: 30개 날짜 시드에서 생성된 30반수 대국(총 900수)의 착수열 및 칸 줄(`cells`) 일치율(현재: 보장 장치 없음 → 도입 후: 900/900 100% 일치).
- **비용과 위험**:
  - 비용: CI 테스트 실행 시간 약 1.2초 증가.
  - 위험: 일반 모드의 AI 성능을 개선하더라도 오늘의 계약 모드는 이전 버전의 착수 로직을 유지(버전 분기)해야 하므로, 규칙 코드 내에 버전 분기(`rulesVersion`) 유지보수 부담이 생긴다.

---

#### 후보 3. 규칙·평가 순수 함수의 경계값/축소 파생(Edge Cases & Shrink) 자동 교차 검증
- **무엇을**: `evaluate`, `contractVerdict`, `dailyCells`, `fenFromCells` 등 핵심 순수 함수에 대해 실제 대국에서 수집한 FEN과 수열을 바탕으로 극단값(기물 0개, 킹만 남음, 폰 8개 프로모션, 빈 수열, NaN/잘못된 인자 등)을 파생시키고, 리팩토링 전후의 두 구현체에 동일하게 통과시켜 반환값과 에러 발생 여부가 일치하는지 자동 검증하는 스트레스 테스터를 추가한다.
- **우리 저장소의 어디에**:
  - `src/rules/ai.js:41-81` (`export function evaluate(chess)`)
  - `src/rules/dailyContract.js:52-71` (`export function dailyCells(set, moves, color, end = {}, need = null)`)
  - `src/rules/referee.js:23-58` (`export function fenFromCells(cells, turn = 'w', { halfmove = 0, fullmove = 1 } = {})`)
- **왜**:
  - `D:/chess/.reports/consult-fast-anything/src/README.md:59`: `"On top of the recorded calls, fast-anything derives extra cases and lets the original answer them: edge cases (NaN, ±infinity, -0.0, zero and ±1, non-ASCII text, empty and up to 16× bigger inputs) and shrunk inputs (tiny and random slices)."`
  - `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:86-87`: `"Edge cases in verify: NaN, ±infinity, -0.0, 0 and ±1, non-ASCII text (accents, CJK, emoji, combining marks), empty and up to 4,096-item inputs, built from the recorded calls and answered by the original."`
- **재는 방법**: 파생된 경계/축소 입력 1,000건 주입 시 기존 구현과 리팩토링 구현 간 반환값 불일치 건수(0건).
- **비용과 위험**:
  - 비용: 경계 케이스 생성기 스크립트 작성(약 80줄).
  - 위험: 기존 JS 함수가 잘못된 입력에 대해 표준 예외 대신 `NaN`이나 `undefined`를 반환하던 암묵적 동작까지 똑같이 맞춰야 할 수 있다.

---

#### 후보 4. 성능 수정 전후 A/B 교차 벤치마크(Interleaved Runs) 및 호출당 속도 검증 하네스
- **무엇을**: AI 착수나 규칙 함수 최적화 시, 단일 실행 시간이 아니라 실제 계약전 6판(실측 10.1초 기준)을 변경 전/후 코드로 번갈아(interleaved) N회 실행하여 중앙값과 p90을 비교하고, "전체 시간 단축"과 "호출당 단축"이 모두 확인되어야만 통과시키는 벤치마크 러너(`tools/bench_ai.mjs`)를 도입한다. (현재 `docs/qa/*/verify-*.mjs`가 GPU 시간에 대해 번갈아 측정하는 방식을 JS 로직 검증에도 적용)
- **우리 저장소의 어디에**:
  - `docs/qa/2026-11-22-skill-fx-pr2/verify-skill2.mjs:148-156` (`const pairs = async ... fxOn ? [true, false] : [false, true]`)
  - `src/rules/ai.js:317` (`chooseMove`)
- **왜**:
  - `D:/chess/.reports/consult-fast-anything/src/README.md:49`: `"bench | times the whole app, original vs Rust, interleaved runs"`
  - `D:/chess/.reports/consult-fast-anything/src/README.md:59`: `"A port that is right but slower per call than the original (calling into Rust costs more than the work saved) isn't enabled either."`
- **재는 방법**: 6판 계약전 실행 총 시간(실측 10.1초) 및 `chooseMove` 중앙값(실측 46.9ms)의 변경 전후 차이(중앙값 기준 단축률 % 및 분산 범위).
- **비용과 위험**:
  - 비용: 1회 측정에 약 15~30초 소요(CI 필수 게이트가 아닌 별도 수동/PR 검증용 도구로 두어야 함).
  - 위험: 데스크 PC와 GitHub Actions CI 환경 간 CPU 성능 차이로 인해 CI 환경에서는 지터(노이즈)가 발생할 수 있다.

---

#### 후보 5. 2% 미만 함수 최적화 배제 원칙 및 대표 워크로드 기준 프로파일링 규칙 수립
- **무엇을**: 성능 개선 작업 시 전체 런타임의 2% 미만을 차지하는 함수는 최적화 대상에서 원천 배제하고, `npm test`가 아닌 "실제 계약전 6판 대국" 프로파일링 데이터에 기반해서만 작업 대상을 선정하도록 `CLAUDE.md` 규칙에 명문화한다. (오늘 실측 프로파일상 `evaluate` 2.1%, GC 2.9% 등 하위 항목에 대한 섣부른 조기 최적화 방지)
- **우리 저장소의 어디에**:
  - `CLAUDE.md:13` (「기능 하나에는 측정 하나(봇 시뮬레이션 또는 사람 시험). 재지 못하는 기능은 스토리로 올리지 않는다.」)
  - `src/rules/ai.js:41` (`evaluate` - 실측 자기 시간 2.1%)
- **왜**:
  - `D:/chess/.reports/consult-fast-anything/src/SKILL.md:13-15`: `"(a representative workload, not the test suite). Pick the top function marked \"port it\". Skip anything under 2% of the run: porting it can't make a visible difference."`
- **재는 방법**: 프로파일 점유율 2% 미만 함수의 최적화 작업 티켓/PR 발생 건수(0건으로 유지).
- **비용과 위험**:
  - 비용: 코드 작성 비용 없음(문서 규칙 명문화).
  - 위험: 개별로는 1~2%이지만 여러 개가 누적되어 10% 이상을 차지하는 자잘한 유틸리티 함수들의 일괄 정리 기회가 제한될 수 있다.

---

### 2. 도입하지 말 것 (최대 4개) — 이유와 근거

#### 1. 단위 테스트 스위트(`npm test`)를 프로파일링 및 회귀 대표 입력으로 삼는 것
- **이유와 근거**:
  - 우리 저장소의 `npm test` 415개는 특정 기물 잡기나 1수 메이트 등 인위적이고 비현실적인 국면을 검증하는 단위 테스트 위주다(`test/ai.test.mjs:9-27`). 이 테스트 스위트를 프로파일링하거나 검증의 대표 입력으로 삼으면, 실제 게임 플레이와 무관한 테스트 러너 오버헤드나 비정상적 국면이 핫스팟으로 오인된다.
  - 원문에서도 대표 워크로드와 테스트 스위트를 엄격히 구분하여 테스트 스위트를 대상으로 삼지 말 것을 명시하고 있다:
    `D:/chess/.reports/consult-fast-anything/src/SKILL.md:13-14`: `"(a representative workload, not the test suite)."`

#### 2. 소스 파일 끝에 주석 마커 블록을 덧붙였다 떼어내는 인플레이스 코드 치환(Monkey Patching)
- **이유와 근거**:
  - fast-anything은 원본 파일을 수정하지 않고 모듈 끝에 한 블록을 덧붙여 교체하는 방식을 쓴다(`README.md:48`, `SKILL.md:30`).
  - 그러나 우리 저장소는 Vite 번들러 환경이며, `gate:bundle` 게이트(`CLAUDE.md:38`)로 첫 화면 JS gzip 상한 400KB(현재 396KB, 여유 4KB)를 엄격히 제한하고 있다. 소스 코드 끝에 임의 마커 블록을 삽입/제거하는 행위는 Rollup의 트리 셰이킹을 교란하고 Git 작업 트리를 오염시켜 번들 게이트를 깨뜨릴 위험이 매우 크다.
  - 또한 원문 체인지로그에서도 마커 누락이나 stale 오탐으로 인한 결함이 반복적으로 보고되었다:
    `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:27`: `"disable refuses a block with a missing marker instead of reporting success (#69, #66)."`
    `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:40`: `"An enabled port is no longer reported as stale because of its own block (#62)."`

#### 3. 호출 기록 피크스처의 무제한 축적 (500건 초과 방치)
- **이유와 근거**:
  - fast-anything은 `README.md:45`와 `SKILL.md:16`에서 `"records up to 500 real calls"`로 기록 상한을 명확히 두고 있다.
  - 우리 저장소의 `npm test`는 약 10초 이내에 끝나야 한다(`CLAUDE.md:33`). 수천 수만 개의 국면과 탐색 트리를 무제한으로 저장하면 피크스처 파일 크기가 수십 MB로 불어나 저장소 용량을 낭비하고, 테스트 실행 시간을 수 분대로 늘려 개발 생산성을 저해한다.

#### 4. I/O·전역 상태가 섞인 복합 함수 전체를 무리하게 순수 회귀 검증 루프에 넣는 것
- **이유와 근거**:
  - fast-anything은 I/O나 전역 상태, 난수가 포함된 함수는 스캔 단계에서 즉시 포팅/검증 불가(`✗`)로 분류한다:
    `D:/chess/.reports/consult-fast-anything/src/SKILL.md:32`: `"If a function shows ✗ (I/O, randomness, globals, lives in the entry script), say why it can't be ported yet."`
    `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:18`: `"scan: a function whose helper does I/O or is nondeterministic is no longer ranked portable (#75)."`
  - `src/rules/ai.js:88`에는 모듈 레벨 전역 변수 `let ctx = null;`이 존재하고, `chooseMove`(`ai.js:318`) 내부에서 이를 조작한다. 이 상태 조작을 격리하지 않고 상위 함수 전체에 대해 비결정론적 상태에서 기록-재생을 걸면 간헐적 테스트 실패(flaky test)가 발생한다. 반드시 난수가 고정되고 상태가 격리된 순수 계층만 검증 대상으로 삼아야 한다.

---

### 3. 글 · 원문 자체의 약점 (과장 · 빠진 조건 · 우리에게 안 맞는 전제)

#### 1. 500개 호출 기록과 휴리스틱 엣지 케이스만으로 수학적 "Proof"를 참칭하는 과장
- **원문 인용**:
  - `D:/chess/.reports/consult-fast-anything/src/README.md:55`: `"## Proof, not vibes"`
  - `D:/chess/.reports/consult-fast-anything/src/README.md:59`: `"Nothing is enabled until every case matches: same values (floats within 1e-9), errors where the original errors."`
  - `D:/chess/.reports/consult-fast-anything/src/README.md:83`: `"- **Risk**: your code stays as it is. Rust is opt-in per function, checked against real behavior."`
- **약점 및 안 맞는 전제**:
  체스 게임의 분기 수는 수십억 개에 달하며, 특수한 국면(앙파상, 스테일메이트 3회 동형, 특정 승급)은 500번의 표본 대국에서 단 한 번도 나타나지 않을 수 있다. 500개의 실제 호출과 몇 가지 원시적 엣지 케이스(NaN, 0, ±1 등)를 통과했다고 해서 수학적 "Proof(증명)"가 성립하지 않는다. 이는 통계적 스냅샷 검증에 불과함에도 "Proof, not vibes"라고 부르는 것은 전형적인 마케팅적 과장이다.

#### 2. 외부 라이브러리 내부(Third-party Library)가 병목일 때 FFI 오버헤드와 경계 처리에 대한 해법 부재
- **원문 인용**:
  - `D:/chess/.reports/consult-fast-anything/src/README.md:77`: `"fast-anything ports the outermost loop it can, not the tiny function called inside it, so the app crosses into Rust once instead of millions of times."`
  - `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:8`: `"when the time is in libraries reached from Main or async code, scan says which; dotnet test gets a clear explanation (#79)."`
- **약점 및 안 맞는 전제**:
  원문은 "가장 바깥 루프를 포팅하면 Rust 경계를 한 번만 넘는다"고 주장하지만, 우리 저장소의 실제 CPU 병목 83.7%는 npm 패키지인 `chess.js`의 내부 메서드(`_moves`, `_makeMove`, `_undoMove` 등)에 있다. 바깥 함수인 `chooseMove`를 포팅하려 해도 그 루프 내부에서 매번 `chess.js`를 호출해야 한다면 언어 경계를 수만 번 넘나들며 호출 비용이 급증한다. CHANGELOG 0.8.6에서도 라이브러리 내부가 병목일 때 "스캔이 어떤 라이브러리인지 알려준다"고만 안내할 뿐, 외부 라이브러리 의존성을 어떻게 해결할지에 대한 실질적 해법이 빠져 있다.

#### 3. 인플레이스 인자 수정(In-place Mutation)을 거부하는 제약과 체스 탐색 엔진의 구조적 충돌
- **원문 인용**:
  - `D:/chess/.reports/consult-fast-anything/src/CHANGELOG.md:76`: `"port refuses functions that change their arguments in place (seen while recording): a port only returns a value, so verify could pass a port that drops those changes (#4)."`
  - `D:/chess/.reports/consult-fast-anything/src/README.md:106`: `"It ports top-level, deterministic functions that take plain data (numbers, strings, lists, dicts, typed arrays…)"`
- **약점 및 안 맞는 전제**:
  체스 알파베타 탐색 알고리즘은 성능을 위해 수를 놓고 무를 때 보드 객체와 컨텍스트를 직접 수정(in-place mutation)한다. 실제로 `src/rules/ai.js:124-140`의 `make(chess, m)`은 `chess._makeMove(m)`를 호출하고 `ctx.counts[m.color][gi] += 1` 등으로 내부 객체 상태를 직접 바꾼다. 인자를 제자리에서 변경하는 함수를 포팅 거부(`refuses`)하고 값만 반환하는 순수 데이터 함수만 다루겠다는 원문의 전제는 게임 알고리즘의 보편적 최적화 패턴과 정면으로 충돌한다.

#### 4. 모듈 수준 전역 상태(`globals`)에 대한 경직된 스캔 배제 판정
- **원문 인용**:
  - `D:/chess/.reports/consult-fast-anything/src/SKILL.md:32`: `"If a function shows ✗ (I/O, randomness, globals, lives in the entry script), say why it can't be ported yet."`
- **약점 및 안 맞는 전제**:
  `src/rules/ai.js:88`에는 `let ctx = null;`이라는 모듈 레벨 전역 변수가 정의되어 있으며, `chooseMove`(`ai.js:318`)가 실행되는 동안 계약전 상태를 전역으로 유지한다. fast-anything의 정적 규칙을 그대로 적용하면 `src/rules/ai.js` 전체가 `globals` 사용으로 인해 포팅/검증 불가(`✗`)로 분류된다. 실무 코드에서 흔히 쓰이는 캡슐화된 모듈 상태를 다루지 못하는 경직된 전제다.

---

### 4. 네 답에서 가장 약한 주장 하나와, 그것을 무엇으로 확인하면 되는지

- **가장 약한 주장**:
  「후보 2(‘오늘의 계약’ 대국 결정론 동결 스냅샷 게이트)를 도입하면 AI 로직 수정 시에도 같은 날의 판이 달라지는 문제를 방지할 수 있다」는 주장.

- **약한 이유**:
  스냅샷 테스트 게이트는 "기존 대국 결과와 달라졌음"을 감지하여 빌드를 실패(fail)시킬 수는 있지만, **AI 알고리즘을 실제로 개선(더 똑똑하게 탐색하거나 버그를 수정)해야 할 때 발생하는 본질적인 딜레마**를 해결해 주지는 못한다. AI의 착수 성능을 향상시키면 당연히 과거와 다른 최선의 수를 두어야 하므로 스냅샷은 깨질 수밖에 없다. 즉, 검증 하네스 자체만으로는 문제를 해결할 수 없으며, "오늘의 계약은 고정된 구버전 AI v1 규칙을 호출하고, 일반 모드는 신규 AI v2를 호출하도록 하는 아키텍처적 버전 분기"가 병행되지 않으면 스냅샷 게이트는 단순한 개발 방해 요소(매번 갱신해야 하는 허들)로 전락할 위험이 있다.

- **무엇으로 확인하면 되는가**:
  1. `src/rules/ai.js:14-26`의 기물-칸 보너스 테이블(PST)에서 폰의 점수 하나(예: `PST.p`의 24점을 26점으로)를 미세하게 수정한다.
  2. 현재의 `npm test`를 실행하여 기존 415개 테스트가 이 변화를 감지하는지 확인한다 (현재의 `test/ai.test.mjs` 등은 특정 시나리오만 보므로 100% 통과할 가능성이 높음).
  3. 30일치 `dailySeed`를 돌렸을 때 30개 판 중 몇 개 판의 최종 `cells`와 승패가 달라지는지 실측 스크립트로 측정한다.
  4. 이를 통해 단순한 "스냅샷 비교 게이트"만으로 일관성을 유지할 수 있는지, 아니면 `dailyContract.js` 내에 규칙 버전 동결 파라미터가 필수적인지 직접 검증한다.
