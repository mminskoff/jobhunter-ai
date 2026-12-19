#!/bin/bash
# Starts the hosted tester copy. Expects a persistent volume at $DATA_DIR (default /data) for the
# database and storage/, so testers' profiles survive redeploys. Set in Railway's Variables:
#   JOBHUNTER_PASSWORD  shared password for testers (required)
#   ANTHROPIC_API_KEY   optional; AI features use it, capped per tester
#   ADZUNA_APP_ID / ADZUNA_APP_KEY  optional; local job search
#   JOBHUNTER_PROFILE_CAP_USD       optional; monthly AI cap per tester (default 2)
set -e
cd "$(dirname "$0")/../.."
[ -n "$JOBHUNTER_PASSWORD" ] || { echo "Set JOBHUNTER_PASSWORD in Railway Variables before starting."; exit 1; }
DATA="${DATA_DIR:-/data}"
mkdir -p "$DATA/storage"
# storage/ is never in the image (.dockerignore), so link it to the volume. Never touch an existing folder.
if [ -L storage ]; then :; elif [ -e storage ]; then echo "storage/ already exists here; this script is for the hosted container only."; exit 1; else ln -s "$DATA/storage" storage; fi
export DATABASE_URL="file:$DATA/hosted.db" JOBHUNTER_HOSTED=1
export JOBHUNTER_PROFILE_CAP_USD="${JOBHUNTER_PROFILE_CAP_USD:-2}"
npx prisma db push --skip-generate
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
