# Claude Code — Telegram Mini App

Every Claude Code chat on this machine, in a Telegram Mini App on your phone.

- **All your chats in one list** — every session in `~/.claude/projects` (CLI, desktop app, anything),
  grouped by day, filterable by project, searchable. Pin, rename, archive.
- **Continue any chat or start a new one** in any folder (recent projects or a folder browser).
- **Live streaming** — the answer types out as Claude writes it; tool calls show up as collapsible steps
  with their commands and output. Stop button, follow-up messages queue while a turn runs.
- **Voice dictation (English / Russian / auto)** — tap the mic, speak, the text lands in the composer for
  you to edit. Transcribed locally with Whisper (`small` model), nothing leaves the machine.
- **Photos, screenshots and files** — camera, gallery or any file. Claude opens images with its Read tool,
  so it can describe photos, read screenshots, pull text and numbers out of them.
- **Notifications** — when a turn longer than 20 s finishes, the bot DMs you with an "Open chat" button.
- **Usage** — 5-hour / 7-day subscription windows and spend from the app.
- Follows your Telegram theme (light/dark), native back button and haptics.

## Setup

```bash
# 1. config (outside the repo, never committed)
mkdir -p ~/.config/tg-claude-miniapp && cp .env.example ~/.config/tg-claude-miniapp/env
chmod 600 ~/.config/tg-claude-miniapp/env   # then fill in TG_BOT_TOKEN, TG_ALLOWED_USERS, WEBAPP_URL

# 2. voice dictation (optional)
python3 -m venv .venv && .venv/bin/pip install -r requirements-voice.txt

# 3. expose it over HTTPS (Telegram requires it) — Tailscale Funnel
tailscale funnel --bg 8787

# 4. run
./run.sh
```

Send `/id` to the bot to learn your Telegram user id; anyone not in `TG_ALLOWED_USERS` is refused.
The Claude CLI must be logged in on this machine (`claude` then `/login`).

## Security

The server binds to 127.0.0.1 and is only reachable through the Funnel. Every API call carries Telegram's
signed `initData`; the server checks the HMAC against the bot token, its age, and the user id allowlist.
Claude runs with `--dangerously-skip-permissions` by default (same as the old bridge) — set
`CLAUDE_PERMISSION_MODE=acceptEdits` for a tighter mode.

## Files

| File | What |
|---|---|
| `server.py` | HTTP server, API, `claude -p` runner, bot loop (stdlib only) |
| `webapp/` | The Mini App (vanilla JS) |
| `transcribe.py` | Whisper speech-to-text worker |
| `tg_send.py` | Lets Claude send files/notifications to your Telegram |

### Read-aloud in call mode (optional)

Call mode can speak Claude's replies with [Piper](https://github.com/OHF-Voice/piper1-gpl), fully offline:

```bash
.venv/bin/pip install piper-tts
.venv/bin/python -m piper.download_voices --data-dir voices ru_RU-irina-medium en_US-lessac-medium
```

Voices are picked by script (Cyrillic → Russian). Override with `PIPER_VOICE_RU` / `PIPER_VOICE_EN`.
