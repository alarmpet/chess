# LLM 대리 시험 2차의 남은 제안 고치기 (2026-11-26)

사용자: 「남은 제안도 고쳐 줘」. 근거는 [대리 시험 결과](../research/2026-11-26-llm-proxy-test/README.md)의 「2차에서 남은 것」.

## 바꾼 것
| 제안 | 바꾼 것 | 파일 |
| :-- | :-- | :-- |
| 계약전에서 이기는 조건이 안 보인다(A1) | 위쪽 막대 아래에 「목표 하나를 채우면 보석 하나 · 보석 둘을 먼저 모으면 승리」(걸면 「셋」). 「판 키우기」 단추가 떠 있는 동안은 접는다 | `src/fx/contractHud.js` `ruleText` · `.ch-rule` |
| 연습에서 무엇을 눌러야 할지 모른다 | 첫 문제는 처음부터 잡을 말에 금빛 딱지. 틀리면 둘 말을 골라 갈 칸까지 보여 주고 「그 수로는 안 돼요. 둘 말을 골라 두었어요 — 금빛 왕관이 뜬 상대 말을 잡아 보세요.」. 둘째 · 셋째 문제와 왕관 러시는 그대로 | `src/wizardChessEngine.js` · `src/fx/puzzleBar.js` |
| 「백」이 무엇인지 모른다(3대 3) | 카드 띠 「백 ✕ · 흑 ✕」 → 「나 ✕ · 상대 ✕」(점수판과 같은 말), 알림 둘째 줄 「카드에 「나 ✕」 띠」 | `src/fx/trioHud.js` |
| 보통 체스에서 말이 어떻게 움직이는지 모른다 | 첫 판들의 안내에 「말을 누르면 갈 수 있는 칸이 보여요」 | `src/RivalLadder.tsx` |

## 고치다 함께 고친 것
- **아차 알림이 줄을 섰다.** 알림 줄은 차례로 보이는데, 막힌 수의 경고가 「지난 판을 이어서 둡니다.」 뒤에서 기다려 막힌 순간에 보이지 않았다(verify-ir1 「아차 알림」이 다섯 번에 세 번 실패). 급한 알림은 앞 알림을 밀어내고 바로 보인다 — `src/cards/noteQueue.js` `say(text, ms, urgent)`, 테스트 1개 추가.
- 조건 줄 때문에 폰에서 「판 키우기」 단추가 판의 7 · 8줄을 덮었다(verify-ir3 「이긴 판」 — f7 을 누르면 단추가 눌렸다). 단추가 떠 있는 동안 줄을 접어 원래 자리로 되돌렸다.
- 3대 3 띠의 「내 말 ✕」는 폰 카드에 너무 길어 얼굴을 덮었다 → 「나 ✕」.

## 검증
- 빠른 테스트 442(441 + 1) · 타입 오류 0.
- verify-ir1 16/16 · verify-ir3 22/22(기대값: 첫 문제는 금빛 1 이상, 틀린 수 뒤 둘 말을 골라 둠) · verify-contract 19/19 · verify-trio 21/21.
- 화면: 대리 시험 덤프(새 프로필 · 폰 390×844)로 다시 떠서 봤다 — 아래 그림. 덤프의 원래 기록(`scenes/`)은 2차 시험 자료라 되돌려 두었다.

| 그림 | 보는 것 |
| :-- | :-- |
| [phone-a3-first-visit-after-lever.jpg](2026-11-26-proxy-fixes/phone-a3-first-visit-after-lever.jpg) | 조건 줄 · 연습 문구 |
| [phone-practice-wrong.jpg](2026-11-26-proxy-fixes/phone-practice-wrong.jpg) | 틀린 뒤 둘 말과 칸(파란 점 · 빨간 테두리). 문구는 이 그림 뒤에 짧게 고쳤다 |
| [desk-practice-ask.jpg](2026-11-26-proxy-fixes/desk-practice-ask.jpg) | 가로 화면: 조건 줄이 왼쪽 패널에서 세 줄이 된다 |
| [phone-b1-classic-start.jpg](2026-11-26-proxy-fixes/phone-b1-classic-start.jpg) | 보통 체스 첫 안내(세 줄) |
| [phone-c3-third-after-capture.jpg](2026-11-26-proxy-fixes/phone-c3-third-after-capture.jpg) | 카드 띠 「나 ✕」 · 알림 |

## 남은 것
- 폰에서 「판 키우기」 단추는 원래부터 판의 8줄을 덮는다(이번 변경과 무관 — 조건 줄을 접은 상태가 원래 배치다).
- 고친 화면으로 3차 대리 시험은 돌리지 않았다. 사람 시험은 여전히 0명.
