#!/bin/bash
# Run by you, not by the app: asks for a tester password, then copies it and the three job/AI keys
# from .env to the sprung-back app on Railway. Values are never printed.
set -euo pipefail
cd "$(dirname "$0")/../.."
P=c0e009ae-eeb3-4bbe-9592-8a0bd7ee04e8
send() { railway variable set "$1" --stdin --skip-deploys -p "$P" -e production -s app >/dev/null 2>&1 && echo "  Added $1" || { echo "  Could not add $1. Nothing else was sent."; exit 1; }; }
echo "Pick a new password for testers (8 or more characters). It stays hidden as you type."
while true; do
  read -rsp "Password: " A; echo
  read -rsp "Same password again: " B; echo
  if [ "${#A}" -lt 8 ]; then echo "Too short, try again."; elif [ "$A" != "$B" ]; then echo "Those didn't match, try again."; else break; fi
done
printf %s "$A" | send JOBHUNTER_PASSWORD
for K in ANTHROPIC_API_KEY ADZUNA_APP_ID ADZUNA_APP_KEY; do
  V="$(node --env-file=.env -e 'process.stdout.write(process.env[process.argv[1]] || "")' "$K")"
  if [ -n "$V" ]; then printf %s "$V" | send "$K"; else echo "  Skipped $K (not in .env)"; fi
done
echo "All set. Go back to Claude and say: added them"
