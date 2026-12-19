#!/bin/bash
# Stops the tester copy and its public link. Testers' data stays in prisma/testers.db and storage/profiles/testers.
TS=/Applications/Tailscale.app/Contents/MacOS/Tailscale
[ -x "$TS" ] && "$TS" funnel --https=443 off 2>/dev/null || true
launchctl bootout "gui/$(id -u)/com.jobhunter.testers" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/com.jobhunter.testers.plist"
echo "Tester copy and its public link are stopped. Testers' profiles are kept."
