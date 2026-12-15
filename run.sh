#!/usr/bin/env bash
# Start the Mini App server. Config lives outside the repo so secrets never get committed:
#   ~/.config/tg-claude-miniapp/env   (TG_BOT_TOKEN, TG_ALLOWED_USERS, WEBAPP_URL, ...)
set -euo pipefail
cd "$(dirname "$0")"
CONF="${MINIAPP_ENV:-$HOME/.config/tg-claude-miniapp/env}"
[ -f "$CONF" ] || { echo "missing $CONF — copy .env.example there"; exit 1; }
set -a; . "$CONF"; set +a
export PATH="$HOME/.local/bin:$PATH"
exec python3 -u server.py
