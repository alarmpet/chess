"""운영 콘솔의 실시간 신호(오피스 화면) — 기준 구현(지혜충전 2026-11-26)의 테스트를 이 저장소로 옮긴 것.

상태 점(기록이 멀쩡한가)과 「일하는 중」(지금 움직이나)을 섞지 않으려고 따로 잰다. 여기서는 그 재는 부분이
세션 기록의 모양이 바뀌어도 조용히 틀린 값을 내지 않는지 본다.
"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "bin"))
import console  # noqa: E402


def line(kind, content):
    return json.dumps({"type": kind, "message": {"content": content}}, ensure_ascii=False)


class LastTool(unittest.TestCase):
    def test_마지막_도구_호출을_우리말로(self):
        lines = [line("assistant", [{"type": "tool_use", "name": "Read", "input": {"file_path": r"D:\a\b\script.json"}}]),
                 line("user", [{"type": "tool_result"}]),
                 line("assistant", [{"type": "text", "text": "x"},
                                    {"type": "tool_use", "name": "Bash", "input": {"description": "테스트 돌리기"}}]),
                 line("user", [{"type": "tool_result", "content": '"tool_use" 라는 글자가 들어간 결과'}])]
        self.assertEqual(console.last_tool(lines), ("명령 실행", "테스트 돌리기"))

    def test_경로는_파일_이름만(self):
        lines = [line("assistant", [{"type": "tool_use", "name": "Read", "input": {"file_path": r"D:\a\b\script.json"}}])]
        self.assertEqual(console.last_tool(lines), ("파일 읽기", "script.json"))

    def test_깨진_줄과_도구_없는_기록(self):
        skipped = []
        self.assertEqual(console.last_tool(['{"type":"assistant","message":{"content":[{"type":"tool_use"', "", "x"], skipped), (None, ""))
        self.assertEqual(skipped, ["json"])   # 못 읽은 줄은 세어서 내보낸다

    def test_mcp_이름을_그대로_내보내지_않는다(self):
        self.assertEqual(console.tool_label("mcp__Claude_Browser__browser_batch"), "화면 확인")
        self.assertEqual(console.tool_label("mcp__serena__find_symbol"), "find_symbol")


class Tail(unittest.TestCase):
    def test_큰_파일은_끝만_읽고_잘린_첫_줄을_버린다(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "s.jsonl")
            with open(p, "w", encoding="utf-8", newline="\n") as f:
                for i in range(2000):
                    f.write(json.dumps({"i": i, "pad": "가" * 40}) + "\n")
            got = [json.loads(x) for x in console._tail_lines(p, n=5000) if x]   # 잘린 줄이 섞이면 여기서 터진다
            self.assertEqual(got[-1]["i"], 1999)
            self.assertLess(len(got), 2000)


class Shape(unittest.TestCase):
    def test_실시간_묶음의_모양(self):
        lv = console.live_view()
        self.assertEqual(set(lv), {"busy", "sessions", "subagents", "checking", "ver", "skipped", "gpu"})
        self.assertIsInstance(lv["busy"], dict)


if __name__ == "__main__":
    unittest.main()
