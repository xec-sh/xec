---
title: "new"
description: "実行可能なプロジェクト、スクリプト、コマンド、タスク、プロファイルのスターターを作成します"
slug: "/ja/docs/commands/built-in/new"
locale: "ja"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` は、ユーザーが所有してレビューできる小さなスターターテンプレートを生成（スキャフォールディング）します。アプリケーションのデプロイや拡張機能ランタイムの登録は行いません。

:::note Xec 0.13.0 でのスキャフォールディング
この例では Xec 0.13.10 を使用しています。バージョン 0.12.0 には古いプロジェクト・タスク・プロファイルのテンプレート、実効性のない拡張機能ジェネレータ、および説明どおりに動作しないオプションが含まれていました。現在のソースではこれらのスターターが修正され、サポートされていないプレビューは拒否され、`--from` および実効性のなかった `new --profile` オプションが削除されています。0.12.0 では明示的にレビュー済みの設定を使用してください。
:::

## 書式 {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## 引数 {#arguments}

サポートされているタイプは `project`、`script`、`command`、`task`、`profile` です。対話型ターミナルでは、省略された選択肢に対してプロンプトが表示されます。パイプや CI 環境では、タイプと名前を明示的に指定してください。`new project` は現在のディレクトリを初期化できます。

## オプション {#options}

| オプション | 対象 |
| --- | --- |
| `-d, --desc <text>` | 成果物の説明 |
| `-f, --force` | 指定された既存の成果物を明示的に置換する |
| `-m, --minimal` | サンプルスクリプトやドキュメントを含まない最小プロジェクト |
| `--skip-git` | プロジェクトの Git 初期化を行わない |
| `--advanced` | 拡張版のスクリプト/コマンド、またはマルチステップのタスク/ローカルターゲット用プロファイル |
| `--js` | スクリプト/コマンドを TypeScript ではなく JavaScript で生成する |
| `-c, --config <path>` | `new task` または `new profile` で編集する明示的なファイル |

テンプレートのダウンロードやプロファイルの有効化操作はありません。現在のソースでは、何かを書き込む前に `--dry-run` やテキスト以外の `--output` を拒否します。汎用的なスキャフォールドの忠実なプレビューや構造化レシートは生成できないためです。採用前にスターターを確認したい場合は、隔離されたディレクトリ内で生成してください。

## プロジェクトの初期化 {#project-creation}

`pnpm add` を実行する前に、生成されたプロジェクト内で [pnpm 12 レジストリ](../../introduction/installation.md#project-installation) を設定してください。

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

既存の Node プロジェクト内では、コマンドは現在のプロジェクトディレクトリとそのメタデータを使用します。検出されたディレクトリを確認してください。すでに `package.json` が存在する場合、名前を渡してもネストされたプロジェクトが強制的に作成されることはありません。`--force` を指定すると、そのプロジェクトの Xec 設定の置換を許可します。

標準のスキャフォールドには、実行可能な `hello` タスクと、Node を検査して `hello` を呼び出す `check` シーケンスが含まれています。最小（minimal）モードでは小さな設定のみが保持されます。このコマンドは依存関係を自動ではインストールしません。

:::filetree{title="標準プロジェクト"}
- `.xec/`
  - `config.yaml` — 実行可能なタスク定義
  - `.gitignore` — 生成されるローカル成果物の除外設定
  - `scripts/`
    - `example.ts` — ローカルスクリプトの例
  - `commands/` — ネイティブプロジェクトコマンド
- `package.json` — 新規プロジェクトのメタデータとコマンド型定義
- `README.md` — 使い方（既存の README の内容は保持されます）
:::

### Git の初期化 {#git-integration}

対話型ターミナルでは、`--skip-git` が指定されていない限り Git の初期化が提案されます。非対話型のスキャフォールディングでは Git は初期化されません。現在のソースでは確認後に `git init` を実行するだけで、作業ツリーをステージングしたりコミットを作成したりはしません。生成された内容をレビューして、ご自身でコミットしてください。

## スクリプト {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### スクリプトファイル {#file-permissions}

スクリプトは `.xec/scripts/` 配下に書き込まれ、実行権限が付与されます。基本スターターはローカルの観測処理を実行します。拡張版（advanced）スターターは独自の `--env`、`--dry-run`、`--verbose` 引数をパースします。`development` ではローカルが選択され、`staging` / `production` では対応する設定済み SSH ターゲットが必要となり、ローカル実行へフォールバックすることはありません。リトライは冪等なランタイムチェックのみを対象とします。

現在のソースでは、プレビュー時に設定コマンドの評価を禁止し、ランタイムチェックを実行しません。これは通常のプログラムであるため、副作用や追加のリトライ動作を加える前に必ず内容をレビューしてください。

## ネイティブコマンド {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

コマンドは `.xec/commands/` 配下に書き込まれ、Commander を通じて登録されます。拡張版のサンプルはサブコマンドと明示的な確認プロンプトを示しています。サンプル内の create / delete アクションはデモンストレーション用であり、インベントリを永続化しません。アプリケーション API としてコマンドを公開する前に、実際の所有者となる操作に置き換えてください。

拡張機能マニフェスト、非公開の CLI 基底クラス、あるいは第 2 の転送パーサーは必要ありません。[ネイティブコマンド開発](../custom/creating-commands.md) を参照してください。

## タスクとプロファイル {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

タスクとプロファイルはプロジェクトファイル、または `--config` で明示的に選択されたファイルに追加されます。同名の既存エントリを置換するには `--force` が必要です。生成された設定は保存前に検証され、説明文に句読点や改行が含まれていてもリテラルな YAML データとして保持されます。

拡張版タスクには、宣言された文字列パラメータ、タスク環境変数マッピング、および 2 つのローカルコマンドステップが含まれます。スケジュール実行、イベントフック、自動デプロイ、ロールバックなどは勝手には追加されません。

### プロファイル {#profile-creation}

拡張版プロファイルはローカルターゲットの `NODE_ENV` を追加します。存在しないベースプロファイルやリモートサーバーを参照することはありません。最後の例では POSIX の環境変数代入構文を使用しています。

## サポートされていない拡張機能 {#extension-creation}

Xec には拡張機能ローダーが存在しないため、`new extension` はファイルを作成する前に失敗するようになりました。古い `extensions` 設定キーも、プロバイダーの初期化やコマンド置換の前に拒否されます。代わりにネイティブコマンド、明示的なタスク、または通常のインポート済みパッケージを使用してください。

## 検証と失敗 {#validation}

名前にパス区切り文字を含めることはできません。プロジェクト名には英字、数字、ハイフン、アンダースコアを使用でき、スクリプト名ではさらにドット、コマンド/タスク/プロファイル名ではさらにコロンを使用できます。現在のディレクトリは明示的なプロジェクト初期化のケースであり、任意のパスエスケープではありません。

### 失敗時の挙動 {#error-handling}

非対話型プロセスでは、プロンプトが承認されたものとみなされることはありません。不正な入力、サポートされていない機能、および拒否された上書きは失敗ステータスを返します。[共通終了コード規約](../cli-reference.md#exit-codes) を参照してください。成果物固有の数値コードは保証されません。

## 関連項目 {#see-also}

- [Run](./run.md)
- [設定の編集](./config.md)
- [ネイティブコマンド開発](../custom/creating-commands.md)
- [インストール](../../introduction/installation.md)
