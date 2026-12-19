#!/bin/bash
# Starts the tester copy and keeps it running (macOS LaunchAgent). Undo: npm run testers:uninstall
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LABEL=com.jobhunter.testers
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
if [ ! -f "$ROOT/.env.testers" ]; then
  PW="$(LC_ALL=C tr -dc 'a-z' </dev/urandom | head -c 5)-$(LC_ALL=C tr -dc 'a-z' </dev/urandom | head -c 5)-$(LC_ALL=C tr -dc '0-9' </dev/urandom | head -c 4)"
  printf '# Password testers type to open the tester copy. Never committed (.env* is gitignored).\nJOBHUNTER_PASSWORD=%s\n# Monthly AI cap per tester, in dollars.\nJOBHUNTER_PROFILE_CAP_USD=2\n' "$PW" > "$ROOT/.env.testers"
  chmod 600 "$ROOT/.env.testers"
fi
chmod +x "$ROOT/scripts/app/testers.sh"
mkdir -p "$ROOT/storage/logs" "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$ROOT/scripts/app/testers.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$ROOT/storage/logs/testers.log</string>
  <key>StandardErrorPath</key><string>$ROOT/storage/logs/testers.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null && sleep 1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Tester copy is starting on http://localhost:3200 (password in .env.testers)."
