/* 오피스 화면 — 조직도를 「방」으로 그린다. index.html 의 전역(S, esc, hm, ST, SEV, selRole, pickRole, go, apCard)을 쓴다.

   읽는 법 (화면 아래 범례와 같다)
     · 책상에 앉아 통통 튀는 사람 + 초록 말풍선 = 지금 일하는 중 (산출물·세션 기록이 방금 바뀜)
     · 책상에 가만히 앉은 사람               = 기록 정상, 지금은 대기
     · 노란 ? 말풍선                         = 확인할 것이 있음
     · 빨간 ! 말풍선                         = 막힘 — 눌러서 결재
     · 빈 책상 + 휴게실에 있는 사람           = 판정할 기록이 없고(기록만) 지금 일하지도 않음
   「정상」은 기록이 멀쩡하다는 뜻이지 일하고 있다는 뜻이 아니다 — 그래서 「일하는 중」을 따로 잰다(console.py live_view).
   역할을 늘리거나 옮기려면 console/org.json 만 고친다. 방 = 팀이다. */

let LIVE = {busy: {}, sessions: [], subagents: [], checking: null, gpu: {}};
let officeFilter = "all", sseOn = false, drawerFor = null;
const seenLog = new Set(); let logPrimed = false;

const ROOMS = [["office", ""], ["research", "① 조사 · 검토"], ["lounge", ""], ["planning", "② 개발"], ["production", "③ 제작"], ["ops", "④ 검증 · 관리"]];
const TEAMC = {office: "#22a35a", research: "#2f6fe4", planning: "#7c4ddb", production: "#d98614", ops: "#d64a41", ceo: "#4b5563", sub: "#7b8591"};
const SKIN = ["#f2c9a0", "#e0a877", "#c68958"], HAIR = ["#6b5a4e", "#5a3a22", "#8a8f98", "#b5651d"];
const BODY = ["...bbbb...", "..bbbbbb..", ".sbbbbbbs.", "..bbbbbb..", "..dd..dd..", "..dd..dd..", "..kk..kk.."];
const HEADS = [
  ["...hhhh...", "..hhhhhh..", "..hssssh..", "..sesses..", "..ssssss.."],
  [".hhhhhhhh.", ".hhsssshh.", ".hsessesh.", ".hssssssh.", "..ssssss.."],
  ["..bbbbbb..", ".bbbbbbbb.", "..ssssss..", "..sesses..", "..ssssss.."],
];
const CROWN = ["..y.yy.y..", "..yyyyyy..", "..hssssh..", "..sesses..", "..ssssss.."];
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/* 10×12 칸 픽셀 사람. 그림 파일 없이 코드로만 그린다(남의 스프라이트를 쓰지 않는다). */
function person(id, team) {
  const h = hash(id), rows = (team === "ceo" ? CROWN : HEADS[h % 3]).concat(BODY);
  const col = {h: HAIR[(h >>> 3) % 4], s: SKIN[(h >>> 6) % 3], e: "#1b1f24", b: TEAMC[team] || TEAMC.sub, d: "#3b4252", k: "#1b1f24", y: "#f5c542"};
  let out = "";
  rows.forEach((row, y) => { let x = 0; while (x < 10) { const c = row[x]; let w = 1; while (x + w < 10 && row[x + w] === c) w++;
    if (c !== ".") out += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${col[c]}"/>`; x += w; } });
  return `<svg viewBox="0 0 10 12" shape-rendering="crispEdges" aria-hidden="true">${out}</svg>`;
}

const allRoles = () => S.org.teams.flatMap(t => t.roles.map(r => ({...r, team: t.name, teamId: t.id})));
function modeOf(r) {
  const busy = r.id in (LIVE.busy || {}), st = r.status.state;
  if (st === "error") return "error";
  if (busy) return "busy";
  if (st === "warn") return "warn";
  return st === "idle" ? "away" : "desk";
}
const dimmed = m => (officeFilter === "issue" && m !== "error" && m !== "warn") || (officeFilter === "busy" && m !== "busy");

function seat(r) {
  const m = modeOf(r), busy = r.id in (LIVE.busy || {});
  const text = m === "busy" ? LIVE.busy[r.id] : (m === "error" || m === "warn") ? r.status.note : "";
  const bub = text ? `<span class="bub b-${m}" title="${esc(text)}">${esc(text)}</span>` : "";
  const mark = m === "error" ? '<i class="mark2 e">!</i>' : (r.status.state === "warn" ? '<i class="mark2 w">?</i>' : "");
  const tip = `${r.name} — ${ST[r.status.state]}${busy ? " · 일하는 중" : ""}${r.status.note ? " · " + r.status.note : ""}`;
  return `<button class="seat m-${m} ${m === "away" ? "away" : ""} ${selRole === r.id ? "sel" : ""} ${dimmed(m) ? "dim" : ""}" onclick="pickRole('${r.id}')" title="${esc(tip)}">
    ${bub}${mark}<span class="ppw" ${m === "away" ? "" : `data-pid="${r.id}"`}><span class="pp">${person(r.id, r.teamId)}</span></span>
    <span class="desk"><span class="mon">${esc(r.icon)}</span></span>
    <span class="nm"><i class="dot d-${r.status.state}"></i>${esc(r.name)}</span></button>`;
}

function roomHtml(t, step) {
  const roles = t.roles.map(r => ({...r, team: t.name, teamId: t.id}));
  const n = roles.filter(r => modeOf(r) === "busy").length, bad = roles.filter(r => ["error", "warn"].includes(modeOf(r)) || r.status.state === "warn").length;
  let extra = "";
  if (t.id === "office") {
    const P = W().length;
    extra = `<button class="seat m-${P ? "warn" : "desk"}" onclick="go('approvals')" title="대표 — 지시 · 결재 · 피드백">
      ${P ? `<span class="bub b-warn">결재 ${P}건이 기다려요</span><i class="mark2 w">?</i>` : ""}<span class="ppw"><span class="pp">${person("ceo", "ceo")}</span></span>
      <span class="desk"><span class="mon">♛</span></span><span class="nm">대표</span></button>`;
  }
  const subs = t.id === "office" && (LIVE.subagents || []).length
    ? `<div class="seats" style="min-height:0;margin-top:8px;justify-content:flex-start">${LIVE.subagents.slice(0, 6).map((a, i) =>
        `<div class="mini" title="하위 작업자 — ${esc(a.desc)} (${a.age}초 전 기록)"><span class="pp">${person("sub" + i + a.desc, "sub")}</span><span>${esc(a.desc)}</span></div>`).join("")}</div>
       <p class="rd2" style="margin-top:4px">↑ 수석 비서가 지금 부리는 하위 작업자 ${LIVE.subagents.length}명</p>` : "";
  return `<section class="room r-${t.id}"><h4>${esc(t.name)}${step ? `<span class="pill p-gray">${step}</span>` : ""}
      <span class="cnt">${n ? `일하는 중 ${n}` : ""}${n && bad ? " · " : ""}${bad ? `확인 ${bad}` : ""}</span></h4>
    <p class="rd2" title="${esc(t.does)}">${esc(t.does)}</p>
    <div class="seats">${extra}${roles.map(seat).join("")}</div>${subs}</section>`;
}

function loungeHtml() {
  const away = allRoles().filter(r => modeOf(r) === "away");
  const who = away.map(r => `<button class="rest ${selRole === r.id ? "sel" : ""} ${dimmed("away") ? "dim" : ""}" onclick="pickRole('${r.id}')" title="${esc(r.name)} — 판정할 기록이 없어요(기록만). ${esc(r.status.note || "")}">
      <span class="ppw" data-pid="${r.id}"><span class="pp">${person(r.id, r.teamId)}</span></span><span>${esc(r.name)}</span></button>`).join("");
  const ports = (S.system.ports || []).map(p => `<div><span class="pill ${p.open ? "p-green" : "p-gray"}">${p.open ? "켜짐" : "꺼짐"}</span><span class="t" title="127.0.0.1:${p.port}">${esc(p.label)}</span>
      <span class="m" style="font-size:12px;color:var(--ink3)">${p.port}</span></div>`).join("");
  return `<section class="room r-lounge"><h4>휴게실 <span class="cnt">${away.length ? away.length + "명 대기" : "비었어요"}</span></h4>
    <p class="rd2">판정할 기록이 없고 지금 일하지도 않는 역할 · 일이 생기면 자기 책상으로 가요</p>
    <div class="seats" style="min-height:92px"><div class="sofa">${who || '<span class="empty">모두 자리에 있어요</span>'}</div></div>
    <div class="autos"><div style="font-weight:700;font-size:12.5px">이 PC 에 떠 있는 서버</div>${ports || '<div class="empty">포트를 못 읽었어요</div>'}${LIVE.checking ? `<div><span class="pill p-green">지금</span><span class="t">검사(${esc(LIVE.checking)})가 도는 중이에요</span></div>` : ""}</div></section>`;
}

function jobChip(j) {
  const pips = S.stages.map(([k, lab]) => `<div class="pip s-${j.stages[k]}" title="${esc(lab)}"><i></i><span>${esc(lab)}</span></div>`).join("");
  const [who, what] = j.next || ["", ""];
  return `<div class="jobchip" onclick="go('line')" title="검사 줄에서 자세히"><div class="jt"><span class="pill p-violet">지금 커밋</span><b>${esc(j.title)}</b></div>
    <div class="pips">${pips}</div><div class="jn"><span class="pill ${who === "대표" ? "p-red" : who === "자동" ? "p-gray" : "p-green"}">${esc(who)}</span> ${esc(what)}</div></div>`;
}

function logHtml() {
  const rows = S.worklog.slice(0, 60).map(e => {
    const k = e.at + e.text, fresh = logPrimed && !seenLog.has(k); seenLog.add(k);
    const tone = e.tone === "ok" ? "ok" : (e.tone === "bad" || e.tone === "error") ? "bad" : e.tone === "warn" ? "warn" : "";
    return `<div class="${tone} ${fresh ? "new" : ""}" title="${esc(e.text)}"><time>[${hm(e.at)}]</time> <em>${esc(e.role)}</em> ${esc(e.text)}</div>`; }).join("");
  logPrimed = true;
  const now = (LIVE.sessions || []).map(x => `<div class="ok"><time>[지금]</time> <em>수석 비서</em> ${esc([x.tool, x.what].filter(Boolean).join(" · ") || "세션 작업 중")}</div>`).join("");
  return `<div class="tlog"><h5>업무 일지 — 실시간</h5>${now}${rows || "<div>기록이 없어요</div>"}</div>`;
}

function drawerHtml() {
  const r = allRoles().find(x => x.id === selRole); if (!r) { drawerFor = null; return ""; }
  const busy = (LIVE.busy || {})[r.id];
  const mine = S.pending.map((i, n) => [i, n]).filter(([i]) => (i.who || "").includes(r.name) || r.id === "chief");
  const logs = S.worklog.filter(e => e.role === r.name).slice(0, 6);
  const tone = {ok: "p-green", warn: "p-amber", error: "p-red", idle: "p-gray"}[r.status.state];
  const fresh = drawerFor !== r.id; drawerFor = r.id;   // 3초마다 다시 그려도 서랍이 다시 미끄러지지 않게
  return `<aside class="drawer ${fresh ? "in" : ""}" role="dialog" aria-label="${esc(r.name)}"><button class="x" onclick="pickRole('${r.id}')" aria-label="닫기">✕</button>
    <div class="hd"><span class="pp">${person(r.id, r.teamId)}</span><div><b>${esc(r.name)}</b><small>${esc(r.team)}</small></div></div>
    <div><span class="pill ${tone}">${ST[r.status.state]}</span> ${busy ? '<span class="pill p-green">지금 일하는 중</span>' : ""}</div>
    <h5>지금</h5><div>${esc(busy || r.status.note || "판정할 기록이 없어요")}</div>${busy && r.status.note ? `<div class="note" style="margin-top:4px">${esc(r.status.note)}</div>` : ""}
    <h5>이 역할</h5><dl><dt>누가</dt><dd>${esc(r.who)}</dd><dt>하는 일</dt><dd>${esc(r.does)}</dd>
      <dt>파일</dt><dd>${(r.where || []).map(w => `<code>${esc(w)}</code>`).join(" ")}</dd>${(r.skillState || []).length ? `<dt>쓰는 스킬</dt><dd>${r.skillState.map(s => `<code title="${s.ok ? ".claude/skills 에 설치됨" : "설치 안 됨"}">${esc(s.name)}${s.ok ? "" : " ✗"}</code>`).join(" ")}</dd>` : ""}<dt>마지막 활동</dt><dd>${esc(r.last ? hm(r.last) : "파일 기록으로는 확인 안 됨")}</dd></dl>
    <h5>이 역할이 올린 결재 ${mine.length}건</h5>${mine.map(([i, n]) => apCard(i, n)).join("") || '<div class="empty">없어요</div>'}
    <h5>최근 한 일</h5><div class="rows">${logs.map(e => `<div><span class="t" title="${esc(e.text)}">${esc(e.text)}</span><span class="m">${hm(e.at)}</span></div>`).join("") || '<div class="empty">일지에 기록이 없어요</div>'}</div></aside>`;
}

function office() {
  if (S.live && !sseOn && !LIVE._at) LIVE = S.live;
  const roles = allRoles(), c = {busy: 0, error: 0, warn: 0, away: 0, desk: 0};
  roles.forEach(r => c[modeOf(r)]++);
  const warnAll = roles.filter(r => r.status.state === "warn").length;
  const sys = c.error ? ["s-error", `막힌 곳 ${c.error}`] : warnAll ? ["s-warn", `확인할 곳 ${warnAll}`] : ["s-ok", "이상 없음"];
  const g = LIVE.gpu || {}, G = S.system.git || {};
  const byId = Object.fromEntries(S.org.teams.map(t => [t.id, t]));
  const jobs = S.jobs.filter(j => !j.done);
  const F = [["all", "전체"], ["issue", "확인할 곳만"], ["busy", "일하는 중만"]];
  return `<h1>오피스</h1><p class="sub">맡은 일 ${S.org.total}개가 지금 어떤 상태인지 한눈에 · 사람을 누르면 자세히 · ${hm(S.generated)} 기록 기준</p>
  <div class="hud"><span class="big ${sys[0]}">${sys[1]}</span>
    <span class="tile"><b class="g">${c.busy}</b> 일하는 중</span><span class="tile"><b>${c.desk + c.warn}</b> 자리 대기</span><span class="tile"><b>${c.away}</b> 휴게실</span>
    <span class="tile link ${W().length ? "hot" : ""}" onclick="go('approvals')"><b>${W().length}</b> 결재 대기${S.pending.length > W().length ? ` · 고치는 중 ${S.pending.length - W().length}` : ""} →</span>
    <span class="tile" title="GPU 메모리 · 사용률">GPU <b>${g.used != null ? (g.used / 1024).toFixed(1) : "?"}</b>/ ${g.total ? (g.total / 1024).toFixed(0) : "?"}GB${g.util != null ? ` · ${g.util}%` : ""}</span>
    <span class="tile" title="${esc(G.branch || "")}">안 올린 커밋 <b class="${G.ahead ? "am" : ""}">${G.ahead ?? "?"}</b> · 변경 <b>${G.dirty ?? "?"}</b></span>
    <span class="sp"></span><span class="conn ${sseOn ? "on" : ""}"><i></i>${sseOn ? "실시간" : "60초마다 갱신"}</span></div>
  ${jobs.length ? `<div class="jobline">${jobs.map(jobChip).join("")}</div>` : ""}
  <div class="filters">${F.map(([k, n]) => `<button class="${officeFilter === k ? "on" : ""}" onclick="officeFilter='${k}';render()">${n}</button>`).join("")}</div>
  <div class="floor">${ROOMS.map(([id, step]) => id === "lounge" ? loungeHtml() : byId[id] ? roomHtml(byId[id], step) : "").join("")}</div>
  <div class="legend" style="margin:12px 0 0"><span><i class="dot d-ok"></i>기록 정상</span><span><i class="dot d-warn"></i>확인 필요</span><span><i class="dot d-error"></i>막힘</span><span><i class="dot d-idle"></i>기록만(판정 없음)</span>
    <span>초록 말풍선 = 지금 일하는 중</span><span>빈 책상 = 휴게실에서 대기</span></div>
  <div class="dock">${logHtml()}<div class="card"><h3>결재 <span class="pill ${W().length ? "p-red" : "p-green"}">${W().length}건</span></h3>
    ${S.pending.map((i, n) => apCard(i, n)).join("") || '<div class="empty">결재할 것이 없어요</div>'}</div></div>${drawerHtml()}`;
}

/* 자리를 옮긴 사람은 걸어가듯 미끄러진다(FLIP): 다시 그리기 전 위치를 재 두었다가, 새 위치에서 옛 위치로 당겨 놓고 푼다. */
function officeSnap() {
  const m = {}; document.querySelectorAll(".ppw[data-pid]").forEach(el => { const b = el.getBoundingClientRect(); m[el.dataset.pid] = [b.left, b.top]; }); return m;
}
function officeMounted(snap) {
  if (!snap || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  document.querySelectorAll(".ppw[data-pid]").forEach(el => {
    const o = snap[el.dataset.pid]; if (!o) return; const b = el.getBoundingClientRect(), dx = o[0] - b.left, dy = o[1] - b.top;
    if (Math.abs(dx) + Math.abs(dy) < 6) return;
    el.style.cssText = `display:inline-block;position:relative;z-index:9;transform:translate(${dx}px,${dy}px)`;
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = "transform 1.1s cubic-bezier(.3,.7,.2,1)"; el.style.transform = ""; }));
  });
}

/* 실시간 통로. 끊기면 index.html 의 60초 폴링이 그대로 받친다. */
function officeConnect() {
  if (!window.EventSource) return;
  const es = new EventSource("/api/events");
  const typing = () => { const a = document.activeElement; return a && a.tagName === "TEXTAREA"; };
  es.onopen = () => { sseOn = true; };
  es.onerror = () => { if (sseOn) { sseOn = false; if (page === "office" && S && !typing()) render(); } };
  let ver = null;   // 바로가기가 서버를 새 코드로 갈아 띄우면 열려 있던 화면도 새 화면으로 바꾼다
  es.addEventListener("live", e => { LIVE = JSON.parse(e.data); LIVE._at = Date.now(); sseOn = true;
    if (LIVE.ver) { if (ver && ver !== LIVE.ver && !typing()) { location.reload(); return; } ver = LIVE.ver; } if (page === "office" && S && !typing()) render(); });
  es.addEventListener("state", () => load(false));
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && selRole && page === "office") pickRole(selRole); });
