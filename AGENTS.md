# Agent instructions (o-sumo)

This repository is a React + Vite + Cloudflare Pages app with Python data scripts.

## Cloud workstation

Shared Linux box: Instabox `o-sumo-dev`, checkout `/data/workspace/o-sumo`.
Free plan allows **one** machine. Do not create a second box.

Read and follow:

- Agent skill: [skills/osumo-cloud-dev/SKILL.md](skills/osumo-cloud-dev/SKILL.md)
- Operator notes: [docs/cloud-dev.md](docs/cloud-dev.md) (English: [docs/cloud-dev.en.md](docs/cloud-dev.en.md))
- iPhone / Preview / Actions: [docs/cloud-iphone-runbook.md](docs/cloud-iphone-runbook.md)

Grok Build Cloud, Codex, Claude Code, and other Linux agents use the same skill. Each product must sign in to Instabox itself (`instabox login --agent`). Credentials do not carry across products.

Never print API keys, OAuth secrets, `.dev.vars` values, or Wrangler OAuth files. Do not copy production D1 IDs or production Google OAuth onto the box.

## Local / generic Linux

```bash
bash scripts/setup_cloud_dev.sh
bash scripts/cloud_dev_doctor.sh
npm run typecheck
npm test
```

Public site: `https://osada.us`. Do not treat Instabox published ports as OAuth origins.
