"""WILD CROWN 운영 콘솔 — 오피스 · 현황 · 검사 줄 · 조직도 · 결재함 · 일정 · 업무 일지 · 아침 브리핑 · 규칙집.

이 저장소가 이미 남기는 기록(git · docs/STATUS.md · docs/qa 의 검증 결과 · 세 모델 라운드 폴더 · 검사 결과 ·
GPU 락)을 **읽기만** 해서 한 화면에 모은다. 쓰는 곳은 `data/console/` 하나뿐이다 — 대표의 결재·「고쳐 줘」
(decisions.jsonl), 수석 비서가 올린 결재 건(inbox.json), 검사 결과(checks.json · quality_gate.json).
게임 코드·빌드는 이 폴더를 읽지 않는다. 화면의 버튼은 기록만 한다 — 검사를 돌리지도, 커밋·푸시·배포도 하지 않는다.

기준 구현은 지혜충전(wisdom_shorts) 콘솔(2026-11-26 판, agent-console 스킬). 뼈대(캐시 · 실시간 신호 · 결재 기록 ·
서버)는 그대로, 수집·판정·화면 내용은 이 저장소의 기록으로 새로 썼다. 11-26 에 만든 Node 콘솔(tools/console,
검사 돌리기 버튼이 있다)은 지우지 않았다 — `npm run console:old`(8770).

  python bin/console.py [--port 8766] [--open]      # 콘솔 띄우기 (127.0.0.1 전용)
  python bin/console.py post "제목" [--detail 설명] [--link 경로] [--sev high|mid|low]   # 결재함에 올리기
  python bin/console.py inbox                        # 대표가 남긴 「고쳐 줘」 중 아직 안 닫은 것
  python bin/console.py resolve <결정 id> --note "CLAUDE.md 「…」 절에 반영"
  python bin/console.py check <lint|test|golden|assets|bundle|drawcalls>   # 검사를 돌리고 결과를 기록(세션이 쓴다 — 화면에는 버튼이 없다)
  python bin/console.py state                        # 화면이 받는 JSON 그대로 (검사용)
"""
import argparse
import collections
import glob
import hashlib
import json
import os
import re
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(os.environ.get("WILDCROWN_ROOT") or Path(__file__).resolve().parent.parent)
CON = Path(os.environ.get("WILDCROWN_CONSOLE_DATA") or ROOT / "data" / "console")
UI = Path(__file__).resolve().parent.parent / "console"
DOCS = ROOT / "docs"
QA = DOCS / "qa"
ROUNDS = DOCS / "research" / "agent-rounds"
REPORTS = ROOT / ".reports"
MEMORY_INDEX = Path.home() / ".claude" / "projects" / "D--chess" / "memory" / "MEMORY.md"
DECISIONS = CON / "decisions.jsonl"
POSTS = CON / "inbox.json"
CHECKS = CON / "checks.json"
CHECK_MARK = CON / ".check-running"
OLD_CHECKS = REPORTS / "console" / "results.json"     # 옛 Node 콘솔(tools/console)이 돌린 검사 결과 — 같이 읽는다
APP = "wildcrown-console"
STATIC = {"office.js": "text/javascript; charset=utf-8", "office.css": "text/css; charset=utf-8"}
MEDIA = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
_lock = threading.Lock()


# ── 작은 도구 ────────────────────────────────────────────────────────────────

def now():
    return datetime.now().astimezone()


def jread(path, default=None):
    """JSON 을 읽고 바로 닫는다. 깨졌거나 없으면 default — 콘솔은 기록 하나가 망가져도 화면을 띄운다."""
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def to_local(s):
    """기록마다 시각 형식이 다르다: batch-runs 는 시간대 없는 로컬(KST), topics.created_at 은 UTC(+00:00),
    published_at 은 +09:00. 전부 로컬 시각으로 맞춘다. 못 읽으면 None."""
    if not s:
        return None
    try:
        d = datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d.astimezone()  # 시간대 없는 값은 astimezone() 이 로컬 시각으로 본다


def fmt(d):
    return d.strftime("%Y-%m-%dT%H:%M") if d else None


def mtime(path):
    try:
        return datetime.fromtimestamp(os.path.getmtime(path)).astimezone()
    except OSError:
        return None


def newest(patterns, base=ROOT):
    best = None
    for pat in patterns:
        p = pat if os.path.isabs(pat) else str(base / pat)
        for f in glob.glob(p):
            t = mtime(f)
            if t and (best is None or t > best[0]):
                best = (t, f)
    return best


def short(text, n=140):
    text = " ".join(str(text or "").split())
    return text if len(text) <= n else text[: n - 1] + "…"


def cached(ttl):
    def deco(fn):
        box = {}

        def wrap():
            with _lock:
                hit = box.get("v")
                if hit and time.time() - hit[0] < ttl:
                    return hit[1]
            v = fn()
            with _lock:
                box["v"] = (time.time(), v)
            return v
        wrap.__name__ = fn.__name__
        return wrap
    return deco


def day_of(name):
    """'2026-11-26-proxy-fixes.md' → 그날 정오(로컬). 이름에 날짜가 없으면 None.
    파일 수정 시각은 체크아웃·복사로 바뀌므로, 날짜가 이름에 있는 기록은 이름을 믿는다."""
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", name)
    if not m:
        return None
    try:
        return datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), 12, 0).astimezone()
    except ValueError:
        return None


def run(args, timeout=15):
    """읽기 전용 명령 하나. 실패하면 예외 — 수집기의 safe() 가 이름을 붙여 화면에 띄운다."""
    p = subprocess.run(args, cwd=ROOT, capture_output=True, timeout=timeout, creationflags=NO_WINDOW,
                       stdin=subprocess.DEVNULL)
    if p.returncode != 0:
        raise RuntimeError(f"{args[0]} {args[1] if len(args) > 1 else ''} 끝 값 {p.returncode}: "
                           + short(p.stderr.decode("utf-8", "replace"), 120))
    return p.stdout.decode("utf-8", "replace")


# ── 기록 모으기 (읽기 전용) ──────────────────────────────────────────────────

# 커밋이 건드린 경로 → (팀, 역할). 위에서부터 먼저 맞는 것. 파일 수가 가장 많은 역할이 그 커밋의 주인이다.
PATH_ROLE = [
    ("src/rules/ai", "개발팀", "AI 회귀"), ("test/fixtures", "개발팀", "AI 회귀"), ("tools/ai_golden", "개발팀", "AI 회귀"),
    ("src/rules", "개발팀", "규칙 · 모드"), ("src/cards", "개발팀", "규칙 · 모드"), ("test/", "개발팀", "규칙 · 모드"),
    ("src/wizardChessEngine", "개발팀", "장면 · 연출"), ("src/fx", "개발팀", "장면 · 연출"), ("src/audio", "개발팀", "장면 · 연출"),
    ("src/", "개발팀", "화면 · 마을"),
    ("public/packs/legend/town", "제작팀", "건물 · 바다 소품"), ("public/packs/legend/sea", "제작팀", "건물 · 바다 소품"),
    ("public/packs/legend/items", "제작팀", "건물 · 바다 소품"), ("tools/make_building", "제작팀", "건물 · 바다 소품"),
    ("public/packs", "제작팀", "캐릭터 · 외형"), ("tools/build_looks", "제작팀", "캐릭터 · 외형"),
    ("tools/prepare_legend", "제작팀", "캐릭터 · 외형"), ("public/audio", "제작팀", "소리"), ("audio/", "제작팀", "소리"),
    ("tools/gpu_lock", "제작팀", "GPU 차례"),
    ("docs/research/agent-rounds", "조사 · 검토팀", "세 모델 라운드"), ("tools/agents", "조사 · 검토팀", "세 모델 라운드"),
    ("docs/research/2026-11-26-llm-proxy", "조사 · 검토팀", "대리 시험"), ("docs/research", "조사 · 검토팀", "봇 시뮬"),
    ("docs/qa", "관리팀", "화면 검증"), ("tools/bundle_gate", "관리팀", "예산 지킴이"), ("tools/drawcall_gate", "관리팀", "예산 지킴이"),
    ("tools/asset_gate", "관리팀", "예산 지킴이"), ("bin/quality_gate", "관리팀", "하한선 검사"), ("CONSTRAINTS", "관리팀", "하한선 검사"),
    (".github", "관리팀", "CI"), ("worker", "관리팀", "랭크 DB"), ("wrangler", "관리팀", "랭크 DB"),
    ("docs/", "비서실", "기록 담당"), ("CLAUDE.md", "비서실", "기록 담당"), ("bin/console", "비서실", "아침 브리핑"),
    ("console/", "비서실", "아침 브리핑"), ("tools/console", "비서실", "아침 브리핑"),
]


def owner_of(files):
    c = collections.Counter()
    for f in files:
        for pre, team, role in PATH_ROLE:
            if f.startswith(pre):
                c[(team, role)] += 0.2 if pre.startswith("docs/") else 1   # 캡처·기록은 양이 많다 — 코드가 주인을 정한다
                break
    return c.most_common(1)[0][0] if c else ("비서실", "수석 비서")


@cached(8)
def load_git():
    head = run(["git", "rev-parse", "--short", "HEAD"]).strip()
    branch = run(["git", "branch", "--show-current"]).strip()
    por = [x for x in run(["git", "status", "--porcelain"]).split("\n") if x.strip()]
    try:
        ahead = int(run(["git", "rev-list", "--count", "@{u}..HEAD"]).strip())
    except Exception:  # noqa: BLE001 — 올릴 곳(upstream)이 없는 브랜치: 모른다고 적는다
        ahead = None
    log = []
    raw = run(["git", "log", "-80", "--name-only", "--format=%x01%h%x02%cI%x02%s"], timeout=25)
    for block in raw.split("\x01")[1:]:
        head_line, _, rest = block.partition("\n")
        h, at, subj = (head_line.split("\x02") + ["", ""])[:3]
        files = [x.strip() for x in rest.split("\n") if x.strip()]
        team, role = owner_of(files)
        log.append({"h": h, "at": fmt(to_local(at)), "s": subj, "files": len(files), "team": team, "role": role})
    return {"branch": branch, "head": head, "dirty": len(por),
            "modified": sum(1 for x in por if not x.startswith("??")), "untracked": sum(1 for x in por if x.startswith("??")),
            "ahead": ahead, "log": log}


# 검사: 세션이 `python bin/console.py check <id>` 로 돌리고 결과를 남긴다. 화면에는 돌리는 버튼이 없다.
CHECK_DEFS = [
    ("lint", "타입 검사", "npm run lint"),
    ("test", "빠른 테스트", "npm test"),
    ("golden", "AI 기록-재생", "node tools/ai_golden.mjs replay"),
    ("assets", "에셋 게이트", "npm run gate:assets"),
    ("bundle", "빌드 + 번들", "npm run build && npm run gate:bundle"),
    ("drawcalls", "드로우콜", "node tools/gpu_lock.mjs run drawcall-gate --ttl 20 -- npm run gate:drawcalls"),
]
CHECK_NAME = {i: n for i, n, _ in CHECK_DEFS}


def check_running():
    """검사 표시 파일 → 지금 도는 검사 id. 파일이 없으면 None — 도는 검사가 없다는 뜻이지 오류가 아니다.
    한 시간 넘은 표시는 죽은 검사가 남긴 것으로 본다."""
    try:
        age = time.time() - CHECK_MARK.stat().st_mtime
        return (CHECK_MARK.read_text(encoding="utf-8").strip() or None) if age < 3600 else None
    except FileNotFoundError:
        return None


def load_checks(head):
    """검사 id → {name, last, stale, running}. 새 콘솔 기록과 옛 콘솔 기록 중 더 새것을 쓴다.
    그때의 커밋과 지금이 다르면 「낡은 결과」다 — 초록으로 치지 않는다."""
    mine = jread(CHECKS, {}) or {}
    old = jread(OLD_CHECKS, {}) or {}
    running = check_running()
    out = {}
    for cid, name, cmd in CHECK_DEFS:
        a, b = mine.get(cid), old.get(cid)
        last = max((x for x in (a, b) if isinstance(x, dict) and x.get("at")), key=lambda x: str(to_local(x["at"])), default=None)
        out[cid] = {"id": cid, "name": name, "cmd": cmd, "last": last, "stale": bool(last and last.get("head") != head),
                    "running": running == cid}
    return out


@cached(20)
def load_dist():
    d = ROOT / "dist" / "assets"
    if not d.is_dir():
        return {"built": False}
    stems = collections.Counter()
    newest_t = 0.0
    for f in d.iterdir():
        m = re.match(r"^(.*)-[A-Za-z0-9_-]{8}\.(js|css)$", f.name)
        if m:
            stems[m.group(1) + "." + m.group(2)] += 1
        newest_t = max(newest_t, f.stat().st_mtime)
    return {"built": True, "files": len(stems), "stale_mix": sum(1 for n in stems.values() if n > 1),
            "at": fmt(datetime.fromtimestamp(newest_t).astimezone()) if newest_t else None}


@cached(20)
def load_status():
    lines = (DOCS / "STATUS.md").read_text(encoding="utf-8").split("\n")
    opens = [x for x in lines if re.match(r"^\s*- \[ \]", x)]

    def title(x):
        m = re.search(r"\*\*(.+?)\*\*", x)
        return short(m.group(1) if m else re.sub(r"^\s*- \[ \]\s*", "", x), 90)
    return {"lines": len(lines), "open": len(opens), "done": sum(1 for x in lines if re.match(r"^\s*- \[x\]", x, re.I)),
            "items": [title(x) for x in opens[:40]], "at": fmt(mtime(DOCS / "STATUS.md"))}


@cached(30)
def load_qa():
    """docs/qa 의 기록(.md)과 최근 캡처. 날짜는 이름 앞머리에서 읽는다."""
    notes, shots = [], []
    for f in QA.glob("*.md"):
        notes.append({"name": f.name, "at": fmt(day_of(f.name) or mtime(f))})
    for d in QA.iterdir():
        if not d.is_dir():
            continue
        for f in d.iterdir():
            if f.suffix.lower() in MEDIA and not re.search(r"-play-\d+|tone-\d", f.name):
                shots.append((f.stat().st_mtime, f))
    shots.sort(key=lambda x: x[0], reverse=True)
    notes.sort(key=lambda n: n["at"] or "", reverse=True)
    return {"count": len(notes), "notes": notes[:60],
            "shots": [{"path": f.relative_to(ROOT).as_posix(), "name": f.name, "dir": f.parent.name,
                       "at": fmt(datetime.fromtimestamp(t).astimezone())} for t, f in shots[:8]]}


VERIFY_DAYS = 7     # 이 날 안에 돌린 화면 검증만 「지금 상태」로 친다. 그보다 옛 결과는 그때의 사진이다.


def _load_verify_raw():
    """화면 검증 결과(docs/qa/*/result*.json 중 rows[].ok 가 있는 것). 형식이 다른 옛 결과는 세지 않고 개수만 적는다."""
    out, other = [], 0
    for f in QA.glob("*/result*.json"):
        t = mtime(f)
        if not t or now() - t > timedelta(days=VERIFY_DAYS):
            continue
        d = jread(f)
        if d is None:
            raise ValueError(f"검증 결과를 못 읽었다: {f.relative_to(ROOT).as_posix()}")
        rows = d.get("rows") if isinstance(d, dict) else None
        if not isinstance(rows, list) or not rows or not all(isinstance(r, dict) and "ok" in r for r in rows):
            other += 1
            continue
        bad = [short(r.get("item") or "?", 40) for r in rows if not r.get("ok")]
        out.append({"file": f.relative_to(ROOT).as_posix(), "dir": f.parent.name, "name": f.name, "total": len(rows),
                    "fail": len(bad), "bad": bad[:5], "at": fmt(to_local(d.get("at")) or t)})
    # 다시 잰 결과: 같은 폴더에서 이름이 실패한 결과의 이름으로 시작하고(result-finisher → result-finisher-phone-repeat)
    # 더 늦게 돌려 전부 통과한 파일이 있으면, 그 실패는 「다시 재서 통과」로 닫는다. 실패 기록은 지우지 않고 보여 준다.
    for v in out:
        if not v["fail"]:
            continue
        stem = v["name"][:-len(".json")]
        later = [w for w in out if w is not v and w["dir"] == v["dir"] and not w["fail"]
                 and w["name"].startswith(stem + "-") and (w["at"] or "") > (v["at"] or "")]
        if later:
            v["redone"] = max(later, key=lambda w: w["at"] or "")["name"]
    out.sort(key=lambda x: x["at"] or "", reverse=True)
    return {"recent": out, "other": other}


load_verify = cached(30)(_load_verify_raw)


def open_fail(v):
    """지금도 열려 있는 실패인가 — 다시 재서 통과한 것은 아니다."""
    return bool(v["fail"]) and not v.get("redone")


@cached(60)
def load_rounds():
    out = []
    for d in ROUNDS.iterdir():
        if d.is_dir():
            ans = [f.name for f in d.glob("r[0-9]-*.md") if re.match(r"^r\d-(agy|grok|codex)\.md$", f.name)]
            out.append({"name": d.name, "at": fmt(day_of(d.name) or mtime(d)), "answers": len(ans),
                        "prior": (d / "r1-claude.md").exists()})
    return sorted(out, key=lambda r: (r["at"] or "", r["name"]), reverse=True)


@cached(300)
def load_cite():
    """가장 최근 라운드의 답에 적힌 파일:줄 이 지금 저장소에 있는가(tools/agents/citations.mjs — LLM 없음, 읽기만)."""
    rounds = [r for r in load_rounds() if r["answers"]]
    if not rounds:
        return None
    d = ROUNDS / rounds[0]["name"]
    files = sorted(str(f) for f in d.glob("r[0-9]-*.md") if re.match(r"^r\d-(agy|grok|codex)\.md$", f.name))
    p = subprocess.run(["node", "tools/agents/citations.mjs", "--json", *files], cwd=ROOT, capture_output=True, timeout=40,
                       creationflags=NO_WINDOW, stdin=subprocess.DEVNULL)
    res = json.loads(p.stdout.decode("utf-8", "replace"))     # 끝 값 1 은 「틀린 인용이 있다」 — 오류가 아니다
    total = sum(r.get("total", 0) for r in res.values())
    bad = sum(len(r.get("missing") or []) + len(r.get("range") or []) for r in res.values())
    return {"round": rounds[0]["name"], "total": total, "bad": bad}


def load_agents():
    return jread(REPORTS / "agents-health.json")


@cached(15)
def load_gpu():
    """VRAM 과 GPU 락(.reports/gpu.lock — tools/gpu_lock.mjs 가 쓴다). nvidia-smi 가 없으면 vram 은 None."""
    vram = None
    try:
        p = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,memory.total,utilization.gpu",
                            "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=10,
                           creationflags=NO_WINDOW, stdin=subprocess.DEVNULL)
        used, total, util = [x.strip() for x in p.stdout.strip().splitlines()[0].split(",")]
        vram = {"used": int(used), "total": int(total), "util": int(util) if util.isdigit() else None}
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        vram = None
    lock = {"held": False}
    f = REPORTS / "gpu.lock"
    if f.exists():
        rec = jread(f)
        if not isinstance(rec, dict):
            lock = {"held": False, "why": "락 파일을 읽지 못했다"}
        else:
            until = rec.get("until") or 0
            lock = {"held": time.time() * 1000 < until, "owner": rec.get("owner"),
                    "until": fmt(datetime.fromtimestamp(until / 1000).astimezone()) if until else None}
    return {"vram": vram, "lock": lock}


@cached(60)
def load_infra():
    w = (ROOT / "wrangler.jsonc").read_text(encoding="utf-8")
    m = re.search(r'"database_id"\s*:\s*"([^"]+)"', w)
    did = m.group(1) if m else None
    mig = ROOT / "worker" / "migrations"
    n = len(list(mig.glob("*.sql"))) if mig.is_dir() else 0
    # .env.local 은 읽지 않는다 — 있는지만 본다.
    return {"d1_remote": bool(did and not re.match(r"^0{8}-", did)), "migrations": n, "env_local": (ROOT / ".env.local").exists()}


PORTS = [("dev", 3000, "게임 개발 서버(Vite)"), ("preview", 4173, "빌드 미리보기"), ("trellis", 7960, "TRELLIS"),
         ("worker", 8787, "랭크 Worker(로컬)"), ("old-console", 8770, "옛 콘솔(검사 돌리기)")]


@cached(15)
def load_ports():
    out = []
    for name, port, label in PORTS:
        s = socket.socket()
        s.settimeout(0.3)
        try:
            is_open = s.connect_ex(("127.0.0.1", port)) == 0
        finally:
            s.close()
        out.append({"name": name, "port": port, "label": label, "open": is_open})
    return out


def load_plans():
    out = [{"name": f.name, "at": fmt(day_of(f.name) or mtime(f))} for f in (DOCS / "plans").glob("*.md")]
    return sorted(out, key=lambda r: (r["at"] or "", r["name"]), reverse=True)


def load_proxy():
    """LLM 대리 시험 폴더(가장 최근 것). 채점은 사람이 README 에 적는다 — 콘솔은 언제 돌렸는지만 안다."""
    ds = sorted(d.name for d in (DOCS / "research").glob("*llm-proxy-test*") if d.is_dir())
    rs = sorted(d.name for d in ROUNDS.glob("*llm-proxy-test*") if d.is_dir())
    return {"latest": ds[-1] if ds else None, "rounds": len(rs)}


def load_decisions():
    """결재 기록. 파일이 없으면 아직 결재가 없는 것이다. 못 읽는 줄이 있으면 **던진다** — 조용히 빼면
    「확인했어요」로 닫은 건이 말없이 다시 올라오거나, 「고쳐 줘」가 말없이 사라진다. 화면 위에 이름으로 뜬다."""
    out = []
    if not DECISIONS.exists():
        return out
    with open(DECISIONS, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except ValueError as e:
                raise ValueError(f"data/console/decisions.jsonl {n}번째 줄을 못 읽었어요") from e
            if isinstance(rec, dict):
                out.append(rec)
    return out


def load_posts():
    v = jread(POSTS, [])
    return v if isinstance(v, list) else []


def load_rules():
    heads = []
    try:
        lines = (ROOT / "CLAUDE.md").read_text(encoding="utf-8").splitlines()
    except OSError:
        lines = []
    for n, line in enumerate(lines, 1):
        if line.startswith("## "):
            heads.append({"title": line[3:].strip(), "line": n, "bullets": 0})
        elif heads and line.lstrip().startswith("- "):
            heads[-1]["bullets"] += 1
    mem = []
    if MEMORY_INDEX.exists():        # 다른 PC 에는 이 색인이 없다 — 없는 것은 빈 목록이 맞다
        for line in MEMORY_INDEX.read_text(encoding="utf-8").splitlines():
            m = re.match(r"- \[(.+?)\]\((.+?)\)\s*[—-]\s*(.*)", line)
            if m:
                mem.append({"title": m.group(1), "file": m.group(2), "hook": m.group(3)})
    return {"claude_md": heads, "memory": mem, "claude_md_at": fmt(mtime(ROOT / "CLAUDE.md"))}


def load_quality():
    """하한선 검사(bin/quality_gate.py)의 마지막 결과. 없으면 None."""
    return jread(CON / "quality_gate.json")


# ── 지금 일하는 중 (실시간 신호 · 읽기 전용) ─────────────────────────────────
# 상태 점(정상·주의·막힘)은 「기록이 멀쩡한가」이지 「지금 일하는가」가 아니다. 오피스 화면이 둘을 섞지 않게
# 「일하는 중」은 따로 잰다: ① 그 역할의 산출물이 방금 바뀌었나 ② Claude 세션·하위 작업자 기록이 방금 쓰였나
# ③ 검사가 도는 중인가(check 표시 파일) ④ GPU 락을 누가 잡고 있나.
LIVE_MIN = 10           # 산출물이 이 분 안에 바뀌었으면 「일하는 중」
SESSION_MIN = 3         # 세션 기록이 이 분 안에 쓰였으면 수석 비서가 일하는 중
SUBAGENT_MIN = 3
CLAUDE_PROJECTS = Path.home() / ".claude" / "projects"
SESSION_PREFIX = ("D--chess",)
CHECK_ROLE = {"lint": "ui", "test": "rules", "golden": "aiwatch", "assets": "character", "bundle": "budget", "drawcalls": "budget"}


def _tail_lines(path, n=150_000):
    """큰 기록(세션 jsonl 은 100MB 를 넘는다)의 끝 n 바이트만 읽는다. 잘린 첫 줄은 버린다."""
    with open(path, "rb") as f:
        f.seek(0, 2)
        size = f.tell()
        f.seek(max(0, size - n))
        lines = f.read().decode("utf-8", "replace").split("\n")
    return lines[1:] if size > n else lines


TOOL_KO = {"Bash": "명령 실행", "PowerShell": "명령 실행", "Read": "파일 읽기", "Edit": "파일 고치기", "Write": "파일 쓰기",
           "Grep": "찾기", "Glob": "찾기", "Agent": "작업 맡기기", "SendMessage": "작업자에게 지시", "WebSearch": "웹 검색",
           "WebFetch": "웹 읽기", "Skill": "스킬 읽기", "AskUserQuestion": "대표에게 질문", "Monitor": "지켜보기"}


def tool_label(name):
    """도구 이름을 화면에 보일 말로. mcp__Claude_Browser__navigate 같은 이름을 말풍선에 그대로 내보내지 않는다."""
    name = str(name or "")
    if name in TOOL_KO:
        return TOOL_KO[name]
    if "Browser" in name or "chrome" in name:
        return "화면 확인"
    return name.split("__")[-1] if name.startswith("mcp__") else name


def last_tool(lines, skipped=None):
    """세션 기록 줄들에서 마지막 도구 호출 → (도구 이름, 한 줄 설명). 없으면 (None, "").
    못 읽은 줄(쓰는 도중 잘린 마지막 줄 등)은 건너뛰되 skipped 에 센다 — 조용히 삼키지 않는다."""
    for ln in reversed(lines):
        if '"tool_use"' not in ln:
            continue
        try:
            o = json.loads(ln)
        except ValueError:
            if skipped is not None:
                skipped.append("json")
            continue
        if o.get("type") != "assistant":
            continue
        for x in reversed((o.get("message") or {}).get("content") or []):
            if isinstance(x, dict) and x.get("type") == "tool_use":
                i = x.get("input") or {}
                what = str(i.get("description") or i.get("file_path") or i.get("pattern") or i.get("query") or "")
                return tool_label(x.get("name")), short(os.path.basename(what) if os.path.isabs(what) else what, 60)
    return None, ""


@cached(3)
def load_live():
    t = time.time()
    sessions, subs, skipped = [], [], []      # skipped = 재는 도중 사라진 파일·못 읽은 줄 (화면 묶음에 개수로 나간다)
    for d in CLAUDE_PROJECTS.glob("D--*"):
        if not d.name.startswith(SESSION_PREFIX):
            continue
        for f in d.glob("*.jsonl"):
            try:
                age = t - f.stat().st_mtime
            except OSError:
                skipped.append(f.name)
                continue
            if age > 86400:
                continue
            if age < SESSION_MIN * 60:
                tool, what = last_tool(_tail_lines(f), skipped)
                sessions.append({"project": d.name[3:], "tool": tool, "what": what, "age": int(age)})
            for a in (d / f.stem / "subagents").glob("agent-*.jsonl"):
                try:
                    a_age = t - a.stat().st_mtime
                except OSError:
                    skipped.append(a.name)
                    continue
                if a_age < SUBAGENT_MIN * 60:
                    meta = jread(a.with_name(a.stem + ".meta.json"), {}) or {}
                    subs.append({"desc": short(meta.get("description") or "하위 작업", 40),
                                 "type": meta.get("agentType") or "", "age": int(a_age)})
    return {"sessions": sorted(sessions, key=lambda x: x["age"]), "subagents": sorted(subs, key=lambda x: x["age"]),
            "skipped": len(skipped)}


@cached(10)
def role_activity():
    """역할 id → (마지막 산출물 시각, 파일). org.json 의 activity 무늬로 찾는다."""
    out = {}
    o = jread(UI / "org.json", {}) or {}
    for team in o.get("teams", []):
        for role in team.get("roles", []):
            act = newest(role.get("activity") or [])
            if act:
                out[role["id"]] = act
    return out


def live_view():
    """오피스 화면이 3초마다 받는 작은 묶음. busy = {역할 id: 지금 하는 일}."""
    lv = load_live()
    busy = {}
    for rid, (at, f) in role_activity().items():
        if (now() - at).total_seconds() < LIVE_MIN * 60:
            busy[rid] = "방금 " + os.path.basename(f) + " 갱신"
    if lv["sessions"]:
        x = lv["sessions"][0]
        busy["chief"] = " · ".join(v for v in (x["tool"], x["what"]) if v) or "세션 작업 중"
    checking = check_running()
    if checking in CHECK_ROLE:
        busy[CHECK_ROLE[checking]] = f"{CHECK_NAME[checking]} 도는 중"
    g = load_gpu()
    if g["lock"].get("held"):
        busy["gpu"] = f"「{g['lock'].get('owner')}」가 GPU 를 쓰는 중"
    v = g["vram"] or {}
    return {"busy": busy, "sessions": lv["sessions"], "subagents": lv["subagents"], "checking": checking, "ver": CODE_VER,
            "skipped": lv["skipped"], "gpu": {k: v.get(k) for k in ("used", "total", "util")}}


# ── 판정 ────────────────────────────────────────────────────────────────────

# 검사 줄: 지금 HEAD 가 어디까지 확인됐나. 마지막 칸(푸시)은 대표의 말이 있어야 한다.
STAGES = [(i, n) for i, n, _ in CHECK_DEFS] + [("push", "푸시")]


def check_state(c):
    """검사 하나 → done | fail | wait(도는 중·낡은 결과) | todo(잰 적 없다)."""
    if c["running"]:
        return "wait"
    if not c["last"]:
        return "todo"
    if c["stale"]:
        return "wait"
    return "done" if c["last"].get("ok") else "fail"


def load_jobs(S):
    """지금 브랜치의 HEAD 한 줄. 단계는 검사 기록에서 읽는다 — 손으로 적는 진행표가 없다."""
    g, C = S["git"], S["checks"]
    if not g:
        return []
    st = {cid: check_state(C[cid]) for cid, _ in STAGES if cid in C}
    st["push"] = "todo" if g["ahead"] is None else ("done" if g["ahead"] == 0 and not g["dirty"] else "wait")
    nxt = None
    failed = next(((cid, name) for cid, name in STAGES[:-1] if st[cid] == "fail"), None)
    if failed:      # 실패가 있으면 그것부터 말한다 — 앞 칸의 「잰 적 없다」에 가려지지 않게
        nxt = ("수석 비서", f"{failed[1]} 실패 — {short((C[failed[0]]['last'] or {}).get('summary') or '', 80)}")
    for cid, name in STAGES[:-1]:
        s = st[cid]
        if nxt:
            break
        if s != "done":
            why = "도는 중" if C[cid]["running"] else ("예전 커밋의 결과" if C[cid]["stale"] else "잰 적 없다")
            nxt = ("수석 비서", f"{name}: {why} → python bin/console.py check {cid}")
            break
    if not nxt:
        if g["dirty"]:
            nxt = ("대표", f"커밋하지 않은 변경 {g['dirty']}개 — 「커밋」이라고 하시면 해요")
        elif g["ahead"]:
            nxt = ("대표", f"올리지 않은 커밋 {g['ahead']}개 — 「푸시」라고 하시면 올려요")
        else:
            nxt = ("자동", "검사를 다 통과했고 올릴 것도 없어요")
    done = all(v == "done" for v in st.values())
    return [{"name": g["head"], "title": f"{g['branch']} @ {g['head']}", "source": short(g["log"][0]["s"], 90) if g["log"] else "",
             "stages": st, "next": nxt, "done": done, "updated": g["log"][0]["at"] if g["log"] else None}]


def approvals(S):
    """결재함. 자동 건(기록에서 계산)과 수석 비서가 올린 건. id 는 상황이 바뀌면 같이 바뀌게 짓는다 —
    「확인했어요」로 닫은 건이 **새 사고로 다시 생기면** 다시 떠야 한다."""
    g, C = S["git"] or {}, S["checks"]
    head = g.get("head", "?")
    items = []

    def add(id_, title, detail, who, sev, link=None, at=None):
        items.append({"id": id_, "title": title, "detail": detail, "who": who, "sev": sev, "kind": "auto",
                      "link": link, "at": at or fmt(now())})

    for cid, c in C.items():
        if check_state(c) == "fail":
            L = c["last"]
            add(f"check-fail:{cid}:{head}", f"{c['name']}가 지금 커밋({head})에서 실패했어요",
                f"{L.get('summary') or '요약 없음'} · {L.get('seconds', '?')}초 · 기록 data/console/logs/{cid}.log. "
                "고친 뒤 같은 검사를 다시 돌리면 이 건은 사라져요.", f"{role_name(CHECK_ROLE[cid])} → 수석 비서", "high",
                at=fmt(to_local(L.get("at"))))
    for v in (S["verify"] or {}).get("recent", []):
        if open_fail(v):
            add(f"verify-fail:{v['file']}:{v['at']}", f"화면 검증 {v['dir']} 이 {v['total']}개 중 {v['fail']}개 실패했어요",
                "실패한 항목: " + " · ".join(v["bad"]) + ". 기대값을 고쳐 통과시키지 않고, 화면을 고치거나 까닭을 적어요.",
                "화면 검증 → 수석 비서", "high", link=v["file"], at=v["at"])
    d = S["dist"] or {}
    if d.get("built") and d.get("stale_mix"):
        add(f"dist-mix:{d['stale_mix']}", "dist 에 옛 빌드가 섞여 있어요",
            f"이름 {d['stale_mix']}개가 해시 둘 이상 — 번들 게이트가 두 배로 세요. 다시 빌드하면 풀려요.", "예산 지킴이 → 수석 비서", "high")
    a = S["agents"]
    if a:
        missing = [k for k, v in (a.get("versions") or {}).items() if not v.get("ok")]
        if missing:
            add("agents-missing:" + ",".join(missing), f"모델 CLI 가 없어요: {', '.join(missing)}",
                "세 모델 라운드가 돌지 못해요. 설치·로그인은 대표님 몫이에요.", "세 모델 라운드 → 대표", "high",
                at=fmt(to_local(a.get("at"))))
    q = S["quality"]
    if q and not q.get("ok"):
        bad = [str(c.get("name")) for c in q.get("checks") or [] if not c.get("ok")]
        add(f"floor:{q.get('at')}", "하한선 검사에 걸렸어요 — " + ", ".join(bad),
            "테스트 약화 · 삼킨 오류 · 품질 숫자 변경 중 하나예요. 일부러 바꾼 것이면 까닭을 「고쳐 줘」에 적어 주세요.",
            "하한선 검사 → 대표", "high", link="data/console/quality_gate.json", at=str(q.get("at") or "")[:16])
    if g.get("dirty"):
        add(f"commit:{head}", f"커밋하지 않은 변경 {g['dirty']}개",
            f"바뀐 파일 {g['modified']} · 새 파일 {g['untracked']}. 커밋은 대표님이 「커밋」이라고 할 때만 해요.", "저장소 지킴이 → 대표", "mid")
    if g.get("ahead"):
        add(f"push:{head}", f"올리지 않은 커밋 {g['ahead']}개", "푸시도 대표님의 말이 있어야 해요.", "저장소 지킴이 → 대표", "mid")
    inf = S["infra"] or {}
    if inf and not inf.get("d1_remote"):
        add("d1:placeholder", "원격 랭크 DB(D1)가 없어요",
            f"wrangler.jsonc 의 database_id 가 자리표시자예요. 로컬 마이그레이션 {inf.get('migrations', 0)}개는 준비돼 있어요. "
            "만드는 일(npx wrangler d1 create)은 밖으로 나가는 일이라 대표님이 해요.", "랭크 DB → 대표", "mid")
    ct = S["cite"]
    if ct and ct["bad"]:
        add(f"cite:{ct['round']}:{ct['bad']}", f"최근 라운드({ct['round']})의 인용 {ct['total']}개 중 {ct['bad']}개가 지금 저장소에 없어요",
            "코드가 바뀌어 줄이 밀렸을 수도, 처음부터 틀린 인용일 수도 있어요. 그 항목을 근거로 쓴 결정이 있으면 다시 봐요.",
            "인용 판정 → 수석 비서", "low")
    add("human-test:" + now().strftime("%Y-%m"), "사람 시험 — 이번 달 기록이 없어요",
        "어느 모드가 재미있는지는 사람만 답해요. 시험한 결과를 「고쳐 줘」에 적어 주시면 다음 세션이 읽어요. "
        "「확인했어요」를 누르면 이번 달에는 다시 묻지 않아요.", "사람 시험 → 대표", "low")
    for p in S["posts"]:
        items.append({"id": p.get("id"), "title": p.get("title"), "detail": p.get("detail", ""), "kind": "post",
                      "who": f"{p.get('by', '수석 비서')} → 대표", "sev": p.get("sev", "mid"), "link": p.get("link"),
                      "at": p.get("at")})
    # 건마다 마지막 결정을 본다. 「확인했어요」는 내려간다. 「고쳐 줘」는 내려가지 않고 「고치는 중」으로 남는다 —
    # 보낸 순간 사라지면 아무것도 안 고쳐졌는데 처리된 것처럼 보인다(2026-11-27 대표 지적). 세션이
    # `resolve <id>` 로 닫아야 내려간다. 닫은 뒤에도 같은 사실이 남아 있으면(같은 id) 다시 묻지 않는다 — id 가 사실을 담는다.
    resolved = {d.get("resolves"): d for d in S["decisions"] if d.get("action") == "resolve"}
    last = {}
    for d in S["decisions"]:
        if d.get("item") and d.get("action") in ("approve", "fix"):
            last[d["item"]] = d
    pending = []
    for i in items:
        d = last.get(i["id"])
        if not d:
            pending.append(i)
        elif d["action"] == "fix" and d.get("did") not in resolved:
            i["fixing"] = {"comment": d.get("comment") or "", "at": d.get("at"), "did": d.get("did")}
            pending.append(i)
    order = {"high": 0, "mid": 1, "low": 2}
    # 대표가 정할 것을 위에, 고치는 중인 것은 아래에
    pending.sort(key=lambda i: (1 if i.get("fixing") else 0, order.get(i["sev"], 3), i.get("at") or ""))
    return pending


def waiting(pending):
    """대표의 결정을 기다리는 건(고치는 중인 것은 뺀다)."""
    return [i for i in pending if not i.get("fixing")]


def feedback_open(decisions):
    resolved = {d.get("resolves") for d in decisions if d.get("action") == "resolve"}
    return [d for d in decisions if d.get("action") == "fix" and d.get("did") not in resolved]


@cached(120)
def _role_names():
    o = jread(UI / "org.json", {}) or {}
    return {r["id"]: r["name"] for t in o.get("teams", []) for r in t.get("roles", [])}


def role_name(rid):
    return _role_names().get(rid, rid)


def chief_probe(pending):
    w, f = waiting(pending), [i for i in pending if i.get("fixing")]
    note = (f"결재 대기 {len(w)}건" if w else "결재 대기 없음") + (f" · 고치는 중 {len(f)}건 — {short(f[0]['fixing']['comment'], 50)}" if f else "")
    return {"state": "warn" if w or f else "ok", "note": note}


def probes(S):
    """역할별 판정. 근거 문장이 없는 색은 쓰지 않는다. 판정할 기록이 없으면 idle(기록만)."""
    g, C = S["git"], S["checks"]

    def r(state, note):
        return {"state": state, "note": note}

    def gate(cid):
        c = C.get(cid)
        if not c:
            return r("idle", "검사 기록을 못 읽었어요")
        L = c["last"]
        if c["running"]:
            return r("warn", f"{c['name']} 도는 중")
        if not L:
            return r("idle", f"{c['name']}: 잰 적 없어요")
        when = str(fmt(to_local(L.get("at"))) or "")[5:16].replace("T", " ")
        if not L.get("ok"):
            if c["stale"]:
                return r("warn", f"{c['name']} 실패 — 예전 커밋({L.get('head')}) · {when} · 지금 커밋에서는 잰 적 없어요")
            return r("error", f"{c['name']} 실패 — {short(L.get('summary') or '', 90)} ({when})")
        if c["stale"]:
            return r("warn", f"{c['name']}: 예전 커밋({L.get('head')})의 통과 · {when}")
        return r("ok", f"{short(L.get('summary') or c['name'] + ' 통과', 90)} ({when})")

    fb = feedback_open(S["decisions"])
    out = {
        "chief": chief_probe(S["pending"]),
        "briefing": r("ok", "열 때마다 기록에서 새로 계산"),
        "rules": gate("test"), "aiwatch": gate("golden"), "ui": gate("lint"), "assets": gate("assets"),
    }
    st = S["status"]
    if st:
        note = f"STATUS.md {st['lines']}줄 · 열린 항목 {st['open']}" + (f" · 반영 대기 피드백 {len(fb)}건" if fb else "")
        out["recorder"] = r("warn" if fb or st["lines"] > 300 else "ok", note)
    a = S["agents"]
    if a:
        missing = [k for k, v in (a.get("versions") or {}).items() if not v.get("ok")]
        failed = [k for k, v in (a.get("smoke") or {}).items() if not v.get("ok")]
        day = str(a.get("at") or "")[:10]
        if missing:
            out["round"] = r("error", f"없는 CLI: {', '.join(missing)} ({day} 점검)")
        elif failed:
            out["round"] = r("warn", f"한 줄 답 실패: {', '.join(failed)} ({day} 점검)")
        else:
            n = len(S["rounds"])
            out["round"] = r("ok", (f"세 모델이 답했어요({day} 점검)" if a.get("smoke") else f"판 번호만 확인({day})") + f" · 라운드 {n}개")
    ct = S["cite"]
    if ct and not ct["total"]:
        out["cite"] = r("idle", f"최근 라운드 {ct['round']} 의 답에는 파일:줄 인용이 없어요")
    elif ct:
        out["cite"] = r("warn" if ct["bad"] else "ok", f"최근 라운드 {ct['round']}: 인용 {ct['total']} · 지금 없는 것 {ct['bad']}")
    px = S["proxy"]
    if px and px.get("latest"):
        out["proxy"] = r("idle", f"최근 {px['latest']} · 라운드 {px['rounds']}번 — 채점은 README 에 사람이 적어요")
    d = S["dist"] or {}
    if d.get("built") and d.get("stale_mix"):
        out["budget"] = r("error", f"dist 에 옛 빌드가 섞였어요(이름 {d['stale_mix']}개) — 다시 빌드")
    else:
        b, dc = gate("bundle"), gate("drawcalls")
        worst = max((b, dc), key=lambda x: ["idle", "ok", "warn", "error"].index(x["state"]))
        state = worst["state"] if worst["state"] != "idle" else (b["state"] if b["state"] != "idle" else "idle")
        out["budget"] = r(state, f"{b['note']} · {dc['note']}")
    gp = S["gpu"]
    if gp:
        v, lk = gp["vram"], gp["lock"]
        if not v:
            out["gpu"] = r("idle", "nvidia-smi 를 못 읽었어요")
        elif lk.get("held"):
            out["gpu"] = r("warn", f"「{lk.get('owner')}」가 쓰는 중(~{str(lk.get('until') or '')[11:16]}) · {v['used']}/{v['total']}MiB")
        else:
            free = v["total"] - v["used"]
            out["gpu"] = r("warn" if free < 2000 else "ok", f"{v['used']}/{v['total']}MiB · 락 없음" + (" · 빈 메모리 2GB 미만" if free < 2000 else ""))
    V = S["verify"]
    if V is not None:
        rec = V["recent"]
        bad = [x for x in rec if open_fail(x)]
        redone = [x for x in rec if x.get("redone")]
        if bad:
            out["verify"] = r("error", f"{bad[0]['dir']}/{bad[0]['name']}: {bad[0]['total']}개 중 {bad[0]['fail']}개 실패" + (f" 외 {len(bad) - 1}건" if len(bad) > 1 else ""))
        elif rec:
            out["verify"] = r("ok", f"최근 {VERIFY_DAYS}일 결과 {len(rec)}개 — 열린 실패 없음" + (f"(다시 재서 통과 {len(redone)})" if redone else "") + f" · 마지막 {rec[0]['dir']} ({str(rec[0]['at'])[5:16].replace('T', ' ')})")
        else:
            out["verify"] = r("idle", f"최근 {VERIFY_DAYS}일 안에 돌린 화면 검증이 없어요")
    q = S["quality"]
    if q:
        bad = [str(c.get("name")) for c in q.get("checks") or [] if not c.get("ok")]
        out["floor"] = r("ok" if q.get("ok") else "error", ("통과" if q.get("ok") else "걸림: " + ", ".join(bad)) + f" ({str(q.get('at') or '')[5:16].replace('T', ' ')})")
    else:
        out["floor"] = r("idle", "돌린 적 없어요 — python bin/quality_gate.py")
    if g:
        if g["dirty"] or g["ahead"]:
            out["repo"] = r("warn", f"{g['branch']} · 커밋 안 한 변경 {g['dirty']} · 안 올린 커밋 {g['ahead'] if g['ahead'] is not None else '?'}")
        else:
            out["repo"] = r("ok" if g["ahead"] == 0 else "idle", f"{g['branch']} @ {g['head']} · 깨끗해요" + ("" if g["ahead"] == 0 else " · 올릴 곳이 없는 브랜치"))
    inf = S["infra"]
    if inf:
        out["rank"] = r("ok", "원격 DB 연결됨") if inf["d1_remote"] else r("warn", f"원격 DB 없음(자리표시자) · 로컬 마이그레이션 {inf['migrations']}개")
    month = "human-test:" + now().strftime("%Y-%m")
    seen = [d for d in S["decisions"] if d.get("item") == month]
    out["human"] = r("idle", "이번 달 확인함 — " + short(seen[-1].get("comment") or seen[-1].get("note") or "기록 없음", 80)) if seen \
        else r("warn", "이번 달 사람 시험 기록이 없어요(결재함)")
    return out


def org(S):
    o = jread(UI / "org.json", {}) or {}
    pr = probes(S)
    busy = live_view()["busy"]
    total = 0
    for team in o.get("teams", []):
        for role in team.get("roles", []):
            total += 1
            p = pr.get(role.get("probe") or "", None)
            role["status"] = p or {"state": "idle", "note": "판정할 기록이 없어요"}
            act = newest(role.get("activity") or [])
            role["last"] = fmt(act[0]) if act else None
            role["live"] = {"busy": role["id"] in busy, "doing": busy.get(role["id"], "")}
            # 맡은 스킬이 이 PC 에 설치돼 있는가(.claude/skills/<이름>/SKILL.md) — 쓰였는지는 재지 않는다
            role["skillState"] = [{"name": s, "ok": (ROOT / ".claude" / "skills" / s / "SKILL.md").is_file()} for s in role.get("skills") or []]
    o["total"] = total
    return o


def worklog(S):
    ev = []

    def add(at, team, role, text, tone="info"):
        if at:
            ev.append({"at": at, "team": team, "role": role, "text": short(text, 160), "tone": tone})

    for c in (S["git"] or {}).get("log", []):
        add(c["at"], c["team"], c["role"], f"커밋 {c['h']} — {c['s']} (파일 {c['files']})", "ok")
    for cid, c in S["checks"].items():
        L = c["last"]
        if L:
            add(fmt(to_local(L.get("at"))), "관리팀" if cid in ("bundle", "drawcalls") else "개발팀", role_name(CHECK_ROLE[cid]),
                f"{c['name']} {'통과' if L.get('ok') else '실패'} @ {L.get('head')} — {L.get('summary') or ''}", "ok" if L.get("ok") else "bad")
    for v in (S["verify"] or {}).get("recent", []):
        add(v["at"], "관리팀", "화면 검증", f"{v['dir']}/{v['name']} — {v['total'] - v['fail']}/{v['total']} 통과" + (f" · 다시 재서 통과({v['redone']})" if v.get("redone") else ""),
            "bad" if open_fail(v) else "ok")
    for n in (S["qa"] or {}).get("notes", [])[:40]:
        add(n["at"], "관리팀", "화면 검증", f"검증 기록 {n['name']}")
    for x in S["rounds"][:25]:
        add(x["at"], "조사 · 검토팀", "세 모델 라운드", f"라운드 {x['name']} — 답 {x['answers']}개" + ("" if x["prior"] else " · 통합자 선판정 없음"))
    for x in S["plans"][:25]:
        add(x["at"], "비서실", "기록 담당", f"계획서 {x['name']}")
    q = S["quality"]
    if q:
        add(str(q.get("at") or "")[:16], "관리팀", "하한선 검사", "하한선 검사 " + ("통과" if q.get("ok") else "걸림"), "ok" if q.get("ok") else "bad")
    for d in S["decisions"]:
        act = {"approve": "승인", "fix": "고쳐 줘", "resolve": "규칙 반영"}.get(d.get("action"), d.get("action"))
        team = "비서실" if d.get("action") == "resolve" else "대표"
        add(d.get("at"), team, d.get("by", "대표"), f"[{act}] {d.get('title', '')} {('— ' + d['comment']) if d.get('comment') else ''}{('— ' + d['note']) if d.get('note') else ''}",
            "ok" if d.get("action") != "fix" else "warn")
    for p in S["posts"]:
        add(p.get("at"), "비서실", p.get("by", "수석 비서"), f"결재 올림: {p.get('title')}")
    ev.sort(key=lambda e: e["at"], reverse=True)
    return ev[:250]


def calendar(S):
    days = collections.defaultdict(list)

    def add(d, text, kind):
        if d:
            days[str(d)[:10]].append({"text": short(text, 40), "kind": kind})

    per = collections.Counter(c["at"][:10] for c in (S["git"] or {}).get("log", []) if c["at"])
    for day, n in per.items():
        add(day, f"커밋 {n}개", "make")
    for n in (S["qa"] or {}).get("notes", []):
        add(n["at"], "검증 · " + re.sub(r"^\d{4}-\d{2}-\d{2}-|\.md$", "", n["name"]), "pub")
    for v in (S["verify"] or {}).get("recent", []):
        if open_fail(v):
            add(v["at"], f"검증 실패 · {v['dir']}", "fail")
    for x in S["rounds"]:
        add(x["at"], "라운드 · " + re.sub(r"^\d{4}-\d{2}-\d{2}-", "", x["name"]), "special")
    for x in S["plans"]:
        add(x["at"], "계획 · " + re.sub(r"^\d{4}-\d{2}-\d{2}-|\.md$", "", x["name"]), "prep")
    for c in S["checks"].values():
        L = c["last"]
        if L and not L.get("ok"):
            add(fmt(to_local(L.get("at"))), f"{c['name']} 실패", "fail")
    for d in S["decisions"]:
        add(d.get("at"), f"결재 · {d.get('title', '')}", "approval")
    return days


def briefing(S):
    g, C = S["git"] or {}, S["checks"]
    out = []
    since = fmt(now() - timedelta(hours=36))
    recent = [c for c in g.get("log", []) if (c["at"] or "") >= since]
    out.append({"title": "어제부터 한 일", "lines": [f"{c['h']} {c['s']} — {c['role']}" for c in recent[:8]] or ["지난 36시간 동안 커밋이 없어요"]})
    lines = []
    for cid, c in C.items():
        s = check_state(c)
        L = c["last"] or {}
        tag = {"done": "통과", "fail": "실패", "wait": "도는 중" if c["running"] else f"예전 커밋({L.get('head')})의 결과", "todo": "잰 적 없음"}[s]
        lines.append(f"{c['name']} — {tag}" + (f" · {short(L.get('summary') or '', 70)}" if L.get("summary") and s in ("done", "fail") else ""))
    out.append({"title": f"검사 현황 ({g.get('branch', '?')} @ {g.get('head', '?')})", "lines": lines})
    out.append({"title": "막힌 곳", "lines": [f"[{i['sev']}] {i['title']}" for i in waiting(S["pending"]) if i["sev"] == "high"] or ["막힌 곳 없음"]})
    fx = [i for i in S["pending"] if i.get("fixing")]
    if fx:
        out.append({"title": f"고치는 중 {len(fx)}건 (「고쳐 줘」 받음 · 세션이 닫으면 내려가요)",
                    "lines": [f"{i['title']} — {i['fixing']['comment']}" for i in fx]})
    st = S["status"] or {}
    out.append({"title": f"열린 항목 {st.get('open', '?')}개 (docs/STATUS.md)", "lines": (st.get("items") or [])[:8] or ["열린 항목을 못 읽었어요"]})
    gp = S["gpu"] or {}
    v, lk = gp.get("vram") or {}, gp.get("lock") or {}
    up = [f"{p['label']}({p['port']})" for p in S["ports"] if p["open"]]
    out.append({"title": "자원", "lines": [
        f"GPU {v.get('used', '?')}/{v.get('total', '?')} MiB · " + (f"락: {lk.get('owner')}" if lk.get("held") else "락 없음"),
        "떠 있는 서버: " + (", ".join(up) if up else "없음")]})
    fb = feedback_open(S["decisions"])
    out.append({"title": "대표님이 하실 일", "lines": [
        f"결재 대기 {len(waiting(S['pending']))}건 — 결재함에서 「확인했어요」 또는 「고쳐 줘」",
        f"규칙 반영 대기 피드백 {len(fb)}건 (수석 비서가 다음 세션에 반영)"]})
    return out


def home(S):
    g, C = S["git"] or {}, S["checks"]
    month = now().strftime("%Y-%m")
    states = collections.Counter(check_state(c) for c in C.values())
    return {"commits_month": sum(1 for c in g.get("log", []) if (c["at"] or "").startswith(month)),
            "commits_more": len(g.get("log", [])) >= 80,
            "checks": {"done": states["done"], "fail": states["fail"], "wait": states["wait"], "todo": states["todo"], "total": len(C)},
            "open_items": (S["status"] or {}).get("open"), "qa_notes": (S["qa"] or {}).get("count"),
            "rounds": len(S["rounds"]), "shots": (S["qa"] or {}).get("shots", [])}


def collect():
    """수집기·화면 조각마다 따로 감싼다 — 하나가 죽어도 나머지는 보이고, 무엇이 죽었는지 errors 로 화면에 띄운다.
    조용히 빈 값으로 바꾸지 않는다."""
    errors = []

    def safe(name, fn, default):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            errors.append(f"{name}: {type(e).__name__}: {e}")
            return default

    git = safe("git", load_git, None)
    S = {
        "git": git,
        "checks": safe("검사 기록", lambda: load_checks((git or {}).get("head")), {}),
        "dist": safe("빌드 폴더", load_dist, None), "status": safe("열린 항목(STATUS.md)", load_status, None),
        "qa": safe("검증 기록", load_qa, None), "verify": safe("화면 검증 결과", load_verify, None),
        "rounds": safe("세 모델 라운드", load_rounds, []), "cite": safe("인용 판정", load_cite, None),
        "agents": safe("모델 CLI 점검", load_agents, None), "gpu": safe("GPU", load_gpu, None),
        "infra": safe("랭크 DB 설정", load_infra, None), "ports": safe("서버 포트", load_ports, []),
        "plans": safe("계획서", load_plans, []), "proxy": safe("대리 시험", load_proxy, None),
        "decisions": safe("결재 기록", load_decisions, []), "posts": safe("받은함", load_posts, []),
        "quality": safe("하한선 검사", load_quality, None),
    }
    S["pending"] = []
    S["pending"] = safe("결재함", lambda: approvals(S), [])
    jobs = safe("검사 줄", lambda: load_jobs(S), [])
    view = {
        "generated": fmt(now()),
        "org": safe("조직도", lambda: org(S), {"teams": [], "total": 0, "ceo": {"does": ""}, "chief": {"name": "", "does": ""}}),
        "jobs": jobs,
        "stages": STAGES,
        "checks": list(S["checks"].values()),
        "verify": S["verify"] or {"recent": [], "other": 0},
        "pending": S["pending"],
        "history": sorted(S["decisions"], key=lambda d: d.get("at") or "", reverse=True)[:60],
        "feedback_open": feedback_open(S["decisions"]),
        "worklog": safe("업무 일지", lambda: worklog(S), []),
        "calendar": safe("달력", lambda: calendar(S), {}),
        "briefing": safe("브리핑", lambda: briefing(S), []),
        "home": safe("홈", lambda: home(S), {"checks": {}, "shots": []}),
        "rules": safe("규칙집", load_rules, {"claude_md": [], "memory": [], "claude_md_at": None}),
        "system": {
            "git": {k: (git or {}).get(k) for k in ("branch", "head", "dirty", "ahead")},
            "ports": S["ports"], "gpu": S["gpu"], "dist": S["dist"], "status": S["status"],
        },
        "live": safe("실시간 신호", live_view, {"busy": {}, "sessions": [], "subagents": [], "checking": None, "skipped": 0, "gpu": {}}),
        "quality": S["quality"],
        "errors": errors,
    }
    return view


@cached(12)
def state_sig():
    """화면 상태의 지문. 시각·실시간 묶음은 빼고 잰다 — 바뀌었을 때만 화면이 /api/state 를 다시 받는다."""
    v = dict(collect())
    v.pop("generated", None)
    v.pop("live", None)
    blob = json.dumps(v, ensure_ascii=False, sort_keys=True, default=str)
    blob = re.sub(r'"live": \{[^{}]*\}', '"live": 0', blob)   # 역할마다 붙은 live 는 3초 묶음이 따로 나른다
    return hashlib.sha1(blob.encode("utf-8")).hexdigest()[:12]


# ── 쓰기 (data/console/ 만) ─────────────────────────────────────────────────

def _append_decision(rec):
    CON.mkdir(parents=True, exist_ok=True)
    rec.setdefault("at", fmt(now()))
    rec.setdefault("did", "d-" + now().strftime("%Y%m%dT%H%M%S") + "-" + hashlib.sha1(
        json.dumps(rec, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:6])
    with _lock, open(DECISIONS, "a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return rec


def post_item(title, by="수석 비서", detail="", link=None, sev="mid"):
    CON.mkdir(parents=True, exist_ok=True)
    with _lock:
        posts = load_posts()
        item = {"id": "p-" + now().strftime("%Y%m%dT%H%M%S") + "-" + hashlib.sha1(title.encode()).hexdigest()[:6],
                "title": title, "detail": detail, "by": by, "link": link, "sev": sev, "at": fmt(now())}
        posts.append(item)
        tmp = POSTS.with_suffix(".partial.json")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(posts, f, ensure_ascii=False, indent=1)
        os.replace(tmp, POSTS)
    return item


def summary_of(log, cid):
    lines = [x.strip() for x in log.replace("\r", "").split("\n") if x.strip()]
    if cid == "test":
        p = next((x for x in lines if x.startswith("# pass")), "")
        f = next((x for x in lines if x.startswith("# fail")), "")
        if p:
            return f"{p[2:]} · {f[2:]}"
    if cid == "bundle":
        hit = next((x for x in lines if x.startswith("첫 화면 JS")), "")
        if hit:
            return hit
    if cid == "lint":
        n = sum(1 for x in lines if re.search(r"error TS\d+", x))
        return f"타입 오류 {n}건" if n else "타입 오류 0"
    if cid == "golden":
        hit = [x for x in lines if re.match(r"^(quick|full) ", x)]
        if hit:
            return " · ".join(hit)
    return short(lines[-1] if lines else "", 200)


def run_check(cid):
    """검사 하나를 돌리고 결과를 data/console/checks.json 에 적는다. 세션이 쓰는 명령이다 — 화면은 이것을 부르지 않는다.
    끝 값은 검사의 끝 값 그대로."""
    cmd = next((c for i, _, c in CHECK_DEFS if i == cid), None)
    if not cmd:
        sys.exit(f"모르는 검사: {cid} (아는 것: {', '.join(i for i, _, _ in CHECK_DEFS)})")
    CON.mkdir(parents=True, exist_ok=True)
    (CON / "logs").mkdir(exist_ok=True)
    head = run(["git", "rev-parse", "--short", "HEAD"]).strip()
    dirty = bool(run(["git", "status", "--porcelain"]).strip())
    CHECK_MARK.write_text(cid, encoding="utf-8")
    t0 = time.time()
    try:
        p = subprocess.run(cmd, cwd=ROOT, shell=True, capture_output=True, stdin=subprocess.DEVNULL)
        log = p.stdout.decode("utf-8", "replace") + p.stderr.decode("utf-8", "replace")
        code = p.returncode
    finally:
        CHECK_MARK.unlink(missing_ok=True)
    (CON / "logs" / f"{cid}.log").write_text(log, encoding="utf-8")
    rec = {"at": now().isoformat(timespec="seconds"), "ok": code == 0, "code": code, "seconds": round(time.time() - t0),
           "summary": summary_of(log, cid), "head": head, "dirty": dirty}
    with _lock:
        allr = jread(CHECKS, {}) or {}
        allr[cid] = rec
        tmp = CHECKS.with_suffix(".partial.json")
        tmp.write_text(json.dumps(allr, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(tmp, CHECKS)
    print(f"{CHECK_NAME[cid]} {'통과' if code == 0 else '실패'} @ {head}{' (커밋 안 한 변경 있음)' if dirty else ''} — {rec['summary']} · {rec['seconds']}초")
    return code


# ── 서버 ────────────────────────────────────────────────────────────────────

class Handler(BaseHTTPRequestHandler):
    server_version = "WildCrownConsole/1"
    stopping = False

    def log_message(self, *a):
        pass

    def _host_ok(self):
        # DNS 재바인딩 막기: 남의 웹페이지가 localhost 이름을 빌려 이 서버를 부르지 못하게 Host 를 본다.
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("127.0.0.1", "localhost")

    def _send(self, code, body, ctype="application/json; charset=utf-8", cache=False):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        elif isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "max-age=300" if cache else "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def _events(self):
        """실시간 통로(SSE). 계약은 세 가지뿐이다 — 화면이 이것만 알면 된다:
          event: live   data: live_view()      3초마다 재서 바뀌었을 때만 (일하는 중 · 하위 작업자 · GPU)
          event: state  data: {"sig": "…"}     기록이 바뀌었을 때 — 화면이 /api/state 를 다시 받는다
          : ping                               15초마다 (끊김 감지)
        읽기 전용이고, 끊기면 화면은 60초 폴링으로 돌아간다."""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()

        def put(raw):
            self.wfile.write(raw.encode("utf-8"))
            self.wfile.flush()

        last_live = last_sig = None
        t_sig = t_ping = 0.0
        try:
            while not Handler.stopping:
                lv = live_view()
                key = re.sub(r'"age": \d+', '"age": 0', json.dumps(lv, ensure_ascii=False, sort_keys=True))
                if key != last_live:
                    put("event: live\ndata: " + json.dumps(lv, ensure_ascii=False) + "\n\n")
                    last_live = key
                if time.time() - t_sig >= 12:
                    t_sig = time.time()
                    sig = state_sig()
                    if last_sig and sig != last_sig:
                        put("event: state\ndata: " + json.dumps({"sig": sig}) + "\n\n")
                    last_sig = sig
                if time.time() - t_ping >= 15:
                    t_ping = time.time()
                    put(": ping\n\n")
                time.sleep(3)
        except (ConnectionError, OSError):
            # 화면을 닫았다 — 오류가 아니라 정상 종료다. 이 연결만 끝낸다.
            self.close_connection = True
            return

    def do_GET(self):
        if not self._host_ok():
            return self._send(403, {"error": "host"})
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/ping":
            return self._send(200, {"app": APP, "ver": CODE_VER, "pid": os.getpid()})
        if path in ("/", "/index.html"):
            return self._send(200, (UI / "index.html").read_bytes(), "text/html; charset=utf-8")
        if path.lstrip("/") in STATIC:
            name = path.lstrip("/")
            return self._send(200, (UI / name).read_bytes(), STATIC[name])
        if path == "/api/live":
            return self._send(200, live_view())
        if path == "/api/events":
            return self._events()
        if path == "/api/state":
            try:
                return self._send(200, collect())
            except Exception as e:  # 화면은 띄우고 무엇이 깨졌는지 보인다
                return self._send(500, {"error": f"{type(e).__name__}: {e}"})
        m = re.match(r"^/media/(.+)$", path)
        if m:
            # docs/qa 의 그림만. 경로를 풀어 본 뒤에도 그 안에 있어야 한다.
            f = (ROOT / urllib.parse.unquote(m.group(1))).resolve()
            if QA.resolve() in f.parents and f.suffix.lower() in MEDIA and f.is_file():
                return self._send(200, f.read_bytes(), MEDIA[f.suffix.lower()], cache=True)
            return self._send(404, {"error": "not found"})
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        # 사용자 정의 헤더를 요구하면 다른 출처의 페이지는 사전 요청(preflight)에서 막힌다 — 응답하지 않으므로.
        if not self._host_ok() or self.headers.get("X-Console") != "1":
            return self._send(403, {"error": "forbidden"})
        if urllib.parse.urlparse(self.path).path == "/api/shutdown":
            # 바로가기는 창 없이(pythonw) 띄우므로 끌 곳이 화면 버튼뿐이다.
            self._send(200, {"ok": True})
            Handler.stopping = True
            threading.Thread(target=self.httpd.shutdown, daemon=True).start()
            return
        if urllib.parse.urlparse(self.path).path != "/api/decision":
            return self._send(404, {"error": "not found"})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(min(n, 20000)).decode("utf-8"))
        except Exception:  # noqa: BLE001 — 읽지 못한 요청은 400 으로 돌려준다
            return self._send(400, {"error": "bad json"})
        action = body.get("action")
        if action not in ("approve", "fix") or not body.get("item"):
            return self._send(400, {"error": "action/item"})
        if action == "fix" and not str(body.get("comment") or "").strip():
            return self._send(400, {"error": "고쳐 줘에는 무엇을 고칠지 한 줄이 필요해요"})
        rec = _append_decision({"item": str(body["item"])[:200], "title": str(body.get("title") or "")[:300],
                                "action": action, "comment": str(body.get("comment") or "").strip()[:2000],
                                "by": "대표"})
        return self._send(200, {"ok": True, "decision": rec})


def code_version():
    """서버 · 화면 파일의 수정 시각과 크기로 만든 지문. 떠 있는 서버가 옛 코드인지 가린다."""
    parts = []
    for f in [Path(__file__).resolve(), *(UI / n for n in ("index.html", "office.js", "office.css", "org.json"))]:
        st = f.stat()
        parts.append(f"{f.name}:{int(st.st_mtime)}:{st.st_size}")
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:10]


CODE_VER = code_version()


def ping(port):
    """그 포트에 떠 있는 것의 /api/ping. 안 떠 있거나 우리 콘솔이 아니면 None."""
    import urllib.request
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/ping", timeout=3) as r:
            v = json.loads(r.read().decode("utf-8"))
    except (OSError, ValueError):     # 안 떠 있다(연결 거부) · 다른 서버가 JSON 이 아닌 것을 준다
        return None
    return v if isinstance(v, dict) and v.get("app") == APP else None


def already_running(port):
    """그 포트에 이미 이 콘솔이 떠 있나. /api/ping 의 app 이름까지 본다 — 다른 프로젝트의 콘솔을 자기로 착각하지 않게."""
    return ping(port) is not None


def stop_old(port):
    """떠 있는 콘솔에 「끄기」를 보내고 포트가 빌 때까지 기다린다(최대 8초). 껐으면 True."""
    import urllib.request
    req = urllib.request.Request(f"http://127.0.0.1:{port}/api/shutdown", data=b"{}", method="POST",
                                 headers={"X-Console": "1", "Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=3).read()
    except OSError as e:
        print(f"옛 콘솔에 끄기를 못 보냈어요: {e}")
        return False
    for _ in range(40):
        time.sleep(0.2)
        if ping(port) is None:
            return True
    return False


def serve(port, open_browser):
    """바탕화면 바로가기가 부르는 곳. 이미 떠 있으면: 같은 코드면 화면만 열고, 코드가 바뀌었으면 옛 서버를 끄고 새로 띄운다
    (예전에는 코드를 고친 뒤 「서버 끄기」를 눌러야 반영됐다)."""
    url = f"http://127.0.0.1:{port}/"
    old = ping(port)
    if old and old.get("ver") == CODE_VER:
        print(f"이미 떠 있어요: {url}")
        if open_browser:
            webbrowser.open(url)
        return
    if old and not stop_old(port):
        print(f"옛 콘솔(pid {old.get('pid')})을 끄지 못했어요 — 화면의 「서버 끄기」로 끈 뒤 다시 눌러 주세요")
        if open_browser:
            webbrowser.open(url)
        return
    if old:
        print(f"코드가 바뀌어 옛 콘솔을 끄고 새로 띄워요 ({old.get('ver')} → {CODE_VER})")
    httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    Handler.httpd = httpd
    print(f"WILD CROWN 운영 콘솔: {url}  (끄려면 Ctrl+C)")
    threading.Thread(target=lambda: collect(), daemon=True).start()   # 첫 화면이 기다리지 않게 미리 데워 둔다
    if open_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("콘솔을 껐어요")


def main(argv=None):
    for s in (sys.stdout, sys.stderr):
        if s is not None and hasattr(s, "reconfigure"):   # pythonw 는 stdout 이 없다(None)
            s.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="WILD CROWN 운영 콘솔")
    ap.add_argument("--port", type=int, default=int(os.environ.get("WILDCROWN_CONSOLE_PORT", "8766")))
    ap.add_argument("--open", action="store_true")
    sub = ap.add_subparsers(dest="cmd")
    p = sub.add_parser("post", help="결재함에 올리기")
    p.add_argument("title")
    p.add_argument("--by", default="수석 비서")
    p.add_argument("--detail", default="")
    p.add_argument("--link")
    p.add_argument("--sev", choices=["high", "mid", "low"], default="mid")
    sub.add_parser("inbox", help="대표 결정 중 안 닫은 것")
    rp = sub.add_parser("resolve", help="고쳐 줘를 규칙에 반영했다고 닫기")
    rp.add_argument("did")
    rp.add_argument("--note", required=True)
    cp = sub.add_parser("check", help="검사를 돌리고 결과를 기록")
    cp.add_argument("id")
    sub.add_parser("state", help="화면용 JSON 출력")
    a = ap.parse_args(argv)
    if a.cmd == "post":
        print(json.dumps(post_item(a.title, a.by, a.detail, a.link, a.sev), ensure_ascii=False, indent=1))
    elif a.cmd == "inbox":
        ds = load_decisions()
        fb = feedback_open(ds)
        print(f"규칙 반영 대기 「고쳐 줘」 {len(fb)}건")
        for d in fb:
            print(f"- {d['did']} [{d.get('at')}] {d.get('title')}\n    → {d.get('comment')}")
        recent = [d for d in ds if d.get("action") == "approve"][-10:]
        if recent:
            print(f"\n최근 승인·확인 {len(recent)}건")
            for d in recent:
                print(f"- [{d.get('at')}] {d.get('title')}" + (f" — {d['comment']}" if d.get("comment") else ""))
    elif a.cmd == "resolve":
        ds = load_decisions()
        if not any(d.get("did") == a.did and d.get("action") == "fix" for d in ds):
            sys.exit(f"그런 고쳐 줘 기록이 없어요: {a.did}")
        print(json.dumps(_append_decision({"action": "resolve", "resolves": a.did, "note": a.note, "by": "수석 비서",
                                           "title": next(d.get("title") for d in ds if d.get("did") == a.did)}),
                         ensure_ascii=False))
    elif a.cmd == "check":
        sys.exit(run_check(a.id))
    elif a.cmd == "state":
        print(json.dumps(collect(), ensure_ascii=False, indent=1))
    else:
        serve(a.port, a.open)


if __name__ == "__main__":
    main()
