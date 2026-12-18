# Copilot dotfiles の運用

GitHub Copilot のクラウドセッション向け personal dotfiles は、public リポジトリ [`dai/.copilot`](https://github.com/dai/.copilot) を正本として管理します。o-sumo 側の `.copilot/` は、その `.copilot/` サブツリーを同期したコミット済みコピーです。

## 構成

- 正本: `dai/.copilot` リポジトリのルート `.copilot/`
  - `.copilot/copilot-instructions.md`: 複数リポジトリで使う汎用の個人指示
  - `.copilot/skills/<skill-name>/SKILL.md`: 個人スキル
  - `.copilot/agents/<agent-name>.agent.md`: 個人用カスタムエージェント
- ミラー: o-sumo の `.copilot/`
- o-sumo 固有のリポジトリ指示は `.github/copilot-instructions.md` と `AGENTS.md` に置き、personal instructions と重複させません。

public リポジトリなので、secrets、tokens、`.env`、`.dev.vars`、設定ファイル、ログ、セッションデータ、シンボリックリンクは置きません。同期スクリプトも `.copilot/copilot-instructions.md` と `skills/`、`agents/` 配下の通常ファイルだけを許可します。

## 正本の編集と o-sumo への同期

```bash
git clone https://github.com/dai/.copilot.git ../.copilot
# ../.copilot/.copilot/ 配下を編集して commit / push する

npm run copilot:sync -- --source ../.copilot
npm run copilot:check -- --source ../.copilot
```

- `copilot:sync` は正本の `.copilot/` だけを o-sumo の `.copilot/` にコピーします。正本リポジトリのルート README などはコピーしません。
- `copilot:check` は書き込まずに差分を確認し、差分があれば終了コード 1 で失敗します。
- `--source` の代わりに環境変数 `COPILOT_DOTFILES_DIR` でも指定できます。
- 正本の clone パスは `.copilot` というディレクトリ名でも、リポジトリルート配下の `.copilot/` を自動で選びます。
- 同期後は o-sumo 側も feature branch と PR で更新します。

## 個人スキル・エージェントの追加

スキルの例:

```text
dai/.copilot/.copilot/skills/<skill-name>/SKILL.md
```

```markdown
---
name: <skill-name>
description: いつ使うスキルかを具体的に書く
---

# 手順

1. ...
```

エージェントの例:

```text
dai/.copilot/.copilot/agents/<agent-name>.agent.md
```

```markdown
---
description: どんな作業を任せるエージェントかを書く
---

あなたは...
```

追加したら正本を push し、o-sumo では `npm run copilot:sync -- --source <clone path>` を実行して PR を作成します。

## GitHub Copilot クラウドでの有効化

1. GitHub の [Copilot クラウド設定](https://github.com/settings/copilot/coding_agent) を開く。
2. Dotfiles リポジトリとして `dai/.copilot` を選択する。
3. クラウドサンドボックスを新規作成するか、既存セッションを再開する。
4. [Customize の Installed](https://github.com/copilot/customize?tab=installed) で同期されたスキル・エージェントを確認する。

補足:

- dotfiles の選択は GitHub Codespaces の設定と共有されます。
- Copilot は dotfiles リポジトリ全体をサンドボックスのホームにコピーします。`install.sh` などのインストールスクリプトは実行しません。
- 正本への変更は、次にクラウドサンドボックスを作成または再開したときに反映されます。実行中のセッションには自動反映されません。
- GitHub Actions で実行されるセッションには適用されません。
- 個人の指示はリポジトリの指示より優先されますが、関連する指示はすべて Copilot に渡されます。競合を避けるため、o-sumo 固有のルールは o-sumo 側に残します。
