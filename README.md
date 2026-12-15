# o-sumo

Agentsの対応状況は[こちら](https://isitagentready.com/osada.us)

[English README](./README_en.md)

o-sumo は、大相撲の番付、取組、力士・行司・呼出名鑑を配信する Web アプリです。React 19 + TypeScript + Vite で構築し、Cloudflare Pages からサイトと JSON API を公開しています。AI エージェント向けには MCP、WebMCP、Markdown 表示と発見用メタデータを用意しています。

2026年11月4日から、エンドユーザー向けに相撲データをMCPで配信しています。[導入手順](./mcp/README.md#日本語)

## 目次

- [ドキュメント一覧](#ドキュメント一覧)
- [概要](#概要)
- [AIエージェントから利用する](#aiエージェントから利用する)
- [主な機能](#主な機能)
- [技術スタック](#技術スタック)
- [ローカル開発](#ローカル開発)
- [データ更新](#データ更新)
- [自動更新](#自動更新)
- [テスト](#テスト)
- [Cloudflare Pages](#cloudflare-pages)
- [場所切替と更新運用](#場所切替と更新運用)
- [主要ファイル](#主要ファイル)
- [連絡先](#連絡先)
- [ライセンス](#ライセンス)
- [ダウンロード](#ダウンロード)

## ドキュメント一覧

- README: [README.md](./README.md) / [README_en.md](./README_en.md)
- 開発ガイド: [DEVELOPMENT.md](./DEVELOPMENT.md) / [DEVELOPMENT_en.md](./DEVELOPMENT_en.md)
- MCP 連携キット: [mcp/README.md](./mcp/README.md)
- Skills 一覧: [SKILLS.md](./SKILLS.md) / [SKILLS_en.md](./SKILLS_en.md)
- API 仕様: [docs/api/v1.md](./docs/api/v1.md) / [docs/api/v1.en.md](./docs/api/v1.en.md)
- API ポリシー: [docs/api/policy.md](./docs/api/policy.md) / [docs/api/policy.en.md](./docs/api/policy.en.md)
- API 変更履歴: [docs/api/changelog.md](./docs/api/changelog.md) / [docs/api/changelog.en.md](./docs/api/changelog.en.md)
- 力士プロフィール・合い口更新手順: [docs/rikishi-profile-refresh-runbook.md](./docs/rikishi-profile-refresh-runbook.md)
- 行司・呼出データ更新手順: [docs/official-profile-refresh-runbook.md](./docs/official-profile-refresh-runbook.md)
- Cloud 作業機（Grok Build / Codex / Claude Code）: [docs/cloud-dev.md](./docs/cloud-dev.md) / [AGENTS.md](./AGENTS.md)
- Cloud 作業機と iPhone 操作: [docs/cloud-iphone-runbook.md](./docs/cloud-iphone-runbook.md)
- エージェント向けガイド: [docs/agent-ready.md](./docs/agent-ready.md)
- A2A Agent Card: [docs/agent-card.md](./docs/agent-card.md)
- マイ力士 API と Cloudflare 設定: [docs/auth/my-rikishi-cloudflare-operations.md](./docs/auth/my-rikishi-cloudflare-operations.md)
- CI ヘルパーと cron 設定手順: [scripts/ci/README.md](./scripts/ci/README.md)

## 概要

- Web ルート:
  - ホーム: `/`
  - 過去場所一覧: `/archives`
  - 力士一覧: `/rikishi`
  - 力士プロフィール: `/rikishi/{id}`
  - マイ力士: `/my-rikishi/`
  - プライバシーポリシー: `/privacy/`
  - 当サイトについて: `/about/`
  - 利用規約: `/terms/`
  - 力士比較: `/compare/?ids={id1},{id2}`
  - 行司名鑑: `/gyoji/`
  - 行司プロフィール: `/gyoji/{id}/`
  - 呼出名鑑: `/yobidashi/`
  - 呼出プロフィール: `/yobidashi/{id}/`
  - 番付: `/{YYYYMM}-banzuke/`
  - 結果ハブ: `/{YYYYMM}-torikumi`
  - 予定ハブ: `/{YYYYMM}-yotei`
  - 日別結果: `/{YYYYMMDD}-torikumi`
  - 日別予定: `/{YYYYMMDD}-yotei`
  - 決まり手: `/kimarite`
  - 場所ステータス分析: `/analytics/`
- 現行ルート例:
  - `/202611-banzuke/`
  - `/202611-torikumi/`
  - `/20261108-yotei/`
  - `/compare/?ids=3842,4227`
  - `/kimarite`
- 読みもの: `https://blog.osada.us/`
- `/202609-o-sumo/` などの対応済み旧番付 URL は、同じ場所の月別番付を表示します。`/archives/cat11/` などの廃止済み URL は HTTP 410 を返します。
- 公開 API:
  - `/api/v1/banzuke.json`
  - `/api/v1/torikumi.json`
  - `/api/v1/rikishi.json`
  - `/api/v1/rikishi/{id}.json`
  - `/api/v1/rikishi-matchups.json`
  - `/api/v1/gyoji.json`
  - `/api/v1/gyoji/{id}.json`
  - `/api/v1/yobidashi.json`
  - `/api/v1/yobidashi/{id}.json`
  - `/api/v1/news.json`
  - `/api/v1/blog.json`
  - `/api/v1/archive/{YYYYMM}.json`（過去場所の番付・取組。`202603` / `202605` / `202607` / `202609`）
- `/api` と `/api/v1` は x402 のデモ用エンドポイントで、常に HTTP 402 を返します（後述）。

関連ドキュメント:

- `docs/api/v1.md`
- `docs/api/policy.md`
- `docs/api/changelog.md`
- `DEVELOPMENT.md`

Skill 公開:

- `SKILLS.md`
- `public/.well-known/agent-skills/osumo-content/SKILL.md`
- `public/.well-known/agent-skills/osumo-discovery/SKILL.md`
- `skills/osumo-api/SKILL.md`

## AIエージェントから利用する

[AIエージェント向け利用ガイド](https://osada.us/agents/)から、[クライアント別の導入手順](./mcp/README.md#日本語)と[JSON API仕様](./docs/api/v1.md)を参照できます。公開 JSON API、公開スキル、相撲データ用 MCP は、o-sumo のアカウントや API キーなしで利用できます。
検索と回答生成時の参照を許可し、モデル学習は許可しません（`search=yes, ai-input=yes, ai-train=no`）。

`/api` と `/api/v1` は x402 のデモ用エンドポイントで、決済の検証やコンテンツ販売は行わず、常に HTTP 402 を返します。エンドポイント一覧は `/.well-known/api-catalog`（RFC 9727 リンクセット）と `/api/v1/*.json` を利用してください。

| 目的 | 入口 |
| --- | --- |
| APIを見つける | [公開JSON APIの案内](https://osada.us/agents/#api) |
| 番付・取組・力士データをツールで取得する | [相撲データ用MCP連携キット](https://github.com/dai/o-sumo/tree/main/mcp) |
| 記事やプロフィールを自然言語で探す | [AI Search MCPの案内](https://osada.us/agents/#search) |
| 取得方法・ページURLを調べる | [Agent Skillsの案内](https://osada.us/agents/#skills) |
| 認証方針を確認する | [利用条件と認証方針](https://osada.us/agents/#policy) |
| 対応範囲・運用を確認する | [エージェント向けガイド](https://github.com/dai/o-sumo/blob/main/docs/agent-ready.md) |

上の表は人が読むための案内ページです。機械向けのURLは案内ページに記載しています。

`torikumi.json` の `bashoId` は通し番号です。月は `pathDate` の先頭6桁から求め、
予定・結果は各配列の `status` と更新時刻を確認してください。
ホーム・主要一覧・月別ページと、公開データに存在する日別予定/結果は
`Accept: text/markdown` で取得できます。個別人物ページなど未対応ルートはHTMLを返します。

相撲データ用 MCP は Streamable HTTP（`https://osada.us/mcp`）の読み取り専用サーバーで、`search_rikishi`、
`get_rikishi_profile`、`get_banzuke`、`get_torikumi`、`list_basho` を提供します。
[クライアント別の導入手順](./mcp/README.md#日本語)で、接続方法と開発者向け設定例を確認できます。
AI Search MCP は自然言語検索用の `search` ツールを提供します。

```bash
curl -fsS https://osada.us/.well-known/agent-skills/index.json
curl -fsS https://osada.us/mcp/server-card
curl -fsS https://osada.us/api/v1/torikumi.json
curl -i -H 'Accept: text/markdown' https://osada.us/20261108-yotei/
```

対応ブラウザーでは別途 WebMCP の4ツール（`search_rikishi`、`list_basho`、
`get_banzuke_for_month`、`get_torikumi_for_day`）をページ内で登録します。これは上記の
リモート MCP エンドポイントとは別の仕組みです。A2A カードは発見用で、タスク操作は未実装です。

## 主な機能

- ホームから `番付 / 取組予定 / 結果 / 力士・行司・呼出名鑑 / マイ力士 / 力士比較 / 場所ステータス分析` に直接遷移
- **今日のみどころ（注目取組ピックアップ）**:
  - トップページの Hero 直下に、当日の注目取組（1〜2番）をピックアップして表示
  - 東西力士の対戦カード、番付、アバター、**合口（直接対戦成績・勝率比率メーター）**、みどころ解説文、および力士比較ページへのワンタップ導線を提供
  - 公式取組データが存在する日は当日の幕内結びから自動生成。手書きの固定対戦・固定解説・固定 head-to-head レコードは廃止
  - 公式取組が未発表の日は「今日のみどころ / 公式取組発表待ち / 公式取組の発表後に、注目取組・合口・比較への導線を掲載します。」のみを中立で表示し、力士名・記事・合口・比較・取組リンク・一言物申すは一切出さない
  - 合口は `/api/v1/rikishi-matchups.json`（公式プロフィール履歴から事前集計された JSON）からのみ取得し、取得成功時だけ表示。失敗時は合口を隠して比較・取組リンクは維持
- **力士比較の全面刷新 (`/compare/?ids={id1},{id2}`)**:
  - 相撲ファン注目の「**合口（直接対戦成績・相性）**」を主役に据えたスコアボード（スコア、勝率、勝ち越しバッジ、ツートンメーターバー）
  - 東 vs 西のグラフィカルな対決カード（番付・アバター・今場所成績）
  - 身長・体重・通算勝率の左右ビジュアル比較バー ＆ 体格差ハイライト
  - 本場所アーカイブから自動集計した得意決まり手（勝ち技ランキング）の並列比較
  - 注目対戦（横綱・大関・関脇対決等）やマイ力士ペアからのワンタップクイック選択
- 日本相撲協会公式サイトを出典とする現役行司41名・呼出45名の一覧と個別プロフィールを日英表示。公式数値IDをURLとJSON APIに使用し、写真は掲載しません
- 番付ページで幕内・十両の番付と成績を表示し、MiniMax I2I Generation で加工した力士プロフィール画像とあわせて力士プロフィールへ遷移
- マイ力士 (`/my-rikishi/`) で最大20名まで四股名を登録し、ナビゲーション件数バッジ表示、URL 同期・`localStorage` 永続化・Google ログインによるクラウド同期で端末をまたいで保持。日別取組ページの「推しだけ表示」は端末に設定を保存し、対象の取組をXで共有できます
- 場所ステータス分析 (`/analytics/`) で幕内優勝・三賞・十両優勝を一覧表示
- 各ページの URL を `ShareCurrentLink` ボタンでクリップボードへコピー（手動フォールバック付き）
- 月別ハブで 15 日分の日別ページを一覧表示
- 日別ページで幕内・十両の取組を表示し、取組力士名からプロフィールへ遷移
- 番付・月別ハブ・日別ページで `昇順 / 降順` を切り替え可能
- 未更新日は `pending` として URL を先出しし、空状態メッセージを表示
- 現行場所の月キーは `app/lib/torikumi-data.ts` の生成データから動的に決まり、過去場所は `app/lib/archive-route-index.generated.ts` の `ARCHIVE_ROUTE_INDEX`（`/api/v1/archive/{YYYYMM}.json` から生成）から解決します
- ホームの **最新ニュース** セクションで日本相撲協会のお知らせを表示。dmenu スポーツの大相撲ニュースは外部リンクで案内
- ヘッダーの **サイト検索**（`app/components/SiteSearch.tsx`）で Cloudflare AI Search の公開エンドポイントを検索し、記事・プロフィールを自然言語で探せます
- ホームの **決まり手** カードから全 82 手の索引ページ `/kimarite` へ遷移し、カテゴリ別の目次と並んで技の和英解説を閲覧可能
- **サイト内検索と AI チャット**: 通常のサイト内検索はブラウザーから Cloudflare AI Search（`https://ask.osada.us/`）へ直接送信し、検索語やクリックの `/stats` 送信は無効にしています。右下の AI チャットは同一オリジンの Pages Function（`/api/ai-chat/chat/completions`）を使います。最新の質問だけで公開資料を最大5件検索し、抜粋と直近の会話を MiniMax（既定: `MiniMax-M4`）に送って回答を生成します。検索時の質問書き換えは行いません。情報の扱いは[プライバシーポリシー](https://osada.us/privacy/)を参照してください
- ニュース JSON は GitHub Actions の `news-feed-update` ワークフローから Python スクレイパで自動生成（`/api/v1/news.json`）
- 「読みもの」は `blog/posts/*.md` で管理する日本語の静的ブログです。`blog.osada.us` 用の配信物は `npm run blog:build` で `dist-blog/` に生成し、トップページ連携用の `/api/v1/blog.json` も同時に更新します
- AI エージェント対応ブラウザー向けに WebMCP 4 ツール (`search_rikishi` / `list_basho` / `get_banzuke_for_month` / `get_torikumi_for_day`) を公開 (`document.modelContext.registerTool` を優先、`navigator.modelContext.registerTool` にフォールバック)

## 技術スタック

- フロントエンド: React 19, TypeScript, React Router, Vite
- 国際化: i18next / react-i18next（日本語・英語の切り替え）
- テスト: Vitest, Testing Library, jsdom
- データ生成: Python (`scripts/update_sumo_data.py`, `scripts/update_official_profiles.py`)
- 配信: Cloudflare Pages（静的配信 + Pages Functions）
- サーバー側: Cloudflare Pages Functions（Markdown ネゴシエーション、MCP、A2A、x402、Web Bot Auth）、D1（マイ力士同期の `MY_RIKISHI_DB`）、MCP SDK (`@modelcontextprotocol/server`)
- データ取得元: 日本相撲協会の Ajax エンドポイント、および行司・呼出の公式会員一覧／プロフィールページ
- 力士画像: 日本相撲協会プロフィール写真をベースに MiniMax I2I Generation で加工したローカル PNG
- ニュース取得元: 日本相撲協会のお知らせページのみ。[dmenu スポーツの大相撲ニュース](https://service.smt.docomo.ne.jp/portal/sports/sumo/news.html)はリンクのみで、自動取得・再掲は行わない

## ローカル開発

前提:

- Node.js 20.19 以上、または 22.12 以上
- npm 9 以上
- Python 3.10 以上

セットアップ:

```bash
git clone https://github.com/dai/o-sumo.git
cd o-sumo
npm install
```

補足:

- `package-lock.json` は commit します
- 初回セットアップは `npm install`
- 再現性重視の再構築や CI は `npm ci`

主要コマンド:

```bash
# 開発サーバー
npm run dev

# 型チェック
npm run typecheck

# テスト
npm test

# 本番ビルド
npm run build

# 現行データ切替の読み取り専用事前確認
npm run preflight:current-data

# ビルド結果のローカル確認
npm run preview

# 読みものの配信物を生成
npm run blog:generate

# 過去場所 JSON とルート索引を再生成（ビルド時にも自動実行）
npm run archive:generate

# 配信フローの検証（本番 URL のルーティング・データ同期）
npm run verify:delivery-flow

# 自前フォントの不足文字チェック / 再生成
npm run fonts:check
npm run fonts:subset

# Claude Code プラグインの検証
npm run plugin:check
```

`npm run test:e2e` は `package.json` に定義されていますが、Playwright の設定ファイルと e2e テストはリポジトリに含まれていません。

ローカル確認先:

- `http://localhost:3001/`
- `http://localhost:3001/archives`
- `http://localhost:3001/rikishi`
- `http://localhost:3001/rikishi/{id}`
- `http://localhost:3001/my-rikishi/`
- `http://localhost:3001/privacy/`
- `http://localhost:3001/about/`
- `http://localhost:3001/terms/`
- `http://localhost:3001/compare/?ids={id1},{id2}`
- `http://localhost:3001/gyoji/`
- `http://localhost:3001/gyoji/{id}/`
- `http://localhost:3001/yobidashi/`
- `http://localhost:3001/yobidashi/{id}/`
- `http://localhost:3001/{YYYYMM}-banzuke/`
- `http://localhost:3001/{YYYYMM}-torikumi`
- `http://localhost:3001/{YYYYMM}-yotei`
- `http://localhost:3001/{YYYYMMDD}-torikumi`
- `http://localhost:3001/{YYYYMMDD}-yotei`
- `http://localhost:3001/kimarite`
- `http://localhost:3001/analytics/`
- `http://localhost:3001/api/v1/rikishi-matchups.json`
- `http://localhost:3001/api/v1/news.json`

## データ更新

フル更新（番付 + 取組 + 力士プロファイル）:

```bash
python scripts/update_sumo_data.py
```

力士プロファイルのみを更新:

```bash
python scripts/update_sumo_data.py --rikishi-only
```

この全件更新ではプロフィール詳細に加え、改名前後の四股名を公式力士IDへ統合した `rikishi-matchups.json` も生成します。全対象の取得・ID解決・相互整合が完了した場合だけ置き換え、部分取得や解析失敗時は正常な既存ファイルを保持します。公開前の確認手順は `docs/rikishi-profile-refresh-runbook.md` を参照してください。

力士プロファイル取得を最初の10人に限定（テスト用）:

```bash
python scripts/update_sumo_data.py --rikishi-only --profile-limit 10
```

取組だけを更新:

```bash
python scripts/update_sumo_data.py --torikumi-only
```

結果のみ / 予定のみを更新:

```bash
python scripts/update_sumo_data.py --torikumi-scope result
python scripts/update_sumo_data.py --torikumi-scope schedule
```

取組だけを対象に結果または予定だけを更新:

```bash
python scripts/update_sumo_data.py --torikumi-only --torikumi-scope result
python scripts/update_sumo_data.py --torikumi-only --torikumi-scope schedule
```

ニュースフィードだけを更新（日本相撲協会のお知らせ）:

```bash
python scripts/update_news_feed.py
```

行司・呼出名鑑だけを日本相撲協会公式サイトから更新:

```bash
python scripts/update_official_profiles.py
python scripts/update_official_profiles_test.py
```

生成内容と公開前の整合確認は `docs/official-profile-refresh-runbook.md` を参照してください。

九月場所は確定済みで、`app/lib/september2026-data.ts` と `app/lib/september2026-banzuke-data.ts` に不変スナップショットを保持しています。現在の `/api/v1/banzuke.json` と `/api/v1/torikumi.json` は十一月場所を返し、九月場所はアーカイブとして参照できます。過去場所は三月・五月・七月・九月の 4 場所で、`app/lib/{march,may,july,september}2026-*.ts` の不変スナップショットと `/api/v1/archive/{YYYYMM}.json` の両方で参照できます。

場所切替前の確認は `npm run preflight:current-data` で実行します。公式年間日程と公式番付を取得し、現行の番付・取組、archive、ルート、sitemap、workflow の整合性を読み取り専用で検査します。今回の十一月場所切替では `--current-month 202609 --target-month 202611` を使用しました。すべてのゲートが `[OK]` のときだけ `READY`（exit code 0）、公式公開前・取得失敗・不整合がある場合は `BLOCKED`（exit code 1）になります。生成器は実行せず、データ・ルート・sitemap・redirect・workflow は変更しません。

別の月を確認するときは `npm run preflight:current-data -- --current-month YYYYMM --target-month YYYYMM` のように npm 経由で `--` 以降に引数を渡してください（npm 8.x 以降）。あるいは `python scripts/preflight_current_basho.py --current-month YYYYMM --target-month YYYYMM` を直接呼び出すこともできます。npm script は固定の既定値のままなので、次回以降の切替時は月引数を毎回指定してください。

次の場所への切替では、現行の十一月場所データと九月場所の不変スナップショットを変更せず、`banzuke.json` と `torikumi.json` を新しい場所の確定データへ同時に切り替えます。切替前には、番付・取組・公開JSON・月別ルート・sitemapの整合性を検証します。

生成・更新対象:

- `app/lib/sumo-data.ts`
- `app/lib/torikumi-data.ts`
- `public/api/v1/banzuke.json`
- `public/api/v1/torikumi.json`
- `public/api/v1/rikishi.json`
- `public/api/v1/rikishi/{id}.json`（全力士分、`name` / `yomi` / `currentRank` / `sourceUrl` / `updatedAt` を含む）
- `public/api/v1/rikishi-matchups.json`（公式プロフィール履歴から生成した一意なIDペアと双方の勝数）
- `public/api/v1/news.json`（日本相撲協会のお知らせ、最大 3 件）
- `public/api/v1/gyoji.json` / `public/api/v1/gyoji/{id}.json`（行司41名）
- `public/api/v1/yobidashi.json` / `public/api/v1/yobidashi/{id}.json`（呼出45名）
- `public/images/rikishi/{id}.png`（全力士分の加工済みプロフィールイラスト、個別ページと番付ページで恒久的に使用）

過去場所の生成物（`npm run archive:generate`、または `npm run build` 時の `archiveJsonPlugin` が実行）:

- `public/api/v1/archive/{YYYYMM}.json`（`202603` / `202605` / `202607` / `202609` の番付・取組）
- `app/lib/archive-route-index.generated.ts`（月別ルート解決用の索引。手で編集しない）

主な検証内容:

- 幕内 42 人
- 十両 28 人
- 結果 / 予定アーカイブを 15 日分生成
- 公開済み日は取得済みデータで埋める
- 未更新日は `pending` のプレースホルダーとして残す
- 行司41名・呼出45名の一覧と個別JSONが一致し、画像フィールドを含まない

## 自動更新

GitHub Actions では取組予定、取組結果、ニュースを別々に取得します。いずれも共通の `data-update.yml`（reusable workflow）で検証し、差分を `main` に直接公開します。公開後は同じ workflow の `delivery` ジョブが本番の `updatedAt` を確認します。実行は `main` のみを対象にします。

共通スクリプト:

- `scripts/ci/run_data_update.py` — 取得・検証・公開のエントリポイント（`--scope schedule|result|news`）
- `scripts/ci/run_torikumi_generator.sh` — 最大 2 回リトライで `update_sumo_data.py` を実行
- `scripts/ci/validate_torikumi.py` — `public/api/v1/torikumi.json` の構造検証
- `scripts/ci/validate_news.py` — `public/api/v1/news.json` の構造検証
- `scripts/ci/data_publish.py` — 許可パスの検証と `main` への公開
- `scripts/ci/check_data_delivery.py` — 公開後の本番反映確認
- `scripts/ci/news_state.py` — ニュース取得状態の記録と公開判定

ワークフロー一覧:

- 日次更新: `.github/workflows/daily-data-update.yml`
  - 現在のトリガー: `workflow_dispatch`（手動実行のみ。`schedule` は場所外のため削除済み。場所中に追加する手順は[場所ごとの cron 設定手順](./scripts/ci/README.md)を参照）
  - 実行内容: 取組予定のみ更新（`--torikumi-only --torikumi-scope schedule --skip-rikishi-fetch --strict-torikumi-fetch`）
  - 手動実行: GitHub Actions の `Run workflow` または `gh workflow run daily-data-update.yml -R dai/o-sumo --ref main`
- 結果更新: `.github/workflows/realtime-torikumi-direct-update.yml`
  - 現在のトリガー: `workflow_dispatch`（手動実行のみ。`schedule` は場所外のため削除済み）
  - 実行内容: 取組結果のみ更新（`--torikumi-only --torikumi-scope result --skip-rikishi-fetch --strict-torikumi-fetch`）
  - 手動実行: GitHub Actions の `Run workflow` または `gh workflow run realtime-torikumi-direct-update.yml -R dai/o-sumo --ref main`
  - ログ: GitHub Actions の Job Summary に step result / committed / event / run URL を集約
- ニュース更新: `.github/workflows/news-feed-update.yml`
  - 実行時刻: JST 09:05・19:05 の1日2回（公開は19:05の実行時）
  - 実行内容: 日本相撲協会のお知らせを更新（`python scripts/update_news_feed.py`）
  - 公開対象に差分がなければ `news.json` は更新しない
  - 取得状態は `automation/news-state` に保持し、公開対象として選んだ検証済みスナップショットを `main` にコミットします。
- 共通: `.github/workflows/data-update.yml` — 上記 3 本が呼び出す reusable workflow。`main` 以外では公開しません
- テスト: `.github/workflows/ci.yml` — 詳細は[テスト](#テスト)を参照
- プラグイン検証: `.github/workflows/plugin-validate.yml` — `.claude-plugin/` と `mcp/claude-code/` の変更時に `node scripts/check-claude-plugin.mjs` と `claude plugin validate` を実行

## テスト

- test runner: Vitest
- component test: Testing Library
- workflow: `.github/workflows/ci.yml`

現在の主な対象:

- `app/lib/torikumi-routes.ts` のルーティング helper
- `app/lib/sorting.ts` の並び替え helper
- `app/lib/kimarite-data.ts` の 82 手マスタ
- ホームの主要導線
- ホームのニュースセクション（相撲協会 / 相撲界ニュース 2 セクション・空状態・see-all リンク）
- 番付ページのソート
- 月別ハブの 15 日表示とソート
- 日別取組ページのソートと未更新表示
- 行司・呼出の一覧／詳細、日英階級、公式数値ID、APIパス、動的メタデータ、sitemap
- マイ力士のトグル／一覧／IME 入力補正と URL 同期
- 力士比較（2名固定）の4種類検索、URL同期、指定7項目、列順に応じた合い口表示
- 場所ステータス分析 (`/analytics/`) の幕内・三賞・十両結果
- `WebMcpProvider` の 4 ツール登録 (`document.modelContext.registerTool` / `navigator.modelContext.registerTool`)

GitHub Actions（`.github/workflows/ci.yml`）では PR（`pull_request`）と `main` / `codex/**` / `automation/data-updates` への push で以下を実行します。`paths-ignore` は設定していないため、データ更新コミットも型チェック・テスト・ビルドの対象です。

- Node.js 22 で `npm ci`
- `npm run typecheck`
- `npm test`
- Python 3.12 と `scripts/ci/requirements.txt` を導入し、`python -m unittest` でデータパーサーと CI ヘルパーを検証（`scripts.update_sumo_data_parser_test`、`scripts.ci.validate_torikumi_test`、`scripts.ci.validate_news_test`、`scripts.ci.workflow_summary_test`、`scripts.ci.workflow_config_test`、`scripts.update_news_feed_test`、`scripts.ci.news_state_test`、`scripts.ci.run_data_update_test`、`scripts.ci.data_publish_test`、`scripts.ci.check_data_delivery_test`、`scripts.fonts.check_webfont_coverage_test`）
- `bash scripts/ci/push_realtime_update_test.sh`
- `npm run blog:generate` と `public/api/v1/blog.json` の差分検査（更新漏れを失敗扱い）
- `npm run build`
- `public/api/v1/archive` と `app/lib/archive-route-index.generated.ts` の差分検査（ビルドで再生成される成果物が古いままコミットされていないこと）

## Cloudflare Pages

- 本番 URL: `https://osada.us`
- SPA fallback: `public/_redirects`（アプリルートのみ。`/api/v1/*` は静的 JSON をそのまま配信）
- 日付ベースの URL を直接開いても `index.html` にフォールバックします

## 場所切替と更新運用

- 現行の current API は `public/api/v1/banzuke.json` と `public/api/v1/torikumi.json` の `bashoName` / `updatedAt` で確認します。過去の場所は不変スナップショットと `/api/v1/archive/{YYYYMM}.json` で保持し、current データには含めません。
- 場所切替前の確認は `npm run preflight:current-data -- --current-month YYYYMM --target-month YYYYMM` で行います（詳細は[データ更新](#データ更新)）。workflow 停止中に行う場所切替専用の安全 gate で、場所中の readiness check ではありません。`不戦` は validator の限定的例外で、取得の部分失敗時は旧データを保持します。
- 取組予定・結果のワークフローは現在、手動実行のみです（`schedule` は削除済み）。場所中に定期実行を有効にする手順と、終了後に削除する手順は[場所ごとの cron 設定手順](./scripts/ci/README.md)にあります。GitHub Actions の実行が遅れたり、スキップされたりする場合があります。
- 公式取組発表後は `gh workflow run daily-data-update.yml -R dai/o-sumo --ref main` を手動実行し、実行結果、公開コミット、`main` の JSON、本番 JSON を順に確認します。公式発表前に両部門が空の場合は、公開データを更新せずに終了します。
- 公開確認はワークフローのサマリーだけでなく、公開コミットと本番反映（`https://osada.us/api/v1/torikumi.json` の `updatedAt`）で行います。
- CLI では `gh workflow run daily-data-update.yml -R dai/o-sumo --ref main` / `gh workflow run realtime-torikumi-direct-update.yml -R dai/o-sumo --ref main` / `gh workflow run news-feed-update.yml -R dai/o-sumo --ref main` を使えます。
- ニュース更新だけは JST 09:05・19:05 の1日2回を場所の内外を問わず継続します。
- 「結果未更新」を確認した場合は、`run履歴` → `runログ（event.schedule, JST, updatedAt系）` → `供給元 judge` の順で切り分けます。
- Cloudflare の従量抑制のため、`public/_headers` でキャッシュ方針を固定します。
  - `/assets/*` と `/images/matchups/*`: `public, max-age=31536000, immutable`
  - `/manifest.webmanifest`: `public, max-age=3600`
  - `/sw.js`: `public, max-age=0, must-revalidate`
  - `/`: `public, max-age=60, must-revalidate`
  - `/api/v1/*.json`: `public, max-age=0, must-revalidate`
  - `/api/v1/archive/*.json`: `public, max-age=86400`
  - `/*.md`: `private, no-cache, no-transform`
- PWA の Service Worker 更新は `registerType: "autoUpdate"` で運用し、更新を自動反映します。

## 主要ファイル

- `app/main.tsx`: ルーティング定義
- `app/page.tsx`: ホーム
- `app/archives/page.tsx`: 過去場所一覧ページ
- `app/banzuke/page.tsx`: 番付ページ
- `app/kimarite/page.tsx`: 全 82 手一覧ページ
- `app/officials/page.tsx`: 行司・呼出の一覧／個別プロフィール
- `app/torikumi/page.tsx`: 取組結果 / 取組予定の月別ハブ
- `app/analytics/page.tsx`: 場所ステータス分析ページ
- `app/rikishi/MyRikishiPage.tsx`: マイ力士ページ
- `app/rikishi/CompareRikishiPage.tsx`: 力士比較ページ
- `app/components/TorikumiDayPage.tsx`: 日別の結果 / 予定ページ
- `app/components/BanzukeTable.tsx`: 番付テーブルコンポーネント
- `app/components/MyRikishiToggle.tsx`: マイ力士登録トグル
- `app/components/ShareCurrentLink.tsx`: 現在の URL をクリップボードへコピー
- `app/components/NewsSection.tsx`: ホームのニュースセクション（相撲協会 + 相撲界ニュースの 2 セクション）
- `app/components/GreetingSection.tsx`: ホームの「編集者より」最新記事カード (h3、`getLatestBlogPost()` 利用、`MonomosuSection` 内にネスト)
- `app/components/MonomosuSection.tsx`: ホームの「物申す」独立セクション (visible h2 + 座布団リアクション + textarea drawer + 内包 `GreetingSection`)
- `app/components/KimariteCard.tsx`: ホームの「決まり手」カード
- `app/components/WebMcpProvider.tsx`: WebMCP ツール登録（`document.modelContext.registerTool` 優先）
- `app/components/SiteSearch.tsx`: サイト内検索モーダル（Cloudflare AI Search の `<search-modal-snippet>`）
- `app/components/AiSearchChatBubble.tsx`: AI チャットバブル（Cloudflare AI Search の `<chat-bubble-snippet>`）
- `app/lib/ai-search.ts`: サイト内検索（`https://ask.osada.us/`）とチャット（`/api/ai-chat`）の接続先、チャット文言の組み立て
- `functions/api/ai-chat/chat/completions.ts`: チャット専用の検索・回答生成。リクエストは 256 KiB、最新の質問は 2,000 文字まで。回答生成に渡す会話は質問を含め最大10件・合計12,000文字、生成は1回あたり最大2,048トークン。IP 単位で既定 20 リクエスト/分の頻度制限があり（`AI_CHAT_RATE_LIMIT_PER_MINUTE`、0 で無効）、超過時は HTTP 429 を返します。[設定と検索の仕様](docs/agent-ready.md#site-search-and-ai-chat)
- `app/components/PrimaryNavigation.tsx`: プライマリーナビゲーション
- `app/lib/archives-data.ts`: 過去場所データ
- `app/lib/torikumi-routes.ts`: 月キー付き URL とナビゲーション解決
- `app/lib/sumo-data.ts`: 番付データ（力士型定義を含む）
- `app/lib/torikumi-data.ts`: 取組アーカイブデータ
- `app/lib/news-data.ts`: ニュースフィードの静的データ
- `app/lib/kimarite-data.ts`: 決まり手 82 手のマスタ
- `app/lib/official-profile.ts`: 行司・呼出の型、API取得、数値IDパス
- `app/lib/my-rikishi.ts`: マイ力士の登録状態（localStorage 同期）
- `app/lib/basho-status.ts`: 場所ステータス（live / upcoming / final）判定
- `app/lib/webmcp.ts`: WebMCP ツール定義（4 ツール）
- `app/lib/july2026-data.ts`: 七月場所（名古屋）不変スナップショット
- `app/lib/july2026-banzuke-data.ts`: 七月場所番付不変スナップショット
- `app/lib/september2026-data.ts`: 九月場所（秋）不変スナップショット
- `app/lib/september2026-banzuke-data.ts`: 九月場所番付不変スナップショット
- `app/lib/archive-basho-data.ts`: 過去場所・現行場所の集約データ
- `app/lib/archive-months.ts` / `app/lib/archive-client.ts`: 過去場所の月キーと `/api/v1/archive/{YYYYMM}.json` の読み込み
- `app/lib/archive-route-index.generated.ts`: `scripts/build_archive_json.ts` が生成する月別ルート索引（手で編集しない）
- `app/lib/march2026-*.ts` / `app/lib/may2026-*.ts`: 三月・五月場所の不変スナップショット
- `app/lib/blog-build.ts`: 読みものの静的HTML・RSS・sitemap生成
- `app/lib/agent-skills.ts`: Agent Skills Index メタデータ
- `app/lib/ai-search.ts` / `app/components/SiteSearch.tsx`: ヘッダーのサイト検索（Cloudflare AI Search）
- `app/lib/seo-noscript.ts`: クローラー向けに配信する本文マークアップの生成
- `app/lib/web-bot-auth/`: Web Bot Auth（RFC 9421）の署名実装
- `functions/_middleware.ts`: Markdown ネゴシエーション、SEO / OGP メタデータ、410・308 制御
- `functions/mcp/[[path]].ts`: Streamable HTTP MCP サーバーエンドポイント
- `functions/lib/mcp/`: MCP サーバー本体、ツール定義、ランディング、Server Card
- `functions/lib/x402.ts`: x402 の 402 応答生成
- `functions/api/index.ts` / `functions/api/v1/index.ts`: 常に 402 を返すディレクトリ用エンドポイント
- `functions/api/auth/*` / `functions/api/my-rikishi.ts` / `functions/api/my-rikishi/[id].ts`: Google ログインとマイ力士同期
- `functions/api/og-compare/[[ids]].ts`: 比較ページの OGP 画像
- `functions/a2a/[[path]].ts`: A2A JSON-RPC スタブ（タスク操作は未実装）
- `functions/platform/v2/x402/discovery/resources.ts`: x402 Bazaar discovery
- `functions/.well-known/http-message-signatures-directory.ts`: Web Bot Auth 署名ディレクトリ
- `functions/README.md`: Functions 側の開発・運用メモ
- `mcp/`: 各種 AI エージェント・クライアント向け MCP 連携キット
- `scripts/update_sumo_data.py`: 番付・取組・力士プロファイル生成スクリプト
- `scripts/update_news_feed.py`: ニュースフィード生成スクリプト
- `scripts/update_official_profiles.py`: 行司・呼出データ生成スクリプト
- `scripts/build_blog.ts`: 読みもの配信物と `blog.json` の生成スクリプト
- `scripts/build_archive_json.ts`: 過去場所 JSON とルート索引の生成
- `scripts/build_markdown_views.ts`: `Accept: text/markdown` 用の `index.md` 生成
- `scripts/build_static_html.ts`: クローラー向け静的 HTML 生成
- `wrangler.toml` / `migrations/`: ローカル Pages + D1 設定とマイグレーション
- `docs/auth/my-rikishi-cloudflare-operations.md`: マイ力士 API と Cloudflare 設定
- `docs/agent-card.md`: A2A Agent Card の説明

## 連絡先

- X: https://x.com/daisuke
- GitHub: https://github.com/dai/o-sumo

## ライセンス

MIT

## ダウンロード

- [令和八年七月場所所属力士辞書](https://github.com/dai/shikona)
- [辞書の登録方法はこちら](https://x.com/daisuke/status/2027263585244889097)
