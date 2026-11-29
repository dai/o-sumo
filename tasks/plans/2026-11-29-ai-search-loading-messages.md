# AI Search 検索スニペット：読み込み中文言の日本語化

## 目的

PR #773 で導入したサイト内検索（`<search-modal-snippet>`）の検索中表示で、パッケージ既定の英語文言が回転表示される（例: "Sifting through the data..." / "Looking far and wide..."）。これをサイトの言語に合わせた文言に差し替える。

## 確認済みの根拠

- 導入済みパッケージは `@cloudflare/ai-search-snippet@0.0.43`（package.json の `^0.0.43`）。
- 同バージョンの `Translations` 型（dist/search.d.ts）に次のキーが存在する：
  - `loadingMessages?: string[]` — "Cycling loading messages shown during search/streaming. Provide the full array to override."
- 現行の `app/components/SiteSearch.tsx` は `translations` を `useMemo` で組み立て、`modalRef.current.translations` へ代入している。既存キー（placeholder 等）と同じ経路に `loadingMessages` を1つ追加すればよい。
- 文言は i18n（react-i18next、`common` 名前空間）経由。ロケールは `src/locales/ja/common.json` と `src/locales/en/common.json` の `global.siteSearch` 配下に既存キーがある。

## 変更内容

作業ブランチは `origin/main` から新規に切ること（例: `feat/ai-search-loading-messages`）。

1. `src/locales/ja/common.json` の `global.siteSearch` に `loadingMessages` 配列を追加する。文言は次の4件（確定版）：
   - `探しています…`
   - `データを調べています…`
   - `サイト内を検索しています…`
   - `もう少しお待ちください…`
2. `src/locales/en/common.json` の `global.siteSearch` にも `loadingMessages` 配列を追加する：
   - `Searching…`
   - `Sifting through the data…`
   - `Looking far and wide…`
   - `Just a moment…`
3. `app/components/SiteSearch.tsx` の `translations` に `loadingMessages` を追加する。i18next から配列として取得すること（`returnObjects: true` 等、既存コードベースの流儀に合わせる）。型は `string[]` として渡す。
4. 既存テスト（SiteSearch のテスト）がある場合は、translations に `loadingMessages` が含まれることの検証を追加する。既存の translations テストのパターンに倣う。

## 触らないもの

- `app/lib/ai-search.ts` の `AI_SEARCH_API_URL` 定数（寝かせている PR #772 と同名定数のため、競合回避で今回は変更しない）
- CSP（`_headers`）、`api-url`、`max-results`、`hide-thumbnails` 等の既存属性
- 検索エンドポイント側の設定（再ランク付け・クエリ書き換えは 2026-11-29 にダッシュボード側で OFF 済み。本件とは無関係）

## 完了条件

- CI が全て成功すること
- ローカルまたはプレビューで、検索実行中に上記の日本語文言が回転表示されること（プレビューオリジンは Authorized hosts 未登録のため結果取得が CORS で失敗する前提は #773 と同じ。文言表示自体の確認は可能）
- 英語ロケールでは英語文言が表示されること

## 補足

- 読み込みの aria ラベル（`loadingAriaLabel`）は既存キー `global.siteSearch.loading`（「読み込み中」）で対応済み。本件の対象は画面に表示される回転文言のみ。
- 検索自体の応答時間（初回クエリの遅さ）は本件では扱わない。2026-11-29 に再ランク付けを OFF にし、初回 5〜9 秒 → 1〜3 秒まで短縮済み。
