#!/bin/bash
# Tester copy on your Mac: its own empty database, a password, one private profile per browser,
# and a small AI cap per tester. Shared publicly with Tailscale Funnel. Your real app on port 3000 is untouched.
cd "$(dirname "$0")/../.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -f .env.testers ] || { echo "Missing .env.testers (run npm run testers:install)"; exit 1; }
set -a; . ./.env.testers; set +a
export DATABASE_URL="file:./testers.db" JOBHUNTER_HOSTED=1 NEXT_DIST_DIR=.next-app
export JOBHUNTER_PROFILE_CAP_USD="${JOBHUNTER_PROFILE_CAP_USD:-2}"
npx prisma db push --skip-generate >/dev/null
[ -f .next-app/BUILD_ID ] || npm run app:build
exec npx next start -H 127.0.0.1 -p 3200
