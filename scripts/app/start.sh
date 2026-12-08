#!/bin/bash
# Started by macOS at login (see install.sh). Runs the built app on http://localhost:3000.
cd "$(dirname "$0")/../.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
# First run, or after a code change: build before starting.
[ -f .next-app/BUILD_ID ] || npm run app:build
exec npm run app:start
