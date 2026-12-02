#!/usr/bin/env bash
# Names-only health check for the o-sumo cloud workstation. Never prints secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
have() { command -v "$1" >/dev/null 2>&1; }
echo "pwd=$(pwd)"
echo "git=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo none) $(git rev-parse --short HEAD 2>/dev/null || echo none)"
echo "node=$(have node && node -v || echo missing)"
echo "python=$(have python3 && python3 --version | awk '{print $2}' || echo missing)"
echo "venv=$(test -x .venv/bin/python && echo present || echo missing)"
echo "pwsh=$(have pwsh && echo present || echo missing)"
echo "dev_vars=$(test -f .dev.vars && echo present || echo missing)"
if have gh; then
  if gh auth status >/dev/null 2>&1; then echo "gh=logged_in"; else echo "gh=logged_out"; fi
else
  echo "gh=missing"
fi
if [[ -x ./node_modules/.bin/wrangler ]]; then
  if ./node_modules/.bin/wrangler whoami >/dev/null 2>&1; then echo "wrangler=logged_in"; else echo "wrangler=logged_out"; fi
else
  echo "wrangler=missing"
fi
