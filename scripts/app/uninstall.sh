#!/bin/bash
# Stops JobHunter from starting at login.
LABEL=com.jobhunter.app
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
echo "JobHunter no longer starts at login. Run it any time with: npm run app:start"
