# Cloud 作業機（Cursor / Codex / その他）

Windows ローカルと同じ o-sumo 作業を Linux 上で行う。公開サイトは既に [https://osada.us](https://osada.us)。英語: [cloud-dev.en.md](./cloud-dev.en.md)。iPhone の入口だけは [cloud-iphone-runbook.md](./cloud-iphone-runbook.md)。

エージェント向け手順の正本は [skills/osumo-cloud-dev/SKILL.md](../skills/osumo-cloud-dev/SKILL.md)。リポジトリ直下の [AGENTS.md](../AGENTS.md) から辿る。

## 準備は揃っているか（2026-12-02 JST 確認）

揃っているもの:

- Instabox 常設箱 `o-sumo-dev`（`agent-browser`、checkout `/data/workspace/o-sumo`）
- `scripts/setup_cloud_dev.sh`（clone、`npm ci`、Python venv、placeholder `.dev.vars`）
- `gh auth` と Wrangler OAuth（デバイス認可）。値は文書に書かない
- `npm run typecheck` / `npm test` / `npm run dev:cloud`（`0.0.0.0:3001`）
- Cloudflare Pages Preview と GitHub Actions の `workflow_dispatch`

まだ揃っていない / 意図的に載せないもの:

- 箱の PowerShell 7（Debian 13 に `libicu74` が無く `.deb` が入らない）。`pwsh` 検証スクリプトは GitHub Actions か Cursor Cloud の Ubuntu で回す
- 本番 Google OAuth / 本番 D1。`.dev.vars` はプレースホルダのみ。マイ力士ログイン検証は `https://osada.us` か Preview 専用クライアント
- 製品をまたいだ Instabox ログイン。Cursor で承認したキーは Codex では使えない。Codex / Claude Code はそれぞれ `instabox login --agent` が必要
- 無料枠は箱 1 台、アイドル約 30 分で pause

## 他の Cloud（Codex など）から同じ箱を使う

1. その製品のエージェントで `npx --yes instabox@latest login --agent --no-browser` を実行する
2. 表示された claim URL とコードをブラウザで承認する
3. `instabox ls` で `o-sumo-dev` があることを確認する。**2 台目は作らない**
4. `instabox exec o-sumo-dev --cwd /data/workspace/o-sumo -- bash scripts/cloud_dev_doctor.sh`
5. 作業は箱の checkout で行う。秘密はチャットに出さない

Cursor Cloud の Linux VM 単体でも `bash scripts/setup_cloud_dev.sh` は動く。共有状態（gh / wrangler / 未 push 作業）が必要なときは Instabox 箱を使う。

## 認証の覚え書き

- GitHub: 箱で `gh auth login`（デバイスフロー）
- Cloudflare: `./node_modules/.bin/wrangler login --device --browser false`。通常の `wrangler login` は `localhost:8976` のため Instabox では失敗する
- 確認: `bash scripts/cloud_dev_doctor.sh`（名前だけ。値は出ない）

## 置いてはいけないもの

- 本番 D1 ID、本番 OAuth、`.dev.vars` の中身をチャットや Skill に書くこと
- Instabox 公開 URL を Google のコールバックにすること
- 無料枠で 2 台目の箱を作ること
