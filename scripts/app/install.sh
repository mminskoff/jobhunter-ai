#!/bin/bash
# Starts JobHunter at login and keeps it running. Undo with: npm run app:uninstall
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LABEL=com.jobhunter.app
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
mkdir -p "$ROOT/storage/logs" "$HOME/Library/LaunchAgents"
chmod +x "$ROOT/scripts/app/start.sh"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$ROOT/scripts/app/start.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$ROOT/storage/logs/app.log</string>
  <key>StandardErrorPath</key><string>$ROOT/storage/logs/app.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "JobHunter will now start at login: http://localhost:3000"
