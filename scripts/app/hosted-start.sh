#!/bin/bash
# Starts the hosted tester copy. Expects a persistent volume at $DATA_DIR (default /data) for the
# database and storage/, so testers' profiles survive redeploys. Set in Railway's Variables:
#   JOBHUNTER_PASSWORD  shared password; or JOBHUNTER_OPEN=1 to let anyone in without one (one is required)
#   ANTHROPIC_API_KEY   optional; AI features use it, capped per tester
#   ADZUNA_APP_ID / ADZUNA_APP_KEY  optional; local job search
#   JOBHUNTER_PROFILE_CAP_USD       optional; monthly AI cap per tester (default 2)
#   JOBHUNTER_TOTAL_CAP_USD         optional; monthly AI cap for everyone together (default 20)
#   JOBHUNTER_SIGNUPS_PER_DAY       optional; new profiles per day (default 25)
set -e
cd "$(dirname "$0")/../.."
# Opening the app to everyone has to be a clear choice, never the result of a missing variable.
if [ "$JOBHUNTER_OPEN" = "1" ]; then unset JOBHUNTER_PASSWORD
elif [ -z "$JOBHUNTER_PASSWORD" ]; then echo "Set JOBHUNTER_PASSWORD (or JOBHUNTER_OPEN=1) in Railway Variables before starting."; exit 1; fi
DATA="${DATA_DIR:-/data}"
mkdir -p "$DATA/storage"
# storage/ is never in the image (.dockerignore), so link it to the volume. Never touch an existing folder.
if [ -L storage ]; then :; elif [ -e storage ]; then echo "storage/ already exists here; this script is for the hosted container only."; exit 1; else ln -s "$DATA/storage" storage; fi
# Resumes made for a job go on the volume too, so they survive an update.
mkdir -p "$DATA/exports"
if [ -L exports ]; then :; elif [ -e exports ]; then echo "exports/ already exists here; this script is for the hosted container only."; exit 1; else ln -s "$DATA/exports" exports; fi
export DATABASE_URL="file:$DATA/hosted.db" JOBHUNTER_HOSTED=1
export JOBHUNTER_PROFILE_CAP_USD="${JOBHUNTER_PROFILE_CAP_USD:-2}"
npx prisma db push --skip-generate
# Start Next directly: through npx, a normal shutdown exits with an error and Railway reports a crash.
exec node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
