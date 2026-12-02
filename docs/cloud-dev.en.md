# Cloud workstation (Cursor / Codex / others)

Run the same o-sumo loop on Linux. Production is already [https://osada.us](https://osada.us). Japanese: [cloud-dev.md](./cloud-dev.md). iPhone shortcuts: [cloud-iphone-runbook.en.md](./cloud-iphone-runbook.en.md).

Agents follow [skills/osumo-cloud-dev/SKILL.md](../skills/osumo-cloud-dev/SKILL.md) via [AGENTS.md](../AGENTS.md).

## Ready as of 2026-12-02 JST

In place: Instabox `o-sumo-dev` at `/data/workspace/o-sumo`; `scripts/setup_cloud_dev.sh`; `gh` and Wrangler device OAuth; typecheck, test, `npm run dev:cloud`; Pages Preview; Actions `workflow_dispatch`.

Not in place / by design: `pwsh` on Debian 13 Instabox (missing libicu74); production Google OAuth and D1 on the box; sharing one Instabox login across Cursor and Codex (each product runs `instabox login --agent`); more than one free-plan machine; idle pause about 30 minutes.

## Attach another cloud agent

1. In that product, `npx --yes instabox@latest login --agent --no-browser`
2. Approve the claim URL in a browser
3. `instabox ls` — use `o-sumo-dev`. Do not create a second box
4. `instabox exec o-sumo-dev --cwd /data/workspace/o-sumo -- bash scripts/cloud_dev_doctor.sh`

Wrangler on the box: `./node_modules/.bin/wrangler login --device --browser false`. Default `wrangler login` fails (localhost callback).
