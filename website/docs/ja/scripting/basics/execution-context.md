---
title: "スクリプト実行コンテキスト"
description: "コマンドを実行する場所を選択し、スクリプト引数を読み取り、ローカルとリモートの作用を明確に保ちます。"
slug: "/ja/docs/scripting/basics/execution-context"
locale: "ja"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# スクリプト実行コンテキスト {#script-execution-context}

スクリプトはローカルの Xec プロセスで実行されます。その中のコマンドはローカルで実行することも、CLI で選択された SSH ホスト、Docker コンテナ、または Kubernetes Pod 上で実行することもできます。この区別は重要です。ローカルファイルを読み取ることと、サーバー上でコマンドを実行することは別々の作用です。

## `$target` と `$` を理解する {#understanding-target-and-}

| エンジン | コマンドが実行される場所 |
| --- | --- |
| `$` | Xec を実行しているローカルマシン |
| `$target` | `xec run`、`xec on`、または `xec in` で選択されたターゲット |

`xec run inspect.ts`、`xec inspect.ts`、および `xec -e` は両方のエンジンをローカルマシンにバインドします。`xec on hosts.staging inspect.ts` は `$target` を設定済みの SSH ホストにバインドし、`$` はローカルのままになります。リモートターゲットを選択してもスクリプト自体が移動するわけではありません。

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

失敗したリモートコマンドを `$` にフォールバックさせてはいけません。操作を受け取るマシンが変わってしまいます。失敗を処理するか、ワークフローを停止してください。

## グローバルコンテキスト変数 {#global-context-variables}

Xec はスクリプトを読み込む際に以下の値を提供します:

| グローバル | 意味 |
| --- | --- |
| `$` | ローカルの呼び出し可能な実行エンジン |
| `$target` | 選択されたターゲットにバインドされた呼び出し可能な実行エンジン |
| `$targetInfo` | ターゲットの識別情報と設定 |
| `args` | 実行可能ファイルやスクリプトパスを除いた、スクリプトに渡された引数 |
| `argv` | インタプリタ、スクリプトパス、それに続くスクリプト引数 |
| `__filename`, `__dirname` | スクリプトのローカルファイルおよびディレクトリ |

これらのグローバル変数は Xec ランナー固有のものです。通常の `node inspect.ts` では提供されません。両方の環境を対象とするライブラリは、周囲のグローバル変数に依存する代わりに、エンジンを引数として受け取るようにしてください。

### ターゲット情報 {#target-information}

`$targetInfo.type` は `local`、`ssh`、`docker`、または `kubernetes` です。`name` は選択されたターゲットを識別し、`host`、`container`、`pod`、および `namespace` は対応するターゲットタイプ用のオプションメタデータです。

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

この識別情報を使用してスクリプトの前提条件を検証してください。`config` オブジェクト全体をログに出力しないでください。認証設定が含まれている可能性があります。

## ユーティリティ関数 {#utility-functions}

ランナーは `@xec-sh/ops` から `fs`、`path`、`os`、`glob`、`which`、`sleep`、`retry`、`within`、`parseArgs`、`yaml`、`csv` などのユーティリティも提供します。ターミナルヘルパーには `log`、`echo`、`prism`、`kit`、`spinner` が含まれます。

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

ファイルシステムユーティリティは、`$target` がリモートであってもローカルマシン上で動作します。`glob` はすべてのプラットフォームで `/` 区切りの作業ディレクトリからの相対パスを返します。`{ absolute: true }` はネイティブの絶対パスを返します。`*` はディレクトリ内に一致し、`**` はディレクトリをまたぐことができます。完全なグローバル宣言とエディタ設定については、[TypeScript のセットアップ](./typescript-setup.md#type-definitions-for-global-context) を参照してください。

## 複数ターゲットの操作 {#working-with-multiple-targets}

宣言されたターゲットに対して同じスクリプトを実行します:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

スクリプト内では、その選択されたターゲット向けのコマンドに `$target` を使用してください。スクリプトが特定のターゲットタイプのみを必要とする場合は、変更を行う前に互換性のない選択を拒否してください:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

1 つのワークフロー内で個別に設定された複数のターゲットを扱う場合は、[Core アダプター](../../core/execution-engine/adapters/concept.md) または [パイプライン](../../ops/pipeline.md) を使用してください。ターゲットを再構築するために別の CLI プロセスを起動するのではなく、それらの接続契約およびキャンセル契約を再利用してください。

## パラメータのパース {#parameter-parsing}

スクリプトは生の `args` を受け取ります。提供されている `parseArgs` は、シンプルなフラグ、`--key=value` ペア、位置引数を処理します:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

値は文字列または真偽値のままになります。作用を起こす前に必須の値を検証してください。ワークフローで型付きオプション、ヘルプテキスト、または補完が必要な場合は、別の引数パーサーを構築するのではなく、Xec のコマンドスキーマを使用して [プロジェクトコマンド](../../commands/custom/creating-commands.md) を定義してください。

`--watch` や `--dry-run` などの CLI 所有のフラグはランナーによって消費されます。これらをスクリプトに渡すには `--` の後に配置してください: `xec run inspect.ts -- --dry-run`。その引数を受け取るスクリプトは、独自の dry-run 動作を実装する必要があります。

## コンテキストの分離 {#context-isolation}

CLI の呼び出しは独自のプロセスを持ちます。Xec はスクリプト終了時に注入したグローバル変数を復元します。スクリプトをサンドボックス化したり、`globalThis` に割り当てられた任意の値を追跡したりはしません。

ウォッチモードでは同じプロセス内でコードが再実行されます。モジュールスコープのヘルパーと明示的なクリーンアップにより、実行間での状態、タイマー、リソースのリークを防ぎます。信頼できるスクリプトとインポートのみを実行してください。

## REPL コンテキスト {#repl-context}

`xec run --repl` でインタラクティブランナーを起動します。同じローカルエンジンとユーティリティのグローバル変数が提供されます。`.help` や `.clear` などの Node REPL コマンドはドットコマンドであり、JavaScript の関数ではありません。

```text
> await $`node --version`
> .help
> .clear
```

## カスタムコンテキスト拡張 {#custom-context-extension}

明示的なエンジン引数を受け取る通常の関数を使用することを推奨します。グローバル変数を変更することなく、インポート、テスト、およびローカルやリモートでの使用が可能になります:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## 環境変数 {#environment-variables}

ローカルコマンドはローカルプロセスの環境変数を継承します。リモートコマンドの環境変数は `.env()` で明示的に宣言してください。ターゲットにローカルの変数やツールが存在すると想定しないでください。

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec は設定ファイルの選択に `XEC_CONFIG`、プロファイルの選択に `XEC_PROFILE`、デバッグ出力に `XEC_DEBUG` を読み取ります。設定の上書きは `XEC_VARS_APP_NAME` のようなサポートされたデータパスに限定されており、環境変数でタスクコマンドを置き換えることはできません。正確な設定契約については [環境変数](../../configuration/variables/environment.md) を参照してください。シークレットは意図された環境変数またはシークレットプロバイダー経由で渡し、コマンド文字列やログに値が含まれないようにしてください。

## ベストプラクティス {#best-practices}

- 変更を行う前にターゲットと引数を検証してください。
- ローカルでの準備は `$` に、選択されたターゲット上の操作は `$target` に分離してください。
- データにはタグ付きテンプレート補間を使用し、シェルが不要な場合は `args` と `shell: false` を指定して `exec` を使用してください。
- 失敗とキャンセルを保持してください。`.nothrow()` は完了したコマンドの終了コードを検査するためのものであり、失われたリモート操作に作用がなかったことを証明するものではありません。
- 作成したリソースは自身で所有し、`finally` でクリーンアップを `await` してください。

## 完全な例 {#complete-example}

この読み取り専用の検査では、選択されたターゲット上に Node が必要です。ターゲットで失敗した場合はスクリプトが終了し、ローカルでコマンドをリトライすることはありません。

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## 関連ガイド {#related-guides}

- [ポータブルスクリプト](../../introduction/portable-scripts.md)
- [TypeScript のセットアップ](./typescript-setup.md)
- [プロジェクトコマンド](../../commands/custom/creating-commands.md)
- [エラーハンドリング](../../core/execution-engine/features/error-handling.md)
