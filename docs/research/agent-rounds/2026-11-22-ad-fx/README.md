# 광고 연출 → WILD CROWN — 세 모델 라운드 (2026-11-22)

결과: [연출 계획서](../../../plans/2026-11-22-ad-fx-plan.md).

## 방법

- 통합자가 광고 녹화(47.2초)를 프레임으로 뜯어 [ANALYSIS.md](ANALYSIS.md) 를 썼다. 프레임 시트(초당 4 · 12 · 30장)는 로컬 `D:\tmp\watch-fx` 에만 두고 저장소에 넣지 않았다(남의 광고 화면).
- 1라운드만. 셋은 읽기만 했다. 통합자는 셋을 읽기 전에 [r1-claude.md](r1-claude.md) 를 썼다.
- 역할: agy 재미 · 감각 / grok 구현 · 성능 / codex 측정 · 순서 · 위험.
- codex 는 `-c model=gpt-6-sol`(배너 `model: gpt-6-sol`), 프레임 시트 세 장을 `-i` 로 붙였다. 설정 파일은 바뀌지 않았다. grok 은 `grok-4.6`, agy 는 기본 모델(배너 없음).

## 대조

인용은 모두 grep 으로 찾았다 — 지어낸 인용 0건.

| 낸 쪽 | 주장 | 판정 |
| :-- | :-- | :-- |
| grok | 섬광 CSS · 속도선 hitGlow · 고리 메시 매번 생성 · 사자 4콜 · GPU 22.5ms · 품질 단계 없음 | 모두 확인(`wizardChessEngine.js:1096` · `hitGlow.js:8` · `impactFx.js:113` · `capture-drawcalls.md:32` · `post-fx.md:20` · `settings.js:7`) |
| grok | 공개 의식은 이미 `EVENT_FX.promote` 가 한다 | 확인 |
| agy | 「크게」는 약 5% · 낱말은 1.25배로 부푼다 · `WIND_SHARE = 0.7` | 확인(`impactTier.js:28` · `impactFx.js:127` · `attackStyle.js:23`) |
| agy | 숨참기 2프레임 | 보류(멈춤이 늘면 템포 원칙에 걸림) |
| codex | 섬광이 흔들림 줄이기에서 꺼지는지 「재 보지 않았다」 | 통합자가 확인: `flashScreen` → `shakeAllowed()` → `prefers-reduced-motion` 이면 false(`impactFx.js:48`). 꺼진다 |
| codex | 추가 파일 넷에 접근 못 했다 | 착오 — 전문을 입력에 넣었다 |
| codex | 직전 수 발자국 | 버림 — `lastMoveMark` 가 이미 있다 |
| 통합자 | r1 에서 「공개 의식」을 5번 우선순위로 | grok 반대 · agy 「작게」 → 0.6초 판 위 자세로 줄였다 |
| 통합자 | 땅 얼룩을 4번으로 | agy 가 가독성 위험을 들어 보류로 내렸다 |

## 배운 것

- cue: 다른 게임의 연출을 옮길 때 / lesson: 먼저 「우리에게 이미 있는 것」을 브리핑에 적는다 — 셋 다 그 위에서만 제안해 중복이 없었다 / evidence: 이번 브리핑의 「이미 있다」 줄, 세 답의 대응표에 기존 기능 재제안 0건.
