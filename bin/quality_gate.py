"""하한선 지킴이 — 고친 것이 「통과시키려고 기준을 낮춘 것」인지 본다.

    python bin/quality_gate.py [--base <git ref, 기본 HEAD>] [--tests] [--json]

기준 구현은 지혜충전(wisdom_shorts)의 bin/quality_gate.py (2026-11-26, agent-console 스킬). 판정 틀은 그대로 두고
보는 곳과 무늬만 이 저장소(JS · node:test)에 맞췄다. 작업 트리의 변경(추적 파일의 diff + 새 파일)을 base 와 견준다.

  tests      test/ 에 skip · todo 가 생겼거나, 테스트 몸통이 비었거나, assert 가 순감했거나, 테스트 파일을 지웠다
  swallow    src · tools · worker · bin 에 까닭 없는 빈 catch(JS) · 오류를 삼키는 except(파이썬)가 새로 생겼다
  threshold  게이트의 숫자(tools/*_gate.mjs)나 AI 기록(test/fixtures/ai-golden*)이 바뀌었다 — 대표 승인 기록이 있어야 통과
  unittest   --tests 를 줬을 때만 빠른 테스트(npm test)

돌린 검사가 전부 통과해야 종료 코드 0. 결과는 늘 data/console/quality_gate.json 에 남긴다
(콘솔이 읽는다). **이 파일은 읽기만 한다 — 고치지도, 승인을 대신 올리지도 않는다.**

판정 함수는 전부 diff 글자를 받는다(git 을 부르지 않는다). 그래야 test/console/test_quality_gate.py 가
저장소 상태와 무관하게 돈다. 휴리스틱은 일부러 좁다: 줄 머리에서 시작하는 문장만 본다.
빈 catch 는 **까닭을 적은 주석이 있으면** 잡지 않는다 — `catch { /* 저장을 못 써도 판은 계속 */ }` 는 결정이고,
`catch {}` 와 `catch { /* */ }` 는 삼킨 것이다.
"""

import argparse
import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "console", "quality_gate.json")
DECISIONS = os.path.join(ROOT, "data", "console", "decisions.jsonl")

# 보는 곳. docs/ · public/ · dist/ · data/ 는 기록·산출물이라 보지 않는다(캡처와 GLB 가 수백 개 바뀐다).
SCAN_PATHS = ["src", "test", "tools", "worker", "bin", "console"]
IGNORE_PREFIXES = ("data/", "docs/", "public/", "dist/")
THRESHOLD_FILES = ("tools/bundle_gate.mjs", "tools/drawcall_gate.mjs", "tools/asset_gate.mjs")
THRESHOLD_PREFIXES = ("test/fixtures/ai-golden",)     # AI 기록-재생: 일부러 바꿨을 때만 다시 만들고 까닭을 적는다(CLAUDE.md)
CODE_PREFIXES = ("src/", "tools/", "worker/", "bin/", "console/")
JS_EXT = (".mjs", ".js", ".ts", ".tsx")


def is_threshold(path):
    return path in THRESHOLD_FILES or path.startswith(THRESHOLD_PREFIXES)


def is_test(path):
    return path.startswith("test/") and not path.startswith("test/fixtures/") and path.endswith((".py",) + JS_EXT)

LABELS = {
    "tests": "테스트 약화",
    "swallow": "삼킨 오류",
    "threshold": "문턱값 변경",
    "drift": "문서 수치 대조",
    "unittest": "빠른 테스트",
}


# ── diff 읽기 ───────────────────────────────────────────────────────────────

_HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@")


def parse_diff(text):
    """통합 diff 글자 → 파일 목록.

    [{"path", "new", "deleted", "hunks": [[(tag, old_no, new_no, line)]]}] — tag 는 "+", "-", " ".
    헝크 안은 **줄 수를 세어** 읽는다. 지워진 줄이 `-- x` 로 시작하면 diff 에는 `--- x` 로 찍혀
    파일 머리와 구별이 안 되기 때문이다.
    """
    files, cur, hunk = [], None, None
    need_old = need_new = old_no = new_no = 0
    for raw in (text or "").split("\n"):
        line = raw.rstrip("\r")
        if hunk is not None and (need_old > 0 or need_new > 0):
            if line.startswith("\\"):               # "\ No newline at end of file"
                continue
            tag, body = (line[:1] or " "), line[1:]
            if tag == "+":
                hunk.append(("+", None, new_no, body))
                new_no += 1
                need_new -= 1
            elif tag == "-":
                hunk.append(("-", old_no, None, body))
                old_no += 1
                need_old -= 1
            else:
                hunk.append((" ", old_no, new_no, body))
                old_no += 1
                new_no += 1
                need_old -= 1
                need_new -= 1
            continue
        if line.startswith("diff --git "):
            cur = {"path": None, "new": False, "deleted": False, "hunks": []}
            files.append(cur)
            hunk = None
            continue
        if cur is None:
            continue
        if line.startswith("--- "):
            name = line[4:].strip()
            if name == "/dev/null":
                cur["new"] = True
            elif cur["path"] is None:
                cur["path"] = name[2:] if name[:2] in ("a/", "b/") else name
            continue
        if line.startswith("+++ "):
            name = line[4:].strip()
            if name == "/dev/null":
                cur["deleted"] = True
            else:
                cur["path"] = name[2:] if name[:2] in ("a/", "b/") else name
            continue
        m = _HUNK.match(line)
        if m:
            old_no, new_no = int(m.group(1)), int(m.group(3))
            need_old = int(m.group(2)) if m.group(2) is not None else 1
            need_new = int(m.group(4)) if m.group(4) is not None else 1
            hunk = []
            cur["hunks"].append(hunk)
    out = []
    for f in files:
        p = (f["path"] or "").replace("\\", "/")
        if not p or p.startswith(IGNORE_PREFIXES):
            continue
        f["path"] = p
        out.append(f)
    return out


def _finding(path, line, why, text):
    return {"file": path, "line": line, "why": why, "text": (text or "").strip()[:160]}


def _indent(s):
    return len(s) - len(s.lstrip(" \t"))


def _code(s):
    """주석만 있는 줄·빈 줄이면 "" (파이썬)."""
    t = s.strip()
    return "" if (not t or t.startswith("#")) else t


def _strip_comment(s):
    """줄 끝 주석을 뗀다. 문자열 안의 # 는 드물어 보지 않는다 — 판정이 엄한 쪽으로만 틀린다."""
    k = s.find(" #")
    return (s[:k] if k >= 0 else s).strip()


# ── a. 테스트 약화 ──────────────────────────────────────────────────────────

_SKIP_DECOR = re.compile(r"^\s*@(?:unittest\.)?(?:skip\w*|expectedFailure)\b|^\s*@pytest\.mark\.(?:skip\w*|xfail)\b")
_SKIP_CALL = re.compile(r"^\s*(?:if\b.*:\s*)?(?:self\.skipTest\(|pytest\.skip\(|raise\s+(?:unittest\.)?SkipTest\b)")
_ASSERT = re.compile(r"^\s*(?:with\s+)?(?:assert\b|self\.assert\w+\(|self\.fail\()")
_DEF_TEST = re.compile(r"^\s*(?:async\s+)?def\s+test\w*\s*\(.*\)\s*(?:->.*)?:\s*$")
# node:test — 줄 머리의 test.skip( · it.todo( · describe.skip( · t.skip( 와 { skip: … } 선택지, 몸통이 빈 테스트
_JS_SKIP = re.compile(r"^\s*(?:(?:test|it|describe|suite)\.(?:skip|todo)\(|t\.(?:skip|todo)\()|^\s*(?:test|it|describe)\(.*\{\s*(?:skip|todo)\s*:")
_JS_EMPTY_TEST = re.compile(r"^\s*(?:test|it)\(.*=>\s*\{\s*\}\s*\)\s*;?\s*$")


def detect_tests_weakened(diff_text):
    """test/ 의 테스트 파일(.mjs · .js · .py)에서 검사를 약하게 만든 변경. 결과가 비면 통과."""
    found = []
    for f in parse_diff(diff_text):
        path = f["path"]
        if not is_test(path):
            continue
        is_js = path.endswith(JS_EXT)
        if f["deleted"]:
            found.append(_finding(path, 0, "테스트 파일을 지웠다", ""))
            continue
        removed_asserts, added_asserts, first_removed = 0, 0, None
        for hunk in f["hunks"]:
            new_side = [h for h in hunk if h[0] != "-"]
            for tag, old_no, new_no, body in hunk:
                if tag == "-" and _ASSERT.match(body):
                    removed_asserts += 1
                    if first_removed is None:
                        first_removed = (old_no, body)
                elif tag == "+":
                    if _ASSERT.match(body):
                        added_asserts += 1
                    if is_js:
                        if _JS_SKIP.match(body):
                            found.append(_finding(path, new_no, "건너뛰기(skip · todo)를 넣었다", body))
                        elif _JS_EMPTY_TEST.match(body):
                            found.append(_finding(path, new_no, "테스트 몸통이 비었다", body))
                    elif _SKIP_DECOR.match(body) or _SKIP_CALL.match(body):
                        found.append(_finding(path, new_no, "건너뛰기(skip)를 넣었다", body))
            # 몸통이 pass 뿐인 테스트: 새로 들어온 pass 바로 앞의 문장이 def test…: 이고 뒤에 몸통이 더 없다
            for i, (tag, _o, new_no, body) in enumerate(new_side):
                if is_js or tag != "+" or _strip_comment(body) != "pass":
                    continue
                prev = next((b for _t, _a, _n, b in reversed(new_side[:i]) if _code(b)), None)
                if prev is None or not _DEF_TEST.match(prev):
                    continue
                nxt = next((b for _t, _a, _n, b in new_side[i + 1:] if _code(b)), None)
                if nxt is None or _indent(nxt) <= _indent(prev):
                    found.append(_finding(path, new_no, "테스트 몸통이 pass 뿐이다", prev))
        if not f["new"] and removed_asserts > added_asserts:
            no, body = first_removed
            found.append(_finding(
                path, no, f"assert 가 순감했다 (지움 {removed_asserts} · 넣음 {added_asserts}) — 줄 번호는 옛 파일", body))
    return found


# ── b. 삼킨 오류 ────────────────────────────────────────────────────────────

_EXCEPT = re.compile(r"^(\s*)except\b[^:]*:\s*(.*)$")
_SWALLOW = re.compile(
    r"^(?:pass|continue|\.\.\.|return\s+(?:\[\s*\]|\{\s*\}|True|list\(\)|dict\(\)))$")
_JS_EMPTY_CATCH = re.compile(r"\bcatch\s*(?:\([^)]*\))?\s*\{\s*(?:/\*\s*\*/\s*)?\}")


def detect_swallowed(diff_text):
    """src · tools · worker · bin · console 에 새로 생긴 「오류를 받아 아무 말 없이 넘기는」 catch · except.
    JS 는 몸통이 비었거나 빈 주석뿐인 catch 만 잡는다(까닭을 적은 주석이 있으면 결정으로 본다).

    잡는 모양은 좁다: except 몸통이 **한 문장뿐**이고 그것이 pass · continue · return [] ·
    return {} · return True 일 때. 같은 몸통에 기록(print·log)이나 raise 가 한 줄이라도 있으면
    잡지 않는다. except 줄이나 그 한 문장 중 하나가 이번에 추가된 줄이어야 한다.
    """
    found = []
    for f in parse_diff(diff_text):
        path = f["path"]
        if not path.startswith(CODE_PREFIXES) or f["deleted"]:
            continue
        is_py = path.endswith(".py")
        is_js = path.endswith(JS_EXT)
        if not (is_py or is_js):
            continue
        for hunk in f["hunks"]:
            new_side = [h for h in hunk if h[0] != "-"]
            for i, (tag, _o, new_no, body) in enumerate(new_side):
                if is_js:
                    if tag == "+" and _JS_EMPTY_CATCH.search(body):
                        found.append(_finding(path, new_no, "빈 catch 로 오류를 삼켰다", body))
                    continue
                m = _EXCEPT.match(body)
                if not m:
                    continue
                base = len(m.group(1).expandtabs(4))
                inline = _strip_comment(m.group(2)) if not m.group(2).lstrip().startswith("#") else ""
                if inline:
                    if tag == "+" and _SWALLOW.match(inline):
                        found.append(_finding(path, new_no, "오류를 삼켰다(기록·raise 없음)", body))
                    continue
                stmts = []
                for t2, _o2, n2, b2 in new_side[i + 1:]:
                    if not _code(b2):
                        continue
                    if _indent(b2.expandtabs(4)) <= base:
                        break
                    stmts.append((t2, n2, b2))
                # 헝크 끝은 몸통 끝으로 본다. 문맥을 12줄 받으므로(-U12) 추가된 줄 뒤에서
                # 몸통이 잘리는 것은 파일 끝뿐이다.
                if len(stmts) != 1:
                    continue
                t2, n2, b2 = stmts[0]
                if not _SWALLOW.match(_strip_comment(b2)):
                    continue
                if tag == "+" or t2 == "+":
                    found.append(_finding(
                        path, new_no, "오류를 삼켰다(기록·raise 없음)", f"{body.strip()} {b2.strip()}"))
    return found


# ── c. 문턱값 변경 ──────────────────────────────────────────────────────────

_NUM = re.compile(r"(?<![A-Za-z_\d.])-?\d+(?:\.\d+)?")
_JSON_NOTE = re.compile(r'^\s*"(?:_[^"]*|note)"\s*:')


def _numbers(path, line):
    """문턱값으로 칠 숫자들. 설명 칸(JSON 의 `_…`·`note`)과 파이썬 주석은 뺀다."""
    if path.endswith(".json"):
        if _JSON_NOTE.match(line):
            return []
        return _NUM.findall(line)
    if path.endswith(JS_EXT):
        t = line.strip()
        if not t or t.startswith(("//", "*", "/*")):
            return []
        k = t.find("//")
        return _NUM.findall(t[:k] if k >= 0 else t)
    if not _code(line):
        return []
    return _NUM.findall(_strip_comment(line))


def diff_key(file_diff):
    """승인 기록과 맞출 열쇠 — 그 파일의 바뀐 줄(+/-)의 sha1 앞 10자.

    문맥 줄 수나 `index` 머리줄이 달라도 같은 변경이면 같은 열쇠가 나오게 바뀐 줄만 쓴다.
    변경이 한 글자라도 달라지면 열쇠가 달라지므로, 승인받은 뒤 값을 더 옮기면 다시 걸린다.
    """
    lines = [tag + body for hunk in file_diff["hunks"] for tag, _o, _n, body in hunk if tag != " "]
    return hashlib.sha1("\n".join(lines).encode("utf-8")).hexdigest()[:10]


def approved_items(decisions_text):
    """decisions.jsonl 글자 → 대표가 approve 한 `threshold:<열쇠>` 집합, 읽지 못한 줄 수.

    콘솔 결재는 `item` 에 글 id 를 적는 경우가 있어, 승인된 기록의 제목에 든 `threshold:<열쇠>` 도 센다.
    """
    ok, bad = set(), 0
    for line in (decisions_text or "").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
        except ValueError:
            bad += 1
            continue
        if not isinstance(rec, dict) or rec.get("action") != "approve":
            continue
        item = str(rec.get("item") or "")
        if item.startswith("threshold:"):
            ok.add(item)
        ok.update(re.findall(r"threshold:[0-9a-f]{10}", str(rec.get("title") or "")))
    return ok, bad


def post_command(path, key):
    return (f'python bin/console.py post "문턱값 변경 승인 요청 — {path} (threshold:{key})" '
            f'--detail "무엇을 왜 바꾸는지와 바꾸기 전·후 값을 적는다" --sev high')


def detect_threshold(diff_text, approved=()):
    """게이트 파일 · AI 기록의 숫자가 바뀌었는데 승인 기록이 없으면 결과에 담는다."""
    found = []
    approved = set(approved)
    for f in parse_diff(diff_text):
        path = f["path"]
        if not is_threshold(path):
            continue
        before, after, first = Counter(), Counter(), None
        for hunk in f["hunks"]:
            for tag, old_no, new_no, body in hunk:
                if tag == " ":
                    continue
                nums = _numbers(path, body)
                if not nums:
                    continue
                (after if tag == "+" else before).update(nums)
                if first is None:
                    first = (new_no or old_no, body)
        if f["deleted"] and first is None:
            first = (0, "")
        if before == after and not f["deleted"]:
            continue                                  # 숫자는 그대로(줄 이동·설명만 고침)
        key = diff_key(f)
        if f"threshold:{key}" in approved:
            continue
        hit = _finding(path, first[0], f"숫자가 바뀌었다 — 승인 기록 threshold:{key} 없음", first[1])
        hit["key"] = key
        hit["command"] = post_command(path, key)
        found.append(hit)
    return found


# ── git · 바깥 명령 ─────────────────────────────────────────────────────────

def _git(args):
    r = subprocess.run(["git", "-c", "core.quotepath=false"] + args, cwd=ROOT,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args[:3])} 실패({r.returncode}): {(r.stderr or '').strip()[-300:]}")
    return r.stdout


def working_diff(base):
    """base 대비 작업 트리 변경. 추적 안 된 새 파일은 「전부 추가」인 diff 로 만들어 붙인다."""
    _git(["rev-parse", "--verify", "--quiet", base + "^{commit}"])
    text = _git(["diff", "--no-color", "--no-ext-diff", "-U12", base, "--"] + SCAN_PATHS)
    parts = [text]
    for rel in _git(["ls-files", "--others", "--exclude-standard", "--"] + SCAN_PATHS).splitlines():
        rel = rel.strip()
        if not rel.endswith((".py", ".json") + JS_EXT):
            continue
        with open(os.path.join(ROOT, rel), encoding="utf-8", errors="replace") as fh:
            lines = fh.read().split("\n")
        if lines and lines[-1] == "":
            lines.pop()
        parts.append("\n".join(
            [f"diff --git a/{rel} b/{rel}", "new file mode 100644", "--- /dev/null", f"+++ b/{rel}",
             f"@@ -0,0 +1,{len(lines)} @@"] + ["+" + ln for ln in lines]) + "\n")
    return "".join(parts)


def _scope(diff_text, pred):
    files = [f for f in parse_diff(diff_text) if pred(f["path"])]
    added = sum(1 for f in files for h in f["hunks"] for t in h if t[0] == "+")
    return len(files), added


def _lines(found, limit=20):
    out = [f"{x['file']}:{x['line']}  {x['why']}  | {x['text']}" for x in found[:limit]]
    if len(found) > limit:
        out.append(f"… 외 {len(found) - limit}건")
    return out


def _check(cid, ok, detail, findings=None):
    return {"id": cid, "name": LABELS[cid], "ok": bool(ok), "detail": detail, "findings": findings or []}


def check_diff_rules(base):
    """diff 를 보는 세 검사. git 이 실패하면 셋 다 실패로 적는다 — 못 본 것을 통과로 적지 않는다."""
    try:
        diff = working_diff(base)
    except (RuntimeError, OSError) as exc:
        why = f"변경을 읽지 못했다: {exc}"
        return [_check(c, False, why) for c in ("tests", "swallow", "threshold")]

    out = []
    n, a = _scope(diff, is_test)
    found = detect_tests_weakened(diff)
    out.append(_check("tests", not found,
                      f"test/ 변경 {n}개 파일 · 추가 {a}줄을 봤다 — " + (f"약화 {len(found)}건" if found else "약화 없음"),
                      _lines(found)))

    n, a = _scope(diff, lambda p: p.startswith(CODE_PREFIXES) and p.endswith((".py",) + JS_EXT))
    found = detect_swallowed(diff)
    out.append(_check("swallow", not found,
                      f"src · tools · worker · bin 변경 {n}개 파일 · 추가 {a}줄을 봤다 — " + (f"삼킨 오류 {len(found)}건" if found else "새로 삼킨 오류 없음"),
                      _lines(found)))

    try:
        with open(DECISIONS, encoding="utf-8") as fh:
            approved, bad = approved_items(fh.read())
    except FileNotFoundError:
        approved, bad = set(), 0                      # 결재 기록이 아직 없다 = 승인도 없다
    n, _a = _scope(diff, is_threshold)
    found = detect_threshold(diff, approved)
    detail = f"게이트 3개(tools/*_gate.mjs) · AI 기록(test/fixtures/ai-golden*) 중 변경 {n}개를 봤다 — "
    detail += f"승인 없는 숫자 변경 {len(found)}건" if found else "승인 없는 숫자 변경 없음"
    if bad:
        detail += f" (decisions.jsonl 에서 읽지 못한 줄 {bad})"
    lines = _lines(found)
    for x in found:
        lines.append("대표 승인 요청: " + x["command"])
    out.append(_check("threshold", not found, detail, lines))
    return out


def _run(cmd, timeout):
    t0 = time.time()
    try:
        r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=timeout,
                           env=dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1"))
    except subprocess.TimeoutExpired:
        return None, "", f"{timeout}초 안에 끝나지 않았다", time.time() - t0
    return r.returncode, r.stdout or "", r.stderr or "", time.time() - t0


def _tail(text, n=3):
    rows = [ln.strip() for ln in (text or "").splitlines() if ln.strip()]
    return rows[-n:]


def check_drift():
    script = os.path.join(ROOT, "bin", "check_spec_drift.py")
    if not os.path.isfile(script):
        return None
    code, out, err, _sec = _run([sys.executable, script], 300)
    tail = _tail(out) + (_tail(err) if code != 0 else [])
    last = tail[-1] if tail else "(출력 없음)"
    return _check("drift", code == 0, f"check_spec_drift.py 종료 코드 {code} — {last}"[:300],
                  [] if code == 0 else tail)


def check_unittest():
    """빠른 테스트(npm test — node:test). 결과 줄 `# pass N` · `# fail N` · `# skipped N` 을 읽는다."""
    t0 = time.time()
    try:
        r = subprocess.run("npm test", cwd=ROOT, shell=True, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=1800)
        code, text = r.returncode, (r.stdout or "") + "\n" + (r.stderr or "")
    except subprocess.TimeoutExpired:
        return _check("unittest", False, "1800초 안에 끝나지 않았다")
    sec = time.time() - t0

    def num(key):
        m = re.search(rf"^# {key} (\d+)", text, re.M)
        return int(m.group(1)) if m else None
    passed, failed, skipped = num("pass"), num("fail"), num("skipped")
    if passed is None or failed is None:
        return _check("unittest", False, f"테스트 결과를 읽지 못했다 (종료 코드 {code}) — {(_tail(text, 1) or ['출력 없음'])[0]}"[:300])
    ok = code == 0 and failed == 0 and passed > 0
    names = re.findall(r"^not ok \d+ - (.+)$", text, re.M)
    return _check("unittest", ok, f"통과 {passed} · 실패 {failed} · 건너뜀 {skipped or 0} · {sec:.0f}초", names[:20])


# ── 기록 · 출력 ─────────────────────────────────────────────────────────────

def write_result(result, path=OUT):
    """원자적으로 쓴다. 임시 이름은 확장자를 유지한다(CLAUDE.md: out.partial.mp4 규칙)."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path[:-len(".json")] + ".partial.json"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(result, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def main(argv=None):
    ap = argparse.ArgumentParser(description="하한선 지킴이 — 기준을 낮춰 통과시킨 변경을 잡는다")
    ap.add_argument("--base", default="HEAD", help="견줄 git 기준(기본 HEAD)")
    ap.add_argument("--tests", action="store_true", help="전체 단위 테스트도 돌린다")
    ap.add_argument("--json", action="store_true", help="사람용 줄 대신 JSON 을 찍는다")
    args = ap.parse_args(argv)

    for stream in (sys.stdout, sys.stderr):           # Windows 콘솔(cp949)에서 ✅ 가 죽지 않게
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    checks = check_diff_rules(args.base)
    drift = check_drift()
    if drift is not None:
        checks.append(drift)
    if args.tests:
        checks.append(check_unittest())

    result = {"at": datetime.datetime.now().strftime("%Y-%m-%dT%H:%M"),
              "ok": all(c["ok"] for c in checks), "base": args.base, "checks": checks}
    write_result(result)

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=1))
    else:
        for c in checks:
            print(f"{'✅' if c['ok'] else '❌'} {c['name']} — {c['detail']}")
            if not c["ok"]:
                for ln in c["findings"]:
                    print(f"     {ln}")
        ran = " · ".join(c["id"] for c in checks)
        print(("통과" if result["ok"] else "실패") + f" (base {args.base} · 돌린 검사: {ran})"
              + ("" if args.tests else " · 단위 테스트는 --tests 로"))
        if not result["ok"]:
            print("  게이트나 문턱값을 고쳐서 통과시키지 않는다 — 원인을 고치거나 대표 승인을 받는다.")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
