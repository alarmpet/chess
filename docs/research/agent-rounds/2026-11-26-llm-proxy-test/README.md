# LLM 대리 시험 라운드 (2026-11-26)

결과와 채점: [docs/research/2026-11-26-llm-proxy-test/README.md](../../2026-11-26-llm-proxy-test/README.md).

- 지시서 `BRIEF-<모델>.md`(같은 물음, 사람 역할만 다르다) · 통합자의 선판정 `r1-claude.md` · 답 `r1-<모델>.md` · 실행 기록 `round.json`.
- 실행: `node tools/agents/run-round.mjs`(제한 20분). agy 76초 · codex 98초 · grok 157초, 다시 시도 0.
- 거짓이거나 버린 주장: 규칙을 미리 읽은 흔적은 찾지 못했다. codex 의 A4(퀸으로 h7 의 미어캣을 잡는다)는 맞는 수인지 확인하지 않았다. 「다시 하고 싶은 순서」는 역할극이라 가설로만 쓴다.
