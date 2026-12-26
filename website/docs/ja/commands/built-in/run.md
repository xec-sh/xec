---
title: "run"
description: "プロジェクトタスク、ローカルの JavaScript または TypeScript プログラム、あるいは対話型評価を実行します"
slug: "/ja/docs/commands/built-in/run"
locale: "ja"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` は、名前付きタスクを選択するか、ローカルの JavaScript/TypeScript ファイルを読み込みます。操作に独自のオプション、ヘルプ、および再利用可能な CLI インターフェースが必要な場合は、[プロジェクトコマンド](../custom/creating-commands.md)を使用してください。

## 構文 {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

現在のプロジェクトに固定された CLI を使用するには `pnpm exec xec` を使用してください。`run` は Xec を起動したランタイム下で実行されます。コマンドごとのランタイムフラグによって Node、Bun、または Deno を選択することはありません。

## ファイルまたはタスクの選択 {#choosing-a-file-or-task}

`.`、`/`、または `\` を含む名前はファイルパスとして扱われます。それ以外の場合、Xec は設定されたタスクを探し、次に既存の拡張子なしファイルを探します。ファイルを明示的に選択するには `./script` を使用してください。JavaScript および TypeScript ファイルはスクリプトローダーを経由します。これは汎用的なシバン（shebang）実行ツールや任意バイナリの実行ツールではありません。

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

タスク設定の `script:` フィールドも、インラインソースではなくファイルパスです。

## オプション {#options}

| オプション | 動作 |
| --- | --- |
| `-e, --eval <code>` | Xec のスクリプトコンテキストでローカル JavaScript を評価する |
| `--typescript` | インライン評価/REPL で TypeScript 変換を有効にする（`.ts` ファイルはローダーが処理） |
| `--repl` | 対話型エバリュエーターを起動する |
| `--watch` | スクリプトファイルを監視し、変更時に新しいプロセスで再実行する |
| `-p, --param <key=value>` | 名前付きタスクパラメーター（複数の場合は繰り返し指定） |
| `-c, --config <path>` | プロジェクトファイル検出の代わりに明示的なタスク設定ファイルを選択する |
| `--dry-run` | 強化された `main`: プログラムや実行可能な設定値を読み込み/評価せずにプレビューする |
| `--verbose`, `--quiet` | コマンドの診断出力を制御する |

ウォッチモードはファイル実行に適用され、名前付きタスクや `--eval` には適用されません。プログラムを再実行するだけであり、アプリケーションの所有権、ヘルスチェック、ロールバックは提供しません。これらの保証が重要な場合は、アプリケーションのランタイムオーナーを使用してください。

汎用的な出力フォーマットフラグは、スクリプトの任意の `console.log` 出力を構造化 JSON に変換しません。自動化を目的としたプログラムは、独自の安定した機械可読な結果を出力し、失敗時には非ゼロ終了またはエラーのスローを行う必要があります。

## スクリプト引数 {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

`--` セパレーターにより、スクリプト固有のフラグが Xec に消費されるのを防ぎます。スクリプトは残りの文字列を `args` およびスクリプトコンテキスト経由で受け取ります。Xec はアプリケーションの引数スキーマを推論しません。

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

スクリプトは、SSH/コンテナ/Pod のコマンドターゲットを選択している場合でもローカルで実行されます。そのターゲットを通じて呼び出されたコマンドのみがそこで実行されます。任意のファイルシステム操作や HTTP 操作は、ローカルの JavaScript プロセス内に留まります。

## タスクパラメーター {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

値は真偽値、数値、および有効な JSON を認識します。シェルのクォート規則は引き続き適用されます。JSON 文字列は、シェルでクォートされた引数内で二重引用符を使用する必要があります。ドット区切りの名前はネストされたオブジェクトを作成するのではなく、リテラルキーのままになります。明示的な `-p` ペアは、末尾のタスクトークンからパースされたパラメーターよりも優先されます。名前のないタスク引数は拒否されます。

タスクのパラメーター定義は、必須値、デフォルト、型、および境界を制御します。渡されたパラメーターは、その内容をシェルソースとして扱う許可を与えるものではありません。[タスクパラメーター](../../configuration/tasks/simple-tasks.md#parameters)を参照してください。

## プレビューとリリースの境界 {#preview-and-release-boundary}

公開版の **0.12.0** は、スクリプト/eval 実行時の dry-run に対応しておらず、安全でない生の YAML コマンド補間を含んでいます。そのリリースの dry-run を副作用なしの保証として使用したり、信頼できない入力を YAML コマンドに渡したりしないでください。

**Xec 0.13.0** では、`--dry-run` はスクリプトの読み込み、インラインコードの評価、REPL の起動、タスクターゲットの解決、条件の実行、またはシークレットプロバイダーの初期化を行いません。設定が `${cmd:...}` またはシークレットプロバイダーの値を必要とする場合、以前はその設定が信頼されていたとしても、プレビューは明示的な未知の値（unknown-value）の理由で失敗します。タスクのプレビューは、値が未評価の状態で作成された操作を表示します。これらは実行レシート、ターゲットの準備状態チェック、またはシミュレートされたロールバックではありません。

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

新しい動作に依存する前に、これらの修正を含むリリースがインストールされていることを確認してください。

## エラーと結果 {#errors-and-results}

失敗したタスクは CLI を失敗させます。完了したコマンドの非ゼロ終了コードは保持されます。キャンセルまたは応答の喪失により結果不明の状態が残る場合があります。副作用をリトライする前に、基盤となる操作を検査してください。

ライブラリの呼び出し元は `TaskManager.run()` を使用して `TaskResult.success` を検査します。タスクの失敗は、Promise として reject されるのではなく結果として返される場合があります。失敗をキャッチして正常終了するスクリプトは、呼び出し元に対して成功を宣言したことになります。

`run` は `RunCommand`、`TaskManager`、`TaskExecutor`、および共通の `ScriptLoader` アダプターによって実装されています。設定とタスクは `@xec-sh/ops` に配置されており、別個の `ScriptRunner` や CLI 固有の重複した設定エンジンはありません。

## 関連項目 {#see-also}

- [タスク](../../configuration/tasks/overview.md)
- [CLI、スクリプト、およびライブラリ API](../../introduction/when-to-use.md)
- [プロジェクトコマンド](../custom/creating-commands.md)
- [コマンドリファレンス](../cli-reference.md)
