---
sidebar_label: "シンプルタスク"
title: "コマンドおよびスクリプトタスク"
description: "明示的なパラメーター、ターゲット、および実行デフォルトを指定して 1 つのコマンドまたはスクリプトを設定する"
slug: "/ja/docs/configuration/tasks/simple-tasks"
locale: "ja"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# シンプルタスク {#simple-tasks}

シンプルタスクは、1 つのシェルコマンドまたは 1 つのスクリプトファイルを指定します。利用するツールに必要な動作がすでにある場合はコマンドから始め、型付きデータ、分岐、または明示的なリカバリーが必要な場合はスクリプトを使用してください。

ここで説明する安全性および継承に関する修正は **Xec 0.13.0** に含まれています。インストール済みのリリースでパラメーターや dry-run を使用する前に、[公開版 0.12.0 の境界](./overview.md#version-boundary)をお読みください。

## コマンドタスク {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` は信頼されたシェルソースです。パイプやリダイレクトなどの演算子はそのソースに属します。強化されたエグゼキューターでは、`|`、`;`、または `$()` を含むパラメーターが同じ権限を取得することはありません。任意のプログラム引数を渡す場合、スクリプトでは Core の `shell: false` API を使用できます。

## タスクプロパティ {#task-properties}

| プロパティ | 仕様 |
| --- | --- |
| `description` | タスク一覧・詳細表示で出力されるヘルプテキスト |
| `command` または `script` | 実行可能な形式のいずれか 1 つ |
| `target` | 設定済みまたは解決可能な単一のターゲット参照 |
| `targets` | コマンドタスク専用の、重複しないターゲット参照のリスト |
| `maxConcurrent` | コマンドのファンアウト数を制限する正の整数。デフォルトは 8 |
| `workdir` | 実行ターゲット上でのコマンドの作業ディレクトリ |
| `env` | そのターゲットへ明示的に転送される環境変数 |
| `timeout` | コマンドごとのミリ秒数、または `ms`/`s`/`m`/`h` 形式の文字列。0 を指定するとタイムアウトを無効化 |
| `params` | 名前付きパラメーターの定義とバリデーション |
| `private` | 通常の一覧表示から非表示にする（実行自体は制限しない） |

呼び出し元、タスク、ターゲット、またはエグゼキューターのデフォルトでタイムアウトが指定されていない場合、フォールバックのコマンドタイムアウトは 60 秒です。タスク定義における単位なしの数値文字列はミリ秒として扱われますが、設定をレビューしやすくするため単位を明記することを推奨します。

## ターゲットの指定 {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

ターゲット参照はコマンドを実行する場所を選択するものであり、ローカルのチェックアウトをそのマシンにコピーしたり、依存関係をインストールしたり、アクセス権を付与したりするものではありません。SSH は宣言されたホスト鍵および認証ポリシーを使用します。

複数のマシンを指定する場合、`targets` にはワイルドカード文字列ではなく、明示的な参照のリストを指定します。

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

参照されるホストは両方ともプロジェクト設定に存在する必要があります。実行開始前にすべてのターゲットが解決されます。開始された操作は、1 つが失敗してもすべて完了まで待機され、部分的なファンアウトは失敗として報告されます。ターゲットごとのリカバリーが必要な場合は、個別のタスクを使用してください。

## 環境変数 {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

優先順位は、ターゲット、タスク、ステップ、そして明示的な呼び出し元の環境の順になります。ローカルの `process.env` は `${env.NAME}` の解決には利用できますが、SSH ホスト、コンテナー、または Pod には自動的にコピーされません。リモート操作に必要な値のみを指定してください。認証情報はコマンド引数や例の中に含めないでください。

## パラメーター {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` はプロジェクト独自のレポートプログラムであり、Xec が提供するものではありません。

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

バリデーションでは、`string`、`number`、`boolean`、`array`、`enum` の型に加え、文字列パターン、数値範囲、配列要素・要素数範囲、必須パラメーター、およびデフォルト値をサポートしています。タスクパラメーターは名前付きです。ドット区切りの CLI 名はオブジェクトビルダーではなくリテラルキーとして扱われるため、プログラムが構造化入力を必要とする場合は JSON 値を渡してください。

## スクリプトタスク {#script-tasks}

`script` の値はファイルを指し示します。インラインの JavaScript コードを含めることはできません。

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

ファイルはスクリプトローダーを通じてローカルの Xec プロセス内で実行されます。タスクスクリプトでは、選択されたターゲットとコマンドデフォルトが `$target` によって提供されます。通常の `$` は標準の Core エンジンのままです。JavaScript のファイルシステム呼び出しや HTTP リクエストは引き続きローカルで実行されます。

`workdir`、`env`、および `timeout` は `$target` を通じてコマンドを設定するものであり、プロセス全体への変更や、スクリプト自身の CPU・タイマー・ネットワーク呼び出しに対するタイムアウトではありません。厳格なプロセス期限が必要なプログラムはコマンドタスクとして実行してください。

## エラーハンドリング {#error-handling}

コマンドが 0 以外で終了するとタスクは失敗し、その終了コードが保持されます。タスクレベルの `onError.command` で明示的なクリーンアップコマンドを実行でき、`onError.emit` で API サブスクライバー向けにローカルのエグゼキューターイベントを発行できます（これは外部イベントブローカーではありません）。`onSuccess` 配下の同じフィールドは、強化された `main` において成功後に実行されます。

元の失敗は可視状態のまま保持されます。エラーハンドラーも失敗した場合は、両方の原因が保持されます。設定エラーではエラーハンドラーは実行されません。汎用的なクリーンアップコマンドの結果をもって、部分的に完了したデプロイがロールバックされた証拠とみなさないでください。

## 関連項目 {#see-also}

- [タスク契約とリリース境界](./overview.md)
- [マルチステップタスク](./multi-step-tasks.md)
- [設定の補間](../variables/overview.md)
- [Core テンプレートリテラル](../../core/execution-engine/template-literals.md)
