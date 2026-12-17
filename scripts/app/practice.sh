#!/bin/bash
# Practice copy for sharing on the home network: a fresh snapshot of your data, behind a password.
# Started by macOS (see practice-install.sh). Your real app on port 3000 is untouched.
cd "$(dirname "$0")/../.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -f .env.practice ] || { echo "Missing .env.practice (run npm run practice:install)"; exit 1; }
set -a; . ./.env.practice; set +a
# Fresh copy of your data each start, with its own lower AI spending cap.
sqlite3 prisma/dev.db ".backup prisma/practice.db"
sqlite3 prisma/practice.db "update Setting set value = json_set(value, '\$.budget.monthlyCapUsd', 5) where key = 'app' and json_valid(value);"
export DATABASE_URL="file:./practice.db" JOBHUNTER_PRACTICE=1 JOBHUNTER_AUTO_REFRESH=0 NEXT_DIST_DIR=.next-app
[ -f .next-app/BUILD_ID ] || npm run app:build
exec npx next start -H 0.0.0.0 -p 3002
