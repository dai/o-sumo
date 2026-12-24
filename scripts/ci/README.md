# `scripts/ci/`

CI から呼び出される共通ヘルパースクリプト群。

## ファイル

### `run_torikumi_generator.sh`
`scripts/update_sumo_data.py` を CI から呼び出す際のランナー。引数はそのまま `update_sumo_data.py` に転送し、最大2回まで10秒間隔でリトライする。

```bash
bash scripts/ci/run_torikumi_generator.sh --torikumi-only --torikumi-scope result --skip-rikishi-fetch --strict-torikumi-fetch
```

### `validate_torikumi.py`
`public/api/v1/torikumi.json` の構造とタイムスタンプを検証する。終了コード 0 が成功、1 が失敗。

```bash
python scripts/ci/validate_torikumi.py
```

### `validate_news.py`
`public/api/v1/news.json` の構造と各ソースの状態を検証する。

```bash
python scripts/ci/validate_news.py
```

## 場所ごとの cron 設定手順

`daily-data-update.yml` と `realtime-torikumi-direct-update.yml` は、場所中は `schedule` を有効にし、場所外は `schedule` を削除して `workflow_dispatch`（手動実行）のみで運用します。場所外の定期実行は GitHub Actions の実行リソースを無駄にします。

- 現在の状態: 2027年一月場所のため、両ワークフローとも `schedule` を有効にしています。場所終了後に下記の手順で無効化します。
- `news-feed-update.yml` は場所の内外を問わず JST 09:05 と 19:05 に実行します。ニュースの公開は 19:05 の実行時です。

### 有効化（場所中）

1. **`daily-data-update.yml`**:
   `on:` に以下を追加：
   ```yaml
   on:
     schedule:
       - cron: '0 4,6,8,10 * * *'
     workflow_dispatch:
   ```
2. **`realtime-torikumi-direct-update.yml`**:
   `on:` に以下を追加：
   ```yaml
   on:
     schedule:
       - cron: '*/3 6-9 * * *'
     workflow_dispatch:
   ```
3. `python -m unittest scripts.ci.workflow_config_test` を実行し、JST スロット検証がパスすることを確認。
4. PR を作成してマージ。マージ完了後、GitHub Actions にてスケジュール実行が有効になります（`main` のみ）。

### 無効化（場所終了後）

千秋楽の最終結果と翌日の確認後に、別 PR で両ワークフローの `schedule` ブロックを削除し、`workflow_dispatch` のみを残します。削除後も `python -m unittest scripts.ci.workflow_config_test` がパスすることを確認してください。

