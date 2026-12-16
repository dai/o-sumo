# 対戦比較の共有画像

対戦データの更新とは別に、`npm ci` の後で `npm run build:matchups` を実行する。
画像と `scripts/compare-ogp-matchups-manifest.json` を同じPRに含める。
フォントは画像生成専用で、ブラウザーには配信しない。

Cloudflare Pages は同じデプロイの manifest を参照する。
対象外の対戦ペアは既定の画像を返す。共有画像の更新に KV への書き込みは不要。
既存の KV 設定はロールバックに備えて変更しない。
旧スクリプト `scripts/populate-compare-kv.mjs` は今回の配信経路では実行しない。

確認例: `/api/og-compare/4055,4227` の転送先が `?v=<画像のハッシュ>` 付きで 200 を返し、
画像の勝敗数が最新の `/api/v1/rikishi-matchups.json` と一致すること。
一部のSNSには以前取得したプレビューが残ることがある。
