#!/usr/bin/env bash
# Starts the site and a public cloudflared link. Stop both with Ctrl+C.
cd "$(dirname "$0")" || exit 1
pkill -f "http.server 8080" 2>/dev/null; sleep 1
python -m http.server 8080 --bind 127.0.0.1 --directory dist >/dev/null 2>&1 &
trap 'kill $! 2>/dev/null' EXIT
cloudflared tunnel --url http://127.0.0.1:8080
