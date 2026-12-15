# Cloud workstation and iPhone access

Run the same o-sumo loop on Linux, then use iPhone Safari and GitHub Mobile away from the desk. Production is already on Cloudflare Pages at [https://osada.us](https://osada.us). This note covers the workstation, Preview, and dispatch buttons.

Japanese: [cloud-iphone-runbook.md](./cloud-iphone-runbook.md)

The workstation itself (Codex and other clouds): [cloud-dev.en.md](./cloud-dev.en.md) and [skills/osumo-cloud-dev/SKILL.md](../skills/osumo-cloud-dev/SKILL.md).

## Split of roles

- Production browsing and My Rikishi login: `https://osada.us` (`AUTH_ORIGIN`)
- Branch checks: Cloudflare Pages Preview (`https://<branch>.o-sumo.pages.dev`). Login tests use the Preview D1 / OAuth client only. See [my-rikishi-cloudflare-operations.md](./auth/my-rikishi-cloudflare-operations.md)
- Code, tests, data regeneration: Instabox box `o-sumo-dev` (`agent-browser`). Clone path `/data/workspace/o-sumo`
- On-the-road ops: existing `workflow_dispatch` from GitHub Mobile

Do not register an Instabox ephemeral URL as a Google OAuth callback. Do not mix Preview and production secrets.

## Create the box (once, from a signed-in PC)

A Cloud Agent cannot create the box without `INSTABOX_API_KEY`. Mint a key from the Instabox dashboard API keys page. Do not paste it into chat.

```bash
npx --yes instabox@latest whoami
npx --yes instabox@latest login   # if not_logged_in
npx --yes instabox@latest create --name o-sumo-dev --setup-file ./scripts/setup_cloud_dev.sh
```

`scripts/setup_cloud_dev.sh` installs PowerShell 7, Python tooling, clones if needed, runs `npm ci`, and writes a placeholder `.dev.vars`. On Grok Build Cloud, run the same script from the repo root.

## Auth on the box (never print values)

Use `gh auth login` and `gh auth setup-git` for pushes. Instabox org Secrets can hold `GH_TOKEN` / `GITHUB_TOKEN` but not signing keys. Default `wrangler login` fails on Instabox because it callbacks to `localhost:8976`. Use the device grant from the project Wrangler:

```bash
cd /data/workspace/o-sumo
./node_modules/.bin/wrangler login --device --browser false
```

Open `https://dash.cloudflare.com/oauth2/device/verify` on a phone or PC and enter the code. Confirm with `./node_modules/.bin/wrangler whoami`. `CLOUDFLARE_API_TOKEN` is the other option. Copy [.dev.vars.example](../.dev.vars.example) to gitignored `.dev.vars`. Do not copy production `GOOGLE_CLIENT_SECRET` or `AUTH_SESSION_SECRET`.

## Verify and open on iPhone

```bash
npm run typecheck
npm test
npm run dev:cloud
npx --yes instabox@latest port publish o-sumo-dev 3001
```

The published Vite URL is temporary. Do not use OAuth there. Prefer a pushed branch Preview or `https://osada.us` for login.

Idle pause is about 30 minutes. Wake with a published-port hit or `instabox exec`. Long data jobs belong on GitHub Actions.

## iPhone ops

- Schedule: [daily-data-update.yml](https://github.com/dai/o-sumo/actions/workflows/daily-data-update.yml)
- Results: [realtime-torikumi-direct-update.yml](https://github.com/dai/o-sumo/actions/workflows/realtime-torikumi-direct-update.yml) (pushes `main` directly)
- News: [news-feed-update.yml](https://github.com/dai/o-sumo/actions/workflows/news-feed-update.yml)
