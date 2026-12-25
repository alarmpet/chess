# 하한선 — 코드에 실제로 있는 숫자 (2026-11-27)

여기 적힌 것은 **코드가 강제하는 값**이다. 줄 번호는 2026-11-27 기준이고, 값이 진실이다(줄이 밀리면 이 문서를 고친다).
이 숫자를 바꾸면 `python bin/quality_gate.py` 가 「문턱값 변경」으로 잡는다 — 대표 승인 기록(`threshold:<열쇠>`)이 있어야 통과한다.
실패를 게이트를 고쳐서 없애지 않는다.

## 번들 (`tools/bundle_gate.mjs` — `npm run gate:bundle`, 빌드 뒤)

| 무엇 | 상한 | 줄 |
| :-- | :-- | :-- |
| 첫 화면 JS (gzip) | 400KB | `tools/bundle_gate.mjs:16` `FIRST_GZ_KB` |
| 첫 화면 JS (원본) | 1,400KB | `tools/bundle_gate.mjs:17` `FIRST_RAW_KB` |
| 첫 화면 CSS (gzip) | 12KB | `tools/bundle_gate.mjs:14` `FIRST_CSS_GZ_KB` |
| 전체 JS · CSS (gzip) | 600KB · 16KB | `tools/bundle_gate.mjs:13` `LIMIT_GZ_KB` |
| 전체 JS (원본) | 2,100KB | `tools/bundle_gate.mjs:15` `LIMIT_RAW_KB` |

끝 값 3 = `dist` 에 옛 빌드가 섞였다(다시 빌드).

## 드로우콜 (`tools/drawcall_gate.mjs` — `npm run gate:drawcalls` · `gate:drawcalls:village`)

| 무엇 | 상한 | 줄 |
| :-- | :-- | :-- |
| 체스 장면(초기 국면 · 잡기 세 칸 · 계약전 첫 화면) | 100 | `tools/drawcall_gate.mjs:13` `MAX` |
| 섬 장면 | 150 | `tools/drawcall_gate.mjs:13` `MAX` |

`.github/workflows/ci.yml:2` 의 주석은 섬을 180 으로 적고 있다 — 코드는 150 이다(주석이 낡았다. 재 보지 않고 고치지 않았다).

## 에셋 (`tools/asset_gate.mjs` — `npm run gate:assets`)

| 갈래 | 삼각형 | 본 | 텍스처 | 파일 | 줄 |
| :-- | :-- | :-- | :-- | :-- | :-- |
| 기물(`legend`) | 20,000 | 24 | 1024 | 1,400KB | `tools/asset_gate.mjs:15` |
| 소품(`legend/items`) | 3,000 | 0 | 512 | 300KB | `tools/asset_gate.mjs:16` |
| 건물(`legend/town`) | 16,000 | 0 | 1024 | 700KB | `tools/asset_gate.mjs:17` |
| 바다(`legend/sea`) | 14,000 | 0 | 1024 | 800KB | `tools/asset_gate.mjs:18` |
| GLB 전체 | — | — | — | 120,000KB | `tools/asset_gate.mjs:22` `TOTAL_KB_LIMIT` |

## AI 기록-재생 (`test/fixtures/ai-golden*.json` — `node tools/ai_golden.mjs replay`)

같은 국면에서 같은 수. 기록은 손으로 고치지 않는다 — AI 를 일부러 바꿨을 때만 `record` 로 다시 만들고, 몇 건이 왜 달라졌는지 적는다.
이 파일이 바뀌면 하한선 검사가 승인을 요구한다.

## 하한선 검사가 diff 에서 잡는 것 (`bin/quality_gate.py`)

| 검사 | 잡는 것 | 보는 곳 |
| :-- | :-- | :-- |
| 테스트 약화 | `test.skip(` · `it.todo(` · `{ skip: … }` · 빈 몸통 · assert 순감 · 테스트 파일 삭제 | `test/` (fixtures 제외) |
| 삼킨 오류 | 까닭 없는 빈 `catch {}` · `catch { /* */ }`, 파이썬의 `except: pass` | `src/` `tools/` `worker/` `bin/` `console/` |
| 문턱값 변경 | 위 게이트 파일 셋과 AI 기록의 숫자 변경 | `tools/*_gate.mjs` · `test/fixtures/ai-golden*` |

까닭을 적은 빈 catch(`catch { /* 저장을 못 써도 판은 계속 */ }`)는 잡지 않는다.

## 코드로 강제되지 않는 규칙 (글로만 있다 — CLAUDE.md)

- 커밋 · 푸시는 대표가 「커밋」「푸시」라고 말할 때만.
- 화면 · 소리가 바뀌면 브라우저로 실제로 보고 `docs/qa/` 에 기록.
- 기능 하나에 측정 하나. PR 하나는 스토리 3개 이하.
- GPL · AGPL · CC-BY-NC 코드와 에셋을 복사하지 않는다.
- GPU 8GB — ComfyUI 와 TRELLIS 를 동시에 돌리지 않는다(`tools/gpu_lock.mjs` 는 권고 락이다. 이 락을 거친 작업끼리만 막는다).
- 화면 검증(`docs/qa/*/verify-*.mjs`)의 기대값을 고쳐 통과시키지 않는다 — 콘솔은 결과 파일의 실패를 보여 줄 뿐, 기대값이 바뀐 것은 잡지 못한다.
