#!/usr/bin/env bash
# Provision a Linux cloud box (Instabox or Grok Build Cloud) to match local o-sumo
# development. Safe for `instabox create --setup-file ./scripts/setup_cloud_dev.sh`
# (must stay under 64 KiB). Does not print or write production secrets.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

REPO_URL="${OSUMO_REPO_URL:-https://github.com/dai/o-sumo.git}"
PWSH_VERSION="${OSUMO_PWSH_VERSION:-7.5.4}"

if [[ -d /data/workspace ]]; then
  DEST="${OSUMO_DEST:-/data/workspace/o-sumo}"
else
  DEST="${OSUMO_DEST:-}"
fi

log() { printf '%s\n' "$*"; }

have() { command -v "$1" >/dev/null 2>&1; }

root() {
  if have sudo && [[ "${EUID:-1}" -ne 0 ]]; then
    sudo "$@"
  else
    "$@"
  fi
}

install_pwsh() {
  if have pwsh; then
    log "pwsh: $(pwsh -NoLogo -Command '$PSVersionTable.PSVersion.ToString()')"
    return
  fi
  log "Installing PowerShell ${PWSH_VERSION} (linux-x64 tarball; Debian .deb needs libicu74)"
  if have wget || have apt-get; then
    if have apt-get; then
      root apt-get update -y
      root apt-get install -y wget ca-certificates
    fi
    local tar="powershell-${PWSH_VERSION}-linux-x64.tar.gz"
    local url="https://github.com/PowerShell/PowerShell/releases/download/v${PWSH_VERSION}/${tar}"
    wget -q -O "/tmp/${tar}" "$url"
    root mkdir -p /opt/microsoft/powershell/7
    root tar -zxf "/tmp/${tar}" -C /opt/microsoft/powershell/7
    root chmod +x /opt/microsoft/powershell/7/pwsh
    root ln -sfn /opt/microsoft/powershell/7/pwsh /usr/local/bin/pwsh
    rm -f "/tmp/${tar}"
    log "pwsh: $(pwsh -NoLogo -Command '$PSVersionTable.PSVersion.ToString()')"
    return
  fi
  log "WARNING: wget/apt-get not found; install pwsh by hand"
}

ensure_python_tools() {
  if have apt-get; then
    root apt-get update -y
    root apt-get install -y python3 python3-venv python3-pip ca-certificates git
  fi
  python3 --version
}

resolve_repo() {
  if [[ -n "$DEST" ]]; then
    if [[ ! -f "$DEST/package.json" ]]; then
      mkdir -p "$(dirname "$DEST")"
      git clone "$REPO_URL" "$DEST"
    else
      log "Using existing checkout $DEST"
    fi
    cd "$DEST"
    return
  fi
  if [[ -f package.json ]] && grep -q '"name": "o-sumo"' package.json; then
    DEST="$(pwd)"
    log "Using current directory $DEST"
    return
  fi
  DEST="${HOME}/o-sumo"
  if [[ ! -f "$DEST/package.json" ]]; then
    git clone "$REPO_URL" "$DEST"
  fi
  cd "$DEST"
}

write_dev_vars_template() {
  if [[ -f .dev.vars ]]; then
    log ".dev.vars already present (leaving it unchanged)"
    return
  fi
  if [[ -f .dev.vars.example ]]; then
    cp .dev.vars.example .dev.vars
    log "Wrote .dev.vars from .dev.vars.example (placeholders only)"
    return
  fi
  cat > .dev.vars <<'EOF'
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
AUTH_SESSION_SECRET=local-development-only
AUTH_ORIGIN=http://127.0.0.1:3002
EOF
  log "Wrote placeholder .dev.vars (no Google client; local AUTH_ORIGIN only)"
}

print_auth_status() {
  log "--- auth status (names only) ---"
  if [[ -f .dev.vars ]]; then
    log ".dev.vars=present"
  else
    log ".dev.vars=missing"
  fi
  if [[ -n "${GH_TOKEN+x}" || -n "${GITHUB_TOKEN+x}" ]]; then
    log "github_token_env=present"
  else
    log "github_token_env=unset"
  fi
  if have gh; then
    if gh auth status >/dev/null 2>&1; then
      log "gh_auth=logged_in"
    else
      log "gh_auth=logged_out (run: gh auth login && gh auth setup-git)"
    fi
  else
    log "gh=not_installed"
  fi
  if [[ -n "${CLOUDFLARE_API_TOKEN+x}" ]]; then
    log "CLOUDFLARE_API_TOKEN=present"
  else
    log "CLOUDFLARE_API_TOKEN=unset (run: npx wrangler login, or set a token)"
  fi
  log "Do not copy production D1 IDs or production OAuth secrets onto this box."
  log "Do not put AUTH_SESSION_SECRET in an Instabox org Secret."
}

install_pwsh
ensure_python_tools
resolve_repo
write_dev_vars_template

if [[ -f scripts/ci/requirements.txt ]]; then
  python3 -m venv .venv
  .venv/bin/python -m pip install -U pip
  .venv/bin/python -m pip install -r scripts/ci/requirements.txt
  log "Python venv: $(pwd)/.venv"
fi

if [[ -f package-lock.json ]]; then
  npm ci
else
  npm install
fi

print_auth_status
log "Next: npm run typecheck && npm test && npm run dev:cloud"
log "Repo: $(pwd)"
