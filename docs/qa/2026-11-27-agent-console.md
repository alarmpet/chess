# 운영 콘솔을 agent-console 판으로 (2026-11-27)

사용자: 「agent-console 스킬을 읽고, 이 프로젝트에 맞는 운영 콘솔을 붙여 줘 … 포트는 8766 … 기존 콘솔·대시보드가 있으면 지우지 말고 먼저 알려 줘」 → 초안 확정 「추천안대로 진행」.
기준 구현: `~/.claude/skills/agent-console/reference/`(지혜충전 2026-11-26 판, `D:\pinokio\wisdom_shorts` 의 최신본과 같은 파일임을 `diff -q` 로 확인).

## 무엇을 했나
| 것 | 내용 |
| :-- | :-- |
| 기존 콘솔 | 11-26 의 Node 콘솔(`tools/console`)은 **지우지 않았다**. 기본 포트만 8766 → 8770, `npm run console:old` · `npm run inbox:old`. 결재 기록 `docs/console/decisions.jsonl` 도 그대로 |
| 조직도 | `console/org.json` — 5팀 22역할(옛 15개 전부 + 아침 브리핑 · 대리 시험 · 건물·바다 소품 · 하한선 검사 · 저장소 지킴이 · CI · 사람 시험). 판정이 있는 역할 17, 없는 역할 5(봇 시뮬 · 장면·연출 · 소리 · CI 는 「기록만」) |
| 서버 | `bin/console.py`(1,292줄, 표준 라이브러리만). 뼈대(캐시 · 세션 기록 읽기 · 결재 기록 · SSE · 127.0.0.1 + Host 검사 + POST 헤더)는 기준 구현 그대로, 수집·판정·화면 묶음은 이 저장소 기록으로 새로 썼다 |
| 수집기 17개 | git(커밋 80개 · 경로로 역할 가르기) · 검사 기록 · dist · STATUS.md · 검증 기록 · 화면 검증 결과(`docs/qa/*/result*.json` 의 `rows[].ok`, 최근 7일) · 세 모델 라운드 · 인용 판정(`citations.mjs --json`) · 모델 CLI 점검 · GPU + 락 · 랭크 DB 설정 · 포트 · 계획서 · 대리 시험 · 결재 · 받은함 · 하한선 결과 |
| 검사 줄 | 지금 커밋이 타입 → 테스트 → AI 재생 → 에셋 → 번들 → 드로우콜 → 푸시 중 어디까지 확인됐나. 화면에는 돌리는 버튼이 없다 — 세션이 `python bin/console.py check <이름>` 으로 돌리고 `data/console/checks.json` 에 남긴다. 그때의 커밋과 지금이 다르면 「예전 결과」(노랑) |
| 화면 | `console/index.html · office.js · office.css` — 오피스 · 현황 · 검사 줄 · 조직도 · 결재함 · 일정 · 업무 일지 · 아침 브리핑 · 규칙집. 휴게실의 「예약 작업」은 이 PC 에 떠 있는 서버(3000 · 4173 · 7960 · 8787 · 8770)로 바꿨다 |
| 하한선 검사 | `bin/quality_gate.py` 를 JS 에 맞췄다: `test.skip(` · `it.todo(` · `{ skip: … }` · 빈 몸통 · assert 순감 / 까닭 없는 빈 `catch` / 게이트 셋(`tools/*_gate.mjs`)과 AI 기록의 숫자 변경(대표 승인 `threshold:<열쇠>` 필요). 숫자 표는 [CONSTRAINTS.md](../../CONSTRAINTS.md) |
| 세션 규칙 | CLAUDE.md 「운영 콘솔 · 에이전트 배선」 절을 새 명령으로 바꿨다 |
| 바로가기 | 바탕화면 「WILD CROWN 운영 콘솔」 = `pythonw bin\console.py --open`(창 없이, 작업 폴더 `D:\chess`) |

옛 결재 1줄(사람 시험, 11-26)은 새 형식으로 옮겨 `data/console/decisions.jsonl` 에 적었다(`from` 칸에 출처).

## 검증
- `python bin/console.py state` — 예외 없이 JSON, `errors` 빈 배열.
- 파이썬 테스트 59개 통과(`npm run test:console`): 기준 구현에서 옮긴 48(JS 무늬로 고쳐 씀) + 이 저장소의 판정 11(잰 적 없으면 회색 · 예전 통과는 노랑 · 지금 실패만 빨강 · 수집기 하나가 죽어도 화면 · 조직도의 판정 이름이 전부 있다).
- 빠른 테스트 442 · 타입 오류 0(둘 다 `check` 명령으로 돌려 검사 줄에 남았다). 옛 콘솔은 8770 에서 200.
- 브라우저(앱 안 브라우저, 1024 폭과 375 폭): 아홉 탭 전부 그려짐 · 콘솔 오류 0 · 375px 에서 아홉 탭 모두 `scrollWidth` 375(가로 넘침 0) · 사람을 누르면 서랍 · SSE 연결됨.
- 결재 버튼: 시험 건을 올려 화면에서 「고쳐 줘」 → `decisions.jsonl` 에 한 줄 → `inbox` 에 1건 → `resolve` → 0건. 시험 건과 기록은 지웠다.
- 하한선 검사를 처음 돌렸더니 **새로 쓴 `bin/console.py` 의 삼킨 오류 8곳**을 잡았다(`except OSError: pass` 등). 게이트를 고치지 않고 여덟 곳을 고쳤다 — 결재 기록의 못 읽는 줄은 이제 던져서 화면 위에 뜬다.

### 사보타주 (끝나고 원상 복구)
| 한 것 | 본 것 |
| :-- | :-- |
| `data/console/decisions.jsonl` 끝에 깨진 줄 | 화면 위 빨간 띠 「일부 기록을 못 읽었어요 — 결재 기록: ValueError: … 4번째 줄을 못 읽었어요」. 조직도 22 · 자리 23 은 그대로 보임 |
| `checks.json` 에 지금 커밋의 빠른 테스트 실패 기록 | 「규칙 · 모드」가 빨간 ! · 근거 「빠른 테스트 실패 — pass 440 · fail 2」 · 결재함에 「빠른 테스트가 지금 커밋(2742794)에서 실패했어요」(막힘) · 검사 줄의 그 칸이 빨강 |

이때 검사 줄의 「다음 할 일」이 실패가 아니라 앞 칸의 「예전 결과」를 말했다 → 실패를 먼저 말하게 고치고 테스트를 더했다.

| 그림 | 보는 것 |
| :-- | :-- |
| [desk-office.jpg](2026-11-27-agent-console/desk-office.jpg) | 오피스(복구 뒤) |
| [desk-check-line.jpg](2026-11-27-agent-console/desk-check-line.jpg) | 검사 줄 · 화면 검증 결과 |
| [sabotage-broken-record-and-failed-test.jpg](2026-11-27-agent-console/sabotage-broken-record-and-failed-test.jpg) | 사보타주 두 가지가 함께 들어간 화면 |
| [phone-375-office.jpg](2026-11-27-agent-console/phone-375-office.jpg) | 375px |

## 콘솔이 지금 말하는 것 (만든 직후)
- 막힘 1: `docs/qa/2026-11-22-diorama/result-finisher.json` 이 12개 중 1개 실패로 적혀 있다(11-22 의 기록 — 그 뒤 고쳤는지는 재 보지 않았다. 7일이 지나면 판정에서 빠진다).
- AI 재생 · 에셋 · 번들 · 드로우콜은 「잰 적 없음」 — 이 커밋에서 `check` 로 돌린 적이 없어서다.
- 대표 몫: 커밋하지 않은 변경, 원격 D1.

## 남은 것 · 재지 않은 것
- 기준 구현의 `index.html` 은 Pretendard 글꼴을 jsDelivr 에서 받는다(오프라인이면 맑은 고딕으로 떨어진다). 그대로 두었다.
- 「지금 일하는 중」은 산출물 수정 시각(10분)과 세션 기록(3분)으로 잰다 — 체크아웃 · 풀 직후에는 10분 동안 여러 역할이 일하는 것처럼 보일 수 있다.
- 커밋의 주인 역할은 건드린 경로로 가른다(문서는 0.2 가중). 여러 갈래를 한 커밋에 넣으면 한 역할에만 적힌다.
- CI 는 판정하지 않는다(콘솔이 원격을 읽지 않는다). 화면 검증의 **기대값을 고친 것**은 하한선 검사가 잡지 못한다.
- 바로가기는 만들었고 같은 명령(pythonw)으로 서버가 뜨는 것까지 봤다. 바로가기 자체를 눌러 보지는 않았다(대표의 기본 브라우저에 탭이 열린다).
- `.github/workflows/ci.yml` 주석의 섬 드로우콜 180 과 코드의 150 이 다르다 — 고치지 않고 CONSTRAINTS.md 에 적어 두었다.
