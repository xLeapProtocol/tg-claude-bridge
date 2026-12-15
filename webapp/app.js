/* Claude Code — Telegram Mini App */
(() => {
"use strict";

const tg = window.Telegram?.WebApp;
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = (id) => `<svg><use href="#i-${id}"/></svg>`;
const haptic = (k = "light") => { try { k === "ok" ? tg.HapticFeedback.notificationOccurred("success") : k === "err" ? tg.HapticFeedback.notificationOccurred("error") : k === "sel" ? tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.impactOccurred(k); } catch {} };

/* ---------------- Telegram setup ---------------- */
const initData = tg?.initData || "";
if (tg) {
  tg.ready(); tg.expand();
  try { tg.disableVerticalSwipes(); } catch {}
  try { tg.setHeaderColor("bg_color"); tg.setBackgroundColor("bg_color"); } catch {}
  document.documentElement.classList.add(tg.colorScheme === "light" ? "light" : "dark");
  if (tg.initData) document.body.classList.add("tg");
  tg.onEvent?.("themeChanged", () => {
    document.documentElement.classList.toggle("light", tg.colorScheme === "light");
    document.documentElement.classList.toggle("dark", tg.colorScheme !== "light");
  });
}

/* Some Telegram themes pair a light button colour with white text: pick black or white
   for the bubble text from the actual accent colour so your messages always read. */
function fixAccentContrast() {
  const probe = el("div"); probe.style.color = "var(--accent)"; document.body.append(probe);
  const m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g); probe.remove();
  if (!m) return;
  const [r, g, b] = m.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  document.documentElement.style.setProperty("--accent-text", lum > 0.45 ? "#111111" : "#ffffff");
}
fixAccentContrast();
tg?.onEvent?.("themeChanged", fixAccentContrast);

async function api(path, opts = {}) {
  const headers = { Authorization: "tma " + initData, ...(opts.headers || {}) };
  let body = opts.body;
  if (body && !(body instanceof Blob) && typeof body !== "string") { body = JSON.stringify(body); headers["Content-Type"] = "application/json"; }
  const r = await fetch(path, { method: opts.method || (body ? "POST" : "GET"), headers, body, signal: opts.signal });
  if (r.status === 401) { lock("You are not on this bot's allowlist, or the session expired. Reopen the app from the bot."); throw new Error("unauthorized"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || `HTTP ${r.status}`); e.data = data; e.status = r.status; throw e; }
  return data;
}

function lock(msg) {
  $("#locked").hidden = false; $("#home").hidden = true; $("#chat").hidden = true;
  if (msg) $("#locked-msg").textContent = msg;
}

let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }

/* ---------------- helpers ---------------- */
function hue(s) { let h = 0; for (const c of s || "") h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; }
function avatarStyle(name) { const h = hue(name); return `background:linear-gradient(135deg,hsl(${h} 62% 58%),hsl(${(h + 28) % 360} 58% 44%))`; }
function ago(t) {
  const d = Date.now() / 1000 - t;
  if (d < 60) return "now"; if (d < 3600) return Math.floor(d / 60) + "m"; if (d < 86400) return Math.floor(d / 3600) + "h";
  const dt = new Date(t * 1000);
  if (d < 6 * 86400) return dt.toLocaleDateString(undefined, { weekday: "short" });
  return dt.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
const shortPath = (p) => (p || "").replace(/^\/home\/[^/]+/, "~");

marked.setOptions({ gfm: true, breaks: false });
function renderMd(text) {
  const html = DOMPurify.sanitize(marked.parse(text || ""), { ADD_ATTR: ["target"] });
  const wrap = el("div", "md", html);
  wrap.querySelectorAll("a").forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
  wrap.querySelectorAll("pre > code").forEach(code => {
    const pre = code.parentElement;
    const lang = (code.className.match(/language-(\S+)/) || [])[1] || "";
    try { if (window.hljs) (lang && hljs.getLanguage(lang)) ? hljs.highlightElement(code) : null; } catch {}
    const bar = el("div", "bar", `<span>${esc(lang || "code")}</span><button>${icon("copy")}Copy</button>`);
    bar.querySelector("button").onclick = () => copy(code.textContent);
    pre.prepend(bar);
  });
  return wrap;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); haptic("ok"); }
  catch { const t = el("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); toast("Copied"); }
}

/* authed images (uploads) */
const blobCache = new Map();
async function authedUrl(path) {
  if (blobCache.has(path)) return blobCache.get(path);
  const p = fetch("/api/file?path=" + encodeURIComponent(path), { headers: { Authorization: "tma " + initData } })
    .then(r => r.ok ? r.blob() : Promise.reject()).then(b => URL.createObjectURL(b));
  blobCache.set(path, p); return p;
}
function openViewer(src) { $("#viewer-img").src = src; $("#viewer").hidden = false; }
$("#viewer").onclick = () => $("#viewer").hidden = true;

/* ---------------- state ---------------- */
const S = {
  sessions: [], filter: "all", query: "", showHidden: false,
  chat: null,            // {id, cwd, info, items, running, draft:boolean}
  stream: null,          // AbortController
  live: null,            // live render state
  attachments: [],       // {name, path, url, uploading, isImage}
  lang: localStorage.getItem("dictLang") || "auto",
};

/* =================================================================
   HOME
   ================================================================= */
async function loadSessions(silent) {
  if (!silent && !S.sessions.length) $("#list").innerHTML = Array(7).fill('<div class="skel"></div>').join("");
  try {
    const d = await api("/api/sessions");
    S.sessions = d.sessions;
    renderHome();
  } catch (e) { if (e.message !== "unauthorized") toast("Could not load chats: " + e.message); }
}

function renderHome() {
  const all = S.sessions.filter(s => !s.hidden);
  const running = all.filter(s => s.running || s.active).length;
  $("#home-sub").textContent = `${all.length} chat${all.length === 1 ? "" : "s"}` + (running ? ` · ${running} working` : "");

  // filter chips: All, Working, Pinned, then projects by recency
  const projects = new Map();
  for (const s of all) { const p = projects.get(s.project) || { n: 0, t: 0 }; p.n++; p.t = Math.max(p.t, s.updated); projects.set(s.project, p); }
  const chips = [["all", "All", all.length]];
  if (running) chips.push(["running", "⚡ Working", running]);
  const live = all.filter(s => s.live).length; if (live) chips.push(["live", "🟢 Open now", live]);
  const desk = all.filter(s => s.source === "desktop").length; if (desk) chips.push(["desktop", "🖥 Desktop app", desk]);
  const term = all.filter(s => s.source === "terminal").length; if (term) chips.push(["terminal", "⌨ Terminal", term]);
  const pinned = all.filter(s => s.pinned).length; if (pinned) chips.push(["pinned", "📌 Pinned", pinned]);
  [...projects.entries()].sort((a, b) => b[1].t - a[1].t).forEach(([name, p]) => chips.push(["p:" + name, name, p.n]));
  const f = $("#filters"); f.innerHTML = "";
  for (const [key, label, n] of chips) {
    const c = el("button", "chip" + (S.filter === key ? " on" : ""), `${esc(label)} <span class="n">${n}</span>`);
    c.onclick = () => { S.filter = key; haptic("sel"); renderHome(); };
    f.append(c);
  }

  const q = S.query.toLowerCase();
  let list = S.sessions.filter(s => S.showHidden ? true : !s.hidden);
  if (S.filter === "running") list = list.filter(s => s.running || s.active);
  else if (S.filter === "live") list = list.filter(s => s.live);
  else if (S.filter === "terminal") list = list.filter(s => s.source === "terminal");
  else if (S.filter === "desktop") list = list.filter(s => s.source === "desktop");
  else if (S.filter === "pinned") list = list.filter(s => s.pinned);
  else if (S.filter.startsWith("p:")) list = list.filter(s => s.project === S.filter.slice(2));
  if (q) list = list.filter(s => (s.title + " " + s.preview + " " + s.project + " " + (s.cwd || "")).toLowerCase().includes(q));

  const box = $("#list"); box.innerHTML = "";
  if (!list.length) {
    box.innerHTML = `<div class="empty"><div class="big">💬</div>${q ? "Nothing matches your search." : "No chats yet.<br>Tap <b>New chat</b> to start one."}</div>`;
  }
  let lastGroup = null;
  for (const s of list) {
    const group = s.pinned ? "Pinned" : dayGroup(s.updated);
    if (group !== lastGroup && !q) { box.append(el("div", "section-label", group)); lastGroup = group; }
    box.append(rowEl(s));
  }
  const hiddenN = S.sessions.filter(s => s.hidden).length;
  if (hiddenN) {
    const b = el("button", "show-hidden", S.showHidden ? "Hide archived" : `Show archived (${hiddenN})`);
    b.onclick = () => { S.showHidden = !S.showHidden; renderHome(); };
    box.append(b);
  }
}
function dayGroup(t) {
  const d = new Date(t * 1000), now = new Date();
  const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : days < 31 ? "This month" : "Older";
}
function rowEl(s) {
  const r = el("div", "row");
  const where = { terminal: "⌨ Terminal", desktop: "🖥 Desktop", sdk: "⚙ SDK" }[s.live];
  const prev = s.running ? `<span class="preview working">working…</span>`
    : s.active ? `<span class="preview working">working in ${esc((s.live || "").replace("sdk", "another app"))}…</span>`
    : `<span class="preview">${s.last_role === "user" ? "<b>You:</b> " : ""}${esc(s.preview.replace(/[*_`#>|]+/g, ""))}</span>`;
  r.innerHTML = `
    <div class="avatar" style="${avatarStyle(s.project)}">${esc((s.project[0] || "?").toUpperCase())}${s.running || s.live ? `<span class="run${s.live && !s.running && !s.active ? " idle" : ""}"></span>` : ""}</div>
    <div class="body">
      <div class="l1">${s.pinned ? `<svg class="pin">${'<use href="#i-pin"/>'}</svg>` : ""}<span class="title">${esc(s.title)}</span><span class="time">${ago(s.updated)}</span></div>
      <div class="l2">${where ? `<span class="tag live">${where}</span>` : s.desktop ? `<span class="tag">🖥</span>` : ""}<span class="tag">${esc(s.project)}</span>${prev}${s.unread ? '<span class="unread"></span>' : ""}</div>
    </div>`;
  if (s.hidden) r.style.opacity = .55;
  longPress(r, () => chatActions(s), () => openChat(s.id));
  return r;
}
function longPress(node, onLong, onTap) {
  let t, fired = false, sx, sy;
  node.addEventListener("pointerdown", e => { fired = false; sx = e.clientX; sy = e.clientY; t = setTimeout(() => { fired = true; haptic("medium"); onLong(); }, 480); });
  node.addEventListener("pointermove", e => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) clearTimeout(t); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => node.addEventListener(ev, () => clearTimeout(t)));
  node.addEventListener("click", () => { if (!fired) onTap(); });
  node.addEventListener("contextmenu", e => { e.preventDefault(); if (!fired) { fired = true; onLong(); } });
}

$("#search").addEventListener("input", e => { S.query = e.target.value; renderHome(); });
$("#btn-new").onclick = () => { haptic(); newChatSheet(); };
$("#btn-usage").onclick = () => { haptic(); usageSheet(); };

/* ---------------- sheets ---------------- */
function sheet(build) {
  const body = $("#sheet-body"); body.innerHTML = ""; build(body);
  $("#sheet-wrap").hidden = false;
  $("#sheet").scrollTop = 0;
  updateBackButton();
}
function closeSheet() { $("#sheet-wrap").hidden = true; updateBackButton(); }
$("#sheet-bg").onclick = closeSheet;
function opt(iconId, title, sub, onClick, extra = "") {
  const b = el("button", "opt" + (extra ? " " + extra : ""),
    `<span class="oi">${icon(iconId)}</span><span class="ot"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>`);
  b.onclick = () => { haptic("sel"); onClick(); };
  return b;
}

function chatActions(s) {
  sheet(b => {
    b.append(el("h2", "", esc(s.title)));
    b.append(el("p", "lead", esc(shortPath(s.cwd))));
    b.append(opt("pin", s.pinned ? "Unpin" : "Pin to top", "", async () => { await setMeta(s.id, { pinned: !s.pinned }); closeSheet(); }));
    b.append(opt("file", "Rename", "", () => renameSheet(s)));
    b.append(opt("copy", "Copy session id", "claude --resume " + s.id, () => { copy(s.id); closeSheet(); }));
    b.append(opt("folder", s.hidden ? "Unarchive" : "Archive", "Hide from the list (nothing is deleted)", async () => { await setMeta(s.id, { hidden: !s.hidden }); closeSheet(); }));
    deleteOpts(b, s);
  });
}
function deleteOpts(b, s) {
  b.append(opt("trash", "Delete chat", "History goes to the trash on the PC for 30 days", () => deleteChat(s, false), "danger"));
  if (s.scratch) b.append(opt("trash", "Delete chat + scratch folder", "Also bins the files Claude made in it", () => deleteChat(s, true), "danger"));
}
async function deleteChat(s, folder) {
  const name = s.title || "this chat";
  const msg = `Delete “${name}”?\n\n` + (folder ? "The chat history and its scratch folder go" : "The chat history goes") +
    " to the trash on your PC (kept 30 days). The Claude desktop app may still list it.";
  if (!(await confirmBox(msg))) return;
  let r;
  try {
    r = await api(`/api/sessions/${s.id}/delete`, { body: { folder } });
  } catch (e) { haptic("err"); return toast(e.message); }
  haptic("ok"); closeSheet();
  if (S.chat?.id === s.id) closeChat();
  await loadSessions(true);
  toast(folder && !r.folder ? "Chat moved to trash; folder kept (another chat uses it)" : "Moved to trash");
}
async function setMeta(id, meta) {
  await api(`/api/sessions/${id}/meta`, { body: meta });
  await loadSessions(true);
  if (S.chat?.id === id) { S.chat.info = S.sessions.find(x => x.id === id) || S.chat.info; renderChatHead(); }
}
function renameSheet(s) {
  sheet(b => {
    b.append(el("h2", "", "Rename chat"));
    const inp = el("input", "textin"); inp.value = s.title; b.append(inp);
    const go = el("button", "primary", "Save"); b.append(go);
    go.onclick = async () => { await setMeta(s.id, { title: inp.value.trim() }); closeSheet(); haptic("ok"); };
    setTimeout(() => inp.focus(), 250);
  });
}

async function newChatSheet() {
  sheet(async b => {
    b.append(el("h2", "", "New chat"));
    b.append(el("p", "lead", "Pick the folder Claude should work in."));
    const list = el("div"); list.innerHTML = '<div class="skel"></div><div class="skel"></div>'; b.append(list);
    try {
      const d = await api("/api/projects");
      list.innerHTML = "";
      list.append(opt("folder", "Browse folders…", "Any folder on this machine", () => browseSheet(d.home)));
      list.append(opt("folder", "Home", d.home, () => startDraft(d.home)));
      for (const p of d.projects.slice(0, 12)) {
        const o = opt("folder", p.name, p.cwd, () => startDraft(p.cwd));
        o.querySelector(".oi").innerHTML = `<span style="font-weight:700;color:#fff">${esc(p.name[0]?.toUpperCase() || "?")}</span>`;
        o.querySelector(".oi").style.cssText = avatarStyle(p.name);
        o.append(el("span", "cnt", p.count));
        list.append(o);
      }
    } catch (e) { list.innerHTML = `<div class="note">${esc(e.message)}</div>`; }
  });
}
async function browseSheet(path) {
  let d;
  try { d = await api("/api/dirs?path=" + encodeURIComponent(path)); } catch (e) { return toast(e.message); }
  sheet(b => {
    b.append(el("h2", "", "Choose folder"));
    b.append(el("div", "crumbs", esc(d.path) + (d.git ? "  · git" : "")));
    const use = el("button", "primary", "Use this folder"); use.style.marginTop = "4px"; use.style.marginBottom = "8px";
    use.onclick = () => startDraft(d.path); b.append(use);
    if (d.parent) b.append(opt("back", "..", d.parent, () => browseSheet(d.parent)));
    for (const n of d.dirs) b.append(opt("folder", n, "", () => browseSheet(d.path.replace(/\/$/, "") + "/" + n)));
    if (!d.dirs.length) b.append(el("p", "lead", "No subfolders."));
  });
}

async function usageSheet() {
  sheet(async b => {
    b.append(el("h2", "", "Usage"));
    const box = el("div"); box.innerHTML = '<div class="skel"></div><div class="skel"></div>'; b.append(box);
    try {
      const d = await api("/api/usage");
      box.innerHTML = "";
      if (d.quota?.windows?.length) {
        for (const w of d.quota.windows) {
          const used = Math.round(w.used), cls = used >= 85 ? "hi" : used >= 60 ? "mid" : "";
          const reset = w.resets_at ? new Date(w.resets_at).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "";
          box.append(el("div", "meter", `<div class="top"><b>${esc(w.label)}</b><span>${100 - used}% left${reset ? " · resets " + esc(reset) : ""}</span></div>
            <div class="track"><div class="fill ${cls}" style="width:${Math.min(100, used)}%"></div></div>`));
        }
      } else box.append(el("div", "note", "Subscription limits unavailable: " + esc(d.quota_error || "unknown")));
      box.append(el("div", "stats", `<div class="stat"><b>${d.spent.runs}</b><span>turns from this app</span></div>
        <div class="stat"><b>$${d.spent.cost_usd.toFixed(2)}</b><span>est. API-equivalent cost</span></div>`));
    } catch (e) { box.innerHTML = `<div class="note">${esc(e.message)}</div>`; }
  });
}

/* =================================================================
   CHAT
   ================================================================= */
function show(view) {
  const home = $("#home"), chat = $("#chat");
  if (view === "chat") { home.hidden = true; chat.hidden = false; chat.classList.remove("enter"); void chat.offsetWidth; chat.classList.add("enter"); }
  else { chat.hidden = true; home.hidden = false; home.classList.remove("enter-back"); void home.offsetWidth; home.classList.add("enter-back"); }
  updateBackButton();
}
function updateBackButton() {
  if (!tg?.BackButton) return;
  (!$("#sheet-wrap").hidden || !$("#chat").hidden) ? tg.BackButton.show() : tg.BackButton.hide();
}
function goBack() {
  if (!$("#viewer").hidden) return $("#viewer").hidden = true;
  if (!$("#sheet-wrap").hidden) return closeSheet();
  if (!$("#chat").hidden) { closeChat(); }
}
tg?.BackButton?.onClick(goBack);
$("#btn-back").onclick = goBack;

function closeChat() {
  stopStream(); clearTimeout(followT); S.chat = null; S.live = null; $("#live-banner").hidden = true;
  show("home"); loadSessions(true);
}

function startDraft(cwd) {
  closeSheet();
  S.chat = { id: null, cwd, info: { title: "New chat", project: cwd.split("/").filter(Boolean).pop() || "/", cwd }, items: [], running: false, draft: true };
  S.attachments = []; renderAttachments();
  clearTimeout(followT);
  show("chat"); renderChatHead(); renderMessages(); updateComposer(); renderLiveBanner();
  setTimeout(() => $("#input").focus(), 300);
}

async function openChat(id) {
  stopStream();
  S.attachments = []; renderAttachments();
  const s = S.sessions.find(x => x.id === id);
  S.chat = { id, cwd: s?.cwd, info: s || { title: "Chat", project: "" }, items: [], running: !!s?.running, total: 0, limit: 300 };
  show("chat"); renderChatHead();
  $("#msgs").innerHTML = '<div class="skel" style="height:60px;width:70%;margin-left:auto"></div><div class="skel" style="height:120px"></div><div class="skel" style="height:44px;width:50%;margin-left:auto"></div>';
  await reloadChat(true);
}

async function reloadChat(scroll) {
  const c = S.chat; if (!c?.id) return;
  let d;
  try { d = await api(`/api/sessions/${c.id}?limit=${c.limit || 300}`); }
  catch (e) { $("#msgs").innerHTML = `<div class="chat-empty">${esc(e.message)}</div>`; return; }
  if (S.chat !== c) return;
  const stick = scroll || nearBottom();
  Object.assign(c, { items: d.items, total: d.total, running: d.running, cwd: d.cwd || c.cwd, info: d.info || c.info, mtime: d.mtime });
  renderChatHead(); renderMessages(); updateComposer(); renderLiveBanner();
  if (stick) scrollBottom(true);
  if (d.running) startStream(d.seq);
  followLive();
}

/* A session open in a terminal / the desktop app: re-read its transcript as it grows. */
let followT = null;
function followLive() {
  clearTimeout(followT);
  const c = S.chat;
  if (!c?.id || !c.info?.live) return;
  followT = setTimeout(async () => {
    if (S.chat !== c) return;
    if (!c.running && document.visibilityState === "visible") {
      try {
        const d = await api(`/api/sessions/${c.id}?limit=${c.limit || 300}&if_changed=${c.mtime || 0}`);
        if (S.chat !== c) return;
        if (!d.unchanged) {
          const stick = nearBottom(200);
          Object.assign(c, { items: d.items, total: d.total, info: d.info || c.info, mtime: d.mtime });
          renderMessages(); renderLiveBanner();
          if (stick) scrollBottom();
        }
      } catch {}
    }
    followLive();
  }, 2500);
}
function renderLiveBanner() {
  const c = S.chat, b = $("#live-banner");
  if (!c?.info?.live) { b.hidden = true; return; }
  const where = { terminal: "a terminal", desktop: "the Claude desktop app", sdk: "another app" }[c.info.live];
  b.hidden = false;
  b.innerHTML = `<span class="live-dot${c.info.active ? "" : " idle"}"></span><span>${c.info.active ? "Claude is working" : "Open"} in ${where} — this view updates live.
    What you send here is saved to the same chat; that window shows it once you reopen the chat there.</span>`;
}

function renderChatHead() {
  const c = S.chat; if (!c) return;
  $("#chat-title").textContent = c.info?.title || "Chat";
  const sub = [c.info?.project, c.info?.branch ? "⎇ " + c.info.branch : null].filter(Boolean).join(" · ");
  $("#chat-sub").textContent = sub || shortPath(c.cwd);
}
$("#btn-chat-more").onclick = () => {
  const c = S.chat; if (!c) return;
  if (!c.id) return toast(shortPath(c.cwd));
  const s = S.sessions.find(x => x.id === c.id) || { ...c.info, id: c.id };
  sheet(b => {
    b.append(el("h2", "", esc(s.title || "Chat")));
    b.append(el("p", "lead", esc(shortPath(c.cwd))));
    b.append(opt("pin", s.pinned ? "Unpin" : "Pin to top", "", async () => { await setMeta(c.id, { pinned: !s.pinned }); closeSheet(); }));
    b.append(opt("file", "Rename", "", () => renameSheet(s)));
    b.append(opt("copy", "Copy resume command", `cd ${shortPath(c.cwd)} && claude --resume ${c.id}`, () => { copy(`cd ${c.cwd} && claude --resume ${c.id}`); closeSheet(); }));
    b.append(opt("plus", "New chat in this folder", "", () => startDraft(c.cwd)));
    b.append(opt("folder", s.hidden ? "Unarchive" : "Archive", "", async () => { await setMeta(c.id, { hidden: !s.hidden }); closeSheet(); }));
    deleteOpts(b, s);
  });
};

/* ---------- message rendering ---------- */
const TOOL_ICONS = { Read: "📖", Write: "📝", Edit: "✏️", MultiEdit: "✏️", Bash: "💻", Grep: "🔎", Glob: "🔎", Agent: "🤖", Task: "🤖",
  WebFetch: "🌐", WebSearch: "🌐", TodoWrite: "✅", NotebookEdit: "📓" };
const ATTACH_RE = /^\[Attached(?: image)?: (\/[^\]]+)\](?: \(look at it with the Read tool\))?$/;
const VOICE_RE = /^\[Voice transcript: .*\]$/;

function userMsgEl(text, opts = {}) {
  const lines = String(text).split("\n");
  const files = [], rest = [];
  for (const ln of lines) { const m = ln.match(ATTACH_RE); if (m) files.push(m[1]); else if (!VOICE_RE.test(ln)) rest.push(ln); }
  const wrap = el("div", "msg user");
  if (files.length) {
    const th = el("div", "thumbs");
    for (const f of files) {
      const name = f.split("/").pop().replace(/^\d{8}-\d{6}-[0-9a-f]{6}-/, "");
      if (/\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(f)) {
        const img = el("img"); img.alt = name; th.append(img);
        authedUrl(f).then(u => { img.src = u; img.onclick = () => openViewer(u); }).catch(() => { img.replaceWith(el("div", "file", icon("image") + esc(name))); });
      } else th.append(el("div", "file", icon("file") + esc(name)));
    }
    wrap.append(th);
  }
  const t = rest.join("\n").trim();
  if (t) { const b = el("div", "bubble" + (opts.queued ? " queued" : "") + (t.startsWith("$ ") ? " cmd" : "")); b.textContent = t; wrap.append(b); }
  if (opts.queued) wrap.append(el("div", "meta", "queued — sends after the current turn"));
  return wrap;
}
function assistantEl(text, cont) {
  const w = el("div", "msg assistant" + (cont ? " cont" : ""));
  w.append(el("div", "av", icon("spark")));
  w.append(renderMd(text));
  return w;
}
function stepsEl() {
  const d = el("details", "steps");
  d.innerHTML = `<summary><span class="spin" hidden></span><span class="names"></span><svg class="chev"><use href="#i-chev"/></svg></summary>`;
  d._tools = [];
  return d;
}
function addStep(group, t) {
  const s = el("details", "step");
  s.innerHTML = `<summary><span class="ic">${TOOL_ICONS[t.name] || "🔧"}</span><span class="nm">${esc(t.name.replace(/^mcp__\w+?__/, ""))}</span>
    <span class="sm">${esc(t.summary || "")}</span><span class="st"></span></summary>`;
  s.addEventListener("toggle", () => {
    if (!s.open || s._filled) return; s._filled = true;
    if (t.detail) s.append(el("pre", "", esc(t.detail)));
    if (t.output != null) s.append(el("pre", "out", esc(t.output || "(no output)")));
  }, { once: false });
  s._t = t;
  group.append(s); group._tools.push(t);
  setStepStatus(s, t);
  refreshSteps(group);
  return s;
}
function setStepStatus(s, t) {
  const st = s.querySelector(".st");
  if (t.output == null && t.live) st.innerHTML = '<span class="spin" style="display:block;width:14px;height:14px;border-radius:50%;border:2px solid var(--hint);border-top-color:transparent;animation:spin .8s linear infinite"></span>';
  else st.innerHTML = t.error ? `<svg class="st err"><use href="#i-x"/></svg>` : `<svg class="st ok"><use href="#i-check"/></svg>`;
  if (s._filled && t.output != null && !s.querySelector("pre.out")) s.append(el("pre", "out", esc(t.output || "(no output)")));
}
function refreshSteps(group) {
  const ts = group._tools, n = ts.length;
  const counts = {}; ts.forEach(t => { const k = t.name.replace(/^mcp__\w+?__/, ""); counts[k] = (counts[k] || 0) + 1; });
  const names = Object.entries(counts).map(([k, v]) => v > 1 ? `${k} ×${v}` : k).join(", ");
  const busy = ts.some(t => t.live && t.output == null);
  const errs = ts.filter(t => t.error).length;
  group.querySelector(".names").textContent = `${n} step${n > 1 ? "s" : ""} · ${names}${errs ? ` · ${errs} failed` : ""}`;
  group.querySelector(".spin").hidden = !busy;
}

function renderMessages() {
  const box = $("#msgs");
  const c = S.chat;
  // Refreshes (live-follow, end of a turn) swap the content in one go: no fade-in,
  // and the reader keeps their place and any steps they opened.
  const refresh = box.childElementCount > 0 && !box.querySelector(".skel");
  const stick = nearBottom(160), top = box.scrollTop;
  const openSteps = new Set([...box.querySelectorAll("details.step[open]")].map(d => d.dataset.id));
  const openGroups = new Set([...box.querySelectorAll("details.steps[open]")].map(d => d.dataset.first));
  box.innerHTML = "";
  box.classList.toggle("quiet", refresh);
  if (!c.items.length && !c.running) {
    box.append(el("div", "chat-empty", `<div class="logo">${icon("spark")}</div><h2>${c.draft ? "New chat" : "Empty chat"}</h2>
      <div>Claude will work in</div><div class="path">${esc(shortPath(c.cwd))}</div>`));
    renderSuggest(); return;
  }
  if (c.total > c.items.length) {
    const b = el("button", "load-more", `Show earlier messages (${c.total - c.items.length})`);
    b.onclick = () => { c.limit = (c.limit || 300) + 500; const h = box.scrollHeight; reloadChat(false).then(() => box.scrollTop = box.scrollHeight - h); };
    box.append(b);
  }
  let group = null, prevRole = null;
  for (const it of c.items) {
    if (it.role === "tool") {
      if (!group) { group = stepsEl(); group.dataset.first = it.id; group.open = openGroups.has(it.id); box.append(group); }
      const st = addStep(group, it); st.dataset.id = it.id;
      if (openSteps.has(it.id)) st.open = true;
      prevRole = "tool"; continue;
    }
    group = null;
    if (it.role === "user") box.append(userMsgEl(it.text));
    else box.append(assistantEl(it.text, prevRole === "assistant" || prevRole === "tool"));
    prevRole = it.role;
  }
  renderSuggest();
  if (refresh) {
    if (stick) box.scrollTop = box.scrollHeight; else box.scrollTop = top;
    requestAnimationFrame(() => box.classList.remove("quiet"));
  }
}

/* ---------- live streaming ---------- */
function stopStream() { S.stream?.abort(); S.stream = null; }

async function startStream(after) {
  stopStream();
  const c = S.chat; if (!c?.id) return;
  const ctl = new AbortController(); S.stream = ctl;
  S.live = { text: null, textNode: null, group: null, steps: {} };
  setStatus("Working…");
  let seq = after;
  while (!ctl.signal.aborted && S.chat === c) {
    try {
      const r = await fetch(`/api/sessions/${c.id}/stream?after=${seq}`, { headers: { Authorization: "tma " + initData }, signal: ctl.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = "", idle = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const line = chunk.split("\n").find(l => l.startsWith("data: "));
          if (!line) continue;
          const ev = JSON.parse(line.slice(6));
          if (ev.seq != null) seq = ev.seq + 1;
          if (ev.type === "idle") { idle = true; break; }
          onEvent(ev);
        }
        if (idle) break;
      }
      if (idle) break;
    } catch (e) {
      if (ctl.signal.aborted) return;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
  if (S.stream === ctl) { S.stream = null; }
  if (S.chat === c && !ctl.signal.aborted) {
    c.running = false; setStatus(null);
    await reloadChat(false);
    loadSessions(true);
  }
}

function liveTextEl() {
  const L = S.live;
  if (!L.textNode) {
    const last = $("#msgs").lastElementChild;
    const cont = last && (last.classList.contains("assistant") || last.classList.contains("steps"));
    L.textNode = assistantEl("", cont); L.text = "";
    L.textNode.querySelector(".md").classList.add("cursor");
    $("#msgs").append(L.textNode); L.group = null;
  }
  return L.textNode;
}
let mdTimer = null;
function paintLiveText(final) {
  const L = S.live; if (!L?.textNode) return;
  const stick = nearBottom();
  const md = renderMd(L.text); if (!final) md.classList.add("cursor");
  L.textNode.querySelector(".md").replaceWith(md);
  if (stick) scrollBottom();
}

function onEvent(ev) {
  const L = S.live, box = $("#msgs");
  box.querySelector(".chat-empty")?.remove();
  switch (ev.type) {
    case "start": setStatus("Working…"); box.querySelectorAll(".bubble.queued").forEach((b, i) => { if (i === 0) { b.classList.remove("queued"); b.parentElement.querySelector(".meta")?.remove(); } }); break;
    case "thinking": setStatus("Thinking…"); break;
    case "waiting": setStatus(ev.text); break;
    case "delta":
      liveTextEl(); L.text += ev.text; setStatus("Writing…");
      if (!mdTimer) mdTimer = setTimeout(() => { mdTimer = null; paintLiveText(false); }, 80);
      break;
    case "text":
      liveTextEl(); L.text = ev.text; clearTimeout(mdTimer); mdTimer = null; paintLiveText(true); L.textNode = null; break;
    case "tool": {
      if (L.textNode) { clearTimeout(mdTimer); mdTimer = null; paintLiveText(true); L.textNode = null; }
      if (!L.group || box.lastElementChild !== L.group) { L.group = stepsEl(); box.append(L.group); }
      const t = { ...ev, live: true, output: null };
      L.steps[ev.id] = addStep(L.group, t);
      setStatus(`${ev.name.replace(/^mcp__\w+?__/, "")} ${ev.summary || ""}`);
      if (nearBottom(200)) scrollBottom();
      break;
    }
    case "tool_result": {
      const s = L.steps[ev.id]; if (!s) break;
      s._t.output = ev.output; s._t.error = ev.error; setStepStatus(s, s._t); refreshSteps(s.parentElement); break;
    }
    case "error": box.append(el("div", "errcard", esc(ev.text))); haptic("err"); scrollBottom(); break;
    case "done": {
      const bits = [];
      if (ev.stopped) bits.push("stopped");
      if (ev.duration) bits.push(Math.round(ev.duration) + "s");
      if (ev.cost) bits.push("$" + ev.cost.toFixed(3));
      if (bits.length) box.append(el("div", "turnmeta", bits.join(" · ")));
      if (!ev.error && !ev.stopped) haptic("ok");
      break;
    }
    case "queued": break;
  }
}

function setStatus(text) {
  const st = $("#status");
  if (!text) { st.hidden = true; S.chat && (S.chat.running = false); updateComposer(); return; }
  st.hidden = false; $("#status-text").textContent = text;
  if (S.chat) S.chat.running = true;
  updateComposer();
}
$("#btn-stop").onclick = async () => {
  const c = S.chat; if (!c?.id) return;
  haptic("medium");
  try { await api(`/api/sessions/${c.id}/stop`, { body: {} }); toast("Stopping…"); } catch (e) { toast(e.message); }
};

/* ---------- scrolling ---------- */
function nearBottom(px = 120) { const m = $("#msgs"); return m.scrollHeight - m.scrollTop - m.clientHeight < px; }
function scrollBottom(instant) { const m = $("#msgs"); m.scrollTo({ top: m.scrollHeight, behavior: instant ? "auto" : "smooth" }); }
$("#msgs").addEventListener("scroll", () => { $("#to-bottom").hidden = nearBottom(300); }, { passive: true });
$("#to-bottom").onclick = () => scrollBottom();

/* ---------- composer ---------- */
const input = $("#input");
function autosize() { input.style.height = "auto"; input.style.height = Math.min(160, input.scrollHeight) + "px"; }
input.addEventListener("input", () => { autosize(); updateComposer(); });
input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !("ontouchstart" in window)) { e.preventDefault(); send(); } });
input.addEventListener("paste", e => {
  const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); files.forEach(uploadFile); }
});

function hasContent() { return input.value.trim() || S.attachments.some(a => a.path); }
function updateComposer() {
  const btn = $("#btn-send");
  const uploading = S.attachments.some(a => a.uploading);
  if (hasContent()) { btn.innerHTML = icon("send"); btn.classList.remove("mic"); btn.setAttribute("aria-label", "Send"); }
  else { btn.innerHTML = icon("mic"); btn.classList.add("mic"); btn.setAttribute("aria-label", "Dictate"); }
  btn.disabled = uploading;
  btn.style.opacity = uploading ? .5 : 1;
  $("#lang-btn").textContent = S.lang.toUpperCase();
  $("#rec-lang").textContent = S.lang.toUpperCase();
  $("#lang-btn").hidden = !!input.value;
  renderSuggest();
}
function renderSuggest() {
  const box = $("#suggest"); box.innerHTML = "";
  const c = S.chat; if (!c || c.running || c.info?.active || input.value || S.attachments.length) return;
  const list = c.items?.length ? ["Continue", "Summarize where we are", "What should we do next?", "Run the tests"]
    : ["Explain this project", "What changed recently? (git log)", "Find TODOs and bugs"];
  for (const s of list) { const b = el("button", "", esc(s)); b.onclick = () => { input.value = s; autosize(); updateComposer(); input.focus(); }; box.append(b); }
}

$("#btn-send").onclick = () => { if (hasContent()) send(); else startRecording(); };

async function send() {
  const c = S.chat; if (!c) return;
  if (S.attachments.some(a => a.uploading)) return toast("Wait for uploads to finish");
  const text = input.value.trim();
  const files = S.attachments.filter(a => a.path).map(a => a.path);
  if (!text && !files.length) return;
  haptic("medium");
  input.value = ""; autosize();
  const sentAtt = S.attachments; S.attachments = []; renderAttachments(); updateComposer();

  // optimistic bubble
  const echo = [...files.map(f => `[Attached: ${f}]`), text].filter(Boolean).join("\n");
  $("#msgs").querySelector(".chat-empty")?.remove();
  $("#msgs").append(userMsgEl(echo, { queued: c.running }));
  scrollBottom();

  try {
    if (!c.id) {
      const d = await api("/api/sessions", { body: { cwd: c.cwd, text, files } });
      c.id = d.id; c.draft = false; c.info.title = text.slice(0, 80) || "New chat";
      renderChatHead();
      startStream(0);
    } else {
      const wasRunning = c.running && S.stream;
      const d = await api(`/api/sessions/${c.id}/send`, { body: { text, files, force: true } });
      if (!wasRunning) startStream(d.seq);
    }
  } catch (e) {
    if (e.message === "cancelled") {
      $("#msgs").lastElementChild?.remove();
      input.value = text; autosize(); S.attachments = sentAtt; renderAttachments(); updateComposer(); return;
    }
    toast("Send failed: " + e.message); haptic("err");
    input.value = text; autosize(); S.attachments = sentAtt; renderAttachments(); updateComposer();
  }
}

function confirmBox(msg) {
  return new Promise(res => {
    if (tg?.showConfirm && tg.isVersionAtLeast?.("6.2")) { try { return tg.showConfirm(msg, ok => res(!!ok)); } catch {} }
    res(window.confirm(msg));
  });
}

/* ---------- attachments ---------- */
$("#btn-attach").onclick = () => {
  haptic();
  sheet(b => {
    b.append(el("h2", "", "Attach"));
    b.append(el("p", "lead", "Claude can see photos and screenshots, and read any file you send."));
    const g = el("div", "grid3");
    const tile = (ic, label, inputSel) => { const t = el("button", "tile", icon(ic) + esc(label)); t.onclick = () => { closeSheet(); $(inputSel).click(); }; return t; };
    g.append(tile("camera", "Camera", "#f-camera"), tile("image", "Photos", "#f-photo"), tile("file", "File", "#f-file"));
    b.append(g);
  });
};
["#f-camera", "#f-photo", "#f-file"].forEach(sel => $(sel).addEventListener("change", e => { [...e.target.files].forEach(uploadFile); e.target.value = ""; }));

async function downscale(file) {
  // Phone photos are huge; ~2000px is plenty for Claude to read them.
  if (!/^image\/(jpeg|png|webp|heic)/.test(file.type) || file.size < 1.5e6) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const cv = el("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.88));
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return file; }
}
async function uploadFile(file) {
  const isImage = file.type.startsWith("image/");
  const a = { name: file.name || "file", uploading: true, isImage, url: isImage ? URL.createObjectURL(file) : null };
  S.attachments.push(a); renderAttachments(); updateComposer();
  try {
    const f = await downscale(file);
    const d = await api("/api/upload", { body: f, headers: { "X-Filename": encodeURIComponent(f.name || "file"), "Content-Type": "application/octet-stream" } });
    a.path = d.path; a.uploading = false;
    if (isImage) blobCache.set(d.path, Promise.resolve(a.url));
  } catch (e) { toast("Upload failed: " + e.message); S.attachments = S.attachments.filter(x => x !== a); }
  renderAttachments(); updateComposer();
}
function renderAttachments() {
  const box = $("#attachments"); box.innerHTML = "";
  for (const a of S.attachments) {
    const t = el("div", "att" + (a.uploading ? " up" : ""));
    t.innerHTML = (a.isImage ? `<img src="${a.url}" alt="">` : `<div class="nm">${icon("file")}${esc(a.name)}</div>`) +
      (a.uploading ? '<span class="spin2"></span>' : "") + `<button class="rm">${icon("x")}</button>`;
    t.querySelector(".rm").onclick = () => { S.attachments = S.attachments.filter(x => x !== a); renderAttachments(); updateComposer(); };
    box.append(t);
  }
}

/* ---------- voice dictation ---------- */
const LANGS = ["auto", "en", "ru"];
function cycleLang() { S.lang = LANGS[(LANGS.indexOf(S.lang) + 1) % LANGS.length]; localStorage.setItem("dictLang", S.lang); haptic("sel");
  toast({ auto: "Dictation: auto-detect language", en: "Dictation: English", ru: "Диктовка: русский" }[S.lang]); updateComposer(); }
$("#lang-btn").onclick = cycleLang;
$("#rec-lang").onclick = cycleLang;

const R = { rec: null, chunks: [], stream: null, t0: 0, timer: null, ctx: null, analyser: null, raf: null, cancelled: false };
function pickMime() {
  for (const m of ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]) if (window.MediaRecorder?.isTypeSupported?.(m)) return m;
  return "";
}
async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast("Recording isn't supported in this Telegram version");
  try { R.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { return toast("Microphone permission denied"); }
  haptic("medium");
  const mime = pickMime();
  R.rec = new MediaRecorder(R.stream, mime ? { mimeType: mime } : undefined);
  R.chunks = []; R.cancelled = false;
  R.rec.ondataavailable = e => e.data.size && R.chunks.push(e.data);
  R.rec.onstop = finishRecording;
  R.rec.start(250);
  R.t0 = Date.now();
  $("#rec").hidden = false; $("#rec").classList.remove("busy"); $("#input-row").hidden = true;
  $("#rec-time").textContent = "0:00";
  R.timer = setInterval(() => { const s = Math.floor((Date.now() - R.t0) / 1000); $("#rec-time").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; if (s >= 300) stopRecording(false); }, 250);
  drawWave();
}
function drawWave() {
  try {
    R.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = R.ctx.createMediaStreamSource(R.stream);
    R.analyser = R.ctx.createAnalyser(); R.analyser.fftSize = 256; src.connect(R.analyser);
  } catch { return; }
  const cv = $("#rec-wave"), g = cv.getContext("2d"), data = new Uint8Array(R.analyser.frequencyBinCount), bars = [];
  const color = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#d97757";
  const loop = () => {
    cv.width = cv.clientWidth * devicePixelRatio; cv.height = 32 * devicePixelRatio;
    R.analyser.getByteTimeDomainData(data);
    let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    bars.push(Math.min(1, peak / 50)); const n = Math.floor(cv.width / (5 * devicePixelRatio)); while (bars.length > n) bars.shift();
    g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = color;
    bars.forEach((b, i) => { const h = Math.max(3, b * cv.height); g.fillRect(i * 5 * devicePixelRatio, (cv.height - h) / 2, 3 * devicePixelRatio, h); });
    R.raf = requestAnimationFrame(loop);
  };
  loop();
}
function stopRecording(cancel) {
  R.cancelled = cancel;
  clearInterval(R.timer); cancelAnimationFrame(R.raf);
  try { R.ctx?.close(); } catch {}
  if (R.rec?.state !== "inactive") R.rec.stop();
  R.stream?.getTracks().forEach(t => t.stop());
}
$("#rec-cancel").onclick = () => { haptic(); stopRecording(true); };
$("#rec-done").onclick = () => { haptic("medium"); stopRecording(false); };

async function finishRecording() {
  const restore = () => { $("#rec").hidden = true; $("#input-row").hidden = false; };
  if (R.cancelled || !R.chunks.length) return restore();
  const type = (R.rec.mimeType || "audio/webm").split(";")[0];
  const blob = new Blob(R.chunks, { type });
  $("#rec").classList.add("busy"); $("#rec-time").textContent = "…";
  $("#rec-wave").getContext("2d").clearRect(0, 0, 9999, 999);
  setRecLabel("Transcribing…");
  try {
    const d = await api("/api/transcribe?lang=" + S.lang, { body: blob, headers: { "Content-Type": type } });
    restore();
    if (!d.text) { toast("Didn't catch that — try again"); return; }
    input.value = (input.value ? input.value.replace(/\s*$/, " ") : "") + d.text;
    autosize(); updateComposer(); input.focus(); haptic("ok");
  } catch (e) { restore(); toast("Transcription failed: " + e.message); haptic("err"); }
}
function setRecLabel(t) {
  const cv = $("#rec-wave"), g = cv.getContext("2d");
  cv.width = cv.clientWidth * devicePixelRatio; cv.height = 32 * devicePixelRatio;
  g.fillStyle = getComputedStyle(document.body).color; g.font = `${14 * devicePixelRatio}px -apple-system, Roboto, sans-serif`;
  g.textBaseline = "middle"; g.fillText(t, 0, cv.height / 2);
}

/* ---------- viewport ---------- */
tg?.onEvent?.("viewportChanged", () => { if (nearBottom(200)) scrollBottom(true); });

/* ---------------- boot ---------------- */
async function boot() {
  if (!initData) return lock();
  try { await api("/api/me"); } catch { return; }
  await loadSessions();
  const want = new URLSearchParams(location.search).get("chat") || tg?.initDataUnsafe?.start_param;
  if (want && /^[\w-]{30,}$/.test(want)) openChat(want);
  setInterval(() => { if (!$("#home").hidden && document.visibilityState === "visible") loadSessions(true); }, 8000);
}
updateComposer();
boot();
})();
