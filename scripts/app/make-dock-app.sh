#!/bin/bash
# Builds JobHunter.app: opens the app in its own Chrome window, so job links open as normal Chrome tabs.
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
APP="$ROOT/JobHunter.app"
rm -rf "$APP"
osacompile -o "$APP" -e 'do shell script "open -na \"Google Chrome\" --args --app=http://localhost:3000"'
rm -f "$APP/Contents/Resources/Assets.car"
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$APP/Contents/Info.plist" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier com.jobhunter.dock" "$APP/Contents/Info.plist" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string com.jobhunter.dock" "$APP/Contents/Info.plist"
cp "$ROOT/scripts/app/JobHunter.icns" "$APP/Contents/Resources/applet.icns"
codesign --force --deep -s - "$APP" 2>/dev/null
touch "$APP"
echo "Built $APP — drag it to your Dock."
