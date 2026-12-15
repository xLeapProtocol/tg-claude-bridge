/* Claude Code — Telegram Mini App */
(() => {
"use strict";

const tg = window.Telegram?.WebApp;
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const icon = (id) => `<svg><use href="#i-${id}"/></svg>`;
const haptic = (k = "light") => { try { k === "ok" ? tg.HapticFeedback.notificationOccurred("success") : k === "err" ? tg.HapticFeedback.notificationOccurred("error") : k === "sel" ? tg.HapticFeedback.selectionChanged() : tg.HapticFeedback.impactOccurred(k); } catch {} };

/* ---------------- language (English / Russian) ---------------- */
// English text is the key; RU holds the translation. "auto" follows the Telegram app language.
const RU = {
  "Open from Telegram": "Откройте из Telegram",
  "This app only works inside Telegram, opened from your bot.": "Приложение работает только внутри Telegram — откройте его из своего бота.",
  "You are not on this bot's allowlist, or the session expired. Reopen the app from the bot.": "Вас нет в списке разрешённых пользователей бота, или сессия истекла. Откройте приложение из бота заново.",
  "Loading…": "Загрузка…", "Language": "Язык", "Usage": "Лимиты", "Search chats": "Поиск чатов",
  "New chat": "Новый чат", "Back": "Назад", "Chat": "Чат", "More": "Ещё", "Working…": "Работает…",
  "Stop": "Стоп", "Cancel": "Отмена", "Done": "Готово", "Attach": "Прикрепить",
  "Message Claude…": "Сообщение для Claude…", "Dictation language": "Язык диктовки",
  "Send": "Отправить", "Dictate": "Диктовать", "Copy": "Копировать", "Copied": "Скопировано",
  "Could not load chats: {e}": "Не удалось загрузить чаты: {e}",
  "{n} working": "{n} в работе", "All": "Все", "⚡ Working": "⚡ В работе", "🟢 Open now": "🟢 Открыты",
  "🖥 Desktop app": "🖥 Десктоп", "⌨ Terminal": "⌨ Терминал", "📌 Pinned": "📌 Закреплённые", "🖥 Desktop": "🖥 Десктоп",
  "Nothing matches your search.": "Ничего не найдено.",
  "No chats yet.<br>Tap <b>New chat</b> to start one.": "Чатов пока нет.<br>Нажмите <b>Новый чат</b>, чтобы начать.",
  "Pinned": "Закреплённые", "Today": "Сегодня", "Yesterday": "Вчера", "This week": "На этой неделе",
  "This month": "В этом месяце", "Older": "Раньше", "Hide archived": "Скрыть архив", "Show archived ({n})": "Показать архив ({n})",
  "working…": "работает…", "working {where}…": "работает {where}…", "You:": "Вы:",
  "in a terminal": "в терминале", "in the Claude desktop app": "в десктопном приложении Claude", "in another app": "в другом приложении",
  "now": "сейчас", "{n}m": "{n} мин", "{n}h": "{n} ч",
  "Unpin": "Открепить", "Pin to top": "Закрепить", "Rename": "Переименовать", "Copy session id": "Копировать ID сессии",
  "Unarchive": "Вернуть из архива", "Archive": "В архив", "Hide from the list (nothing is deleted)": "Скрыть из списка (ничего не удаляется)",
  "Delete chat": "Удалить чат", "History goes to the trash on the PC for 30 days": "История попадёт в корзину на ПК на 30 дней",
  "Delete chat + scratch folder": "Удалить чат и scratch-папку", "Also bins the files Claude made in it": "Файлы, созданные в ней Claude, тоже уйдут в корзину",
  "this chat": "этот чат",
  "Delete “{name}”?\n\nThe chat history goes to the trash on your PC (kept 30 days). The Claude desktop app may still list it.":
    "Удалить «{name}»?\n\nИстория чата попадёт в корзину на вашем ПК (хранится 30 дней). В десктопном приложении Claude чат может ещё отображаться.",
  "Delete “{name}”?\n\nThe chat history and its scratch folder go to the trash on your PC (kept 30 days). The Claude desktop app may still list it.":
    "Удалить «{name}»?\n\nИстория чата и его scratch-папка попадут в корзину на вашем ПК (хранится 30 дней). В десктопном приложении Claude чат может ещё отображаться.",
  "Chat moved to trash; folder kept (another chat uses it)": "Чат в корзине; папка оставлена (её использует другой чат)",
  "Moved to trash": "Перемещено в корзину", "Rename chat": "Переименовать чат", "Save": "Сохранить",
  "Pick the folder Claude should work in.": "Выберите папку, в которой будет работать Claude.",
  "Browse folders…": "Обзор папок…", "Any folder on this machine": "Любая папка на этом компьютере", "Home": "Домашняя папка",
  "Choose folder": "Выбор папки", "Use this folder": "Выбрать эту папку", "No subfolders.": "Нет вложенных папок.",
  "{p}% left": "осталось {p}%", "resets {t}": "сброс {t}", "Subscription limits unavailable: {e}": "Лимиты подписки недоступны: {e}",
  "turns from this app": "запросов из приложения", "est. API-equivalent cost": "примерная стоимость по API",
  "5 hours": "5 часов", "7 days": "7 дней", "7 days · Opus": "7 дней · Opus", "7 days · Sonnet": "7 дней · Sonnet",
  "Claude is working {where}": "Claude работает {where}", "Open {where}": "Открыт {where}",
  "this view updates live. What you send here is saved to the same chat; that window shows it once you reopen the chat there.":
    "этот экран обновляется в реальном времени. Отправленное отсюда сохраняется в тот же чат; то окно покажет это, когда вы заново откроете там чат.",
  "Scratch session": "Scratch-сессия", "A fresh empty folder — for quick questions and experiments": "Новая пустая папка — для быстрых вопросов и экспериментов",
  "a new scratch folder (created on send)": "новая scratch-папка (создастся при отправке)",
  "Context compacted": "Контекст сжат", "{a} → {b} tokens": "{a} → {b} токенов", "automatic": "автоматически", "manual": "вручную",
  "Claude summarised the earlier part of this chat to free up memory. This is what it kept:": "Claude сжал начало этого чата, чтобы освободить память. Вот что он сохранил:",
  "Call Claude": "Позвонить Claude", "Mute": "Микрофон", "Read aloud": "Озвучка", "End": "Завершить",
  "Listening… just talk": "Говорите — я слушаю", "Listening…": "Слушаю…", "Claude is working…": "Claude работает…",
  "Muted": "Микрофон выключен", "Reading aloud is not supported here": "Озвучка не поддерживается в этом Telegram",
  "Read aloud: on": "Озвучка включена", "Read aloud: off": "Озвучка выключена",
  "Voice": "Голос", "Irina": "Ирина", "Svetlana": "Светлана", "Prabhat (Indian)": "Прабхат (индус)", "Madhur (Indian)": "Мадхур (индус)",
  "strong Indian accent · via Microsoft": "сильный индийский акцент · через Microsoft", "light Indian accent · via Microsoft": "лёгкий индийский акцент · через Microsoft",
  "offline, on your PC": "офлайн, на ПК", "natural · via Microsoft": "натуральный · через Microsoft",
  "Indian accent · via Microsoft": "индийский акцент · через Microsoft", "Hi! This is how I will sound.": "Привет! Вот так я буду звучать.",
  "Audio": "Звук", "Microphone": "Микрофон", "Sound output": "Вывод звука", "System default": "Системный",
  "Microphone {n}": "Микрофон {n}", "Output {n}": "Выход {n}", "Microphone changed": "Микрофон переключён", "Sound output changed": "Вывод звука переключён",
  "This phone picks the sound output itself: connect headphones (wired or Bluetooth) and replies play there; disconnect them for the speaker.":
    "Куда идёт звук, этот телефон решает сам: подключите наушники (проводные или Bluetooth) — ответы пойдут в них; отключите — в динамик.",
  "Nothing to stop": "Нечего останавливать", "Speaking… tap the circle to interrupt": "Говорю… нажмите на круг, чтобы прервать",
  "Could not read aloud: {e}": "Не удалось озвучить: {e}", "text-to-speech not installed": "озвучка не установлена на ПК",
  "speech synthesis failed": "ошибка синтеза речи",
  "Say “end call” to hang up": "Скажите «отбой», чтобы завершить звонок",
  "Copy resume command": "Копировать команду resume", "New chat in this folder": "Новый чат в этой папке",
  "queued — sends after the current turn": "в очереди — отправится после текущего ответа", "(no output)": "(нет вывода)",
  "{n} failed": "{n} с ошибкой", "Empty chat": "Пустой чат", "Claude will work in": "Claude будет работать в",
  "Show earlier messages ({n})": "Показать ранние сообщения ({n})", "Thinking…": "Думает…", "Writing…": "Пишет…",
  "stopped": "остановлено", "Stopping…": "Останавливаю…",
  "Waiting for Claude to finish {where}…": "Жду, пока Claude закончит {where}…",
  "Continue": "Продолжай", "Summarize where we are": "Подведи итог: где мы сейчас", "What should we do next?": "Что делаем дальше?",
  "Run the tests": "Запусти тесты", "Explain this project": "Объясни этот проект",
  "What changed recently? (git log)": "Что менялось недавно? (git log)", "Find TODOs and bugs": "Найди TODO и баги",
  "Wait for uploads to finish": "Дождитесь окончания загрузки", "Send failed: {e}": "Не удалось отправить: {e}",
  "Claude can see photos and screenshots, and read any file you send.": "Claude видит фото и скриншоты и читает любые присланные файлы.",
  "Camera": "Камера", "Photos": "Фото", "File": "Файл", "Upload failed: {e}": "Ошибка загрузки: {e}",
  "Dictation: auto-detect language": "Диктовка: автоопределение языка", "Dictation: English": "Диктовка: английский",
  "Dictation: Russian": "Диктовка: русский",
  "Recording isn't supported in this Telegram version": "Запись не поддерживается в этой версии Telegram",
  "Microphone permission denied": "Нет доступа к микрофону", "Transcribing…": "Распознаю…",
  "Didn't catch that — try again": "Не расслышал — попробуйте ещё раз", "Transcription failed: {e}": "Ошибка распознавания: {e}",
  "Auto": "Авто", "Same as Telegram ({l})": "Как в Telegram ({l})",
  // errors coming from the server
  "Claude is still working in this chat — stop it first": "Claude ещё работает в этом чате — сначала остановите его",
  "This chat is open in another window — close it there first": "Этот чат открыт в другом окне — сначала закройте его там",
  "no such session": "чат не найден", "not found": "не найдено",
};
const UI = { pref: localStorage.getItem("uiLang") || "auto", lang: "en" };
function tgLang() {
  const c = (tg?.initDataUnsafe?.user?.language_code || navigator.language || "en").toLowerCase();
  return /^(ru|be)\b/.test(c) ? "ru" : "en";
}
function tr(s, v) {
  let r = (UI.lang === "ru" && RU[s]) || s;
  if (v) r = r.replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m));
  return r;
}
// "3 chats" / "3 чата" / "5 чатов"
function plural(n, en1, enN, ru1, ru2, ru5) {
  if (UI.lang !== "ru") return `${n} ${n === 1 ? en1 : enN}`;
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? ru1 : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? ru2 : ru5}`;
}
const locale = () => (UI.lang === "ru" ? "ru-RU" : undefined);
const whereText = (w) => tr({ terminal: "in a terminal", desktop: "in the Claude desktop app" }[w] || "in another app");
function applyLang() {
  UI.lang = UI.pref === "auto" ? tgLang() : UI.pref;
  document.documentElement.lang = UI.lang;
  document.querySelectorAll("[data-i18n]").forEach(n => { n.dataset.i18n ||= n.textContent; n.textContent = tr(n.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach(n => n.placeholder = tr(n.dataset.i18nPh));
  document.querySelectorAll("[data-i18n-aria]").forEach(n => n.setAttribute("aria-label", tr(n.dataset.i18nAria)));
  document.querySelectorAll("[data-i18n-title]").forEach(n => n.title = tr(n.dataset.i18nTitle));
}
applyLang();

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
  if (r.status === 401) { lock(tr("You are not on this bot's allowlist, or the session expired. Reopen the app from the bot.")); throw new Error("unauthorized"); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error ? tr(data.error) : `HTTP ${r.status}`); e.data = data; e.status = r.status; throw e; }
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
  if (d < 60) return tr("now"); if (d < 3600) return tr("{n}m", { n: Math.floor(d / 60) }); if (d < 86400) return tr("{n}h", { n: Math.floor(d / 3600) });
  const dt = new Date(t * 1000);
  if (d < 6 * 86400) return dt.toLocaleDateString(locale(), { weekday: "short" });
  return dt.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}
const shortPath = (p) => (p || "").replace(/^\/home\/[^/]+/, "~");
const cwdLabel = (c) => (c.cwd ? shortPath(c.cwd) : tr("a new scratch folder (created on send)"));

marked.setOptions({ gfm: true, breaks: false });
function renderMd(text) {
  const html = DOMPurify.sanitize(marked.parse(text || ""), { ADD_ATTR: ["target"] });
  const wrap = el("div", "md", html);
  wrap.querySelectorAll("a").forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
  wrap.querySelectorAll("pre > code").forEach(code => {
    const pre = code.parentElement;
    const lang = (code.className.match(/language-(\S+)/) || [])[1] || "";
    try { if (window.hljs) (lang && hljs.getLanguage(lang)) ? hljs.highlightElement(code) : null; } catch {}
    const bar = el("div", "bar", `<span>${esc(lang || "code")}</span><button>${icon("copy")}${tr("Copy")}</button>`);
    bar.querySelector("button").onclick = () => copy(code.textContent);
    pre.prepend(bar);
  });
  return wrap;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(tr("Copied")); haptic("ok"); }
  catch { const t = el("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); toast(tr("Copied")); }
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
  } catch (e) { if (e.message !== "unauthorized") toast(tr("Could not load chats: {e}", { e: e.message })); }
}

function renderHome() {
  const all = S.sessions.filter(s => !s.hidden);
  const running = all.filter(s => s.running || s.active).length;
  $("#home-sub").textContent = plural(all.length, "chat", "chats", "чат", "чата", "чатов") + (running ? " · " + tr("{n} working", { n: running }) : "");

  // filter chips: All, Working, Pinned, then projects by recency
  const projects = new Map();
  for (const s of all) { const p = projects.get(s.project) || { n: 0, t: 0 }; p.n++; p.t = Math.max(p.t, s.updated); projects.set(s.project, p); }
  const chips = [["all", tr("All"), all.length]];
  if (running) chips.push(["running", tr("⚡ Working"), running]);
  const live = all.filter(s => s.live).length; if (live) chips.push(["live", tr("🟢 Open now"), live]);
  const desk = all.filter(s => s.source === "desktop").length; if (desk) chips.push(["desktop", tr("🖥 Desktop app"), desk]);
  const term = all.filter(s => s.source === "terminal").length; if (term) chips.push(["terminal", tr("⌨ Terminal"), term]);
  const pinned = all.filter(s => s.pinned).length; if (pinned) chips.push(["pinned", tr("📌 Pinned"), pinned]);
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
    box.innerHTML = `<div class="empty"><div class="big">💬</div>${q ? tr("Nothing matches your search.") : tr("No chats yet.<br>Tap <b>New chat</b> to start one.")}</div>`;
  }
  let lastGroup = null;
  for (const s of list) {
    const group = s.pinned ? tr("Pinned") : dayGroup(s.updated);
    if (group !== lastGroup && !q) { box.append(el("div", "section-label", group)); lastGroup = group; }
    box.append(rowEl(s));
  }
  const hiddenN = S.sessions.filter(s => s.hidden).length;
  if (hiddenN) {
    const b = el("button", "show-hidden", S.showHidden ? tr("Hide archived") : tr("Show archived ({n})", { n: hiddenN }));
    b.onclick = () => { S.showHidden = !S.showHidden; renderHome(); };
    box.append(b);
  }
}
function dayGroup(t) {
  const d = new Date(t * 1000), now = new Date();
  const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  return tr(days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : days < 31 ? "This month" : "Older");
}
function rowEl(s) {
  const r = el("div", "row");
  const where = { terminal: tr("⌨ Terminal"), desktop: tr("🖥 Desktop"), sdk: "⚙ SDK" }[s.live];
  const prev = s.running ? `<span class="preview working">${tr("working…")}</span>`
    : s.active ? `<span class="preview working">${esc(tr("working {where}…", { where: whereText(s.live) }))}</span>`
    : `<span class="preview">${s.last_role === "user" ? `<b>${tr("You:")}</b> ` : ""}${esc(s.preview.replace(/[*_`#>|]+/g, ""))}</span>`;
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
$("#btn-lang").onclick = () => { haptic(); langSheet(); };

function langSheet() {
  const names = { en: "English", ru: "Русский" };
  sheet(b => {
    b.append(el("h2", "", tr("Language")));
    const choices = [["auto", tr("Auto"), tr("Same as Telegram ({l})", { l: names[tgLang()] })], ["en", "English", ""], ["ru", "Русский", ""]];
    for (const [key, title, sub] of choices) {
      const o = opt(key === "auto" ? "globe" : "check", title, sub, () => setUiLang(key));
      if (key !== "auto") o.querySelector(".oi").textContent = key.toUpperCase();
      if (UI.pref === key) o.append(el("span", "cnt", "✓"));
      b.append(o);
    }
  });
}
function setUiLang(pref) {
  UI.pref = pref; localStorage.setItem("uiLang", pref);
  applyLang(); closeSheet(); haptic("ok");
  renderHome();
  if (S.chat) { renderChatHead(); renderMessages(); renderLiveBanner(); updateComposer(); if (S.chat.running) setStatus(tr("Working…")); }
}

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
    b.append(opt("pin", tr(s.pinned ? "Unpin" : "Pin to top"), "", async () => { await setMeta(s.id, { pinned: !s.pinned }); closeSheet(); }));
    b.append(opt("file", tr("Rename"), "", () => renameSheet(s)));
    b.append(opt("copy", tr("Copy session id"), "claude --resume " + s.id, () => { copy(s.id); closeSheet(); }));
    b.append(opt("folder", tr(s.hidden ? "Unarchive" : "Archive"), tr("Hide from the list (nothing is deleted)"), async () => { await setMeta(s.id, { hidden: !s.hidden }); closeSheet(); }));
    deleteOpts(b, s);
  });
}
function deleteOpts(b, s) {
  b.append(opt("trash", tr("Delete chat"), tr("History goes to the trash on the PC for 30 days"), () => deleteChat(s, false), "danger"));
  if (s.scratch) b.append(opt("trash", tr("Delete chat + scratch folder"), tr("Also bins the files Claude made in it"), () => deleteChat(s, true), "danger"));
}
async function deleteChat(s, folder) {
  const name = s.title || tr("this chat");
  const msg = tr(folder
    ? "Delete “{name}”?\n\nThe chat history and its scratch folder go to the trash on your PC (kept 30 days). The Claude desktop app may still list it."
    : "Delete “{name}”?\n\nThe chat history goes to the trash on your PC (kept 30 days). The Claude desktop app may still list it.", { name });
  if (!(await confirmBox(msg))) return;
  let r;
  try {
    r = await api(`/api/sessions/${s.id}/delete`, { body: { folder } });
  } catch (e) { haptic("err"); return toast(e.message); }
  haptic("ok"); closeSheet();
  if (S.chat?.id === s.id) closeChat();
  await loadSessions(true);
  toast(tr(folder && !r.folder ? "Chat moved to trash; folder kept (another chat uses it)" : "Moved to trash"));
}
async function setMeta(id, meta) {
  await api(`/api/sessions/${id}/meta`, { body: meta });
  await loadSessions(true);
  if (S.chat?.id === id) { S.chat.info = S.sessions.find(x => x.id === id) || S.chat.info; renderChatHead(); }
}
function renameSheet(s) {
  sheet(b => {
    b.append(el("h2", "", tr("Rename chat")));
    const inp = el("input", "textin"); inp.value = s.title; b.append(inp);
    const go = el("button", "primary", tr("Save")); b.append(go);
    go.onclick = async () => { await setMeta(s.id, { title: inp.value.trim() }); closeSheet(); haptic("ok"); };
    setTimeout(() => inp.focus(), 250);
  });
}

async function newChatSheet() {
  sheet(async b => {
    b.append(el("h2", "", tr("New chat")));
    b.append(el("p", "lead", tr("Pick the folder Claude should work in.")));
    const list = el("div"); list.innerHTML = '<div class="skel"></div><div class="skel"></div>'; b.append(list);
    try {
      const d = await api("/api/projects");
      list.innerHTML = "";
      const sc = opt("spark", tr("Scratch session"), tr("A fresh empty folder — for quick questions and experiments"), () => startDraft(null, true));
      sc.classList.add("scratch-opt"); list.append(sc);
      list.append(opt("folder", tr("Browse folders…"), tr("Any folder on this machine"), () => browseSheet(d.home)));
      list.append(opt("folder", tr("Home"), d.home, () => startDraft(d.home)));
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
    b.append(el("h2", "", tr("Choose folder")));
    b.append(el("div", "crumbs", esc(d.path) + (d.git ? "  · git" : "")));
    const use = el("button", "primary", tr("Use this folder")); use.style.marginTop = "4px"; use.style.marginBottom = "8px";
    use.onclick = () => startDraft(d.path); b.append(use);
    if (d.parent) b.append(opt("back", "..", d.parent, () => browseSheet(d.parent)));
    for (const n of d.dirs) b.append(opt("folder", n, "", () => browseSheet(d.path.replace(/\/$/, "") + "/" + n)));
    if (!d.dirs.length) b.append(el("p", "lead", tr("No subfolders.")));
  });
}

async function usageSheet() {
  sheet(async b => {
    b.append(el("h2", "", tr("Usage")));
    const box = el("div"); box.innerHTML = '<div class="skel"></div><div class="skel"></div>'; b.append(box);
    try {
      const d = await api("/api/usage");
      box.innerHTML = "";
      if (d.quota?.windows?.length) {
        for (const w of d.quota.windows) {
          const used = Math.round(w.used), cls = used >= 85 ? "hi" : used >= 60 ? "mid" : "";
          const reset = w.resets_at ? new Date(w.resets_at).toLocaleString(locale(), { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "";
          box.append(el("div", "meter", `<div class="top"><b>${esc(tr(w.label))}</b><span>${tr("{p}% left", { p: 100 - used })}${reset ? " · " + esc(tr("resets {t}", { t: reset })) : ""}</span></div>
            <div class="track"><div class="fill ${cls}" style="width:${Math.min(100, used)}%"></div></div>`));
        }
      } else box.append(el("div", "note", esc(tr("Subscription limits unavailable: {e}", { e: d.quota_error || "unknown" }))));
      box.append(el("div", "stats", `<div class="stat"><b>${d.spent.runs}</b><span>${tr("turns from this app")}</span></div>
        <div class="stat"><b>$${d.spent.cost_usd.toFixed(2)}</b><span>${tr("est. API-equivalent cost")}</span></div>`));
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
  (!$("#sheet-wrap").hidden || !$("#chat").hidden || !$("#call").hidden) ? tg.BackButton.show() : tg.BackButton.hide();
}
function goBack() {
  if (CALL.on) return endCall();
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

function startDraft(cwd, scratch = false) {
  closeSheet();
  S.chat = { id: null, cwd, scratch, info: { title: tr(scratch ? "Scratch session" : "New chat"), project: scratch ? "scratch" : cwd.split("/").filter(Boolean).pop() || "/", cwd }, items: [], running: false, draft: true };
  S.attachments = []; renderAttachments();
  clearTimeout(followT);
  show("chat"); renderChatHead(); renderMessages(); updateComposer(); renderLiveBanner();
  setTimeout(() => $("#input").focus(), 300);
}

async function openChat(id) {
  stopStream();
  S.attachments = []; renderAttachments();
  const s = S.sessions.find(x => x.id === id);
  S.chat = { id, cwd: s?.cwd, info: s || { title: tr("Chat"), project: "" }, items: [], running: !!s?.running, total: 0, limit: 300 };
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
  const where = whereText(c.info.live);
  b.hidden = false;
  b.innerHTML = `<span class="live-dot${c.info.active ? "" : " idle"}"></span><span>${esc(tr(c.info.active ? "Claude is working {where}" : "Open {where}", { where }))} —
    ${tr("this view updates live. What you send here is saved to the same chat; that window shows it once you reopen the chat there.")}</span>`;
}

function renderChatHead() {
  const c = S.chat; if (!c) return;
  $("#chat-title").textContent = c.info?.title || tr("Chat");
  const sub = [c.info?.project, c.info?.branch ? "⎇ " + c.info.branch : null].filter(Boolean).join(" · ");
  $("#chat-sub").textContent = sub || cwdLabel(c);
}
$("#btn-chat-more").onclick = () => {
  const c = S.chat; if (!c) return;
  if (!c.id) return toast(cwdLabel(c));
  const s = S.sessions.find(x => x.id === c.id) || { ...c.info, id: c.id };
  sheet(b => {
    b.append(el("h2", "", esc(s.title || tr("Chat"))));
    b.append(el("p", "lead", esc(shortPath(c.cwd))));
    b.append(opt("pin", tr(s.pinned ? "Unpin" : "Pin to top"), "", async () => { await setMeta(c.id, { pinned: !s.pinned }); closeSheet(); }));
    b.append(opt("file", tr("Rename"), "", () => renameSheet(s)));
    b.append(opt("copy", tr("Copy resume command"), `cd ${shortPath(c.cwd)} && claude --resume ${c.id}`, () => { copy(`cd ${c.cwd} && claude --resume ${c.id}`); closeSheet(); }));
    b.append(opt("plus", tr("New chat in this folder"), "", () => startDraft(c.cwd)));
    b.append(opt("folder", tr(s.hidden ? "Unarchive" : "Archive"), "", async () => { await setMeta(c.id, { hidden: !s.hidden }); closeSheet(); }));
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
  if (opts.queued) wrap.append(el("div", "meta", tr("queued — sends after the current turn")));
  return wrap;
}
const kTok = (n) => (n >= 1000 ? Math.round(n / 1000) + "K" : String(n));
/* Context compaction: a highlighted system note, the summary hidden until tapped. */
function sysNoteEl(it) {
  const d = el("details", "sysnote");
  const meta = [it.pre && it.post ? tr("{a} → {b} tokens", { a: kTok(it.pre), b: kTok(it.post) }) : null,
    it.trigger ? tr(it.trigger === "auto" ? "automatic" : "manual") : null].filter(Boolean).join(" · ");
  d.innerHTML = `<summary><span class="si">🗜</span><span class="st">${tr("Context compacted")}</span>
    <span class="sm">${esc(meta)}</span><svg class="chev"><use href="#i-chev"/></svg></summary>`;
  d.addEventListener("toggle", () => {
    if (!d.open || d._filled) return; d._filled = true;
    const lead = el("div", "lead", tr("Claude summarised the earlier part of this chat to free up memory. This is what it kept:"));
    d.append(lead, renderMd(it.text || ""));
  });
  return d;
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
    if (t.output != null) s.append(el("pre", "out", esc(t.output || tr("(no output)"))));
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
  if (s._filled && t.output != null && !s.querySelector("pre.out")) s.append(el("pre", "out", esc(t.output || tr("(no output)"))));
}
function refreshSteps(group) {
  const ts = group._tools, n = ts.length;
  const counts = {}; ts.forEach(t => { const k = t.name.replace(/^mcp__\w+?__/, ""); counts[k] = (counts[k] || 0) + 1; });
  const names = Object.entries(counts).map(([k, v]) => v > 1 ? `${k} ×${v}` : k).join(", ");
  const busy = ts.some(t => t.live && t.output == null);
  const errs = ts.filter(t => t.error).length;
  group.querySelector(".names").textContent = `${plural(n, "step", "steps", "шаг", "шага", "шагов")} · ${names}${errs ? " · " + tr("{n} failed", { n: errs }) : ""}`;
  group.querySelector(".spin").hidden = !busy;
}

function renderMessages() {
  const box = $("#msgs");
  const c = S.chat;
  // Refreshes (live-follow, end of a turn) swap the content in one go: no fade-in,
  // and the reader keeps their place and any steps they opened.
  const refresh = box.childElementCount > 0 && !box.querySelector(".skel");
  const stick = nearBottom(160), top = box.scrollTop;
  const openSteps = new Set([...box.querySelectorAll("details.step[open], details.sysnote[open]")].map(d => d.dataset.id));
  const openGroups = new Set([...box.querySelectorAll("details.steps[open]")].map(d => d.dataset.first));
  box.innerHTML = "";
  box.classList.toggle("quiet", refresh);
  if (!c.items.length && !c.running) {
    box.append(el("div", "chat-empty", `<div class="logo">${icon("spark")}</div><h2>${tr(c.draft ? "New chat" : "Empty chat")}</h2>
      <div>${tr("Claude will work in")}</div><div class="path">${esc(cwdLabel(c))}</div>`));
    renderSuggest(); return;
  }
  if (c.total > c.items.length) {
    const b = el("button", "load-more", tr("Show earlier messages ({n})", { n: c.total - c.items.length }));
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
    if (it.role === "system") {
      const n = sysNoteEl(it); n.dataset.id = it.id; if (openSteps.has(it.id)) n.open = true;
      box.append(n); prevRole = "system"; continue;
    }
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
  setStatus(tr("Working…"));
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
  if (CALL.on) { try { callEvent(ev); } catch (e) { console.error(e); } }
  const L = S.live, box = $("#msgs");
  box.querySelector(".chat-empty")?.remove();
  switch (ev.type) {
    case "start": setStatus(tr("Working…")); box.querySelectorAll(".bubble.queued").forEach((b, i) => { if (i === 0) { b.classList.remove("queued"); b.parentElement.querySelector(".meta")?.remove(); } }); break;
    case "thinking": setStatus(tr("Thinking…")); break;
    case "waiting": setStatus(ev.where ? tr("Waiting for Claude to finish {where}…", { where: whereText(ev.where) }) : ev.text); break;
    case "delta":
      liveTextEl(); L.text += ev.text; setStatus(tr("Writing…"));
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
      if (ev.stopped) bits.push(tr("stopped"));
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
  try { await api(`/api/sessions/${c.id}/stop`, { body: {} }); toast(tr("Stopping…")); } catch (e) { toast(e.message); }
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
  if (hasContent()) { btn.innerHTML = icon("send"); btn.classList.remove("mic"); btn.setAttribute("aria-label", tr("Send")); }
  else { btn.innerHTML = icon("mic"); btn.classList.add("mic"); btn.setAttribute("aria-label", tr("Dictate")); }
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
  for (const s of list) { const label = tr(s); const b = el("button", "", esc(label)); b.onclick = () => { input.value = label; autosize(); updateComposer(); input.focus(); }; box.append(b); }
}

$("#btn-send").onclick = () => { if (hasContent()) send(); else startRecording(); };

async function send(opts = {}) {
  const c = S.chat; if (!c) return;
  if (S.attachments.some(a => a.uploading)) return toast(tr("Wait for uploads to finish"));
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
      const d = await api("/api/sessions", { body: { cwd: c.cwd, scratch: !c.cwd && c.scratch, text, files, call: !!opts.call } });
      c.id = d.id; c.cwd = d.cwd || c.cwd; c.draft = false; c.info.title = text.slice(0, 80) || tr("New chat");
      renderChatHead();
      startStream(0);
    } else {
      const wasRunning = c.running && S.stream;
      const d = await api(`/api/sessions/${c.id}/send`, { body: { text, files, force: true, call: !!opts.call } });
      if (!wasRunning) startStream(d.seq);
    }
  } catch (e) {
    if (e.message === "cancelled") {
      $("#msgs").lastElementChild?.remove();
      input.value = text; autosize(); S.attachments = sentAtt; renderAttachments(); updateComposer(); return;
    }
    toast(tr("Send failed: {e}", { e: e.message })); haptic("err");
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
    b.append(el("h2", "", tr("Attach")));
    b.append(el("p", "lead", tr("Claude can see photos and screenshots, and read any file you send.")));
    const g = el("div", "grid3");
    const tile = (ic, label, inputSel) => { const b = el("button", "tile", icon(ic) + esc(tr(label))); b.onclick = () => { closeSheet(); $(inputSel).click(); }; return b; };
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
  } catch (e) { toast(tr("Upload failed: {e}", { e: e.message })); S.attachments = S.attachments.filter(x => x !== a); }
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
  toast(tr({ auto: "Dictation: auto-detect language", en: "Dictation: English", ru: "Dictation: Russian" }[S.lang])); updateComposer(); }
$("#lang-btn").onclick = cycleLang;
$("#rec-lang").onclick = cycleLang;

/* One microphone stream for the whole visit. Telegram asks for permission every time a page
   opens the mic, so we keep it open between voice notes and calls instead of closing it after
   each one, and only let it go after a while unused (or when Telegram closes the app). */
const MIC = { stream: null, idleT: null, IDLE_MS: 5 * 60 * 1000 };
async function getMic() {
  clearTimeout(MIC.idleT);
  if (MIC.stream && MIC.stream.getAudioTracks().some(t => t.readyState === "live")) return MIC.stream;
  const micId = localStorage.getItem("micId");
  MIC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true,
    ...(micId ? { deviceId: { ideal: micId } } : {}) } });
  MIC.stream.getAudioTracks().forEach(t => t.addEventListener("ended", () => { if (MIC.stream?.getAudioTracks().every(x => x.readyState === "ended")) MIC.stream = null; }));
  return MIC.stream;
}
function micIdle() {
  clearTimeout(MIC.idleT);
  MIC.idleT = setTimeout(() => {
    if (CALL.on || (R.rec && R.rec.state === "recording")) return micIdle();
    MIC.stream?.getTracks().forEach(t => t.stop()); MIC.stream = null;
  }, MIC.IDLE_MS);
}
window.addEventListener("pagehide", () => { MIC.stream?.getTracks().forEach(t => t.stop()); MIC.stream = null; });

const R = { rec: null, chunks: [], stream: null, t0: 0, timer: null, ctx: null, analyser: null, raf: null, cancelled: false };
function pickMime() {
  for (const m of ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]) if (window.MediaRecorder?.isTypeSupported?.(m)) return m;
  return "";
}
async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast(tr("Recording isn't supported in this Telegram version"));
  try { R.stream = await getMic(); }
  catch { return toast(tr("Microphone permission denied")); }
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
  micIdle();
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
  setRecLabel(tr("Transcribing…"));
  try {
    const d = await api("/api/transcribe?lang=" + S.lang, { body: blob, headers: { "Content-Type": type } });
    restore();
    if (!d.text) { toast(tr("Didn't catch that — try again")); return; }
    input.value = (input.value ? input.value.replace(/\s*$/, " ") : "") + d.text;
    autosize(); updateComposer(); input.focus(); haptic("ok");
  } catch (e) { restore(); toast(tr("Transcription failed: {e}", { e: e.message })); haptic("err"); }
}
function setRecLabel(t) {
  const cv = $("#rec-wave"), g = cv.getContext("2d");
  cv.width = cv.clientWidth * devicePixelRatio; cv.height = 32 * devicePixelRatio;
  g.fillStyle = getComputedStyle(document.body).color; g.font = `${14 * devicePixelRatio}px -apple-system, Roboto, sans-serif`;
  g.textBaseline = "middle"; g.fillText(t, 0, cv.height / 2);
}

/* =================================================================
   CALL MODE — talk hands-free; Claude's progress and replies show as text
   ================================================================= */
const CALL = { on: false, muted: false, tts: localStorage.getItem("callTts") === "1", stream: null, ctx: null, an: null,
  seg: null, talking: false, speechMs: 0, silentMs: 0, noise: 0.01, raf: null, timer: null, t0: 0, wake: null,
  cur: null, done: "", part: "", paintT: null };
const JUNK_RE = /^(субтитры.*|продолжение следует.*|редактор субтитров.*|thanks for watching.*|thank you for watching.*)$/i;
const HANGUP_RE = /^(отбой|заверши(ть)? звонок|положи трубку|end call|hang up)[.!]?$/i;

/* Replies are spoken by the server (Piper, offline) and played through one <audio> element.
   Phones only allow sound after a tap, so the element is "unlocked" with silence on the first tap. */
const CALL_AUDIO = new Audio();
const SILENT_WAV = "data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
function unlockAudio() {
  if (CALL_AUDIO.dataset.unlocked) return;
  CALL_AUDIO.src = SILENT_WAV;
  CALL_AUDIO.play().then(() => { CALL_AUDIO.dataset.unlocked = "1"; }).catch(() => {});
}
CALL_AUDIO.addEventListener("playing", () => { if (CALL_AUDIO.src !== SILENT_WAV) { CALL.speaking = true; callState(); } });
["ended", "pause", "error"].forEach(ev => CALL_AUDIO.addEventListener(ev, () => { if (CALL.speaking) { CALL.speaking = false; callState(); } }));
function stopSpeaking() { CALL.speakSeq = (CALL.speakSeq || 0) + 1; try { CALL_AUDIO.pause(); } catch {} CALL.speaking = false; }

$("#btn-call").onclick = () => { haptic("medium"); unlockAudio(); startCall(); };
/* Audio devices: the mic can be chosen almost everywhere; the output only where the WebView
   supports setSinkId (some Android builds). Otherwise the phone routes sound itself. */
const canPickOutput = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;
async function applyOutput() {
  const id = localStorage.getItem("outId");
  if (canPickOutput && id) { try { await CALL_AUDIO.setSinkId(id); } catch { localStorage.removeItem("outId"); } }
}
function devLabel(d, i, kind) {
  const l = d.label || "";
  if (!l) return tr(kind === "in" ? "Microphone {n}" : "Output {n}", { n: i + 1 });
  if (/^default$/i.test(d.deviceId) || /^default/i.test(l)) return tr("System default") + (l.replace(/^default\s*-?\s*/i, "") ? " · " + l.replace(/^default\s*-?\s*/i, "") : "");
  return l;
}
async function devicePicker() {
  const box = $("#call-pick");
  if (!box.hidden) { box.hidden = true; return; }
  let devs = [];
  try { devs = await navigator.mediaDevices.enumerateDevices(); } catch {}
  const ins = devs.filter(d => d.kind === "audioinput"), outs = devs.filter(d => d.kind === "audiooutput");
  const curIn = MIC.stream?.getAudioTracks()[0]?.getSettings?.().deviceId || localStorage.getItem("micId") || "default";
  const curOut = CALL_AUDIO.sinkId || localStorage.getItem("outId") || "default";
  box.innerHTML = "";
  const section = (title, list, cur, kind, onPick) => {
    box.append(el("div", "pk-h", esc(title)));
    list.forEach((d, i) => {
      const b = el("button", "pk" + (d.deviceId === cur ? " on" : ""), `<span>${esc(devLabel(d, i, kind))}</span>${d.deviceId === cur ? "<b>✓</b>" : ""}`);
      b.onclick = async () => { haptic("sel"); await onPick(d.deviceId); box.hidden = true; };
      box.append(b);
    });
  };
  // reply voice
  const curVoice = localStorage.getItem("ttsVoice") || "irina";
  box.append(el("div", "pk-h", esc(tr("Voice"))));
  for (const [id, name, sub] of [["irina", tr("Irina"), tr("offline, on your PC")],
                                 ["svetlana", tr("Svetlana"), tr("natural · via Microsoft")],
                                 ["madhur", tr("Madhur (Indian)"), tr("strong Indian accent · via Microsoft")],
                                 ["indian", tr("Prabhat (Indian)"), tr("light Indian accent · via Microsoft")]]) {
    const b = el("button", "pk" + (id === curVoice ? " on" : ""), `<span>${esc(name)} <small>${esc(sub)}</small></span>${id === curVoice ? "<b>✓</b>" : ""}`);
    b.onclick = () => {
      haptic("sel"); localStorage.setItem("ttsVoice", id); box.hidden = true;
      if (!CALL.tts) { CALL.tts = true; localStorage.setItem("callTts", "1"); callButtons(); }
      speak(tr("Hi! This is how I will sound."));
    };
    box.append(b);
  }
  if (ins.length) section(tr("Microphone"), ins, curIn, "in", switchMic);
  if (canPickOutput && outs.length > 1) section(tr("Sound output"), outs, curOut, "out", async id => {
    localStorage.setItem("outId", id);
    try { await CALL_AUDIO.setSinkId(id); toast(tr("Sound output changed")); } catch (e) { toast(e.message); }
  });
  else box.append(el("div", "pk-note", tr("This phone picks the sound output itself: connect headphones (wired or Bluetooth) and replies play there; disconnect them for the speaker.")));
  box.hidden = false;
}
async function switchMic(id) {
  localStorage.setItem("micId", id);
  const wasCall = CALL.on;
  if (wasCall) { const seg = CALL.seg; CALL.seg = null; if (seg) { seg.keep = false; try { seg.rec.stop(); } catch {} } }
  MIC.stream?.getTracks().forEach(t => t.stop()); MIC.stream = null;
  try {
    const st = await getMic();
    if (wasCall && CALL.on) {
      CALL.stream = st;
      const src = CALL.ctx.createMediaStreamSource(st); src.connect(CALL.an);
      newSegment();
    }
    toast(tr("Microphone changed"));
  } catch (e) { toast(tr("Microphone permission denied")); }
}
$("#call-dev").onclick = () => { haptic("sel"); devicePicker(); };

$("#call-orb").onclick = () => { if (CALL.speaking) { stopSpeaking(); callState(); haptic("sel"); } };
$("#call-end").onclick = () => endCall();
$("#call-mute").onclick = () => { CALL.muted = !CALL.muted; if (CALL.muted) CALL.talking = false; haptic("sel"); callButtons(); callState(); };
$("#call-tts").onclick = () => {
  unlockAudio();
  CALL.tts = !CALL.tts; localStorage.setItem("callTts", CALL.tts ? "1" : "0");
  if (!CALL.tts) stopSpeaking();
  haptic("sel"); callButtons(); callState();
  toast(tr(CALL.tts ? "Read aloud: on" : "Read aloud: off"));
  if (CALL.tts) speak(tr("Read aloud: on"));
};
$("#call-stop").onclick = async () => {
  stopSpeaking();
  const c = S.chat;
  if (!c?.id || !c.running) { callState(tr("Nothing to stop"), "listen"); setTimeout(() => callState(), 1500); return; }
  haptic("medium"); $("#call-stop").classList.add("busy");
  callState(tr("Stopping…"), "work");
  try { await api(`/api/sessions/${c.id}/stop`, { body: {} }); }
  catch (e) { toast(e.message); }
  setTimeout(() => $("#call-stop").classList.remove("busy"), 1500);
};

async function startCall() {
  if (!S.chat || CALL.on) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast(tr("Recording isn't supported in this Telegram version"));
  try { CALL.stream = await getMic(); }
  catch { return toast(tr("Microphone permission denied")); }
  Object.assign(CALL, { on: true, muted: false, t0: Date.now(), talking: false, noise: 0.01, cur: null, done: "", part: "" });
  $("#call-feed").innerHTML = ""; $("#call-heard").textContent = tr("Say “end call” to hang up");
  $("#call-title").textContent = S.chat.info?.title || "Claude";
  $("#call").hidden = false; updateBackButton();
  try { CALL.wake = await navigator.wakeLock?.request("screen"); } catch {}
  try {
    CALL.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = CALL.ctx.createMediaStreamSource(CALL.stream);
    CALL.an = CALL.ctx.createAnalyser(); CALL.an.fftSize = 1024; src.connect(CALL.an);
  } catch { endCall(); return toast(tr("Recording isn't supported in this Telegram version")); }
  CALL.timer = setInterval(() => { const s = Math.floor((Date.now() - CALL.t0) / 1000); $("#call-time").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 500);
  applyOutput(); callButtons(); newSegment(); vadLoop(); callState();
}

function endCall() {
  if (!CALL.on) return;
  CALL.on = false;
  cancelAnimationFrame(CALL.raf); clearInterval(CALL.timer); clearTimeout(CALL.paintT);
  const seg = CALL.seg; CALL.seg = null; if (seg) { seg.keep = false; try { seg.rec.stop(); } catch {} }
  micIdle();
  try { CALL.ctx?.close(); } catch {}
  try { CALL.wake?.release(); } catch {}
  stopSpeaking();
  $("#call").hidden = true; $("#call-pick").hidden = true; updateBackButton(); haptic("medium");
}

function callButtons() {
  const m = $("#call-mute"); m.classList.toggle("on", CALL.muted);
  m.querySelector("use").setAttribute("href", CALL.muted ? "#i-micoff" : "#i-mic");
  $("#call-tts").classList.toggle("on", CALL.tts);
}
function callState(text, mode) {
  if (!CALL.on) return;
  const working = !!S.chat?.running;
  if (!text) text = CALL.speaking ? tr("Speaking… tap the circle to interrupt") : CALL.muted ? tr("Muted") : CALL.talking ? tr("Listening…") : working ? tr("Claude is working…") : tr("Listening… just talk");
  if (!mode) mode = CALL.speaking ? "speak" : CALL.muted ? "muted" : CALL.talking ? "talk" : working ? "work" : "listen";
  $("#call-stop").classList.toggle("dim", !working);
  $("#call-state").textContent = text;
  $("#call-orb").className = "orb " + mode;
}

/* The mic records continuously in segments; a segment is sent once you pause after speaking. */
function newSegment() {
  if (!CALL.on) return;
  const mime = pickMime();
  const rec = new MediaRecorder(CALL.stream, mime ? { mimeType: mime } : undefined);
  const seg = { rec, chunks: [], t0: Date.now(), keep: false };
  rec.ondataavailable = e => e.data.size && seg.chunks.push(e.data);
  rec.onstop = () => { if (seg.keep) callTranscribe(seg); };
  rec.start(250);
  CALL.seg = seg; CALL.speechMs = 0; CALL.silentMs = 0;
}
function cutSegment(keep) {
  const seg = CALL.seg; if (!seg) return;
  seg.keep = keep; CALL.seg = null;
  try { seg.rec.stop(); } catch {}
  newSegment();
}
function vadLoop() {
  const buf = new Float32Array(CALL.an.fftSize); let last = performance.now();
  const orb = $("#call-orb");
  const loop = () => {
    if (!CALL.on) return;
    const now = performance.now(), dt = Math.min(200, now - last); last = now;
    CALL.an.getFloatTimeDomainData(buf);
    let sum = 0; for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    if (!CALL.talking) CALL.noise = CALL.noise * 0.995 + rms * 0.005;   // follows the room's background level
    const loud = rms > Math.max(0.015, CALL.noise * 3);
    orb.style.setProperty("--lvl", Math.min(1, rms / 0.12).toFixed(3));
    const listening = !CALL.muted && !CALL.speaking;
    const seg = CALL.seg;
    if (seg && listening) {
      if (loud) {
        CALL.speechMs += dt; CALL.silentMs = 0;
        if (!CALL.talking && CALL.speechMs > 250) { CALL.talking = true; callState(); }
      } else {
        CALL.silentMs += dt;
        if (!CALL.talking) CALL.speechMs = Math.max(0, CALL.speechMs - dt / 2);
      }
      if (CALL.talking && (CALL.silentMs > 1300 || Date.now() - seg.t0 > 120000)) { CALL.talking = false; cutSegment(true); callState(); }
      else if (!CALL.talking && Date.now() - seg.t0 > 20000) cutSegment(false);   // drop long silence
    } else if (seg && Date.now() - seg.t0 > 3000) { CALL.talking = false; cutSegment(false); }
    CALL.raf = requestAnimationFrame(loop);
  };
  loop();
}

async function callTranscribe(seg) {
  const type = (seg.rec.mimeType || "audio/webm").split(";")[0];
  const blob = new Blob(seg.chunks, { type });
  if (blob.size < 3000 || !CALL.on) return;
  callState(tr("Transcribing…"), "work");
  let text = "";
  try {
    const d = await api("/api/transcribe?lang=" + S.lang, { body: blob, headers: { "Content-Type": type } });
    text = (d.text || "").trim();
  } catch (e) { callState(tr("Transcription failed: {e}", { e: e.message }), "muted"); setTimeout(() => callState(), 2500); return; }
  if (!CALL.on) return;
  if (!text || JUNK_RE.test(text)) return callState();
  if (HANGUP_RE.test(text)) return endCall();
  $("#call-heard").textContent = "«" + text + "»";
  callBubble("user", text);
  input.value = text; autosize();
  await send({ call: true });
  callState();
}

function callBubble(who, text) {
  const feed = $("#call-feed");
  const b = el("div", "cmsg " + who);
  if (who === "user") b.textContent = text;
  else { b.append(el("div", "csteps")); b.append(renderMd(text || "")); }
  feed.append(b); feed.scrollTop = feed.scrollHeight;
  return b;
}
function callCur() {
  if (!CALL.cur) { CALL.cur = callBubble("claude", ""); CALL.done = ""; CALL.part = ""; }
  return CALL.cur;
}
function callPaint() {
  clearTimeout(CALL.paintT); CALL.paintT = null;
  const b = callCur(), feed = $("#call-feed");
  const stick = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 120;
  b.querySelector(".md").replaceWith(renderMd(CALL.done + CALL.part));
  if (stick) feed.scrollTop = feed.scrollHeight;
}
async function speak(md) {
  if (!CALL.tts || !md || !CALL.on) return;
  const plain = md.replace(/```[\s\S]*?```/g, " ").replace(/`([^`]*)`/g, "$1").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ").replace(/[#>*_|~]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 1400);
  if (!plain) return;
  stopSpeaking();
  const seq = CALL.speakSeq;
  try {
    const r = await fetch("/api/tts", { method: "POST", headers: { Authorization: "tma " + initData, "Content-Type": "application/json" },
      body: JSON.stringify({ text: plain, voice: localStorage.getItem("ttsVoice") || "irina" }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(tr(d.error || `HTTP ${r.status}`)); }
    const url = URL.createObjectURL(await r.blob());
    if (seq !== CALL.speakSeq || !CALL.on) return URL.revokeObjectURL(url);
    CALL_AUDIO.src = url;
    CALL_AUDIO.onended = () => URL.revokeObjectURL(url);
    await CALL_AUDIO.play();
  } catch (e) { CALL.speaking = false; toast(tr("Could not read aloud: {e}", { e: e.message })); callState(); }
}
function callEvent(ev) {
  switch (ev.type) {
    case "start": CALL.cur = null; callCur(); callState(tr("Claude is working…"), "work"); break;
    case "thinking": callState(tr("Thinking…"), "work"); break;
    case "waiting": callState(ev.where ? tr("Waiting for Claude to finish {where}…", { where: whereText(ev.where) }) : ev.text, "work"); break;
    case "tool": {
      const name = ev.name.replace(/^mcp__\w+?__/, "");
      const st = el("div", "cstep", `<span>${TOOL_ICONS[ev.name] || "🔧"}</span><b>${esc(name)}</b><small>${esc(ev.summary || "")}</small><i class="cs-spin"></i>`);
      st.dataset.id = ev.id;
      const list = callCur().querySelector(".csteps"); list.append(st);
      callState(`${TOOL_ICONS[ev.name] || "🔧"} ${name} ${ev.summary || ""}`.trim(), "work");
      if (CALL.part) { CALL.done += CALL.part + "\n\n"; CALL.part = ""; }
      break;
    }
    case "tool_result": {
      const st = CALL.cur?.querySelector(`.cstep[data-id="${CSS.escape(ev.id || "")}"] i`);
      if (st) st.className = ev.error ? "cs-err" : "cs-ok";
      break;
    }
    case "delta": callCur(); CALL.part += ev.text; callState(tr("Writing…"), "work"); if (!CALL.paintT) CALL.paintT = setTimeout(callPaint, 120); break;
    case "text": callCur(); CALL.done += ev.text + "\n\n"; CALL.part = ""; callPaint(); break;
    case "error": callCur().append(el("div", "errcard", esc(ev.text))); break;
    case "done": {
      callPaint(); const reply = CALL.done.trim(); CALL.cur = null;
      if (!ev.stopped) { haptic("ok"); speak(reply); }
      setTimeout(() => callState(), 50);
      break;
    }
  }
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
