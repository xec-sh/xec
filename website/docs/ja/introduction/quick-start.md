---
sidebar_position: 2
sidebar_label: "クイックスタート"
title: "クイックスタート"
description: "スクリプトの実行、タスクの定義、設定の確認、ターゲットの選択"
slug: "/ja/docs/introduction/quick-start"
locale: "ja"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# クイックスタート {#quick-start}

Node.js 22.18.0 以降を使用してください。既存の単一コマンドを実行するだけであれば、Xec をインストールして直接[タスクの例](#project-configuration)へ進んでください。以下のスクリプトでは、引数を読み取り、コマンドの出力を処理する方法を示します。

## プロジェクトへのインストール {#installation}

npm または pnpm 12 向けに[プロジェクトレジストリ](./installation.md#project-installation)を設定してください。公開パッケージのインストールにトークンは不要です。npm コマンドは `package.json` を含むディレクトリで実行してください。

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

プロジェクトのレジストリ設定、マニフェスト、およびロックファイルをコミットします。以下の例ではローカルの CLI を実行するために `npx xec` を使用しています。pnpm の場合は `pnpm exec xec` を使用してください。

## スクリプトの実行 {#execute-a-script}

`inspect.ts` を作成します:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec は `$`、`args`、およびその他のドキュメント化されたスクリプトグローバル変数を提供します。型参照はエディタがそれらを認識するためのものであり、Xec を起動するものではありません。既存のアプリケーション内でコードを実行する場合は、代わりに `@xec-sh/core` から `$` を明示的にインポートしてください。

ワークフローでデータのパース、型付き入力、分岐、または `try`/`finally` が必要な場合は TypeScript を使用してください。Xec によってロードされたファイルは CLI プロセスの権限で実行され、サンドボックス化されません。

## 繰り返す作業に名前を付ける {#project-configuration}

`.xec/config.yaml` を作成します:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`、`greet`、`check` はこのプロジェクトに属します。`xec run` はこれらを実行する組み込みコマンドです。挨拶文はシェルコマンドの一部になるのではなく、環境変数を通じて渡されます。Xec 0.13.10 は、サポートされている YAML コマンド置換も Core の引数エスケープ経由で渡します。作成された設定は信頼されたものとして管理してください。リテラルコマンドやスクリプトは実行可能コードです。

## ターゲットの選択 {#working-with-different-environments}

既存の SSH サーバーを対象にする場合は、同じ設定を次のように拡張します:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

厳格モード（strict mode）を使用する前に、SSH 信頼手順を通じてサーバーのホスト鍵を検証・記録してください。その後、次を実行します:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

既存の Docker コンテナまたは Kubernetes Pod に対する組み込みコマンドは次のとおりです:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

後者 2 つのコマンドでは、一致するターゲット定義と稼働中のリソースが必要です。コマンドラインに名前を指定しただけで、Xec がターゲット内にアプリケーションを作成したり Node をインストールしたりすることはありません。

## 結果を明示的に扱う {#error-handling}

Xec スクリプトでは次のように記述します:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

コマンドは通常、非ゼロ終了時に拒否（reject）されます。`.nothrow()` を使うと、完了したコマンド結果を検査できます。トランスポートの失敗やリモート完了の不確実性については、引き続き独自のハンドリングが必要です。呼び出し元がレスポンスを失ったという理由だけで、状態を変更するコマンドを繰り返さないでください。

## プロジェクトインターフェースを拡張する {#creating-custom-commands}

オペレーターが構造化されたオプション、コンテキストに応じたヘルプ、または確認プロンプトを必要とする場合は、[動的コマンド](../commands/custom/creating-commands.md)を選択してください。実装は再利用可能な関数に保ち、ステップ間に明示的な依存関係グラフが必要な場合は [Ops パイプライン](../ops/pipeline.md)を使用してください。いずれも代替のシェルランナーを必要としません。

`--dry-run` の挙動は選択されたコマンド固有のものです。0.13.10 では、スクリプトとタスクのプレビューはプログラムを実行しません。実行可能な値を必要とする設定は、プレビュー時に拒否されます。プレビューでは接続性、サービスの健全性、最終的な結果を証明することはできません。[run の契約](../commands/built-in/run.md)を参照してください。

## 関連項目 {#see-also}

- [最初の自動化](../guides/automation/first-automation.md) では、無人実行のカタログテストを実行します。
- [プロジェクトワークフローの設計](../guides/automation/workflow-design.md) では、型付きオプションを備えた Ops チェックを追加します。
- [コアコンセプト](./core-concepts.md): 実行、ターゲット、および所有権。
- [設定](../configuration/overview.md): ファイル、プロファイル、および変数。
- [タスク](../configuration/tasks/overview.md): サポートされているタスクの動作と制限。
- [`run` リファレンス](../commands/built-in/run.md): 引数と実行モード。
