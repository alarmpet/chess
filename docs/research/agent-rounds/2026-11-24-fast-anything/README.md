# fast-anything 글 검토 라운드 (2026-11-24)

대상: https://news.hada.io/topic?id=37645 → https://github.com/EL4CTEO/fast-anything (MIT). 결과: [계획서](../../../plans/2026-11-24-fast-anything-triagent-plan.md).

## 방법
- 통합자가 원문 README · SKILL.md · CHANGELOG · `commands/fast.md` · TS 예제 세 파일을 받아 세 모델에게 **원문 그대로** 읽게 했다(원문 사본은 저장소에 넣지 않았다 — 위 링크에서 본다).
- 통합자는 셋의 답을 읽기 전에 자기 판정을 적었다(`r1-claude.md`).
- 1라운드만 돌렸다. 갈린 쟁점이 없고 남은 물음은 실측으로 끊었기 때문이다.

## 배정
| 모델 | 관점 | 지시 | 답 |
| :-- | :-- | :-- | :-- |
| agy | 검증 방식 | `BRIEF.md` + `BRIEF-agy-assignment.md` | `r1-agy.md` |
| grok (grok-4.6) | 브라우저 실행 코드 | `BRIEF.md` + `BRIEF-grok-assignment.md` | `r1-grok.md`(앞의 진행 문장 다섯 줄은 뺐다) |
| codex (`-c model=gpt-6-sol`) | Node 도구와 CI | `BRIEF.md` + `BRIEF-codex-assignment.md` | `r1-codex.md`(도구 호출 기록 2,771줄은 뺐다) |

codex 는 설정의 `gpt-6.2-sol` 이 400 을 내서 모델을 지정해 다시 돌렸다.

## 거짓이거나 버린 주장
- **agy**: 「골든 500건이면 `npm test` 가 0.5~0.8초 늘어난다」 — 재 보니 397건 재생에 78초(hard 가 한 수 342ms). 「표식 블록이 Rollup 트리 셰이킹을 교란해 번들 게이트를 깬다」 — 근거 없는 추측.
- **agy**: 「오늘의 계약 스냅샷 게이트가 문제를 막는다」 — 감지만 한다. agy 가 스스로 약점으로 적었다.
- **grok**: 틀린 사실 주장은 찾지 못했다. 「만들고 버리는 수가 눈에 띄는 몫이다」는 스스로 가장 약하다고 했는데 재 보니 맞았다(쓴 비율 4.5%).
- **codex**: 틀린 사실 주장은 찾지 못했다. `contractProgress` 이식 조사는 시간 비중을 재지 않아 보류.
- **통합자**: 느린 테스트가 AI 를 쓴다고 짐작했다(실제는 무작위 대국, chess.js 97.5%). 탐색 끝 노드의 중복 수 생성을 독립 판정에서 보지 못했다.

대조한 범위: 세 답의 `파일:줄` 인용 가운데 계획서 §3 표에 올린 것 전부와 원문 인용(CHANGELOG 8 · 18 · 25 · 27 · 40 · 76 · 86줄, README 23 · 49 · 59 · 77 · 106줄, 예제 `lib.rs` 26 · 50~52줄). 표에 올리지 않은 인용(예: codex 의 `asset_gate.mjs` 줄)은 대조하지 않았다.
