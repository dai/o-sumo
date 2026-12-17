# 2027年1月場所 切替準備 設計（2026-12-16）

## 意図

十一月場所切替（PR #698）で使った読み取り専用プリフライトと同じ門番で、一月場所（番付発表 2026-12-21、初日 2027-01-10）へ切り替える。12/21 より前に、門番が現行コードで正しく判定できる状態と、生成器が正しい初日を返す状態を作る。

## 目標

1. `scripts/preflight_current_basho.py` が現行のアーカイブモデル（PR #752 以降）で全ゲートを判定できる。
2. `scripts/update_sumo_data.py` の開催初日抽出が、令和をまたぐ一月場所の行から 2027-01-10 を返す。
3. 十一月場所の不変スナップショット 2 ファイルを用意する。

## 非目標

- 12/21 より前のデータ切替（公式番付が未公開のため）。
- Actions の `schedule` 再有効化（切替後の別 PR）。
- コミット・push・PR 作成（ユーザーの指示があるまで行わない）。
- フォント関連（#810 で廃止済み）。

## 制約

- 作業ベースは `origin/main`（f10e6e0b）。枝 `basho/202701-prep`。
- プリフライトは読み取り専用を維持する。生成器は実行しない。
- 切替前の作業ツリーは、行き先月份がアーカイブ索引と現行データの両方に入る中間状態になる。その間は重複検出テストが失敗する。作業ツリーには中間状態を作らず、`.tmp` の複製でリハーサルする。

## 進め方（承認済み）

| 時期 | 作業 |
|---|---|
| 今 | 1. プリフライト modernize → 2. 初日抽出修正 → 3. 十一月スナップショット → 4. `.tmp` リハーサル |
| 12/21 以降 | 登録 → `archive:generate` → プリフライト READY → フル更新 → ルート・リダイレクト・バナー・テスト更新 → typecheck / test / build → PR |

## 各部の設計

### 1. プリフライト modernize

ゲートの判定を現行モデルに合わせる。ゲート名と数は変えない。

| ゲート | 現行モデルでの判定 |
|---|---|
| outgoing archive uniqueness | `app/lib/archive-months.ts` の `PAST_ARCHIVE_MONTH_KEYS` に現行月份がちょうど 1 回。`app/lib/archive-basho-data.ts` の `getTorikumiArchiveByMonthKey` と `getBanzukeDataByMonthKey` の両方に現行月份の分岐があり、import 先のスナップショットファイルが存在する。`app/lib/archive-route-index.generated.ts` に現行月份のエントリが 1 件あり、resultDays / scheduleDays が各 15 日で pathDate が現行月份で始まる |
| simulated target route uniqueness | 既存パス集合 = 索引の過去月份ハブ + 現行月份ハブ + 索引の published 日パス + 現行 `torikumi.json` の published 日パス + `torikumi-routes.ts` のリテラル + `public/_redirects`。行き先 33 パス（ハブ 3 + 日別 30）と衝突しない |
| simulated target sitemap uniqueness | 上記と同じ集合で重複がない。索引内に重複月份・重複 pathDate がない。`app/lib/sitemap.ts` が読めない場合は fail-closed |
| target absent from current route/sitemap/redirect sources | 走査対象に `archive-months.ts` と `archive-route-index.generated.ts` を追加 |
| data workflows manual-only | 変更なし |
| 公式日程・公式番付・現行データ契約 | 変更なし |

現行月份は `--current-month` 引数から取る。テストの fixture は現行モデルのファイル構成に更新する。

### 2. 開催初日抽出

`extract_official_basho_start_date` を行ウィンドウ方式に置き換える。

- 目印「場所 会場 前売り開始日 番付発表 初日 千秋楽」があればそこから後ろ、なければテキスト全体を走査する。
- `basho_name` の出現ごとに、次の「N月場所」まで（または末尾まで）を 1 つの行ウィンドウとする。
- ウィンドウ内の「令和N年 M/D」を順に集め、3 個目（前売り開始日・番付発表・初日）を初日候補とする。
- 候補の年和暦が `year_jp` と一致し、3 個の日付が単調非減少なら返す。どのウィンドウでも一致しなければ `None`。

テストは、令和をまたぐ一月場所行、令和10年セクションの一月場所行に誤マッチしないこと、既存の七月行、該当なしで `None` になることを検証する。

### 3. 十一月スナップショット

- `app/lib/november2026-data.ts`: `public/api/v1/torikumi.json` を indent 2 で埋め込む（九月と同じ形）。
- `app/lib/november2026-banzuke-data.ts`: `public/api/v1/banzuke.json` の `makuuchi` / `juryo`。`UPDATED_AT` は `torikumi.json` の `resultUpdatedAt`。
- 登録（`archive-months.ts`、`archive-basho-data.ts`、`npm run archive:generate`）と `november2026-archive.test.ts` は 12/21 の切替 PR で行う。今は作らない。

### 4. リハーサル

`.tmp` に作業ツリーの複製を作り、3 の登録を適用して `npm run archive:generate` を実行し、`python scripts/preflight_current_basho.py --current-month 202611 --target-month 202701` を実行する。期待結果は「公式番付がまだ十一月」以外すべて OK。

## 12/21 以降の作業（今回の対象外）

- 新力士の `public/images/rikishi/{id}.png` の有無確認。
- テスト内の 202611 ハードコードの 202701 への更新。
