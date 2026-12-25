I'll read the brief first and follow it exactly, reading files only.

Brief is loaded. Next I’ll read the plan and the round-1 reports, then check claims against the repo.

Round-1 claims need a repo check. I’ll read the cited files and line numbers next.

Line numbers look close. I’ll keep checking the cited functions, quotes, and values against the repo.

`openSea.js` and `seaBiome.js` are missing at those paths. I’ll locate them and keep checking the other citations.

Grok’s “금칸” citation looks off. I’ll verify that and the rest of the repo claims.

보석·연속 잡기·매치 포인트 트리거를 코드에서 확인한 뒤 사다리를 짜겠습니다.

## 1. 1라운드의 사실 오류

**agy 섹션 3의 2번(승급 변신)** — 저장소 식별자를 잘못 적었다.

틀린 문장: 「폰 도착부터 승급 선택 UI 노출, 모델 교체 완료까지의 지연 초 측정(`HK-2` 기준 0.4초 이내).」 (`R1_ALL.md` agy §3-2)

실제 `HK-2`는 승급 0.4초 한도가 아니다. `docs/plans/2026-11-17-six-hit-types-plan.md:121` — 「처음 온 사람이 **30초 안에** 그 한 줄을 본다: 첫 진입 → 릴 → 표적 딱지 → 첫 보석.」 결과도 릴 1.6초 · 첫 보석 22~40초(`docs/qa/2026-11-18-hk1-3.md`). 확인: 그 두 파일을 읽고 agy 문장과 대조.

참고(오류 아님): grok [1] 「`:2656` 조커 빔」은 `wizardChessEngine.js:2656` `CylinderGeometry` 빛기둥 그 줄이다. PLAN_V1이 `:2646`으로 고친 것은 주석이다.

---

## 2. 「도파민 팡팡」 — 기술 감독 사다리

실측: wave+disc+parts 동시 **데스크 +0.43ms · 폰 +0.58ms · 콜 +3**. 큰 반투명 한 장은 싸다. 비싼 것은 말 재렌더 · 깊이 흐림 · MSAA. 그래서 **메시를 늘리지 않고, 같은 풀을 더 자주 켠다.**

풀은 1판 그대로 `src/fx/finisherFx.js`(새, `wizardChessEngine.js:1095` `hitGlow`처럼 늦게 받기). 메시 넷, 쉴 때 `visible=false`. 훅은 `landImpact`(`:4325`) · `contractStage`(`src/rules/contractSets.js:204`) · `crownGemList`(`src/fx/crownGems.js:21`) · `summonVerdict`(`src/rules/summonGame.js:96`). 중간 단계는 `signatureFx.js:4`와 같이 **IMPACT_TIERS 막힌 시간을 건드리지 않고** `update(dt)`로만 돌린다. 큰 평면은 **한 장만** 켜고, 겹치면 우선순위 결정타 > 매치포인트 > 보석 > 연속. 입자(parts)는 실측상 같이 켜도 된다.

| 단계 | 무엇이 일어나면 | 판당 몇 번(추정) | 무엇이 터지나(초 단위 박자) | 입력이 막히는 시간 |
| :-- | :-- | --: | :-- | :-- |
| 0 보통 잡기 | `landImpact` + `signatureFx.play` (지금) | 8~16 | 0.00 타격음·낱말·시그니처 0.35~0.9s(`SIGNATURE_SECONDS`). 풀 안 켬 | 지금과 같음(+0) |
| 1 보석 채움 | `crownGemList`가 늘고 아직 `winner` 없음. 소환 1·2번째(`SUMMON_NEED=3`). `isUpset`도 여기 | 1~3 | 0.00 보석 이륙(`GEM_FLY_SEC=0.85`) · 0.00~0.35 입자 24 + 바닥 데칼만. **원판 반지름 3 없음**(보석이 삼킴) | +0 (`hitStopLeft` 그대로) |
| 2 연속 잡기 | `momentumSteps>=2`(`captureSpecial.js:83`) | 2~5 | 0.00 시그니처 스케일×(1+0.15(n−1)) · 0.08 parts 40~80 · 콤보 음은 이미 `pawnComboPitch`. 큰 평면 없음 | +0 |
| 3 매치 포인트 | `open`→`matchPoint`/`finalPoint`. 지금 `applyStage`는 바다를 어둡게만 함(`:2764`) | 1~2 | 0.00~0.50 원소 원판 **0.5배** 0.5s · 같은 구간에 남은 현상말 **공격 길 점등**(금칸 `moveMarks` `:4158`, `isAnimatingMove` 동안만). 카메라 컷 없음 | ≤+0.15s (기존 잡기 닫힘 안) |
| 4 결정타 | 왕관 완성 · `#` 메이트 · 소환 셋째 | 0~1 | 1판 네 박자 1.5~2s. 행마 모양(해일 시트·법진·L자 번개). 기 모으기는 공격 클립과 겹침 | 지금+≤0.3s. 메이트는 결과창 |

소환 레버는 `SUMMON_GAUGE=1`이라 매 잡기마다 찬다 → **연출 없음**. 체크 `EVENT_FX.check`는 낱말+주황 번쩍만. 승급은 있는 `EVENT_FX.promote`를 1단계로만.

**깨지는 곳**
- 큰 평면을 보석 비행과 같이 켜면 왕으로 가는 보석이 안 보인다 → 1단계는 데칼+입자만.
- `impactFx.ring`(`:111`)로 판만 한 고리를 만들면 add/dispose로 콜이 는다 → 셰이더 `uShock`만.
- `impactFx.flash`는 `clone()`(`:164`) → 연속 번개에 쓰지 않는다. 간격 ≥0.25s, 흰 화면 없음(`CAPTURE_FLASH.big` 0.3·320ms가 이미 있다).
- 공격 길 점등을 입력 풀린 뒤에 켜면 갈 칸 점과 겹친다 → `debugBusy`/`isAnimatingMove` 동안만.
- 매치 포인트 아이소 컷은 다음 수를 못 누른다 → 결정타(판이 끝나는 순간)만.
- Additive `uGain`이 1을 넘으면 크림 칸이 뿌얘진다(`postFx.js:16` 문턱 1.5, 11-19 교훈) → 중간 0.35 · 결정타 0.5~0.7.
- `prefers-reduced-motion` 또는 `post===false`면 큰 평면 끄고 시그니처만(`signatureFx` 유지).
- 첫 화면 JS 391/400KB → `finisherFx.js` 정적 import 금지.

측정: `tools/tempo_probe.mjs` `closed` 증가 ≤0.3s(결정타 제외) · `tools/drawcall_gate.mjs` 피크 ≤90 · GPU는 `docs/research/2026-11-22-skill-fx-spike/measure-finisher.mjs`와 같이 4초 타이머, 결정타 2초 평균 ≤ 그 장면 기준선×1.2.

---

## 3. 1판에서 가장 심심한 곳 셋

1. **빈도가 한 판 끝에 한 번이다.** 「필살기는 **결정타(왕관 완성 · 체크메이트 · 소환전 셋째 잡기)에만**」 — 잡기 10~20번 중 19번은 지금 시그니처(0.35~0.9s)로 끝난다. 사다리가 없다.

2. **박자 장 제목 자체가 한 번이다.** 「## 4. 박자 — 결정타 한 번」 + SK-1a 「결정타 세 가지에서만 한 번 발동(겹치면 하나)」. 이미 있는 고비(보석 채움, `momentumSteps`, `matchPoint`)를 발동에서 빼 빈 구간을 만든다. 매치 포인트는 코드를 보면 「덜어 내는 연출」(`:2764`)인데 1판도 여기를 키우지 않는다.

3. **싼 중간 박자를 PR 3 뒤로 미룬다.** 「미어캣 승급 필살기와 아래 §8 의 후보는 PR 3 뒤.」 1순위 후보 「지금 금칸 인스턴스 재사용, +0콜」이 사자 GPU 게이트 뒤에 있다. 실측상 시트 한 장은 +0.4ms라, 이 대기는 도파민을 죽이는 순서다.

---

## 4. 풀어도 되는 것 / 절대 풀면 안 되는 것

**풀어도 됨 (실측 근거)**
- 「큰 반투명 평면 + 입자 128이 GPU를 얼마나 더하는지 모른다」(1판 §10.1). 답은 +0.43 / +0.58ms.
- 풀을 **결정타에만** 켠다는 운영. 같은 +3콜을 보석·매치포인트에도 쓴다. 쉴 때 0콜은 유지.
- 「한 종류(사자)만 실제 대국에서」를 GPU 게이트로 쓰는 것. 시트·원판·입자는 이미 한 장면에 얹어 쟀다. 사자는 **모양 읽힘** 게이트로만 남긴다.
- 「큰 효과는 한 번에 하나」를 입자까지 확대하는 것. 셋 동시가 싸다. 큰 **평면**만 한 장.
- 결정타 2초 평균 ≤ 22.5×1.2=27.0ms 고정 상한. 이번 기준선은 19.07ms. **그 장면의 기준선×1.2**로 바꾼다.

**절대 풀면 안 됨**
- 피해 숫자 · 체력 줄.
- 화면 전체 흰 섬광, 간격 <0.25s.
- 결정타 제외 한 수 `closed` +0.3s 초과. 「매 잡기 3초」.
- 말 두 번 그리기 · 유체 · 스킨드 잔상 복제 · `impactFx.ring`로 큰 고리 남발 · MSAA 4배(31.1ms) · 상시 틸트시프트/깊이 CoC.
- `finisherFx.js`를 첫 묶음에.
- 피 · 실사 포효 · 한자 · 태극 · 그 게임 문양·소리. 섬을 뜬 판으로 개조.
- 블룸 이득 무제한(크림 칸). 흔들림 줄이기에서 큰 평면.

---

## 5. 가장 약한 제안

**1단계(보석 채움)에 반지름 3 법진 원판을 얹는 안.** `GEM_FLY_SEC=0.85`가 이미 그 잡기의 보상이고, 실측 disc는 판보다 크다. 보석이 왕관으로 가는 길이 묻힌다. 1단계는 데칼+입자만 쓰고, 원판은 매치 포인트부터.
