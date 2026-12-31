# A2A message/send 最小実装（SealKeeper SEAL 停止の解消）

作成: 2026-12-31（チャット側ふわ）／実装: ローカルエージェント／レビュー・本番検証: チャット側

## 背景・目的

- SealKeeper（https://sealkeeper.run/agents/osada.us/o-sumo）に o-sumo の A2A エージェントが掲載されている（2026-11-17〜、オーナー確認済み）。
- しかし SEAL は停止中（suspended、理由 failed_checks、2026-11-17〜）。稼働率100%（148/148）でエンドポイントは応答しているが、スキルタスクテストが3回連続失敗している。
- 原因は現行設計そのもの: `functions/a2a/[[path]].ts` は全メソッドに `-32601 Method not found` を返すため、SealKeeper の課題（osumo-content / osumo-discovery の2スキル）に答えられない。
- 目的は、状態を持たない最小の `message/send` 実装で課題に実データで答えられるようにし、SEAL 停止を解消すること。あわせて Agent Card の「全メソッド Method not found」という説明文を実態に合わせる。

## 現状（2026-12-31 実測）

- `POST https://osada.us/a2a` に `message/send` を送ると `{"code":-32601,"message":"Method not found"}` が返る。
- Agent Card（`app/lib/a2a-agent-card.ts` 生成、`/.well-known/agent-card.json`）は version 1.1.0、skills は osumo-content / osumo-discovery の2件、capabilities.streaming / pushNotifications は false。
- 公開JSON API（/api/v1/*.json）と MCP（https://osada.us/mcp、7ツール）は正常稼働中。データ取得は既存の静的JSONと app/lib のデータ層で完結する。

## やること

### 1. `message/send` の最小実装（functions/a2a/[[path]].ts）

- JSON-RPC 2.0 の `message/send` のみ実装する。他メソッド（tasks/get、tasks/cancel、message/stream 等）は現行どおり `-32601`。
- 入力: `params.message.parts[]` の text パートを連結して質問文とする。parts が無い・text が空の場合は `-32602 Invalid params`。
- 応答: A2A の Message 形式で即時完了を返す（タスク状態は持たない）。
  - `result.kind: "message"`、`result.role: "agent"`、`result.messageId` は生成、`result.parts` に text（text/markdown）1件以上。
  - 必要なら data パート（application/json）で構造化データを添える。
- 回答生成は決定的なルーティングのみ（LLMは使わない）:
  - 番付・basho（YYYYMM）・取組・日付（YYYYMMDD）・力士名/ID・行司/呼出に関する質問は、既存データ（app/lib のデータ層、または公開JSON相当）から該当データを引いて要約＋出典URL（osada.us の該当ページと /api/v1/*.json）を返す。
  - 該当が引けない質問は、できることの一覧（2スキルの説明、MCPエンドポイント、JSON APIの入口）を案内する定型文を返す。エラーにはしない。
- レート制限: MCP と同様に IP 単位の制限を検討する（既存 KV MCP_RATE_LIMIT の流用可否を含め、実装時に判断して PR 説明に明記）。最低限、本文64KB上限は現行のまま維持。
- CORS・415・パースエラー等の現行挙動は変えない。

### 2. Agent Card の説明文更新（app/lib/a2a-agent-card.ts）

- description の「every A2A method returns -32601」という記述を、message/send 実装後の実態に書き換える。
- skills の examples は、message/send で実際に答えられる質問例に寄せる（現行 examples は URL 取得の指示文になっている）。
- version は 1.2.0 に上げる。生成物（/.well-known/agent-card.json 等）がビルド生成なら生成側だけ直し、追跡ファイルの再生成漏れで CI が落ちないよう確認する。

### 3. テスト

- functions のユニットテスト追加: message/send 正常系（番付質問・力士質問・不明質問の案内）、parts 空で -32602、他メソッドは -32601 のまま、既存の415/パースエラー不変。
- Agent Card 生成テストがある場合は description / version の期待値を更新。

### 4. ドキュメント

- docs/agent-card.md 等、A2A の未実装を前提に書かれた箇所があれば実態に合わせる。
- API changelog（docs/api/changelog.md / .en.md）に1行追加するかは任意。追加する場合は日英両方。

## やらないこと

- ストリーミング（message/stream）、push通知、タスク永続化（tasks/get 等）。
- LLM 生成による自由回答。決定的ルーティングと定型案内のみ。
- MCP・公開JSON API・既存ページの挙動変更。
- SealKeeper 側への申請・操作（掲載は既にある。SEAL は再チェック合格で自動再発行される想定）。

## 完了条件・検証

- PR のチェック全 SUCCESS。
- 本番で `POST https://osada.us/a2a` の message/send が、番付・力士・不明質問の3パターンで実データ／案内を返すことを実測（チャット側で検証）。
- Agent Card の description が実態と一致し、version 1.2.0 で配信されていること。
- SealKeeper の公開ページでスキルテストが合格に転じ、SEAL 停止が解けること（反映まで数日かかる可能性あり。解けない場合は SealKeeper の課題形式を再確認する）。

## 注意

- ファイルは UTF-8・LF。漢字は日本の字体のみ。
- 本番ゲート（公開範囲・認証）を推測で開けない。message/send は公開読み取りのみで、書き込み系は一切持たせない。
