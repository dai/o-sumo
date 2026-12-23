# 縦綱 Tatezuna — o-sumo（Antigravity プラグイン）

大相撲の番付・取組・力士プロフィール・行司／呼出名鑑を、osada.us の公開 MCP サーバー（`https://osada.us/mcp`、バージョン 1.1.0）から調べるための Google Antigravity プラグイン（バージョン 0.2.0）です。認証・API キー・アカウント登録は不要で、読み取り専用です。

[English](./README_en.md)

## 対応環境

Antigravity App / Antigravity CLI / Antigravity IDE のプラグイン機能に対応します。接続先は公開 HTTPS の Streamable HTTP サーバーなので、インストール後に追加のセットアップ（API キーの入力やサインイン）はありません。

## インストール

Marketplace の掲載状況は**パートナー受付フォーム提出済み・未掲載**です。ローカルで確認する場合は、リポジトリを取得してプラグインフォルダーを指定します。

```bash
git clone https://github.com/dai/o-sumo.git
cd o-sumo
agy plugin validate --strict ./mcp/agy/tatezuna
agy plugin install ./mcp/agy/tatezuna
agy plugin list
```

Marketplace 公開後の導入コマンドは、公開時に追記します。

## 使い方

インストール後は、プラグイン詳細ページのスタータープロンプト、または次のような自然言語の質問で使えます。

- 「大の里のプロフィールと生涯成績を教えて。」
- 「公開されている最新の幕内・十両の番付を見せて。」
- 「呼出の市造や行司の木村城之介（旧名含む）のプロフィールを調べて。」
- 「利用できる過去の場所を一覧で教えて。」
- 「2026年9月27日の取組結果を教えて。」
- 「行司・呼出の一覧を全員分見せて。」

## 提供するツール（7つ）

| ツール | 用途 | 主な引数 |
| --- | --- | --- |
| `search_rikishi` | 四股名・読みから力士を検索（最大20件） | `query`（必須） |
| `get_rikishi_profile` | 力士IDからプロフィールと生涯成績を取得 | `id`（必須・整数） |
| `search_officials` | 名前・読み・本名・階級・所属・記録済み改名履歴（`nameHistory`）から行司・呼出を検索（空白・全角半角・ひらがな/カタカナ正規化）。`query` 省略時は対象種別の全件を返却。検索時は最大50件で、`total` / `count` / `truncated` を返却 | `query`（任意）、`kind`（`gyoji` / `yobidashi` / `all`） |
| `get_official_profile` | 種別とIDから行司・呼出のプロフィール（公式出典URL `sourceUrl` と、記録がある場合のみ `nameHistory`）を取得 | `kind`（必須）、`id`（必須・整数） |
| `get_banzuke` | 最新または指定場所の幕内・十両の番付を取得 | `monthKey`（`YYYYMM`）、`division`、`includeResults` |
| `get_torikumi` | 指定日の取組結果または予定を取得 | `pathDate`（必須・`YYYYMMDD`）、`mode`、`division` |
| `list_basho` | 現在・過去の場所一覧を取得 | なし |

Antigravity 上ではサーバーが `tatezuna_o-sumo` として名前空間化されるため、ツール名にこの接頭辞が付く場合があります。

## 接続先 MCP サーバー

- エンドポイント: `https://osada.us/mcp`
- トランスポート: Streamable HTTP（公開 HTTPS）
- 認証: 不要（OAuth・API キー・変数設定のいずれもなし）
- 権限: 読み取り専用

## データの範囲と注意

- 公開データのスナップショットであり、リアルタイムの結果ではありません。
- 日本相撲協会の公式サービスではありません。
- 収録されている場所・日付・項目は公開データセットに依存します。利用できる場所は `list_basho` で確認できます。
- 行司・呼出の旧名検索は公開プロフィールに記録された `nameHistory` のみが対象です。公式データにない改名履歴は推測・補完しません（現時点の公開データでは行司41件に記録あり、呼出側は未収録）。
- `search_officials` で一方の種別の索引取得に失敗した場合は、`partial: true`・`failedKinds`・`error`（MCP `isError: true`）を返して正常な全件一覧と区別します。
- チケットの購入、記録の編集、非公開情報の取得は対象外です。

## プライバシー

- 送信されるのは検索語とツール引数のみで、宛先は `https://osada.us/mcp` です。
- 認証情報やローカルファイルの内容は送信しません。
- このプラグインは設定ファイルとドキュメントのみで、スクリプトや実行コードを含みません。
- サイト側の取り扱い: [プライバシーポリシー](https://osada.us/privacy/) · [利用規約](https://osada.us/terms/)

## 構成ファイル

- `plugin.json`: プラグイン定義（メタデータ、スタータープロンプト）
- `mcp_config.json`: osada.us MCP サーバーへの接続設定
- `skills/sumo/SKILL.md`: 大相撲データ照会用スキル
- `rules/AGENTS.md`: プラグイン有効時に常時適用されるルール
- `assets/logo.png`: プラグインアイコン（512×512・透過背景）
- `README.md` / `README_en.md`: このドキュメント（日本語 / 英語）

## リンク

- [使い方と質問例](https://osada.us/agents/)
- [技術仕様](https://github.com/dai/o-sumo/blob/main/docs/agent-ready.md#mcp-servers)
- [他のクライアント向けの設定](https://github.com/dai/o-sumo/blob/main/mcp/README.md)
- [不具合・要望](https://github.com/dai/o-sumo/issues)

## ライセンス

MIT
