# 作業記録：Antigravity Marketplace 提出候補「縦綱 Tatezuna — o-sumo」（2026-12-22）

## 結論

- 提出候補プラグインを `mcp/agy/tatezuna/` に新規作成した（ブランチ `feat/antigravity-tatezuna-marketplace-candidate`、`origin/main` 162c2553 起点）。
- 公式仕様 [Build plugins](https://antigravity.google/docs/build-plugins/)（2026-12-22 取得）のネイティブ形式に準拠し、`agy plugin validate --strict` はフォルダー・ZIP ともに **findings 0 / exit 0**。
- 公開 HTTPS MCP（`https://osada.us/mcp`）への接続テストは、認証なしで `initialize` → `tools/list`（5ツール）→ 5ツールすべての `tools/call` が成功した。ツールの追加・変更・削除はしていない。
- **Marketplace への提出、マージ、`agy plugin install` によるローカル環境への導入はいずれも実施していない。**

## 調査した対象

| 対象 | 確認内容 |
| --- | --- |
| 既存 Windows ローカルプラグイン `C:\Users\dai\.gemini\config\plugins\o-sumo` | `plugin.json`（name `o-sumo` / version 1.0.0 / logo `assets/logo.svg` / suggestedPrompts 3件 / author osada.us / homepage）、`mcp_config.json`（`url` のみ）、`skills/sumo/SKILL.md`、`rules/AGENTS.md`、`README.md`（日本語のみ）、`assets/logo.svg` |
| PR #710（merged 2026-11-05） | Antigravity プラグイン `mcp/agy/o-sumo` 向けの直接インストール手順と配布用 ZIP を追加。プラグイン本体は #708 / #706 で追加済み |
| PR #738（merged 2026-11-10） | Antigravity（`mcp/agy`）と Muse（`mcp/muse`）のクライアントキット、配布 ZIP、関連リンクを削除。`mcp/server.json` のアイコン参照は `mcp/assets/` に移動 |
| 公式仕様 | マニフェスト必須項目、README、ロゴ要件、コンポーネントの配置、`agy plugin validate`、Marketplace 提出手順 |
| 既存 ChatGPT 版パッケージ | `mcp/chatgpt/plugin/o-sumo/`（`縦綱 Tatezuna — o-sumo`、version 0.1.2、レビュー用テストケース 5+3 件） |

### 既存ローカルプラグインと最新仕様の差（本次で解消した点）

- `$schema` が無く、Marketplace 必須の `displayName` / `description` / `version` / `logo` / `suggestedPrompts` / `author` のうち `displayName` はあったが `repository` / `license` / `keywords` が無かった。
- ロゴが SVG で、`相撲` を `<text>` 要素（環境依存フォント）で描いていた。背景透過はあったが余白は約 7.8% で、仕様推奨の「1:1・128px 以上・約 10% の透過余白・ライト/ダーク両方で判読可能」を満たすか判断が難しかった。
- README が日本語のみだった。
- `SKILL.md` のツール引数説明が実サーバーのスキーマより古く、`get_banzuke` の `division` / `includeResults`、`get_torikumi` の `division` が未記載だった。

## 作成したファイル

| ファイル | 内容 |
| --- | --- |
| `mcp/agy/tatezuna/plugin.json` | マニフェスト（`$schema` 付き、name `tatezuna`、displayName `縦綱 Tatezuna — o-sumo`、version 0.1.0、logo、suggestedPrompts 3件、author、homepage、repository、license、keywords） |
| `mcp/agy/tatezuna/mcp_config.json` | 既存と同一の接続設定（`https://osada.us/mcp`、`url` のみ、認証設定なし） |
| `mcp/agy/tatezuna/skills/sumo/SKILL.md` | 5ツールの引数・戻り値・典型ワークフロー・回答ルール（実スキーマに更新） |
| `mcp/agy/tatezuna/rules/AGENTS.md` | 常時適用ルール（推測で答えない、ID を推測しない、読み取り専用・非公式の明示、表記の指針） |
| `mcp/agy/tatezuna/assets/logo.png` | 512×512・透過背景・余白 9.96%（非透過領域 410×410） |
| `mcp/agy/tatezuna/README.md` / `README_en.md` | 日本語 / 英語の導入前ドキュメント |
| `mcp/agy/README.md` | 候補版の概要・検証手順・経緯（#710 / #738） |
| `tasks/reports/2026-12-22-antigravity-tatezuna-marketplace-candidate.md` | 本記録 |
| `tasks/reports/antigravity-tatezuna-2026-12-22/` | 検証・接続テスト・diff の生出力 |

## 設計上の判断

- **プラグイン名**: `tatezuna`（kebab-case）。サーバーキーは既存の `o-sumo` を維持し、実行時は `tatezuna_o-sumo` に名前空間化される。
- **5ツールの維持**: サーバー側のツールは変更していない。`enabledTools` 等による絞り込みも入れず、サーバーが公開する5ツールをそのまま公開する構成にした（`tools/list` で5件を確認済み）。
- **認証不要**: `headers` / `variables` / `oauth` を一切宣言しない。インストール時に追加設定ダイアログが出ない。
- **ロゴ**: 既存の Tatezuna アイコン（`mcp/assets/logo-plate.svg` と同じ造形）を、背景透過・余白 10% で 512×512 PNG に再レンダリングした。フォント依存の `<text>` を避けるため、提出物は SVG ではなく PNG にした。生成手順は下記のとおり再現できる。
- **README**: 仕様どおり `README.md` を導入前ドキュメントとして置き、英語版を `README_en.md` として併置した（`--strict` で警告は出ない）。導入手順は未マージのため候補ブランチ（`feat/antigravity-tatezuna-marketplace-candidate`）を取得する手順にしている。
- **rules / SKILL.md の言語**: 英語にした（既存のローカルプラグインは日本語）。`rules/AGENTS.md` は常時注入されるため、判定しやすい英語＋日本の専門用語（東/西、横綱、四股名 など）の構成にした。
- **description**: 推奨の 120〜160 文字に合わせ、141 文字の英語にした。
- **suggestedPrompts**: 自然言語3件（上限どおり）。ChatGPT 版と同じ意図の質問を再利用した。

### ロゴの再現手順

`mcp/assets/logo-plate.svg` から背景 `<rect>` を除き、円盤が正方形の 80%（左右上下 10% 余白）になるよう中心基準で 0.9481 倍に縮小した SVG を、`@resvg/resvg-js`（`loadSystemFonts: true`、`Noto Serif CJK JP` weight 900）で 512px にレンダリングした。

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E11D48"/>
      <stop offset="100%" stop-color="#9F1239"/>
    </linearGradient>
  </defs>
  <circle cx="128" cy="128" r="102.4" fill="url(#grad)" />
  <circle cx="128" cy="128" r="83.44" fill="none" stroke="#FDE68A" stroke-width="7.59" stroke-dasharray="13.27 3.79"/>
  <line x1="112.83" y1="86.28" x2="143.17" y2="86.28" stroke="#FFFFFF" stroke-width="5.69" stroke-linecap="round"/>
  <line x1="112.83" y1="196.26" x2="143.17" y2="196.26" stroke="#FFFFFF" stroke-width="5.69" stroke-linecap="round"/>
  <text x="128" y="135.58" font-family="'Noto Serif CJK JP', 'Hiragino Mincho ProN', 'Yu Mincho', serif" font-weight="900" font-size="60.68" fill="#FFFFFF" text-anchor="middle" dominant-baseline="central">相撲</text>
</svg>
```

検証: `magick identify` で 512×512 / srgba、四隅と上端中央の alpha=0、非透過領域のバウンディングボックス 410×410+51+51（余白 9.96%）。濃色背景（`#111827`）に合成して判読性を確認した。

## テスト結果

### 1. `agy plugin validate`（agy 1.6.1）

| 対象 | コマンド | 結果 |
| --- | --- | --- |
| フォルダー | `agy plugin validate --strict ./mcp/agy/tatezuna` | `✔ Validation passed`、exit 0 |
| フォルダー（JSON） | `agy plugin validate --strict --json ./mcp/agy/tatezuna` | `findings: []`、exit 0 |
| ZIP | `agy plugin validate --strict <zip>` / `--json` | `✔ Validation passed`、`findings: []`、exit 0 |

検出されたコンポーネント: skills 1 / rules 1 / mcpServers 1 / agents 0 / hooks 0 / sidecars 0 / themes 0。ZIP は `plugin.json` がルート直下に来る構成で、7ファイルのみ（`plugin.json`、`mcp_config.json`、`README.md`、`README_en.md`、`assets/logo.png`、`rules/AGENTS.md`、`skills/sumo/SKILL.md`）。

生出力: `tasks/reports/antigravity-tatezuna-2026-12-22/agy-plugin-validate.txt`、`agy-plugin-validate-zip.txt`

### 2. 接続テスト（`POST https://osada.us/mcp`、2026-12-22 07:12 UTC）

| 手順 | 結果 |
| --- | --- |
| `initialize` | HTTP 200（`text/event-stream`）、`protocolVersion` 2025-06-18、`serverInfo` = `us.osada/o-sumo` v1.0.2、`Mcp-Session-Id` なし（ステートレス） |
| `notifications/initialized` | HTTP 202 |
| `tools/list` | HTTP 200、**5ツール**（`search_rikishi` / `get_rikishi_profile` / `get_banzuke` / `get_torikumi` / `list_basho`）。すべて `readOnlyHint: true` / `destructiveHint: false` |
| `tools/call search_rikishi {query: "大の里"}` | 1件一致（id 4227、横綱） |
| `tools/call get_rikishi_profile {id: 4227}` | プロフィールと通算成績（214勝74敗26分）を取得 |
| `tools/call get_banzuke {}` | 最新場所（一月場所）の幕内・十両番付を取得 |
| `tools/call list_basho {}` | 現在 202701、アーカイブ 202611 / 202609 ほか |
| `tools/call get_torikumi {pathDate: "20260927", mode: "result"}` | 千秋楽の取組結果を取得 |

認証ヘッダー・API キー・OAuth は一切使用していない。生出力: `tasks/reports/antigravity-tatezuna-2026-12-22/mcp-connection-test.txt`

### 3. 未実施の検証

- `agy plugin install` / `enable` は行っていない。既存の `o-sumo` プラグインと同じエンドポイントに接続するため、ローカル環境で重複登録になるを避けるため。
- Antigravity 実機（App / CLI / IDE）での会話経由のツール実行確認は未実施。
- Marketplace の partner intake form への提出、レビュー依頼、公開はいずれも未実施。

## 変更前後の diff

| ファイル | 内容 |
| --- | --- |
| `tasks/reports/antigravity-tatezuna-2026-12-22/diff-local-windows-plugin-to-candidate.diff` | 既存 Windows ローカルプラグイン → 今回の候補 |
| `tasks/reports/antigravity-tatezuna-2026-12-22/diff-pr710-plugin-to-candidate.diff` | PR #710 時点の `mcp/agy/o-sumo`（80c83c08）→ 今回の候補 |

要約（ローカルプラグイン比）: 7ファイル、+275 / −96。`mcp_config.json` は同一で変更なし。`plugin.json` は `$schema`・`repository`・`license`・`keywords` を追加し、name / displayName / description / version / logo を更新。`README.md` は日英体制に拡張、`logo.svg` を透過 PNG に置換、`SKILL.md` は実スキーマ（`division` / `includeResults`）と回答ルールを追記、`rules/AGENTS.md` は英語化＋対象外操作の明示。

## 要確認事項（提出前に決めること）

1. **version**: 新規パッケージとして `0.1.0` にした。ChatGPT 版は 0.2.0 で運用しているため、ストア間で揃えるなら変更が必要。
2. **author 表示**: `osada.us` にした（既存ローカルプラグイン・Claude Code 版と同じ）。ChatGPT 版は `daisuke osada`。Marketplace の公開者名と一致させるか要確認。
3. **rules / SKILL.md の言語**: 英語にした。日本語に寄せたい場合は差し替えが必要。
4. **description の言語**: 英語。日本語版を併記する余地はない（1フィールドのみ）。
5. **PR #738 との関係**: #738 で `mcp/agy` を削除した判断と、本候補を `mcp/agy/` 配下に再設けた判断の整合。提出のみで、リポジトリからは削除されたままにする運用も取り得る。
6. **負荷**: サーバーにはレート制限（IP あたり毎分 120 リクエスト、1日 20,000 リクエスト）がある。Marketplace 公開後のトラフィック増に対する検討が未実施。
7. **実機確認**: インストール後の Antigravity 上でのツール実行（スタータープロンプトの動作を含む）は未確認。
8. **README の導入手順**: 候補ブランチ前提のまま。main にマージした時点で `git switch` の行を削除する必要がある。
