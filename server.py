#!/usr/bin/env python3
"""
Claude Code — Telegram Mini App server.

One process does three things:
  * serves the Mini App (webapp/) and its JSON API,
  * runs `claude -p` turns for any Claude Code session on this machine and
    streams them to the app,
  * runs a tiny bot loop so /start in Telegram gives you an "Open" button and
    you get a ping when a long turn finishes.

Every API call must carry Telegram's signed initData (header
`Authorization: tma <initData>`). It is checked against the bot token and the
user id must be in TG_ALLOWED_USERS — with an empty allowlist nobody gets in.

Pure standard library: Python 3.10+, no pip install needed.

Environment (see .env.example):
    TG_BOT_TOKEN          bot token from @BotFather              (required)
    TG_ALLOWED_USERS      comma-separated Telegram user ids       (required)
    WEBAPP_URL            public https URL of this server (Funnel URL)
    PORT                  listen port, default 8787 (binds 127.0.0.1)
    CLAUDE_BIN            path to the claude CLI (auto-detected)
    CLAUDE_PERMISSION_MODE  default bypassPermissions (like the old bridge)
    CLAUDE_MODEL          optional --model for runs
    NOTIFY_AFTER_SECONDS  DM you when a turn longer than this ends (default 20, 0=off)
    AUTH_MAX_AGE          max age of initData in seconds (default 86400)
"""

from __future__ import annotations

import glob
import hashlib
import hmac
import json
import mimetypes
import os
import queue
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(ROOT, "webapp")
STATE_FILE = os.path.join(ROOT, ".miniapp_state.json")
UPLOAD_DIR = os.path.join(ROOT, ".uploads")
TRASH_DIR = os.path.join(ROOT, ".trash")
TRASH_DAYS = float(os.environ.get("TRASH_DAYS", "30"))
SCRATCH_ROOT = os.path.realpath(os.path.expanduser("~/.config/Claude/scratch-workspaces"))
PROJECTS_DIR = os.path.expanduser(os.environ.get("CLAUDE_PROJECTS_DIR", "~/.claude/projects"))
CREDENTIALS_FILE = os.path.expanduser("~/.claude/.credentials.json")

TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
ALLOWED_USERS = {u.strip() for u in os.environ.get("TG_ALLOWED_USERS", "").split(",") if u.strip()}
WEBAPP_URL = os.environ.get("WEBAPP_URL", "").strip().rstrip("/")
PORT = int(os.environ.get("PORT", "8787"))
PERMISSION_MODE = os.environ.get("CLAUDE_PERMISSION_MODE", "bypassPermissions").strip()
CLAUDE_MODEL = os.environ.get("CLAUDE_MODEL", "").strip()
NOTIFY_AFTER = float(os.environ.get("NOTIFY_AFTER_SECONDS", "20"))
AUTH_MAX_AGE = int(os.environ.get("AUTH_MAX_AGE", "86400"))
MAX_UPLOAD = 50 * 1024 * 1024
SEND_SCRIPT = os.path.join(ROOT, "tg_send.py")
VENV_PY = os.path.join(ROOT, ".venv", "bin", "python")
TRANSCRIBE_SCRIPT = os.path.join(ROOT, "transcribe.py")
TTS_SCRIPT = os.path.join(ROOT, "tts.py")
AUDIO_EXTS = {".oga", ".ogg", ".opus", ".mp3", ".m4a", ".wav", ".webm", ".flac"}


def log(*a):
    print(datetime.now().strftime("%H:%M:%S"), *a, flush=True)


def find_claude() -> str | None:
    env = os.environ.get("CLAUDE_BIN")
    if env:
        return env
    p = shutil.which("claude") or (os.path.expanduser("~/.local/bin/claude")
                                   if os.path.exists(os.path.expanduser("~/.local/bin/claude")) else None)
    if p:
        return p
    # Claude desktop app ships its own copy of the CLI.
    cands = glob.glob(os.path.expanduser("~/.config/Claude/claude-code/*/*/claude"))
    cands.sort(key=os.path.getmtime, reverse=True)
    return cands[0] if cands else None


CLAUDE_BIN = find_claude()

SYSTEM_RULES = f"""You are Claude Code, reached from a Telegram Mini App on the user's phone, \
not from a terminal. Keep that in mind:
1. Your replies render as GitHub-flavoured Markdown (headings, tables, fenced code with a \
language tag, task lists). Keep them readable on a narrow phone screen: short paragraphs, \
no very wide tables.
2. To hand the user a file (log, screenshot, build artifact…), send it to their Telegram \
chat: python3 {SEND_SCRIPT} --file <absolute_path> ["caption"]  (use --photo for images). \
For an explicit notification: python3 {SEND_SCRIPT} "text". Never claim you sent something \
without running it.
3. Files the user attaches arrive as `[Attached: /abs/path]` or `[Attached image: /abs/path]` \
lines. Always open them with the Read tool before answering — Read shows you images, so you \
can describe photos, read screenshots, extract text and data from them.
4. Messages may be voice dictation (English or Russian): forgive recognition typos and answer \
in the language the user wrote in."""


# ---------------------------------------------------------------------------
# Persistent app state (pins, renames, hidden chats, spend)
# ---------------------------------------------------------------------------

_state_lock = threading.Lock()
_state: dict = {"meta": {}, "usage": {"runs": 0, "cost_usd": 0.0, "by_session": {}}}


def load_state():
    global _state
    try:
        with open(STATE_FILE) as f:
            data = json.load(f)
        _state.update(data)
    except (FileNotFoundError, ValueError):
        pass


def save_state():
    with _state_lock:
        tmp = STATE_FILE + ".tmp"
        with open(tmp, "w") as f:
            json.dump(_state, f, indent=1)
        os.replace(tmp, STATE_FILE)


def session_meta(sid: str) -> dict:
    return _state["meta"].get(sid, {})


def update_meta(sid: str, **kw):
    with _state_lock:
        m = _state["meta"].setdefault(sid, {})
        for k, v in kw.items():
            if v is None:
                m.pop(k, None)
            else:
                m[k] = v
    save_state()


def add_cost(sid: str, cost: float):
    with _state_lock:
        u = _state["usage"]
        u["runs"] += 1
        u["cost_usd"] += cost or 0.0
        u["by_session"][sid] = u["by_session"].get(sid, 0.0) + (cost or 0.0)
    save_state()


# ---------------------------------------------------------------------------
# Telegram initData verification
# ---------------------------------------------------------------------------

def verify_init_data(init_data: str) -> dict | None:
    """Return the Telegram user dict if initData is genuine, fresh and allowed."""
    if not TOKEN or not init_data:
        return None
    try:
        pairs = urllib.parse.parse_qsl(init_data, keep_blank_values=True, strict_parsing=True)
    except ValueError:
        return None
    data = dict(pairs)
    their_hash = data.pop("hash", "")
    check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret = hmac.new(b"WebAppData", TOKEN.encode(), hashlib.sha256).digest()
    ours = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not their_hash or not hmac.compare_digest(ours, their_hash):
        return None
    try:
        if time.time() - int(data.get("auth_date", "0")) > AUTH_MAX_AGE:
            return None
        user = json.loads(data.get("user", "{}"))
    except ValueError:
        return None
    if str(user.get("id")) not in ALLOWED_USERS:
        return None
    return user


# ---------------------------------------------------------------------------
# Reading Claude Code sessions from ~/.claude/projects
# ---------------------------------------------------------------------------

_SKIP_TYPES = re.compile(r'^\{"type":"(api-request|queue-operation|file-history|atis|tools-used|'
                         r'agent-name|last-prompt|attachment)')
_REMINDER = re.compile(r"<system-reminder>.*?</system-reminder>", re.S)
_CMD = re.compile(r"<command-name>(.*?)</command-name>", re.S)
_CMD_ARGS = re.compile(r"<command-args>(.*?)</command-args>", re.S)
_TAGGED = re.compile(r"<(local-command-stdout|local-command-stderr|command-message|"
                     r"pasted_content[^>]*)>.*?</\1[^>]*>", re.S)

_index_cache: dict[str, tuple[float, int, dict]] = {}
_index_lock = threading.Lock()


_BASH_IN = re.compile(r"<bash-input>(.*?)</bash-input>", re.S)
_BASH_OUT = re.compile(r"<bash-(stdout|stderr)>(.*?)</bash-\1>", re.S)


CALL_NOTE = ("[Call mode: the user is on a voice call and reads your reply on their phone. Answer briefly and "
             "conversationally, lead with the result, and before longer work say in one line what you are about to do.]")


def _clean_user_text(text: str) -> str:
    text = text.replace("\n" + CALL_NOTE, "").replace(CALL_NOTE, "")
    b = _BASH_IN.search(text)
    if b:  # a command the user ran in the desktop app's terminal: show it like a shell line
        out = "\n".join(m.group(2).strip() for m in _BASH_OUT.finditer(text) if m.group(2).strip())
        out = re.sub(r"\[(No output was captured|The user typed into).*?\]", "", out, flags=re.S).strip()
        return "$ " + b.group(1).strip() + ("\n" + _short_block(out, 600) if out else "")
    m = _CMD.search(text)
    if m:
        args = _CMD_ARGS.search(text)
        return (m.group(1).strip() + " " + (args.group(1).strip() if args else "")).strip()
    text = _REMINDER.sub("", text)
    text = re.sub(r"<pasted_content[^>]*>", "", text).replace("</pasted_content>", "")
    text = re.sub(r"</?pasted_content_[a-z0-9]+>", "", text)
    return text.strip()


_ATTACH_LINE = re.compile(r"^\[(Attached image|Attached|Voice transcript): ?(.*?)\](?: \(look at it with the Read tool\))?$", re.M)


def _label_attachments(text: str) -> str:
    """For titles/previews: '[Attached image: /x.png]' -> '🖼 Photo', voice -> its transcript."""
    def sub(m):
        kind = m.group(1)
        if kind == "Voice transcript":
            return "🎤 " + m.group(2)
        return "🖼 Photo" if kind == "Attached image" else "📎 " + os.path.basename(m.group(2))
    return _ATTACH_LINE.sub(sub, text).replace("\n", " ").strip() if "[" in text else text


def _iter_lines(path: str):
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if _SKIP_TYPES.match(line):
                continue
            try:
                yield json.loads(line)
            except ValueError:
                continue


def _user_texts(content) -> list[str]:
    if isinstance(content, str):
        return [content]
    out = []
    for b in content or []:
        if isinstance(b, dict) and b.get("type") == "text":
            out.append(b.get("text", ""))
    return out


def _index_file(path: str) -> dict:
    sid = os.path.splitext(os.path.basename(path))[0]
    info = {"id": sid, "cwd": None, "title": None, "summary": None, "first": None,
            "last": None, "last_role": None, "count": 0, "entry": None, "git_branch": None}
    custom = None
    for e in _iter_lines(path):
        t = e.get("type")
        if t == "custom-title":
            custom = e.get("customTitle") or custom
            continue
        if t == "summary":
            info["summary"] = e.get("summary") or info["summary"]
            continue
        if t not in ("user", "assistant") or e.get("isSidechain"):
            continue
        info["cwd"] = info["cwd"] or e.get("cwd")
        info["entry"] = info["entry"] or e.get("entrypoint")
        info["git_branch"] = (e.get("gitBranch") if e.get("gitBranch") not in (None, "", "HEAD") else None) or info["git_branch"]
        msg = e.get("message") or {}
        if t == "user":
            if e.get("isMeta") or e.get("isCompactSummary"):
                continue
            txt = "\n".join(_clean_user_text(x) for x in _user_texts(msg.get("content")))
            txt = _label_attachments(txt.strip())
            if not txt:
                continue
            info["count"] += 1
            info["first"] = info["first"] or txt
            info["last"], info["last_role"] = txt, "user"
        else:
            for b in msg.get("content") or []:
                if isinstance(b, dict) and b.get("type") == "text" and b.get("text", "").strip():
                    info["last"], info["last_role"] = b["text"].strip(), "assistant"
                    info["count"] += 1
    info["title"] = custom or info["summary"] or info["first"]
    return info


LIVE_DIR = os.path.expanduser("~/.claude/sessions")


DESKTOP_DIR = os.path.expanduser(os.environ.get("CLAUDE_DESKTOP_SESSIONS",
                                                "~/.config/Claude/claude-code-sessions"))
_desk_cache: dict = {"t": 0.0, "by_cli": {}, "superseded": set()}


def desktop_records() -> dict:
    """What the Claude desktop app knows about its Code sessions (title, archived, model),
    keyed by the CLI session id whose transcript we read. Refreshed every few seconds."""
    if time.time() - _desk_cache["t"] < 3:
        return _desk_cache
    by_cli: dict[str, dict] = {}
    superseded: set[str] = set()
    for f in glob.glob(os.path.join(DESKTOP_DIR, "*", "*", "local_*.json")):
        try:
            with open(f) as fh:
                d = json.load(fh)
        except (OSError, ValueError):
            continue
        cur = d.get("lastAssistantCliSessionId") or d.get("cliSessionId")
        if not cur:
            continue
        rec = {"local_id": d.get("sessionId"), "title": d.get("title"),
               "title_source": d.get("titleSource"), "archived": bool(d.get("isArchived")),
               "model": d.get("model"), "effort": d.get("effort")}
        by_cli[cur] = rec
        first = d.get("cliSessionId")
        if first and first != cur:
            superseded.add(first)  # the desktop moved this chat to a newer transcript
    _desk_cache.update(t=time.time(), by_cli=by_cli, superseded=superseded)
    return _desk_cache


def live_sessions() -> dict[str, dict]:
    """Claude Code processes open right now (terminal TUI, desktop app…), keyed by session id.
    Each registers ~/.claude/sessions/<pid>.json; we keep only ones whose process still runs
    (start time checked, so a recycled pid doesn't count)."""
    out: dict[str, dict] = {}
    for f in glob.glob(os.path.join(LIVE_DIR, "*.json")):
        try:
            with open(f) as fh:
                d = json.load(fh)
            pid = int(d["pid"])
            with open(f"/proc/{pid}/stat") as fh:
                fields = fh.read().rsplit(")", 1)[1].split()
            start, ppid = fields[19], int(fields[1])
        except (OSError, ValueError, KeyError, IndexError):
            continue
        if str(d.get("procStart") or start) != start or d.get("kind") != "interactive":
            continue
        if ppid == os.getpid():
            continue  # a turn this server started from the Mini App, not another window
        ep = d.get("entrypoint") or ""
        where = "terminal" if ep == "cli" else "desktop" if "desktop" in ep else "sdk"
        prev = out.get(d.get("sessionId"))
        # open in several places: prefer terminal, then desktop, then SDK
        rank = {"terminal": 0, "desktop": 1, "sdk": 2}
        if prev and rank[prev["where"]] <= rank[where]:
            continue
        out[d.get("sessionId")] = {"pid": pid, "where": where, "name": d.get("name"),
                                   "status": d.get("status"),
                                   "started": (d.get("startedAt") or 0) / 1000, "cwd": d.get("cwd")}
    return out


def list_sessions() -> list[dict]:
    files = glob.glob(os.path.join(PROJECTS_DIR, "*", "*.jsonl"))
    live = live_sessions()
    desk = desktop_records()
    out = []
    seen = set()
    for path in files:
        try:
            st = os.stat(path)
        except OSError:
            continue
        with _index_lock:
            cached = _index_cache.get(path)
        if cached and cached[0] == st.st_mtime and cached[1] == st.st_size:
            info = cached[2]
        else:
            try:
                info = _index_file(path)
            except OSError:
                continue
            with _index_lock:
                _index_cache[path] = (st.st_mtime, st.st_size, info)
        if info["count"] == 0 and info["id"] not in RUNNERS and info["id"] not in live:
            continue
        if info["id"] in seen or info["id"] in desk["superseded"]:
            continue
        seen.add(info["id"])
        meta = session_meta(info["id"])
        drec = desk["by_cli"].get(info["id"]) or {}
        lv = live.get(info["id"]) or {}
        r = RUNNERS.get(info["id"])
        out.append({
            "id": info["id"],
            "title": _short(meta.get("title") or drec.get("title") or info["title"] or "Untitled", 120),
            "cwd": info["cwd"],
            "project": _project_name(info["cwd"]),
            "scratch": bool(info["cwd"] and os.path.realpath(info["cwd"]).startswith(SCRATCH_ROOT + os.sep)),
            "preview": _short(info["last"] or "", 160),
            "last_role": info["last_role"],
            "count": info["count"],
            "updated": st.st_mtime,
            "entry": info["entry"],
            "branch": info["git_branch"],
            "pinned": bool(meta.get("pinned")),
            # archive state follows the desktop app unless changed here
            "hidden": bool(meta["hidden"]) if "hidden" in meta else bool(drec.get("archived")),
            "unread": bool(meta.get("unread")),
            "running": bool(r and r.running),
            "live": (live.get(info["id"]) or {}).get("where"),
            # a live TUI/desktop turn is in progress if its transcript was written very recently
            "active": bool(lv and (lv.get("status") not in (None, "idle")
                                   or time.time() - st.st_mtime < 12)),
            "desktop": bool(drec),
            "model": drec.get("model"),
            "source": ("desktop" if drec else "terminal" if info["entry"] == "cli" else
                       "desktop" if (info["entry"] or "").endswith("desktop") else "app"),
            "path": path,
        })
    out.sort(key=lambda s: (not s["pinned"], -s["updated"]))
    for s in out:
        s.pop("path", None)
    return out


def find_session_file(sid: str) -> str | None:
    if not re.fullmatch(r"[0-9a-fA-F-]{8,64}", sid):
        return None
    hits = glob.glob(os.path.join(PROJECTS_DIR, "*", sid + ".jsonl"))
    return max(hits, key=os.path.getmtime) if hits else None


def make_scratch_dir() -> str:
    """A fresh scratch folder next to the desktop app's own
    (scratch-workspaces/<account>/<org>/scratch-YYYY-MM-DD-xxxxxx)."""
    parents = [d for d in glob.glob(os.path.join(SCRATCH_ROOT, "*", "*")) if os.path.isdir(d)]
    parent = max(parents, key=os.path.getmtime) if parents else os.path.join(SCRATCH_ROOT, "miniapp")
    while True:
        path = os.path.join(parent, f"scratch-{datetime.now():%Y-%m-%d}-{uuid.uuid4().hex[:6]}")
        try:
            os.makedirs(path, mode=0o700)
            return path
        except FileExistsError:
            continue


def _scratch_dir(cwd: str | None) -> str | None:
    """The chat's working folder if it is a desktop-app scratch workspace, else None."""
    if not cwd:
        return None
    real = os.path.realpath(cwd)
    if not real.startswith(SCRATCH_ROOT + os.sep) or not os.path.isdir(real):
        return None
    return real


def _other_chats_in(folder: str, sid: str) -> int:
    n = 0
    for path in glob.glob(os.path.join(PROJECTS_DIR, "*", "*.jsonl")):
        if os.path.splitext(os.path.basename(path))[0] == sid:
            continue
        try:
            cwd = _index_file(path).get("cwd")
        except Exception:
            continue
        if cwd and (os.path.realpath(cwd) + os.sep).startswith(folder + os.sep):
            n += 1
    return n


def delete_session(sid: str, with_folder: bool) -> dict:
    """Move a chat's history (and optionally its scratch folder) into TRASH_DIR.
    Nothing is erased here; purge_trash() drops entries after TRASH_DAYS."""
    if not re.fullmatch(r"[0-9a-fA-F-]{8,64}", sid):
        raise ValueError("bad session id")
    r = RUNNERS.get(sid)
    if r and r.running:
        raise ValueError("Claude is still working in this chat — stop it first")
    if sid in live_sessions():
        raise ValueError("This chat is open in another window — close it there first")
    files = glob.glob(os.path.join(PROJECTS_DIR, "*", sid + ".jsonl"))
    if not files:
        raise KeyError("no such session")
    cwd = None
    for f in files:
        try:
            cwd = cwd or _index_file(f).get("cwd")
        except Exception:
            pass
    dest = os.path.join(TRASH_DIR, datetime.now().strftime("%Y%m%d-%H%M%S") + "-" + sid)
    os.makedirs(dest, exist_ok=True)
    moved = []
    for f in files:
        proj = os.path.basename(os.path.dirname(f))
        tdir = os.path.join(dest, "projects", proj)
        os.makedirs(tdir, exist_ok=True)
        shutil.move(f, os.path.join(tdir, os.path.basename(f)))
        moved.append(f)
        side = os.path.join(os.path.dirname(f), sid)  # subagent / tool-result folder
        if os.path.isdir(side):
            shutil.move(side, os.path.join(tdir, sid))
            moved.append(side)
    folder = _scratch_dir(cwd) if with_folder else None
    if folder and _other_chats_in(folder, sid) == 0:
        shutil.move(folder, os.path.join(dest, "scratch"))
        moved.append(folder)
    else:
        folder = None
    with open(os.path.join(dest, "restore.json"), "w") as fh:
        json.dump({"sid": sid, "deleted": time.time(), "cwd": cwd, "moved": moved,
                   "scratch": folder}, fh, indent=1)
    RUNNERS.pop(sid, None)
    with _state_lock:
        _state["meta"].pop(sid, None)
    save_state()
    with _index_lock:
        for f in files:
            _index_cache.pop(f, None)
    log(f"deleted {sid[:8]} -> {dest}")
    return {"ok": True, "trash": dest, "folder": bool(folder)}


def purge_trash():
    cutoff = time.time() - TRASH_DAYS * 86400
    for d in glob.glob(os.path.join(TRASH_DIR, "*")):
        try:
            if os.path.getmtime(d) < cutoff:
                shutil.rmtree(d)
                log(f"trash: purged {os.path.basename(d)}")
        except OSError as e:
            log(f"trash purge failed for {d}: {e}")


def _purge_loop():
    while True:
        purge_trash()
        time.sleep(6 * 3600)


def _short(s: str, n: int) -> str:
    s = re.sub(r"\s+", " ", s or "").strip()
    return s if len(s) <= n else s[: n - 1] + "…"


def _project_name(cwd: str | None) -> str:
    if not cwd:
        return "unknown"
    if "/scratch-workspaces/" in cwd:
        return "scratch"
    if os.path.normpath(cwd) == os.path.expanduser("~"):
        return "~"
    return os.path.basename(os.path.normpath(cwd)) or cwd


def tool_summary(name: str, inp: dict) -> str:
    inp = inp if isinstance(inp, dict) else {}
    def short_path(p):
        return "/".join(p.rstrip("/").rsplit("/", 2)[-2:]) if p else ""
    if name in ("Read", "Write", "Edit", "NotebookEdit", "MultiEdit"):
        return short_path(inp.get("file_path") or inp.get("notebook_path", ""))
    if name == "Bash":
        return inp.get("description") or _short(inp.get("command", ""), 120)
    if name in ("Grep", "Glob"):
        return inp.get("pattern", "")
    if name in ("Agent", "Task"):
        return inp.get("description") or _short(inp.get("prompt", ""), 80)
    if name == "WebFetch":
        return inp.get("url", "")
    if name == "WebSearch":
        return inp.get("query", "")
    if name == "TodoWrite":
        return f"{len(inp.get('todos', []))} todos"
    for v in inp.values():
        if isinstance(v, str) and v.strip():
            return _short(v, 90)
    return ""


def tool_detail(name: str, inp: dict) -> str:
    inp = inp if isinstance(inp, dict) else {}
    if name == "Bash":
        return "$ " + inp.get("command", "")
    if name == "Edit":
        return f"{inp.get('file_path','')}\n--- old\n{inp.get('old_string','')}\n+++ new\n{inp.get('new_string','')}"
    if name == "Write":
        return f"{inp.get('file_path','')}\n{inp.get('content','')}"
    return json.dumps(inp, ensure_ascii=False, indent=1)


def _result_text(content) -> str:
    if isinstance(content, str):
        return content
    parts = []
    for b in content or []:
        if isinstance(b, dict):
            if b.get("type") == "text":
                parts.append(b.get("text", ""))
            elif b.get("type") == "image":
                parts.append("[image]")
    return "\n".join(parts)


def _compact_text(parts: list[str]) -> str:
    """The summary Claude Code writes when it compacts a chat, minus its boilerplate."""
    txt = "\n".join(parts)
    txt = re.sub(r"<system-reminder>.*?</system-reminder>", "", txt, flags=re.S)
    txt = re.sub(r"^This session is being continued from a previous conversation[^\n]*\n+", "", txt.strip())
    txt = re.split(r"\n+If you need specific details from before compaction", txt)[0]
    return txt.strip()


def read_transcript(path: str) -> list[dict]:
    """Turn a session .jsonl into display items:
    {role:user|assistant, text} and {role:tool, id, name, summary, detail, output, error}."""
    items: list[dict] = []
    tools: dict[str, dict] = {}
    boundary: dict = {}
    for e in _iter_lines(path):
        t = e.get("type")
        if t == "system" and e.get("subtype") == "compact_boundary":
            boundary = e.get("compactMetadata") or {}
            continue
        if t == "user" and e.get("isCompactSummary") and not e.get("isSidechain"):
            items.append({"role": "system", "kind": "compact", "ts": e.get("timestamp"),
                          "text": _compact_text(_user_texts((e.get("message") or {}).get("content"))),
                          "trigger": boundary.get("trigger"), "pre": boundary.get("preTokens"),
                          "post": boundary.get("postTokens"), "id": e.get("uuid")})
            boundary = {}
            continue
        if t not in ("user", "assistant") or e.get("isSidechain"):
            continue
        msg = e.get("message") or {}
        ts = e.get("timestamp")
        content = msg.get("content")
        if t == "user":
            if isinstance(content, list):
                for b in content:
                    if isinstance(b, dict) and b.get("type") == "tool_result":
                        tl = tools.get(b.get("tool_use_id"))
                        if tl is not None:
                            tl["output"] = _short_block(_result_text(b.get("content")), 4000)
                            tl["error"] = bool(b.get("is_error"))
            if e.get("isMeta"):
                continue
            txt = "\n".join(_clean_user_text(x) for x in _user_texts(content)).strip()
            imgs = sum(1 for b in (content if isinstance(content, list) else [])
                       if isinstance(b, dict) and b.get("type") == "image")
            if imgs:
                txt = (txt + "\n" if txt else "") + "🖼 " + ("image" if imgs == 1 else f"{imgs} images")
            if txt:
                items.append({"role": "user", "text": txt, "ts": ts})
        else:
            for b in content or []:
                if not isinstance(b, dict):
                    continue
                if b.get("type") == "text" and b.get("text", "").strip():
                    if items and items[-1]["role"] == "assistant" and items[-1].get("mid") == msg.get("id"):
                        items[-1]["text"] += "\n\n" + b["text"]
                    else:
                        items.append({"role": "assistant", "text": b["text"], "ts": ts, "mid": msg.get("id")})
                elif b.get("type") == "tool_use":
                    name = b.get("name", "tool")
                    tl = {"role": "tool", "id": b.get("id"), "name": name,
                          "summary": tool_summary(name, b.get("input")),
                          "detail": _short_block(tool_detail(name, b.get("input")), 3000),
                          "output": None, "error": False, "ts": ts}
                    tools[b.get("id")] = tl
                    items.append(tl)
    for it in items:
        it.pop("mid", None)
    return items


def _short_block(s: str, n: int) -> str:
    return s if len(s) <= n else s[:n] + f"\n… ({len(s) - n} more chars)"


# ---------------------------------------------------------------------------
# Running claude -p turns
# ---------------------------------------------------------------------------

class Runner:
    """One live claude process (plus queued follow-ups) for one session."""

    def __init__(self, sid: str, cwd: str, is_new: bool):
        self.sid = sid
        self.cwd = cwd
        self.is_new = is_new
        self.events: list[dict] = []
        self.cond = threading.Condition()
        self.pending: "queue.Queue[str]" = queue.Queue()
        self.proc: subprocess.Popen | None = None
        self.running = False
        self.stopped = False
        self.started_at = 0.0
        self.title_hint = ""
        self.model: str | None = None

    # events --------------------------------------------------------------
    def emit(self, ev: dict):
        with self.cond:
            ev["seq"] = len(self.events)
            self.events.append(ev)
            self.cond.notify_all()

    def wait_events(self, after: int, timeout: float) -> list[dict]:
        with self.cond:
            if len(self.events) <= after:
                self.cond.wait(timeout)
            return self.events[after:]

    # control -------------------------------------------------------------
    def submit(self, text: str):
        if not self.title_hint:
            self.title_hint = text
        self.pending.put(text)
        if not self.running:
            self.running = True
            threading.Thread(target=self._loop, daemon=True, name=f"run-{self.sid[:8]}").start()
        else:
            self.emit({"type": "queued", "text": text})

    def stop(self):
        self.stopped = True
        while not self.pending.empty():
            try:
                self.pending.get_nowait()
            except queue.Empty:
                break
        p = self.proc
        if p and p.poll() is None:
            try:
                os.killpg(p.pid, signal.SIGTERM)
            except (ProcessLookupError, PermissionError):
                p.terminate()

    def _loop(self):
        try:
            while True:
                try:
                    text = self.pending.get_nowait()
                except queue.Empty:
                    break
                self.stopped = False
                self._wait_for_other_window()
                if self.stopped:
                    continue
                self._run_once(text)
                self.is_new = False
        finally:
            self.running = False
            self.emit({"type": "idle"})

    def _wait_for_other_window(self):
        """If Claude is mid-turn on this chat in the desktop app or a terminal, wait for that
        turn to end so the two don't write the same transcript at once."""
        told = False
        deadline = time.time() + 1800
        while not self.stopped and time.time() < deadline:
            lv = live_sessions().get(self.sid)
            if not lv or lv.get("status") in (None, "idle"):
                return
            if not told:
                where = "a terminal" if lv["where"] == "terminal" else "the desktop app"
                self.emit({"type": "waiting", "where": lv["where"],
                           "text": f"Waiting for Claude to finish in {where}…"})
                told = True
            time.sleep(2)

    def _run_once(self, text: str):
        if not CLAUDE_BIN:
            self.emit({"type": "error", "text": "claude CLI not found — set CLAUDE_BIN"})
            return
        cmd = [CLAUDE_BIN, "-p", "--verbose", "--output-format", "stream-json",
               "--include-partial-messages", "--append-system-prompt", SYSTEM_RULES]
        if PERMISSION_MODE == "bypassPermissions":
            cmd.append("--dangerously-skip-permissions")
        elif PERMISSION_MODE:
            cmd += ["--permission-mode", PERMISSION_MODE]
        if self.model or CLAUDE_MODEL:
            cmd += ["--model", self.model or CLAUDE_MODEL]
        cmd += (["--session-id", self.sid] if self.is_new else ["--resume", self.sid])
        cmd += ["--", text]
        # Drop anything a parent Claude/desktop session leaked into our env so the
        # CLI uses this machine's own login, and keep the bot token only for tg_send.
        env = {k: v for k, v in os.environ.items()
               if not (k.startswith(("CLAUDE_", "CLAUDECODE", "ANTHROPIC_BASE_URL", "USE_LOCAL_OAUTH",
                                     "USE_STAGING_OAUTH", "MCP_")) or k == "CLAUDE_CONFIG_DIR")}
        env["TG_BOT_TOKEN"] = TOKEN
        if ALLOWED_USERS:
            env["TG_CHAT_ID"] = sorted(ALLOWED_USERS)[0]
        env.pop("TG_THREAD_ID", None)
        self.started_at = time.time()
        self.emit({"type": "start", "text": text})
        log(f"[{self.sid[:8]}] run in {self.cwd}: {text[:60]!r}")
        try:
            self.proc = subprocess.Popen(cmd, cwd=self.cwd, env=env, stdin=subprocess.DEVNULL,
                                         stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                         text=True, bufsize=1, start_new_session=True)
        except OSError as e:
            self.emit({"type": "error", "text": f"could not start claude: {e}"})
            return
        stderr_buf: list[str] = []
        threading.Thread(target=lambda: stderr_buf.extend(self.proc.stderr), daemon=True).start()
        result = None
        for line in self.proc.stdout:
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            et = ev.get("type")
            if et == "stream_event":
                se = ev.get("event") or {}
                if se.get("type") == "content_block_delta":
                    d = se.get("delta") or {}
                    if d.get("type") == "text_delta" and not ev.get("parent_tool_use_id"):
                        self.emit({"type": "delta", "text": d.get("text", "")})
                    elif d.get("type") == "thinking_delta":
                        self.emit({"type": "thinking"})
            elif et == "assistant" and not ev.get("parent_tool_use_id"):
                for b in (ev.get("message") or {}).get("content") or []:
                    if b.get("type") == "text":
                        self.emit({"type": "text", "text": b.get("text", "")})
                    elif b.get("type") == "tool_use":
                        n = b.get("name", "tool")
                        self.emit({"type": "tool", "id": b.get("id"), "name": n,
                                   "summary": tool_summary(n, b.get("input")),
                                   "detail": _short_block(tool_detail(n, b.get("input")), 3000)})
            elif et == "user" and not ev.get("parent_tool_use_id"):
                for b in (ev.get("message") or {}).get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "tool_result":
                        self.emit({"type": "tool_result", "id": b.get("tool_use_id"),
                                   "output": _short_block(_result_text(b.get("content")), 4000),
                                   "error": bool(b.get("is_error"))})
            elif et == "result":
                result = ev
        self.proc.wait()
        dur = time.time() - self.started_at
        if self.stopped:
            self.emit({"type": "done", "stopped": True, "duration": dur})
            return
        if result is None:
            err = "".join(stderr_buf).strip() or f"claude exited with code {self.proc.returncode}"
            self.emit({"type": "error", "text": _short_block(err, 2000)})
            return
        cost = result.get("total_cost_usd") or 0.0
        add_cost(self.sid, cost)
        is_err = bool(result.get("is_error"))
        if is_err:
            self.emit({"type": "error", "text": result.get("result") or "error"})
        self.emit({"type": "done", "cost": cost, "duration": dur, "error": is_err,
                   "turns": result.get("num_turns")})
        if not is_err and NOTIFY_AFTER and dur >= NOTIFY_AFTER:
            update_meta(self.sid, unread=True)
            notify_done(self.sid, result.get("result") or "", dur)


RUNNERS: dict[str, Runner] = {}
_runners_lock = threading.Lock()


def get_runner(sid: str, cwd: str, is_new: bool) -> Runner:
    with _runners_lock:
        r = RUNNERS.get(sid)
        if r is None:
            r = RUNNERS[sid] = Runner(sid, cwd, is_new)
        return r


# ---------------------------------------------------------------------------
# Usage / quota (same undocumented endpoint the CLI's /usage uses)
# ---------------------------------------------------------------------------

def fetch_quota() -> tuple[dict | None, str | None]:
    try:
        with open(CREDENTIALS_FILE) as f:
            token = json.load(f)["claudeAiOauth"]["accessToken"]
    except (OSError, KeyError, ValueError):
        return None, "no CLI login on this machine (run `claude /login`)"
    req = urllib.request.Request("https://api.anthropic.com/api/oauth/usage", headers={
        "Authorization": f"Bearer {token}", "anthropic-beta": "oauth-2025-04-20",
        "anthropic-version": "2023-06-01"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            data = json.loads(r.read())
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}" + (" — login expired" if e.code in (401, 403) else "")
    except (urllib.error.URLError, OSError, ValueError) as e:
        return None, str(e)
    windows = []
    for label, key in (("5 hours", "five_hour"), ("7 days", "seven_day"),
                       ("7 days · Opus", "seven_day_opus"), ("7 days · Sonnet", "seven_day_sonnet")):
        w = data.get(key) or {}
        if w.get("utilization") is not None:
            windows.append({"label": label, "key": key, "used": w["utilization"], "resets_at": w.get("resets_at")})
    return {"windows": windows}, None


# ---------------------------------------------------------------------------
# Telegram bot (long polling): /start → Open button, notifications
# ---------------------------------------------------------------------------

def tg(method: str, payload: dict, timeout=40) -> dict:
    req = urllib.request.Request(f"https://api.telegram.org/bot{TOKEN}/{method}",
                                 data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def open_button(text="Open Claude", sid: str | None = None) -> dict:
    url = WEBAPP_URL + "/" + (f"?chat={sid}" if sid else "")
    return {"inline_keyboard": [[{"text": text, "web_app": {"url": url}}]]}


def notify_done(sid: str, result: str, dur: float):
    if not TOKEN or not WEBAPP_URL or not ALLOWED_USERS:
        return
    title = _short(session_meta(sid).get("title") or (RUNNERS[sid].title_hint if sid in RUNNERS else ""), 60)
    text = f"✅ Done in {int(dur)}s — {title}\n\n{_short(result, 600)}"
    for uid in ALLOWED_USERS:
        try:
            tg("sendMessage", {"chat_id": int(uid), "text": text, "disable_notification": False,
                               "reply_markup": open_button("Open chat", sid)})
        except Exception as e:  # noqa: BLE001
            log("notify failed:", e)


def bot_loop():
    if not WEBAPP_URL:
        log("WEBAPP_URL not set — bot menu button not configured")
    else:
        try:
            tg("setChatMenuButton", {"menu_button": {"type": "web_app", "text": "Claude",
                                                     "web_app": {"url": WEBAPP_URL + "/"}}})
            tg("setMyCommands", {"commands": [{"command": "start", "description": "Open the Claude app"},
                                              {"command": "id", "description": "Show your Telegram user id"}]})
            log("bot menu button →", WEBAPP_URL)
        except Exception as e:  # noqa: BLE001
            log("could not set menu button:", e)
    offset = 0
    while True:
        try:
            res = tg("getUpdates", {"timeout": 30, "offset": offset, "allowed_updates": ["message"]}, timeout=45)
        except Exception as e:  # noqa: BLE001
            log("getUpdates:", e)
            time.sleep(5)
            continue
        for upd in res.get("result", []):
            offset = upd["update_id"] + 1
            msg = upd.get("message") or {}
            uid = str((msg.get("from") or {}).get("id", ""))
            chat = (msg.get("chat") or {}).get("id")
            if not chat or (msg.get("chat") or {}).get("type") != "private":
                continue
            text = (msg.get("text") or "").strip()
            try:
                if uid not in ALLOWED_USERS:
                    frm = msg.get("from") or {}
                    log(f"bot: message from non-allowed user id={uid} name={frm.get('first_name')!r} "
                        f"username={frm.get('username')!r}")
                    tg("sendMessage", {"chat_id": chat, "text":
                        f"This bot is private.\nYour Telegram user id is {uid} — the owner can add it "
                        "to TG_ALLOWED_USERS."})
                elif text.startswith("/id"):
                    tg("sendMessage", {"chat_id": chat, "text": f"Your user id: {uid}"})
                elif WEBAPP_URL:
                    tg("sendMessage", {"chat_id": chat, "text":
                        "All your Claude Code chats on this machine, in one place. Tap to open.",
                        "reply_markup": open_button()})
            except Exception as e:  # noqa: BLE001
                log("bot reply failed:", e)


# ---------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------

class Transcriber:
    """Keeps one `transcribe.py --serve` process (Whisper model loaded) alive."""

    def __init__(self):
        self.lock = threading.Lock()
        self.proc: subprocess.Popen | None = None

    @property
    def available(self) -> bool:
        return os.path.isfile(VENV_PY) and os.path.isfile(TRANSCRIBE_SCRIPT)

    def _ensure(self):
        if self.proc and self.proc.poll() is None:
            return
        self.proc = subprocess.Popen([VENV_PY, TRANSCRIBE_SCRIPT, "--serve"], stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, text=True, bufsize=1, cwd=ROOT)
        ready = self.proc.stdout.readline()
        if not ready:
            raise RuntimeError("speech model failed to start")
        log("whisper ready:", ready.strip())

    def warm(self):
        if self.available:
            threading.Thread(target=lambda: self.run(None), daemon=True).start()

    def run(self, path: str | None, lang: str = "auto") -> dict:
        if not self.available:
            return {"error": "speech recognition not installed (see README)"}
        with self.lock:
            try:
                self._ensure()
                if path is None:
                    return {}
                self.proc.stdin.write(json.dumps({"path": path, "lang": lang}) + "\n")
                self.proc.stdin.flush()
                line = self.proc.stdout.readline()
                return json.loads(line) if line else {"error": "speech model crashed"}
            except (OSError, ValueError, RuntimeError) as e:
                self.proc = None
                return {"error": str(e)}


TRANSCRIBER = Transcriber()


class Speaker:
    """Keeps one `tts.py --serve` process (Piper voices loaded) alive for call mode."""

    def __init__(self):
        self.lock = threading.Lock()
        self.proc: subprocess.Popen | None = None

    @property
    def available(self) -> bool:
        return os.path.isfile(VENV_PY) and os.path.isfile(TTS_SCRIPT) and bool(glob.glob(os.path.join(ROOT, "voices", "*.onnx")))

    def run(self, text: str, voice: str = "irina") -> tuple[bytes, str] | None:
        if not self.available:
            return None
        out = os.path.join(UPLOAD_DIR, f".tts-{uuid.uuid4().hex}")
        path = None
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        with self.lock:
            try:
                if not (self.proc and self.proc.poll() is None):
                    self.proc = subprocess.Popen([VENV_PY, TTS_SCRIPT, "--serve"], stdin=subprocess.PIPE,
                                                 stdout=subprocess.PIPE, text=True, bufsize=1, cwd=ROOT)
                self.proc.stdin.write(json.dumps({"text": text, "out": out, "voice": voice}) + "\n")
                self.proc.stdin.flush()
                res = json.loads(self.proc.stdout.readline() or "{}")
                if not res.get("ok"):
                    log("tts failed:", res.get("error"))
                    return None
                path = res["path"]
                with open(path, "rb") as f:
                    return f.read(), res.get("mime") or "audio/wav"
            except (OSError, ValueError) as e:
                self.proc = None
                log("tts failed:", e)
                return None
            finally:
                for f in glob.glob(out + ".*"):
                    try:
                        os.remove(f)
                    except OSError:
                        pass


SPEAKER = Speaker()
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".bmp"}


class Handler(BaseHTTPRequestHandler):
    server_version = "ClaudeMiniApp/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # quieter logs
        if not self.path.startswith("/api/sessions/") or "/stream" not in self.path:
            log(self.command, self.path.split("?")[0], args[1] if len(args) > 1 else "")

    # helpers -------------------------------------------------------------
    def _send(self, code: int, body: bytes, ctype: str, extra: dict | None = None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8",
                   {"Cache-Control": "no-store"})

    def err(self, code, msg):
        self.json({"error": msg}, code)

    def body_json(self) -> dict:
        n = int(self.headers.get("Content-Length") or 0)
        if n > 1_000_000:
            raise ValueError("body too large")
        raw = self.rfile.read(n) if n else b"{}"
        return json.loads(raw or b"{}")

    def auth(self) -> dict | None:
        h = self.headers.get("Authorization", "")
        if not h.startswith("tma "):
            return None
        return verify_init_data(h[4:])

    # routing -------------------------------------------------------------
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        if not path.startswith("/api/"):
            return self.static(path)
        if not self.auth():
            return self.err(401, "unauthorized")
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(self.path).query))
        try:
            if path == "/api/sessions":
                return self.json({"sessions": list_sessions(), "claude": bool(CLAUDE_BIN)})
            m = re.fullmatch(r"/api/sessions/([\w-]+)", path)
            if m:
                return self.get_session(m.group(1), q)
            m = re.fullmatch(r"/api/sessions/([\w-]+)/stream", path)
            if m:
                return self.stream(m.group(1), int(q.get("after", "0")))
            if path == "/api/projects":
                return self.projects()
            if path == "/api/dirs":
                return self.dirs(q.get("path") or "~")
            if path == "/api/usage":
                quota, qerr = fetch_quota()
                u = _state["usage"]
                return self.json({"quota": quota, "quota_error": qerr,
                                  "spent": {"runs": u["runs"], "cost_usd": u["cost_usd"]}})
            if path == "/api/file":
                return self.serve_upload(q.get("path", ""))
            if path == "/api/me":
                return self.json({"ok": True, "claude_bin": bool(CLAUDE_BIN), "permission_mode": PERMISSION_MODE,
                                  "speech": TRANSCRIBER.available})
        except BrokenPipeError:
            return
        self.err(404, "not found")

    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if not self.auth():
            return self.err(401, "unauthorized")
        try:
            if path == "/api/upload":
                return self.upload()
            if path == "/api/transcribe":
                return self.transcribe()
            if path == "/api/tts":
                return self.tts()
            data = self.body_json()
            if path == "/api/sessions":
                return self.new_session(data)
            m = re.fullmatch(r"/api/sessions/([\w-]+)/(send|stop|meta|delete)", path)
            if m:
                sid, action = m.groups()
                if action == "send":
                    return self.send_msg(sid, data)
                if action == "delete":
                    try:
                        return self.json(delete_session(sid, bool(data.get("folder"))))
                    except ValueError as e:
                        return self.err(409, str(e))
                    except KeyError:
                        return self.err(404, "no such session")
                if action == "stop":
                    r = RUNNERS.get(sid)
                    if r:
                        r.stop()
                    return self.json({"ok": True})
                if action == "meta":
                    allowed = {k: data[k] for k in ("title", "pinned", "hidden", "unread") if k in data}
                    for k, v in list(allowed.items()):
                        if k == "hidden":
                            allowed[k] = bool(v)  # kept even when False: overrides desktop archive
                        elif v in (False, "", None):
                            allowed[k] = None
                    update_meta(sid, **allowed)
                    return self.json({"ok": True})
        except (ValueError, KeyError) as e:
            return self.err(400, str(e))
        self.err(404, "not found")

    # handlers ------------------------------------------------------------
    def static(self, path: str):
        if path in ("", "/"):
            path = "/index.html"
        full = os.path.normpath(os.path.join(WEB_DIR, path.lstrip("/")))
        if not full.startswith(WEB_DIR + os.sep) or not os.path.isfile(full):
            return self._send(404, b"not found", "text/plain")
        with open(full, "rb") as f:
            body = f.read()
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith("javascript"):
            ctype += "; charset=utf-8"
        self._send(200, body, ctype, {"Cache-Control": "no-cache"})

    def get_session(self, sid, q):
        path = find_session_file(sid)
        r = RUNNERS.get(sid)
        if not path and not r:
            return self.err(404, "no such session")
        mtime = os.path.getmtime(path) if path else 0
        if q.get("if_changed") and path and abs(float(q["if_changed"]) - mtime) < 1e-6:
            return self.json({"unchanged": True, "mtime": mtime})
        items = read_transcript(path) if path else []
        limit = int(q.get("limit", "400"))
        info = next((s for s in list_sessions() if s["id"] == sid), None)
        if session_meta(sid).get("unread"):
            update_meta(sid, unread=None)
        self.json({
            "id": sid, "info": info, "total": len(items), "items": items[-limit:],
            "running": bool(r and r.running), "seq": len(r.events) if r else 0,
            "cwd": (info or {}).get("cwd") or (r.cwd if r else None),
            "mtime": mtime,
        })

    def stream(self, sid, after):
        """Server-sent events with the live run of a session."""
        r = RUNNERS.get(sid)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        deadline = time.time() + 600
        try:
            if r is None:
                self.wfile.write(b'data: {"type":"idle"}\n\n')
                return
            while time.time() < deadline:
                evs = r.wait_events(after, 15)
                if not evs:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
                    if not r.running:
                        self.wfile.write(b'data: {"type":"idle"}\n\n')
                        return
                    continue
                for ev in evs:
                    self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode() + b"\n\n")
                after = evs[-1]["seq"] + 1
                self.wfile.flush()
                if evs[-1]["type"] == "idle":
                    return
        except (BrokenPipeError, ConnectionResetError):
            return

    def send_msg(self, sid, data):
        text = (data.get("text") or "").strip()
        files = data.get("files") or []
        text = self._attach(text, files)
        if not text:
            return self.err(400, "empty message")
        if data.get("call"):
            text += "\n" + CALL_NOTE
        r = RUNNERS.get(sid)
        if r is None:
            path = find_session_file(sid)
            if not path:
                return self.err(404, "no such session")
            info = _index_file(path)
            cwd = info["cwd"] or os.path.expanduser("~")
            if not os.path.isdir(cwd):
                return self.err(400, f"working directory is gone: {cwd}")
            r = get_runner(sid, cwd, is_new=False)
            # keep the model the desktop app uses for this chat
            r.model = (desktop_records()["by_cli"].get(sid) or {}).get("model")
        seq = len(r.events)
        r.submit(text)
        self.json({"ok": True, "seq": seq})

    def new_session(self, data):
        text = self._attach((data.get("text") or "").strip(), data.get("files") or [])
        if not text:
            return self.err(400, "empty message")
        if data.get("call"):
            text += "\n" + CALL_NOTE
        if data.get("scratch"):
            cwd = make_scratch_dir()
        else:
            cwd = os.path.abspath(os.path.expanduser(data.get("cwd") or "~"))
            if not os.path.isdir(cwd):
                return self.err(400, f"not a directory: {cwd}")
        sid = str(uuid.uuid4())
        if data.get("title"):
            update_meta(sid, title=data["title"])
        r = get_runner(sid, cwd, is_new=True)
        r.submit(text)
        self.json({"id": sid, "cwd": cwd})

    def _attach(self, text: str, files: list) -> str:
        notes = []
        for p in files:
            p = os.path.abspath(str(p))
            if not p.startswith(UPLOAD_DIR + os.sep) or not os.path.isfile(p):
                continue
            ext = os.path.splitext(p)[1].lower()
            if ext in AUDIO_EXTS:
                tr = TRANSCRIBER.run(p).get("text")
                if tr:
                    notes.append(f"[Voice transcript: {tr}]")
            if ext in IMAGE_EXTS:
                notes.append(f"[Attached image: {p}] (look at it with the Read tool)")
            else:
                notes.append(f"[Attached: {p}]")
        return "\n".join(notes + ([text] if text else []))

    def upload(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_UPLOAD:
            return self.err(413, "file too large (50 MB max)")
        name = urllib.parse.unquote(self.headers.get("X-Filename", "file"))
        name = re.sub(r"[^\w.\- ]+", "_", os.path.basename(name))[:100] or "file"
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        dest = os.path.join(UPLOAD_DIR, f"{datetime.now():%Y%m%d-%H%M%S}-{uuid.uuid4().hex[:6]}-{name}")
        remaining = n
        with open(dest, "wb") as f:
            while remaining:
                chunk = self.rfile.read(min(65536, remaining))
                if not chunk:
                    break
                f.write(chunk)
                remaining -= len(chunk)
        self.json({"path": dest, "name": name, "size": n - remaining})

    def tts(self):
        data = self.body_json()
        text = re.sub(r"\s+", " ", str(data.get("text") or "")).strip()[:1500]
        if not text:
            return self.err(400, "empty text")
        if not SPEAKER.available:
            return self.err(501, "text-to-speech not installed")
        t0 = time.time()
        voice = str(data.get("voice") or "irina")
        voice = {"indian": "madhur"}.get(voice, voice)
        if voice not in ("irina", "svetlana", "madhur"):
            voice = "irina"
        res = SPEAKER.run(text, voice)
        if res is None:
            return self.err(500, "speech synthesis failed")
        audio, mime = res
        log(f"tts {voice} {len(text)} chars in {time.time() - t0:.1f}s")
        self._send(200, audio, mime, {"Cache-Control": "no-store"})

    def transcribe(self):
        """Dictation: body is the recorded audio, ?lang=en|ru|auto. Returns text."""
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(self.path).query))
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > 25 * 1024 * 1024:
            return self.err(413, "recording too large")
        ext = {"audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "audio/mpeg": ".mp3",
               "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/aac": ".aac"}.get(
            (self.headers.get("Content-Type") or "").split(";")[0].strip(), ".webm")
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        dest = os.path.join(UPLOAD_DIR, f"voice-{datetime.now():%Y%m%d-%H%M%S}-{uuid.uuid4().hex[:6]}{ext}")
        with open(dest, "wb") as f:
            f.write(self.rfile.read(n))
        t0 = time.time()
        res = TRANSCRIBER.run(dest, q.get("lang", "auto"))
        try:
            os.remove(dest)
        except OSError:
            pass
        if "error" in res:
            return self.err(500, res["error"])
        log(f"transcribed {n // 1024} KB in {time.time() - t0:.1f}s lang={res.get('lang')}")
        self.json({"text": res.get("text", ""), "lang": res.get("lang")})

    def serve_upload(self, p: str):
        p = os.path.abspath(p)
        if not p.startswith(UPLOAD_DIR + os.sep) or not os.path.isfile(p):
            return self.err(404, "not found")
        with open(p, "rb") as f:
            body = f.read()
        self._send(200, body, mimetypes.guess_type(p)[0] or "application/octet-stream",
                   {"Cache-Control": "private, max-age=86400"})

    def projects(self):
        agg: dict[str, dict] = {}
        for s in list_sessions():
            if not s["cwd"]:
                continue
            a = agg.setdefault(s["cwd"], {"cwd": s["cwd"], "name": s["project"], "count": 0, "updated": 0})
            a["count"] += 1
            a["updated"] = max(a["updated"], s["updated"])
        out = [a for a in agg.values() if os.path.isdir(a["cwd"])]
        out.sort(key=lambda a: -a["updated"])
        self.json({"projects": out, "home": os.path.expanduser("~")})

    def dirs(self, path):
        p = os.path.abspath(os.path.expanduser(path))
        if not os.path.isdir(p):
            return self.err(400, "not a directory")
        try:
            names = sorted((n for n in os.listdir(p)
                            if not n.startswith(".") and os.path.isdir(os.path.join(p, n))), key=str.lower)
        except PermissionError:
            names = []
        self.json({"path": p, "parent": os.path.dirname(p) if p != "/" else None,
                   "dirs": names[:300], "git": os.path.isdir(os.path.join(p, ".git"))})


def main():
    if not TOKEN:
        sys.exit("TG_BOT_TOKEN is not set (see .env.example)")
    if not ALLOWED_USERS:
        log("WARNING: TG_ALLOWED_USERS is empty — nobody can use the app. Send /id to the bot to learn your id.")
    load_state()
    log(f"claude CLI: {CLAUDE_BIN or 'NOT FOUND'} · permission mode: {PERMISSION_MODE}")
    log(f"sessions from {PROJECTS_DIR}")
    if os.environ.get("BOT_POLLING", "1") != "0":
        threading.Thread(target=bot_loop, daemon=True, name="bot").start()
    TRANSCRIBER.warm()
    threading.Thread(target=_purge_loop, daemon=True, name="trash").start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    srv.daemon_threads = True
    log(f"listening on http://127.0.0.1:{PORT}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
