---
name: osumo-cloud-dev
description: Attach Cursor Cloud, Codex, Claude Code, or another Linux agent to the shared o-sumo Instabox workstation (o-sumo-dev), or provision a matching clone with setup_cloud_dev.sh. Use when continuing o-sumo work off the Windows laptop, publishing Vite for iPhone, or diagnosing gh/wrangler on the box.
---

# o-sumo cloud workstation

## When to use

- The user wants Codex, Cursor Cloud, Claude Code, or another cloud agent to work like local o-sumo
- Instabox, iPhone Preview, `wrangler login`, or `gh` on a Linux box
- Do **not** use for public JSON API consumers (that is `osumo-api` / well-known skills)

## Facts (do not invent another box)

| Item | Value |
| --- | --- |
| Instabox name | `o-sumo-dev` |
| Template | `agent-browser` |
| Checkout | `/data/workspace/o-sumo` |
| Free plan | one machine; never `create` a second |
| Idle | pause after about 30 minutes; wake with `exec`, `ssh`, or a published port |
| Vite | `npm run dev:cloud` binds `0.0.0.0:3001` |

## Attach from any agent product

Instabox login is **per product**. A Cursor API key does not log in Codex.

```bash
npx --yes instabox@latest whoami
# not_logged_in:
npx --yes instabox@latest login --agent --no-browser
# owner opens the printed claim URL and code, then:
npx --yes instabox@latest login --agent
```

Then use the existing box. Do not create another.

```bash
npx --yes instabox@latest ls
npx --yes instabox@latest start o-sumo-dev   # if stopped
npx --yes instabox@latest exec o-sumo-dev --cwd /data/workspace/o-sumo -- bash scripts/cloud_dev_doctor.sh
```

First-time create (only if `ls` is empty):

```bash
npx --yes instabox@latest create --name o-sumo-dev --setup-file ./scripts/setup_cloud_dev.sh
```

## Auth on the box (names only)

| Tool | How | Check |
| --- | --- | --- |
| git/GitHub | `gh auth login` then `gh auth setup-git` | `gh auth status` (no token print) |
| Cloudflare | **device** login, not default OAuth | `./node_modules/.bin/wrangler whoami` |

Default `wrangler login` listens on `localhost:8976` and **fails** on Instabox. Always:

```bash
cd /data/workspace/o-sumo
./node_modules/.bin/wrangler login --device --browser false
```

Owner opens `https://dash.cloudflare.com/oauth2/device/verify` and enters the code. Use `./node_modules/.bin/wrangler`, not a random `npx wrangler`.

`.dev.vars` is gitignored. Copy `.dev.vars.example` only. Never copy production `GOOGLE_CLIENT_SECRET` or `AUTH_SESSION_SECRET`. Instabox org Secrets cannot hold signing keys.

## Commands

```bash
cd /data/workspace/o-sumo
bash scripts/cloud_dev_doctor.sh
npm run typecheck
npm test
npm run dev:cloud
# from the agent host:
npx --yes instabox@latest port publish o-sumo-dev 3001
```

Published Vite URLs are temporary and **not** Google OAuth callbacks. Login tests: `https://osada.us` or Pages Preview `https://<branch>.o-sumo.pages.dev`.

Long data jobs: GitHub Actions `workflow_dispatch`, not a 30-minute idle box.

## Do not

- Print secrets, `.dev.vars`, Wrangler `default.toml`, or `gh auth token`
- Register Instabox URLs with Google OAuth
- `instabox create` when `o-sumo-dev` already exists
- Assume Cursor login works inside Codex (or the reverse)
- Claim PowerShell works on Debian 13 Instabox (`pwsh` .deb needs libicu74; trixie does not provide it). Use GitHub Actions or Cursor Cloud Ubuntu for `pwsh` verify scripts

## Operator document

Humans: [docs/cloud-dev.md](../../docs/cloud-dev.md). iPhone shortcuts: [docs/cloud-iphone-runbook.md](../../docs/cloud-iphone-runbook.md).
