# Antigravity プラグイン — 縦綱 Tatezuna — o-sumo（提出候補）

[日本語](#日本語) · [English](#english)

## 日本語

`mcp/agy/tatezuna/` は、Google Antigravity Marketplace への提出候補として作ったプラグインです（バージョン `0.2.0`）。現在の状態は**パートナー受付フォーム提出済み・未掲載**です。公開 HTTPS の MCP サーバー `https://osada.us/mcp`（バージョン `1.1.0`、認証不要・読み取り専用・7ツール）に接続する構成です。

| 項目 | 内容 |
| --- | --- |
| プラグインフォルダー | `mcp/agy/tatezuna/` |
| バージョン | `0.2.0`（MCPサーバー `1.1.0` / 7ツール） |
| 状態 | パートナー受付フォーム提出済み・未掲載 |
| 形式 | Antigravity ネイティブ（`plugin.json` + `mcp_config.json`） |
| 準拠仕様 | [Build plugins](https://antigravity.google/docs/build-plugins/) |
| 検証 | `agy plugin validate --strict ./mcp/agy/tatezuna` |
| 接続テスト | `POST https://osada.us/mcp` に `initialize` → `tools/list` → 7ツールの `tools/call` |
| 作業記録 | `tasks/reports/2026-12-22-antigravity-tatezuna-marketplace-candidate.md` |

### 経緯

- PR #710 で Antigravity プラグイン（`mcp/agy/o-sumo`）と導入ガイドを追加。
- PR #738 で Antigravity / Muse クライアントキットを削除。
- 本ディレクトリーは、削除済みプラグインの復元ではなく、Tatezuna 名で作り直した新しい提出候補です。

## English

`mcp/agy/tatezuna/` is a plugin prepared for the Google Antigravity Marketplace (version `0.2.0`). Current status: **partner intake form submitted; not yet listed**. It connects to the public HTTPS MCP server `https://osada.us/mcp` (version `1.1.0`, no authentication, read-only, seven tools).

| Item | Detail |
| --- | --- |
| Plugin folder | `mcp/agy/tatezuna/` |
| Version | `0.2.0` (MCP server `1.1.0` / 7 tools) |
| Status | Partner intake form submitted; not yet listed |
| Format | Native Antigravity (`plugin.json` + `mcp_config.json`) |
| Specification | [Build plugins](https://antigravity.google/docs/build-plugins/) |
| Validation | `agy plugin validate --strict ./mcp/agy/tatezuna` |
| Connection test | `POST https://osada.us/mcp` with `initialize` → `tools/list` → `tools/call` for all seven tools |
| Work log | `tasks/reports/2026-12-22-antigravity-tatezuna-marketplace-candidate.md` |

### History

- PR #710 added an Antigravity plugin (`mcp/agy/o-sumo`) and install guides.
- PR #738 removed the Antigravity and Muse client kits.
- This directory is not a restoration of the removed plugin; it is a new submission candidate built under the Tatezuna name.
