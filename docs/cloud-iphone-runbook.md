# Cloud 作業機と iPhone 操作

Windows ローカルと同じ作業を Linux 上で行い、外出時は iPhone の Safari と GitHub Mobile から操作する。公開サイト [https://osada.us](https://osada.us) は既に Cloudflare Pages にある。この文書は作業機・Preview・運用ボタンの入口だけをまとめる。

英語版: [cloud-iphone-runbook.en.md](./cloud-iphone-runbook.en.md)

作業機そのもの（Codex / 他 Cloud からの接続含む）の正本は [cloud-dev.md](./cloud-dev.md) と [skills/osumo-cloud-dev/SKILL.md](../skills/osumo-cloud-dev/SKILL.md)。

## 役割分担

- 本番閲覧とマイ力士ログイン: `https://osada.us`（`AUTH_ORIGIN` はここ）
- ブランチ確認: Cloudflare Pages Preview（`https://<branch>.o-sumo.pages.dev`）。ログイン検証は Preview 専用 D1 / OAuth だけを使う。手順は [my-rikishi-cloudflare-operations.md](./auth/my-rikishi-cloudflare-operations.md)
- コード・テスト・データ再生成: Instabox 常設箱 `o-sumo-dev`（テンプレート `agent-browser`）。clone 先は `/data/workspace/o-sumo`
- 外出時の運用: GitHub Mobile から既存 `workflow_dispatch`

Instabox の一時 URL を Google OAuth のコールバックにしない。Preview / 本番の秘密を混ぜない。

## 作業機を作る（PC で一度）

前提: ブラウザ付きのマシンで Instabox にログインできること。Cloud Agent からは `INSTABOX_API_KEY` が無いと箱を作れない。キーはダッシュボードの API keys から発行し、チャットには貼らない。

```bash
npx --yes instabox@latest whoami
# not_logged_in なら:
npx --yes instabox@latest login

npx --yes instabox@latest ls
npx --yes instabox@latest create --name o-sumo-dev --setup-file ./scripts/setup_cloud_dev.sh
```

`scripts/setup_cloud_dev.sh` は PowerShell 7、Python、git clone、`npm ci`、placeholder の `.dev.vars` を入れる。既存 checkout では clone しない。

既存箱がある場合:

```bash
npx --yes instabox@latest ssh o-sumo-dev -- 'cd /data/workspace/o-sumo && bash scripts/setup_cloud_dev.sh'
```

Cursor Cloud の Linux 環境では、リポジトリ直下で同じスクリプトを実行してよい。

```bash
bash scripts/setup_cloud_dev.sh
```

## 認証（箱の中。値は出さない）

Git push が必要なら箱で `gh auth login` と `gh auth setup-git`。Instabox org Secret の `GH_TOKEN` / `GITHUB_TOKEN` を使う場合も credential helper は別途必要。

Cloudflare は箱の中でプロジェクト同梱の Wrangler を使う。普通の `wrangler login` は `localhost:8976` へコールバックするので Instabox では失敗する。デバイス認可にする:

```bash
cd /data/workspace/o-sumo
./node_modules/.bin/wrangler login --device --browser false
```

表示された `https://dash.cloudflare.com/oauth2/device/verify` を PC か iPhone のブラウザで開き、コードを入れる。成功確認は `./node_modules/.bin/wrangler whoami`（値は出さない）。代替は箱の環境の `CLOUDFLARE_API_TOKEN`。ローカル D1 は [wrangler.toml](../wrangler.toml) の `o-sumo-my-rikishi-local` を使う。実データベース ID をリポジトリに書かない。

`.dev.vars` は gitignore 済み。雛形は [.dev.vars.example](../.dev.vars.example)。本番の `GOOGLE_CLIENT_SECRET` と `AUTH_SESSION_SECRET` をコピーしない。署名鍵は Instabox org Secret に入れない（HTTPS ヘッダ置換しかできない）。

状態確認（値は出ない）:

```bash
bash scripts/setup_cloud_dev.sh
# 末尾の auth status を見る
test -f .dev.vars && echo .dev.vars=present
```

## 動作確認と iPhone からの画面

箱または Cloud VM で:

```bash
npm run typecheck
npm test
npm run dev:cloud
```

`dev:cloud` は `0.0.0.0:3001` で Vite を待つ。Instabox から iPhone で見るとき:

```bash
npx --yes instabox@latest port publish o-sumo-dev 3001
```

その URL は一時的。OAuth は使わず静的画面の目視だけにする。ログイン込みの確認は Preview か `https://osada.us`。

ブランチを iPhone で見る最短路:

1. 箱で branch を切って push する
2. Pages が `https://<branch>.o-sumo.pages.dev` を出す
3. Safari で開く

急ぐときだけ `npx wrangler pages deploy dist --project-name o-sumo --branch <name>`。

箱はアイドル約 30 分で pause する。公開ポートへのアクセスや `instabox exec` で起きる。長時間のデータ更新は GitHub Actions に寄せる。

## iPhone からの運用

GitHub Mobile または Safari で Run workflow:

- 取組予定: [daily-data-update.yml](https://github.com/dai/o-sumo/actions/workflows/daily-data-update.yml)
- 取組結果: [realtime-torikumi-direct-update.yml](https://github.com/dai/o-sumo/actions/workflows/realtime-torikumi-direct-update.yml)（`main` へ直接 push する。誤 tap 注意）
- ニュース: [news-feed-update.yml](https://github.com/dai/o-sumo/actions/workflows/news-feed-update.yml)

箱から同等操作するなら `gh workflow run <file>`。iPhone 単体では GitHub Mobile の方が確実。

## 置いてはいけないもの

- 本番 D1 / 本番 OAuth を箱の `.dev.vars` にコピーすること
- Instabox 公開 URL を Google の正規コールバックにすること
- 未コミットの `.cursor/` や秘密ファイルを箱へ送ること
- 自宅 PC を Tunnel で公開すること（外出先が PC 電源に依存する）
