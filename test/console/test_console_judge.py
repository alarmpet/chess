"""운영 콘솔의 판정(bin/console.py probes · approvals · collect) — 이 저장소의 기록에 맞춰 새로 쓴 부분.

색에는 근거가 있어야 한다: 잰 적 없는 검사는 회색(idle), 예전 커밋의 통과는 노랑(warn), 지금 커밋의 실패만 빨강(error).
수집기 하나가 죽어도 화면은 뜨고, 죽은 것의 이름이 errors 에 남는다.
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "bin"))
import console  # noqa: E402

HEAD = "abc1234"


def check(cid, last=None, stale=False, running=False):
    return {"id": cid, "name": console.CHECK_NAME[cid], "cmd": "", "last": last, "stale": stale, "running": running}


def state(**over):
    checks = {cid: check(cid) for cid, _n, _c in console.CHECK_DEFS}
    S = {"git": {"branch": "feat/x", "head": HEAD, "dirty": 0, "modified": 0, "untracked": 0, "ahead": 0, "log": []},
         "checks": checks, "dist": {"built": False}, "status": {"lines": 100, "open": 3, "items": []},
         "qa": {"notes": [], "shots": [], "count": 0}, "verify": {"recent": [], "other": 0}, "rounds": [], "cite": None,
         "agents": None, "gpu": {"vram": {"used": 1000, "total": 8188, "util": 0}, "lock": {"held": False}},
         "infra": {"d1_remote": True, "migrations": 6, "env_local": False}, "ports": [], "plans": [], "proxy": None,
         "decisions": [], "posts": [], "quality": None, "pending": []}
    S.update(over)
    return S


def _uncached_verify():
    """load_verify 는 30초 캐시가 걸려 있다 — 시험에서는 캐시를 거치지 않는 몸통을 부른다."""
    return console._load_verify_raw()


def ran(ok, head=HEAD, summary="pass 442 · fail 0"):
    return {"at": "2026-11-27T10:00:00+09:00", "ok": ok, "code": 0 if ok else 1, "seconds": 7, "summary": summary, "head": head}


class Probes(unittest.TestCase):
    def test_잰_적_없으면_회색_지금_커밋_통과만_초록(self):
        S = state()
        self.assertEqual(console.probes(S)["rules"]["state"], "idle")
        S["checks"]["test"] = check("test", ran(True))
        p = console.probes(S)["rules"]
        self.assertEqual(p["state"], "ok")
        self.assertIn("pass 442", p["note"])

    def test_예전_커밋의_통과는_노랑_지금_커밋의_실패는_빨강(self):
        S = state()
        S["checks"]["test"] = check("test", ran(True, head="0ld0000"), stale=True)
        p = console.probes(S)["rules"]
        self.assertEqual(p["state"], "warn")
        self.assertIn("0ld0000", p["note"])
        S["checks"]["test"] = check("test", ran(False, summary="pass 440 · fail 2"))
        self.assertEqual(console.probes(S)["rules"]["state"], "error")
        S["checks"]["test"] = check("test", ran(False, head="0ld0000"), stale=True)     # 예전 커밋의 실패는 지금의 사실이 아니다
        self.assertEqual(console.probes(S)["rules"]["state"], "warn")

    def test_화면_검증_실패는_빨강이고_근거가_붙는다(self):
        bad = {"file": "docs/qa/x/result-x.json", "dir": "x", "name": "result-x.json", "total": 16, "fail": 2, "bad": ["아차 알림"], "at": "2026-11-27T09:00"}
        p = console.probes(state(verify={"recent": [bad], "other": 0}))["verify"]
        self.assertEqual(p["state"], "error")
        self.assertIn("16개 중 2개 실패", p["note"])
        self.assertEqual(console.probes(state())["verify"]["state"], "idle")      # 결과가 없으면 초록이 아니라 회색

    def test_같은_폴더에서_다시_재서_통과하면_실패가_닫힌다(self):
        import json
        import tempfile
        from pathlib import Path
        old_qa, old_now = console.QA, console.now
        with tempfile.TemporaryDirectory() as d:
            q = Path(d) / "qa"
            (q / "x").mkdir(parents=True)
            row = lambda ok: {"item": "보석 착지", "ok": ok}
            (q / "x" / "result-finisher.json").write_text(json.dumps({"at": "2026-11-22T10:00:00Z", "rows": [row(True), row(False)]}), encoding="utf-8")
            (q / "x" / "result-other.json").write_text(json.dumps({"at": "2026-11-22T12:00:00Z", "rows": [row(True)]}), encoding="utf-8")
            console.QA = q
            console.ROOT_SAVE = console.ROOT
            console.ROOT = Path(d)
            try:
                V = _uncached_verify()
                self.assertEqual([v.get("redone") for v in V["recent"] if v["fail"]], [None])   # 이름이 다르면 닫지 않는다
                (q / "x" / "result-finisher-phone-repeat.json").write_text(json.dumps({"at": "2026-11-22T15:00:00Z", "rows": [row(True)] * 6}), encoding="utf-8")
                V = _uncached_verify()
                f = next(v for v in V["recent"] if v["fail"])
                self.assertEqual(f["redone"], "result-finisher-phone-repeat.json")
                p = console.probes(state(verify=V))["verify"]
                self.assertEqual(p["state"], "ok")
                self.assertIn("다시 재서 통과 1", p["note"])
                self.assertNotIn("{", p["note"])          # 문자열 틀이 덜 채워진 채 나가지 않는다
                self.assertFalse([i for i in console.approvals(state(verify=V)) if i["id"].startswith("verify-fail")])
            finally:
                console.QA, console.ROOT, console.now = old_qa, console.ROOT_SAVE, old_now

    def test_dist_에_옛_빌드가_섞이면_번들_통과여도_막힘(self):
        S = state(dist={"built": True, "stale_mix": 3})
        S["checks"]["bundle"] = check("bundle", ran(True))
        self.assertEqual(console.probes(S)["budget"]["state"], "error")

    def test_판정_이름이_조직도와_맞는다(self):
        import json
        with open(os.path.join(os.path.dirname(__file__), "..", "..", "console", "org.json"), encoding="utf-8") as f:
            org = json.load(f)
        S = state(agents={"at": "2026-11-26", "versions": {"agy": {"ok": True}}, "smoke": None},
                  cite={"round": "r", "total": 3, "bad": 0}, proxy={"latest": "p", "rounds": 2})
        have = set(console.probes(S))
        want = {r["probe"] for t in org["teams"] for r in t["roles"] if r.get("probe")}
        self.assertEqual(want - have, set())      # 조직도가 가리키는 판정은 전부 있어야 한다
        ids = [r["id"] for t in org["teams"] for r in t["roles"]]
        self.assertEqual(len(ids), len(set(ids)))


class Approvals(unittest.TestCase):
    def ids(self, S):
        return [i["id"] for i in console.approvals(S)]

    def test_지금_커밋의_검사_실패는_막힘으로_오르고_커밋이_바뀌면_id_가_바뀐다(self):
        S = state()
        S["checks"]["lint"] = check("lint", ran(False, summary="타입 오류 2건"))
        items = console.approvals(S)
        hit = next(i for i in items if i["id"] == f"check-fail:lint:{HEAD}")
        self.assertEqual(hit["sev"], "high")
        self.assertEqual(items[0]["sev"], "high")           # 막힘이 맨 위
        S["decisions"] = [{"item": hit["id"], "action": "approve"}]
        self.assertNotIn(hit["id"], self.ids(S))            # 확인한 건은 내려간다
        S["git"]["head"] = "new9999"
        S["checks"]["lint"] = check("lint", ran(False, head="new9999"))
        self.assertIn("check-fail:lint:new9999", self.ids(S))   # 새 커밋에서 또 실패하면 다시 오른다

    def test_예전_커밋의_실패는_결재에_올리지_않는다(self):
        S = state()
        S["checks"]["lint"] = check("lint", ran(False, head="0ld0000"), stale=True)
        self.assertFalse([i for i in self.ids(S) if i.startswith("check-fail")])

    def test_사람_몫은_중간_등급(self):
        S = state(infra={"d1_remote": False, "migrations": 6, "env_local": False})
        S["git"].update(dirty=3, modified=1, untracked=2, ahead=2)
        got = {i["id"].split(":")[0]: i["sev"] for i in console.approvals(S)}
        self.assertEqual((got["commit"], got["push"], got["d1"], got["human-test"]), ("mid", "mid", "mid", "low"))

    def test_고쳐_줘는_사라지지_않고_고치는_중으로_남다가_닫으면_내려간다(self):
        S = state(infra={"d1_remote": False, "migrations": 6, "env_local": False})
        S["decisions"] = [{"item": "d1:placeholder", "action": "fix", "comment": "D1 만드는 법을 정리해 줘", "did": "d-1", "at": "2026-11-27T16:00"}]
        items = console.approvals(S)
        hit = next(i for i in items if i["id"] == "d1:placeholder")
        self.assertEqual(hit["fixing"]["comment"], "D1 만드는 법을 정리해 줘")
        self.assertEqual(items[-1]["id"], "d1:placeholder")                  # 고치는 중은 아래로
        self.assertNotIn("d1:placeholder", [i["id"] for i in console.waiting(items)])   # 결재 대기 수에서는 빠진다
        c = console.chief_probe(items)
        self.assertIn("고치는 중 1건", c["note"])
        S["decisions"].append({"action": "resolve", "resolves": "d-1", "note": "문서에 적음"})
        self.assertNotIn("d1:placeholder", self.ids(S))                    # 세션이 닫으면 내려간다
        S["decisions"].append({"item": "d1:placeholder", "action": "fix", "comment": "다시", "did": "d-2"})
        self.assertIn("d1:placeholder", self.ids(S))                       # 새 「고쳐 줘」는 다시 고치는 중

    def test_수석_비서가_올린_건도_함께_보인다(self):
        S = state(posts=[{"id": "p-1", "title": "문턱값 변경 승인 요청", "sev": "high", "at": "2026-11-27T10:00"}])
        self.assertIn("p-1", self.ids(S))


class Collect(unittest.TestCase):
    def test_수집기_하나가_죽어도_화면은_뜨고_이름이_남는다(self):
        orig = console.load_status

        def boom():
            raise ValueError("깨진 기록")
        console.load_status = boom
        try:
            v = console.collect()
        finally:
            console.load_status = orig
        self.assertTrue(any(e.startswith("열린 항목(STATUS.md): ValueError") for e in v["errors"]), v["errors"])
        self.assertGreater(v["org"]["total"], 10)           # 나머지는 그대로 보인다
        rec = next(r for t in v["org"]["teams"] for r in t["roles"] if r["id"] == "recorder")
        self.assertEqual(rec["status"]["state"], "idle")    # 못 읽은 것을 초록으로 칠하지 않는다


class Jobs(unittest.TestCase):
    def test_먼저_걸린_단계_하나만_말한다(self):
        S = state()
        S["checks"]["lint"] = check("lint", ran(True))
        (j,) = console.load_jobs(S)
        self.assertEqual((j["stages"]["lint"], j["stages"]["test"]), ("done", "todo"))
        self.assertIn("check test", j["next"][1])
        S["checks"]["golden"] = check("golden", ran(False, summary="2건 다름"))
        (j,) = console.load_jobs(S)
        self.assertIn("AI 기록-재생 실패", j["next"][1])      # 실패는 앞 칸의 「잰 적 없다」보다 먼저 말한다
        for cid, _n, _c in console.CHECK_DEFS:
            S["checks"][cid] = check(cid, ran(True))
        S["git"]["ahead"] = 2
        (j,) = console.load_jobs(S)
        self.assertEqual(j["next"][0], "대표")               # 푸시는 대표의 말이 있어야 한다
        self.assertFalse(j["done"])


if __name__ == "__main__":
    unittest.main()


class OrgSkills(unittest.TestCase):
    """조직도의 skills(11-30): 역할마다 맡은 스킬이 이 PC 에 설치됐는지만 보인다."""

    def test_skill_state_follows_files(self):
        o = console.org(state())
        roles = {r["id"]: r for t in o["teams"] for r in t["roles"]}
        scene = roles["scene"]["skillState"]
        self.assertIn("threejs-aaa-vfx-builder", [s["name"] for s in scene])
        for s in scene:
            self.assertEqual(s["ok"], (console.ROOT / ".claude" / "skills" / s["name"] / "SKILL.md").is_file())
        self.assertEqual(roles["rules"]["skillState"], [])   # 스킬이 없는 역할은 빈 목록
