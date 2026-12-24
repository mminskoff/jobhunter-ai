#!/bin/bash
# Run by you: copies the AI key from .env to the staging app on Railway. The key is never printed.
set -euo pipefail
cd "$(dirname "$0")/../.."
V="$(node --env-file=.env -e 'process.stdout.write(process.env.ANTHROPIC_API_KEY || "")')"
if [ -z "$V" ]; then echo "No ANTHROPIC_API_KEY in .env. Nothing was sent."; exit 1; fi
printf %s "$V" | railway variable set ANTHROPIC_API_KEY --stdin -p c0e009ae-eeb3-4bbe-9592-8a0bd7ee04e8 -e staging -s app >/dev/null
echo "Added the AI key to staging. It restarts by itself in a minute or two."
