#!/bin/bash
# Public link to the password-protected practice copy (Cloudflare quick tunnel, no account).
# The address changes whenever this restarts; see it with: npm run practice:link
cd "$(dirname "$0")/../.." || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
exec cloudflared tunnel --no-autoupdate --url http://localhost:3002
