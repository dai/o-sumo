# 力士プロフィール「しこ名履歴」設計

日付: 2026-12-21

## 目的

十両以上の力士の自前プロフィールページ（`/rikishi/{id}/`）に、しこ名が変わった力士の変更履歴を表示する。出典は日本相撲協会プロフィールページの「しこ名履歴」。

## 要件

- 表示内容は名前の並びのみ（例: `琴鎌谷 → 琴ノ若 → 琴櫻`）。日付や切り替わりの場所は出さない。
- 対象は十両以上。現行のプロフィール生成対象（幕内・十両、`public/api/v1/rikishi.json` の 70 人）と一致する。
- しこ名が変わっていない力士（履歴が 1 名のみ）にはセクションも JSON フィールドも追加しない。

## 非目標

- 改名時期・場所の表示や推定
- 幕下以下の力士への対応
- 協会ページ以外のソースによる履歴の補完

## 設計

### データ生成（`scripts/update_sumo_data.py`）

- `ProfileParser` は協会ページの「しこ名履歴」を既に `shikonaHistory`（古い順の配列）として読み取っている。この既存の値を利用する。
- `write_rikishi_json` で、`len(shikonaHistory) >= 2` のときだけプロフィール JSON に `"shikonaHistory": [...]` を追加する。
- 既存 JSON の再取得は `python scripts/update_sumo_data.py --rikishi-only` で行う。取得に失敗した力士の既存 JSON は残る既存挙動をそのまま使う。

### 型（`app/lib/rikishi-profile.ts`）

- `RikishiProfileDetail` に `shikonaHistory?: string[]` を追加する。既存のプロフィール JSON にフィールドがなくても動くよう任意項目とする。

### 表示（`app/rikishi/RikishiProfilePage.tsx`）

- `profile.shikonaHistory` が 2 件以上のときだけ、既存のプロフィール項目一覧（`rikishi-profile-fields`）に `ProfileField` として「しこ名履歴」を 1 行追加する。位置は「番付」の直後。
- 値は `join(' → ')` で表示する。
- i18n キー `rikishi.shikonaHistory` を追加する（ja: `しこ名履歴`、en: `Shikona history`）。

## 検証

- Python: `shikonaHistory` のパース（既存テスト）と、`write_rikishi_json` が 2 件以上のみ書き出すことのテスト。
- TypeScript: プロフィールページのテストで履歴あり／なしの表示を確認。
- `npm run typecheck` と `npm test`、Python テストの実行。
