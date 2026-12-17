#!/bin/bash
# Shares a password-protected practice copy of JobHunter on your home Wi-Fi. Undo: npm run practice:uninstall
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LABEL=com.jobhunter.practice
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
if [ ! -f "$ROOT/.env.practice" ]; then
  PW="$(LC_ALL=C tr -dc 'a-z' </dev/urandom | head -c 4)-$(LC_ALL=C tr -dc 'a-z' </dev/urandom | head -c 4)-$(LC_ALL=C tr -dc '0-9' </dev/urandom | head -c 4)"
  printf '# Password for the shared practice copy. Never committed (.env* is gitignored).\nJOBHUNTER_PASSWORD=%s\n' "$PW" > "$ROOT/.env.practice"
  chmod 600 "$ROOT/.env.practice"
fi
chmod +x "$ROOT/scripts/app/practice.sh"
mkdir -p "$ROOT/storage/logs" "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$ROOT/scripts/app/practice.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$ROOT/storage/logs/practice.log</string>
  <key>StandardErrorPath</key><string>$ROOT/storage/logs/practice.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null && sleep 1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
# Public link (Cloudflare quick tunnel), kept running like the app.
TLABEL=com.jobhunter.practice-link
TPLIST="$HOME/Library/LaunchAgents/$TLABEL.plist"
chmod +x "$ROOT/scripts/app/practice-tunnel.sh"
: > "$ROOT/storage/logs/practice-link.log"
cat > "$TPLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$TLABEL</string>
  <key>ProgramArguments</key><array><string>$ROOT/scripts/app/practice-tunnel.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>$ROOT/storage/logs/practice-link.log</string>
  <key>StandardErrorPath</key><string>$ROOT/storage/logs/practice-link.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$TLABEL" 2>/dev/null && sleep 1 || true
launchctl bootstrap "gui/$(id -u)" "$TPLIST"
echo "Practice copy is starting. Get the link with: npm run practice:link (password in .env.practice)"
