---
title: "config"
description: "プロジェクト構成、ターゲット、変数、タスクを確認および編集する"
slug: "/ja/docs/commands/built-in/config"
locale: "ja"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` は、実行時に使用されるものと同じローダー、スキーマ、およびターゲット定義を通じてプロジェクト構成を編集します。変更を行っても、プロジェクトファイル内のコメントや無関係な設定は保持されます。

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## 構成の読み取り {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` は解決された構成を読み取ります。`--path` はネストされたサブツリーを選択します。`list` では `--json` も使用できます。`get` はドット記法を使用して 1 つの値を選択します。`view --defaults` は、人間が読める表示で継承されたデフォルト値を区別して表示します。

## 値の編集 {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

`--json` で JSON 値をパースしない限り、値は文字列のまま保持されます。`set` および `unset` は `--dry-run` を受け付け、ファイルを変更せずに提案される変更内容を表示します。編集はプロジェクトドキュメントに対して行われ、継承された構成は元のソースにそのまま保持されます。

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## 対話型編集 {#interactive-editing}

ターミナルで `xec config` を実行すると、ターゲット、変数、タスク、デフォルト値、およびカスタム設定を参照できます。対話型エディターには Kit のプロンプトが使用されます。キャンセルすると、コミットされる前に現在の編集が終了します。

対話型コマンドにはターミナルの入力と出力の両方が必要です。CI、リダイレクトされた入力、`--quiet`、および機械向け出力モードでは、それをサポートする操作に対して明示的な引数を指定する必要があります。

## ターゲット {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` は、SSH ホスト、Docker コンテナ、または Kubernetes Pod とその接続設定の入力を求めます。`edit` は指定された定義を開きます。`hosts.staging` や `containers.worker` のような修飾された識別子を指定すると、該当するエントリを正確に選択できます。1 つの定義を一意に識別できる場合は、修飾なしの単純な名前も使用できます。

`delete` は確認を求めます。自動化のために指定された定義の削除を明示的に確認する場合は `--force` を使用します。`add`、`edit`、および `delete` は `--dry-run` をサポートしています。

## 変数 {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

`vars set` に値を指定すると、空文字列を含め、その値が直接書き込まれます。値を省略するとプロンプトが開きます。変数名には英大文字、数字、およびアンダースコアを使用でき、先頭は英文字またはアンダースコアである必要があります。

`import` は指定された `.env` ファイルから代入を読み取ります。`export` は現在の変数を指定されたファイルに書き込みます。保存されている `$secret:` 参照は、閲覧者に `xec secrets get` の使用を案内するコメントとして出力されます。

`vars delete` は、`--force` が指定されていない限りターミナルで確認を求めます。`set`、`delete`、および `import` は `--dry-run` を受け付けます。

## タスク {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` は指定されたタスクを表示します。`create` は対話型の定義エディターを開きます。`validate` はエグゼキューターがサポートするタスク形式を検証します。`delete` は指定された正確なタスクの削除確認を行い、自動化向けには `--force` を使用します。`create` および `delete` は `--dry-run` を受け付けます。

## デフォルト値 {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

4 つのエディターは、一連のプロンプトフローがすべて完了した後に、ターゲットまたはコマンドのデフォルト値を書き込みます。それぞれ `--dry-run` を受け付けます。通常のファイルではデフォルト値を暗黙のままにしておくことができます。無人で明示的に変更を行う場合は `config set` を使用してください。

現在のソースでは、登録済みのネイティブコマンドオプションおよびサブコマンドからコマンドデフォルトエディターが導出されます。存在しない `exec`、`sync`、またはエイリアスのみの `cp` スキーマは表示されなくなりました。不明なキーや実行時専用の制御オプションは拒否されます。この変更は公開済みの 0.12.0 より新しいものです。

## 検証と診断（doctor） {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` は構成を読み込み、スキーマ、ターゲット、およびタスク定義の問題を報告します。検証エラーがあると終了ステータスが失敗になります。`validate --output json` は `valid`、`errors`、および `warnings` を含む 1 つのドキュメントを返します。`doctor --output json` は変更内容と検証結果を 1 つのドキュメントに含めます。

`doctor` は構成バージョンを正規化し、不足しているプロジェクトメタデータを提案します。現在のソースでは、修正を書き込む前に提案候補全体を検証し、無効なネイティブコマンドオプションがある場合も書き込みをブロックします。`--dry-run` はその候補を保存せずに検証およびプレビューします。`--defaults` は共通のベースライン（`version: '1.0'` とローカルターゲット）を追加するものであり、すべての CLI やアダプターのデフォルト値の一覧を重複して追加するものではありません。

これらの検証およびデフォルト値の修正は npm の 0.12.0 より新しいものです。0.12.0 を使用している場合は、提案された編集内容を確認し、編集後に明示的な検証を実行してください。メタデータはオプションであり、Kubernetes ターゲットでは明示的な Pod 名を指定せずにラベルで Pod を選択することも正規の指定方法です。

## 構成の信頼 {#configuration-trust}

コマンド置換を含む構成は、読み込み時にコードを実行する可能性があります。承認は、確認済みのファイル内容に関連付けられます。

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` は、コマンドを読み込まずに最も近い `.xec/config.yaml` または `.xec/config.yml` を検索し、承認を要求します。`--list` は既存の承認一覧を表示します。`--revoke` は選択したプロジェクト構成に対する承認を取り消します。

## 関連ガイド {#related-guides}

- [構成ファイル](../../configuration/config-file.md)
- [構成の検証](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
