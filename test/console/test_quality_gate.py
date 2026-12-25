"""하한선 지킴이(bin/quality_gate.py) 판정 함수 (2026-11-26).

판정 함수는 diff 글자만 받는다 — 여기서는 git 을 부르지 않고 difflib 로 diff 를 만들어 먹인다.
규칙마다 「잡아야 하는 것」과 「잡으면 안 되는 것」을 짝으로 둔다. 잡기만 하는 게이트는 쉽다.
멀쩡한 변경을 잡으면 사람이 곧 게이트를 통째로 무시한다(CLAUDE.md 「경보는 드물어야 경보다」).
"""

import difflib
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "bin"))

import quality_gate as qg  # noqa: E402


def mk(path, old, new):
    """옛 줄들·새 줄들 → git 모양의 통합 diff. old 가 None 이면 새 파일, new 가 None 이면 삭제."""
    head = [f"diff --git a/{path} b/{path}"]
    a, b = f"a/{path}", f"b/{path}"
    if old is None:
        old, a = [], "/dev/null"
    if new is None:
        new, b = [], "/dev/null"
    body = list(difflib.unified_diff(old, new, a, b, lineterm="", n=12))
    return "\n".join(head + body) + "\n"


def whys(found):
    return [x["why"] for x in found]


OLD_TEST = [
    "class T(unittest.TestCase):",
    "    def test_limit(self):",
    "        got = f(3)",
    "        self.assertEqual(got, 4)",
    "        self.assertTrue(got > 0)",
    "",
    "    def test_other(self):",
    "        assert g() == 1",
]


class ParseDiff(unittest.TestCase):
    def test_line_numbers_and_tags(self):
        new = OLD_TEST[:3] + ["        extra = 1"] + OLD_TEST[3:]
        (f,) = qg.parse_diff(mk("test/console/test_x.py", OLD_TEST, new))
        added = [(n, b) for h in f["hunks"] for t, _o, n, b in h if t == "+"]
        self.assertEqual(added, [(4, "        extra = 1")])
        self.assertFalse(f["new"])
        self.assertFalse(f["deleted"])

    def test_removed_line_that_looks_like_header_stays_in_hunk(self):
        # 지워진 줄이 "-- x" 면 diff 에는 "--- x" 로 찍힌다. 파일 머리로 읽으면 경로가 바뀐다.
        d = mk("bin/a.py", ["-- not a header", "x = 1"], ["x = 1"])
        (f,) = qg.parse_diff(d)
        self.assertEqual(f["path"], "bin/a.py")
        self.assertEqual(sum(1 for h in f["hunks"] for t in h if t[0] == "-"), 1)

    def test_data_and_projects_are_ignored(self):
        d = mk("data/x.json", ["1"], ["2"]) + mk("docs/qa/p/result.json", ["1"], ["2"]) + mk("public/packs/legend/pack.json", ["1"], ["2"]) + mk("bin/a.py", ["1"], ["2"])
        self.assertEqual([f["path"] for f in qg.parse_diff(d)], ["bin/a.py"])


class TestsWeakened(unittest.TestCase):
    def test_skip_decorator_is_flagged_with_line(self):
        new = OLD_TEST[:1] + ['    @unittest.skip("나중에")'] + OLD_TEST[1:]
        found = qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new))
        self.assertEqual(len(found), 1)
        self.assertEqual((found[0]["file"], found[0]["line"]), ("test/console/test_x.py", 2))
        self.assertIn("skip", found[0]["why"])

    def test_skiptest_call_and_pytest_skip_are_flagged(self):
        new = OLD_TEST[:2] + ['        self.skipTest("느림")'] + OLD_TEST[2:]
        self.assertEqual(len(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new))), 1)
        new = OLD_TEST[:2] + ['        if slow: pytest.skip("느림")'] + OLD_TEST[2:]
        self.assertEqual(len(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new))), 1)

    def test_skip_inside_a_string_is_not_flagged(self):
        # 이 파일 자신이 그런 줄로 가득하다 — 줄 머리의 문장만 본다
        new = OLD_TEST + ['    SAMPLE = ["    self.skipTest(1)", "@unittest.skip"]']
        self.assertEqual(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new)), [])

    def test_body_replaced_by_pass_is_flagged(self):
        new = OLD_TEST[:2] + ["        pass"] + OLD_TEST[5:]
        w = whys(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new)))
        self.assertTrue(any("pass 뿐" in x for x in w), w)
        self.assertTrue(any("순감" in x for x in w), w)

    def test_pass_inside_a_real_body_is_not_flagged(self):
        new = OLD_TEST[:3] + ["        for _ in range(2):", "            pass"] + OLD_TEST[3:]
        self.assertEqual(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new)), [])

    def test_removing_an_assert_is_flagged(self):
        new = OLD_TEST[:4] + OLD_TEST[5:]
        found = qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new))
        self.assertEqual(len(found), 1)
        self.assertIn("지움 1 · 넣음 0", found[0]["why"])
        self.assertEqual(found[0]["line"], 5)
        self.assertIn("assertTrue", found[0]["text"])

    def test_adding_an_assert_is_not_flagged(self):
        new = OLD_TEST + ["        self.assertIn(1, [1])"]
        self.assertEqual(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new)), [])

    def test_rewriting_an_assert_one_for_one_is_not_flagged(self):
        new = OLD_TEST[:3] + ["        self.assertEqual(got, 5)"] + OLD_TEST[4:]
        self.assertEqual(qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, new)), [])

    def test_new_test_file_is_not_flagged_and_deleted_one_is(self):
        self.assertEqual(qg.detect_tests_weakened(mk("test/console/test_new.py", None, OLD_TEST)), [])
        found = qg.detect_tests_weakened(mk("test/console/test_x.py", OLD_TEST, None))
        self.assertEqual(whys(found), ["테스트 파일을 지웠다"])

    def test_only_tests_dir_is_looked_at(self):
        new = OLD_TEST[:4] + OLD_TEST[5:]
        self.assertEqual(qg.detect_tests_weakened(mk("bin/helper.py", OLD_TEST, new)), [])
        self.assertEqual(qg.detect_tests_weakened(mk("tests/test_x.py", OLD_TEST, new)), [])


OLD_BIN = [
    "def load(path):",
    "    with open(path) as f:",
    "        return json.load(f)",
    "",
    "def rows(items):",
    "    out = []",
    "    for it in items:",
    "        out.append(parse(it))",
    "    return out",
]


class Swallowed(unittest.TestCase):
    def check(self, new, path="bin/a.py"):
        return qg.detect_swallowed(mk(path, OLD_BIN, new))

    def test_inline_except_pass_is_flagged(self):
        new = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except Exception: pass"] + OLD_BIN[3:]
        found = self.check(new)
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["line"], 4)

    def test_bare_except_block_pass_is_flagged(self):
        new = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except:", "        pass"] + OLD_BIN[3:]
        self.assertEqual(len(self.check(new)), 1)

    def test_empty_results_and_continue_are_flagged(self):
        for body in ("return []", "return {}", "return True", "continue"):
            new = OLD_BIN[:6] + ["    for it in items:", "        try:", "            out.append(parse(it))",
                                 "        except ValueError:", "            # 깨진 줄", f"            {body}",
                                 "    return out"]
            self.assertEqual(len(self.check(new)), 1, body)

    def test_log_then_raise_is_not_flagged(self):
        new = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except OSError as e:", "        log(e)", "        raise"] + OLD_BIN[3:]
        self.assertEqual(self.check(new), [])

    def test_log_then_empty_result_is_not_flagged(self):
        # 기록을 남기고 빈 값을 주는 것은 삼킨 것이 아니다
        new = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except OSError as e:", '        print(f"못 읽음: {e}", file=sys.stderr)', "        return {}"] + OLD_BIN[3:]
        self.assertEqual(self.check(new), [])

    def test_meaningful_fallback_value_is_not_flagged(self):
        new = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except KeyError:", "        return None"] + OLD_BIN[3:]
        self.assertEqual(self.check(new), [])

    def test_existing_swallow_in_context_is_not_flagged(self):
        old = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except Exception:", "        pass"] + OLD_BIN[3:]
        new = old + ["", "X = 1"]
        self.assertEqual(qg.detect_swallowed(mk("bin/a.py", old, new)), [])

    def test_body_gutted_to_pass_under_old_except_is_flagged(self):
        old = ["def load(path):", "    try:", "        return json.load(open(path))",
               "    except Exception as e:", "        log(e)", "        raise"] + OLD_BIN[3:]
        new = old[:4] + ["        pass"] + old[6:]
        self.assertEqual(len(qg.detect_swallowed(mk("bin/a.py", old, new))), 1)

    def test_new_file_ending_in_swallow_is_flagged(self):
        new = ["try:", "    import x", "except ImportError:", "    pass"]
        self.assertEqual(len(qg.detect_swallowed(mk("bin/new.py", None, new))), 1)

    def test_only_bin_is_looked_at(self):
        new = ["def load(path):", "    try:", "        return 1", "    except Exception: pass"]
        self.assertEqual(qg.detect_swallowed(mk("test/console/test_a.py", OLD_BIN, new)), [])
        self.assertEqual(qg.detect_swallowed(mk("docs/a.py", OLD_BIN, new)), [])

    def test_empty_js_catch_is_flagged_and_logged_one_is_not(self):
        old = ["const a = 1;"]
        self.assertEqual(len(qg.detect_swallowed(mk("bin/a.mjs", old, old + ["try { f(); } catch (e) {}"]))), 1)
        self.assertEqual(qg.detect_swallowed(
            mk("bin/a.mjs", old, old + ["try { f(); } catch (e) { console.error(e); throw e; }"])), [])


GATE_OLD = [
    "// 번들 게이트",
    "const LIMIT_GZ_KB = { js: 600, css: 16 };          // 전체",
    "const FIRST_CSS_GZ_KB = 12;",
    "const FIRST_GZ_KB = 400;                             // 첫 화면 JS",
    "",
    "export function check(kb) {",
    "  return kb <= FIRST_GZ_KB;",
    "}",
]
GATE = "tools/bundle_gate.mjs"


class Threshold(unittest.TestCase):
    def test_numeric_change_in_gate_is_flagged_with_post_command(self):
        new = [ln.replace("= 400;", "= 450;") for ln in GATE_OLD]
        (hit,) = qg.detect_threshold(mk(GATE, GATE_OLD, new))
        self.assertEqual(hit["file"], GATE)
        self.assertEqual(len(hit["key"]), 10)
        self.assertIn(f"threshold:{hit['key']}", hit["command"])
        self.assertTrue(hit["command"].startswith('python bin/console.py post "'))
        self.assertTrue(hit["command"].endswith("--sev high"))

    def test_approved_hash_passes_and_other_hash_does_not(self):
        d = mk(GATE, GATE_OLD, [ln.replace("js: 600", "js: 700") for ln in GATE_OLD])
        (hit,) = qg.detect_threshold(d)
        self.assertEqual(qg.detect_threshold(d, {f"threshold:{hit['key']}"}), [])
        self.assertEqual(len(qg.detect_threshold(d, {"threshold:0000000000"})), 1)

    def test_approval_does_not_cover_a_further_change(self):
        d1 = mk(GATE, GATE_OLD, [ln.replace("js: 600", "js: 700") for ln in GATE_OLD])
        d2 = mk(GATE, GATE_OLD, [ln.replace("js: 600", "js: 900") for ln in GATE_OLD])
        key1 = qg.detect_threshold(d1)[0]["key"]
        self.assertEqual(len(qg.detect_threshold(d2, {f"threshold:{key1}"})), 1)

    def test_comment_only_change_is_not_flagged(self):
        new = [ln.replace("// 첫 화면 JS", "// 첫 화면 JS — 2026-11-27 실측 312") for ln in GATE_OLD]
        self.assertEqual(qg.detect_threshold(mk(GATE, GATE_OLD, new)), [])
        self.assertEqual(qg.detect_threshold(mk(GATE, GATE_OLD, ["// 2026 메모"] + GATE_OLD)), [])

    def test_ai_golden_fixture_change_is_flagged(self):
        old = ['{', ' "moves": [12, 28, 36]', '}']
        new = ['{', ' "moves": [12, 30, 36]', '}']
        self.assertEqual(len(qg.detect_threshold(mk("test/fixtures/ai-golden.json", old, new))), 1)
        self.assertEqual(qg.detect_threshold(mk("test/fixtures/other.json", old, new)), [])

    def test_other_files_are_not_threshold_files(self):
        self.assertEqual(qg.detect_threshold(mk("tools/build_looks.py", ["X = 1"], ["X = 2"])), [])
        self.assertEqual(qg.detect_threshold(mk("src/rules/ai.js", ["const D = 3;"], ["const D = 4;"])), [])

    def test_diff_key_ignores_context_width(self):
        new = [ln.replace("js: 600", "js: 700") for ln in GATE_OLD]
        wide = qg.parse_diff(mk(GATE, GATE_OLD, new))[0]
        narrow = f"diff --git a/{GATE} b/{GATE}\n" + "\n".join(difflib.unified_diff(
            GATE_OLD, new, f"a/{GATE}", f"b/{GATE}", lineterm="", n=0)) + "\n"
        self.assertEqual(qg.diff_key(wide), qg.diff_key(qg.parse_diff(narrow)[0]))


OLD_JS_TEST = [
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "",
    "test('한 수로 왕관', () => {",
    "  const got = finishers(fen);",
    "  assert.equal(got.length, 1);",
    "  assert.ok(got[0].target);",
    "});",
]
JS = "test/crown.test.mjs"


class JsTestsWeakened(unittest.TestCase):
    def test_skip_todo_and_skip_option_are_flagged(self):
        for ln in ("test.skip('느림', () => {});", "it.todo('나중에');", "test('x', { skip: true }, () => { assert.ok(1); });",
                   "  t.skip('환경');"):
            found = qg.detect_tests_weakened(mk(JS, OLD_JS_TEST, OLD_JS_TEST + [ln]))
            self.assertEqual(len(found), 1, ln)
            self.assertEqual(found[0]["line"], 9)

    def test_empty_body_is_flagged(self):
        w = whys(qg.detect_tests_weakened(mk(JS, OLD_JS_TEST, OLD_JS_TEST + ["test('빈 것', () => {});"])))
        self.assertEqual(w, ["테스트 몸통이 비었다"])

    def test_removing_an_assert_is_flagged_and_rewriting_is_not(self):
        found = qg.detect_tests_weakened(mk(JS, OLD_JS_TEST, OLD_JS_TEST[:6] + OLD_JS_TEST[7:]))
        self.assertEqual(len(found), 1)
        self.assertIn("지움 1 · 넣음 0", found[0]["why"])
        new = OLD_JS_TEST[:5] + ["  assert.equal(got.length, 2);"] + OLD_JS_TEST[6:]
        self.assertEqual(qg.detect_tests_weakened(mk(JS, OLD_JS_TEST, new)), [])

    def test_skip_inside_a_string_and_new_file_are_not_flagged(self):
        new = OLD_JS_TEST + ["const SAMPLE = \"test.skip('x')\";"]
        self.assertEqual(qg.detect_tests_weakened(mk(JS, OLD_JS_TEST, new)), [])
        self.assertEqual(qg.detect_tests_weakened(mk("test/new.test.mjs", None, OLD_JS_TEST)), [])

    def test_deleted_test_file_is_flagged_and_fixture_is_not_a_test(self):
        self.assertEqual(whys(qg.detect_tests_weakened(mk(JS, OLD_JS_TEST, None))), ["테스트 파일을 지웠다"])
        self.assertEqual(qg.detect_tests_weakened(mk("test/fixtures/a.js", OLD_JS_TEST, None)), [])


class JsSwallowed(unittest.TestCase):
    OLD = ["const a = 1;"]

    def test_empty_catch_and_empty_comment_are_flagged_in_src_and_tools(self):
        for path in ("src/rules/x.js", "tools/x.mjs", "worker/index.js", "src/App.tsx"):
            for ln in ("try { f(); } catch {}", "try { f(); } catch (e) { }", "try { f(); } catch { /* */ }"):
                self.assertEqual(len(qg.detect_swallowed(mk(path, self.OLD, self.OLD + [ln]))), 1, (path, ln))

    def test_catch_with_a_reason_or_a_body_is_not_flagged(self):
        for ln in ("try { localStorage.x = 1; } catch { /* 저장을 못 써도 판은 계속 */ }",
                   "try { f(); } catch (e) { console.error(e); throw e; }", "try { f(); } catch { return null; }"):
            self.assertEqual(qg.detect_swallowed(mk("src/rules/x.js", self.OLD, self.OLD + [ln])), [], ln)

    def test_docs_and_tests_are_not_looked_at(self):
        ln = ["try { f(); } catch {}"]
        self.assertEqual(qg.detect_swallowed(mk("docs/qa/x/verify-x.mjs", self.OLD, self.OLD + ln)), [])
        self.assertEqual(qg.detect_swallowed(mk("test/x.test.mjs", self.OLD, self.OLD + ln)), [])


class Approvals(unittest.TestCase):
    def test_only_approve_records_count(self):
        text = "\n".join([
            json.dumps({"item": "threshold:aaaaaaaaaa", "action": "approve"}),
            json.dumps({"item": "threshold:bbbbbbbbbb", "action": "fix"}),
            json.dumps({"item": "p-1", "title": "문턱값 변경 승인 요청 (threshold:cccccccccc)", "action": "approve"}),
            json.dumps({"item": "zero:2026-11-26T040002", "action": "approve"}),
            "{깨진 줄",
        ])
        ok, bad = qg.approved_items(text)
        self.assertEqual(ok, {"threshold:aaaaaaaaaa", "threshold:cccccccccc"})
        self.assertEqual(bad, 1)

    def test_empty_file_means_no_approval(self):
        self.assertEqual(qg.approved_items(""), (set(), 0))


class ResultFile(unittest.TestCase):
    def test_written_atomically_with_console_shape(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "console", "quality_gate.json")
            result = {"at": "2026-11-26T22:10", "ok": False, "base": "HEAD",
                      "checks": [qg._check("swallow", False, "삼킨 오류 1건", ["bin/a.py:4"])]}
            qg.write_result(result, path)
            with open(path, encoding="utf-8") as f:
                got = json.load(f)
            self.assertEqual(got, result)
            self.assertEqual(got["checks"][0]["name"], "삼킨 오류")
            self.assertEqual(os.listdir(os.path.dirname(path)), ["quality_gate.json"])


if __name__ == "__main__":
    unittest.main()
