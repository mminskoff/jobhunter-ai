#!/bin/bash
# Stops sharing the practice copy. Your real app keeps running.
for LABEL in com.jobhunter.practice-link com.jobhunter.practice; do
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$LABEL.plist"
done
echo "Practice copy and its public link are stopped and removed."
