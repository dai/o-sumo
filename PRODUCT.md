# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- 日本語または英語で、番付、日別取組、結果、予定、アーカイブ、力士・行司・呼出、決まり手、分析を確認する大相撲ファン。
- お気に入り力士を継続して追う利用者と、現役幕内・十両力士2名の成績や合い口を比較する利用者。
- 公開JSON APIやWebMCPツール、MCPサーバーから、構造化された大相撲データを利用する開発者・データ利用者。
- AIアシスタントやAIチャットから大相撲のデータ・記事・プロフィールを調べる利用者。

## Product Purpose

公開されている大相撲情報を集約・構造化し、現在と過去の番付、日別取組、成績、人物名鑑、決まり手、分析を日本語または英語で閲覧しやすくする、独立した非公式ファンサイト。各15日間の本場所を通じた安定した閲覧、過去場所の参照、同一ドメインデータの静的JSON配信を目的とする。定量的な成功指標は未設定。

## Positioning

生成した一つの静的データセットを、日英対応の閲覧画面、場所・日付単位の安定したURL、公開JSON API、WebMCP、MCPサーバー（相撲データ・AI Search）、サイト内検索・AIチャットの形で提供する。開催前・未公開日は明示的な `pending` 状態としてURLを先に用意し、PWAで取得済み情報の再閲覧を支える。公式サイトとの提携や速度優位は主張しない。

## Operating Context

- 本場所中と場所間に、ブラウザで現在場所、15日間の日別導線、未公開状態、過去場所を確認する。
- Python生成スクリプトが日本相撲協会のAjax・プロフィールページ等からデータを取得し、Cloudflare PagesがSPAと静的APIを配信する。
- GitHub Actionsがデータ更新を支える。取組予定・結果のworkflowは場所外のため手動実行で、場所中に定期実行を追加できる。ニュース更新は JST 09:05・19:05 の1日2回を継続している。
- 言語とテーマはブラウザに保存する。お気に入り力士は最大20名、力士比較は2名を扱う。

## Capabilities and Constraints

- 現行・過去の番付、取組結果・予定、力士・行司・呼出の検索とプロフィール、お気に入り、2名比較、決まり手、分析、共有リンクを提供する。
- 日本語・英語、light・darkテーマ、PWAインストール、公開JSON API、4つのWebMCPツール、相撲データ用MCP（`https://osada.us/mcp`、5ツール）、AI Search用MCP（`https://ask.osada.us/mcp`）、サイト内検索とMiniMaxによるAIチャットを提供する。
- 静的な読み取り中心のプロダクトで、公開データの閲覧にアカウントや資格情報を要求しない。
- 情報の鮮度は上流公開状態と生成workflowに依存する。キャッシュは取得済み情報の再閲覧を支えるが、完全なオフライン最新性を保証しない。
- 日本相撲協会とは提携していない。最終結果は公式発表を正本とし、公式人物名鑑に写真がない場合は写真を捏造しない。

## Brand Commitments

- 名称は `o-sumo`。独立した非公式ファンサイトであることを明示する。
- 静謐、伝統、緊張感を保ち、編集者的で威厳のある声を使う。
- 日本語の主書体は Shippori Mincho、英字・数字は Source Serif 4 とする。
- 詳細な配色、文字組み、コンポーネント、Lightの「Digital Washi」とDarkの「Digital Dojo」は `DESIGN.md` と `DESIGN-Ronin.md` を正本とする。

## Evidence on Hand

- `public/api/v1/*.json` に、出典URLと更新日時を含む生成済みドメインデータがある。
- `public/images/rikishi/*.png`、`public/images/header-bg.jpg`、PWAアイコン、`public/og-default.jpg` に実アセットがある。
- `src/locales/ja/common.json` と `src/locales/en/common.json` に日英の実プロダクト文言がある。
- `README.md`、`docs/api/`、各更新runbook、About画面に仕様、運用手順、免責事項、運営者情報がある。
- testimonial、顧客事例、ユーザー調査、トラフィック成果、性能比較、正式なWCAG適合監査の証拠はリポジトリにないため、捏造しない。

## Product Principles

1. 番付、力士名、戦績、取組を装飾より優先する。
2. 15日間、安定したURL、明示的な未公開状態、アーカイブによって本場所導線を壊さない。
3. 出典を追跡できる構造化データを、画面とAPIで一貫して公開する。
4. 日本語と英語の読者へ、一つのデータモデルから一貫した体験を提供する。
5. 静的配信と取得済み情報の再利用を重視しつつ、鮮度と非公式性を正確に伝える。

## Accessibility & Inclusion

WCAG 2.1 AAを目標とする。日本語・英語、light・darkテーマ、可視フォーカス、skip link、`sr-only`、ARIA live region、`prefers-reduced-motion` を実装している。動的な文書言語の同期とサイト全体のコントラスト適合は未検証であり、正式な適合を主張しない。
