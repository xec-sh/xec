---
sidebar_label: "テンプレートリテラル"
title: "テンプレートリテラル API"
description: "明示的なシェルおよび argv 契約により、信頼されたコマンド構文と引数データを分離する"
slug: "/ja/docs/core/execution-engine/template-literals"
locale: "ja"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# テンプレートリテラル API {#template-literals-api}

タグ付きテンプレートは、記述したコマンドと実行時に受け取る値とを分離します。リテラル部分は信頼されたプログラム構文であり、置換される値は引数です。ユーザー、設定、ファイル、API、または別のコマンドから値を取得する際は、この境界を維持してください。

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

この例では POSIX ツールを使用しています。実行ターゲットで利用可能なツールを選択してください。安全な展開によってシェル構文やプログラムのポータビリティが保証されるわけではありません。

## 基本的な使い方 {#basic-usage}

テンプレートは 1 つのシェルプログラムです。リテラルテキスト内の `|`、`&&`、`>` などの演算子は、選択されたシェルによって解釈されます。展開された値に含まれる演算子はデータのまま保持されます。

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

呼び出すプログラムがサポートしている場合は、明示的な `--` セパレーターを使用してください。エスケープは値がシェルソースコードになるのを防ぎますが、`--delete` のような引数をプログラムがオプションとして扱うことまでは防げません。

## 自動エスケープ {#automatic-escaping}

クォートはターゲットのシェルに従います（POSIX シングルクォートワード、PowerShell リテラル文字列、またはサポートされている `cmd.exe` エンコーディング）。シェルはエンジンまたはターゲット設定を通じて選択され、引数自体から推測されることはありません。

**リリース境界:** 囲みクォートの処理と以下のフェイルクローズルールは **Xec 0.13.0** での修正であり、公開版の 0.12.0 には含まれません。0.12.0 では、スカラー値の置換をリテラルのクォートの外側に配置し、正確な任意データが必要な場合は明示的な `shell: false` の引数配列を使用してください。

Xec 0.13.0 では、通常の POSIX および PowerShell のクォート済みスカラー値もサポートされています。引数をエスケープする目的だけでクォートを追加しないでください。Xec が自動的にエスケープを行います。

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

複雑なシェル展開、ヒアドキュメント、ANSI-C クォートリテラル、およびエスケープの直後やコメント内の展開は、テンプレートに値が含まれている場合に拒否されます。1 つのクォート済みワードで複数の引数を表現できないため、クォートされた配列も拒否されます。操作を個別に解決するか、明示的な引数配列を持つスクリプトを使用してください。信頼できない入力に対して `.raw` でこの拒否を回避しないでください。

`cmd.exe` のパーセント展開、遅延展開、および改行は、呼び出しモードをまたいでキャレットエスケープで確実に無害化することができません。強化された `main` では、これらの展開値およびリテラル cmd クォート内の展開を拒否します。このような場合は直接の argv 実行が適切な手段です。また、OS の引数文字列には NUL バイトを含められないため、NUL バイトも拒否されます。

## シェルを介さない直接の引数渡し {#direct-arguments-without-a-shell}

実行ファイルと引数配列がある場合は、公開コマンドオブジェクトを使用してください。

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

これにより、シェルパーサーを介さずに引数の境界を保持できます。呼び出されたプログラム自体は独自のオプションと入力を解釈するため、それらのセマンティクスは別途検証してください。リモートアダプターはトランスポート用に argv をエンコードする必要がある場合があるため、すべてのリモートプロトコルがネイティブ argv を提供していると想定せず、ターゲット契約を確認してください。

## データ型とその扱い {#data-types-and-their-handling}

| 値 | 表現 |
| --- | --- |
| 文字列 | 1 つのエスケープ済み引数 |
| 数値または真偽値 | そのテキスト値 |
| 配列 | 個別のエスケープ済み引数。空配列は引数を追加しない |
| プレーンオブジェクト | 1 つの引数としての JSON テキスト |
| `null` または `undefined` | 1 つの空引数（位置を保持） |
| Promise/thenable | レンダリング前に待機 |
| 実行結果 | トリムされたテキスト出力 |

関数の戻り値を使用するには関数を呼び出してください。関数参照を展開しても呼び出されません。コマンド入力としてシリアライズ不可能なオブジェクトは避けてください。循環参照オブジェクトは文字列表現にフォールバックする可能性があり、有効なデータ契約になりません。

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

フラグを省略する目的で `undefined` を使用しないでください。空の引数が 1 つ追加されてしまいます。実際に必要な引数の配列を組み立ててください。

## Promise と非同期値 {#promises-and-async-values}

返されたコマンド結果は、次の操作でもデータとして扱われます。

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Promise の値はコマンド開始前に待機されます。入力 Promise を作成する処理自体が作業を開始する場合があるため、テンプレートの遅延評価は、入力構築に使われるすべてのコードに副作用がないことを保証するプレビューではありません。

## Raw モード - エスケープなし {#raw-mode---without-escaping}

`$.exec(command)` は信頼された完全なコマンド文字列を受け付けます。`$.raw` は値をそのまま挿入するタグ付きテンプレートです。どちらも意図的に入力へシェルプログラムとしての権限を与えます。

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

ユーザーパラメーター、API レスポンス、シークレット、またはコマンドの標準出力を使ってこれらの文字列を構築しないでください。ローカルの設定ファイルも、ディスク上にあるからといって自動的に信頼できるわけではありません。強化された `main` の YAML タスクコマンドでは同じ Core のリテラル／データ境界が使用されており、解決されたすべての値を `.raw` ソースに変換することはありません。

## 環境変数の扱い {#working-with-environment}

コマンド API を通じて環境変数を明示的に渡してください。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

認証情報にはターゲットの環境変数／標準入力契約を使用し、診断情報のマスキング用にシークレットを登録してください。エスケープはマスキングではありません。シェルがコードとして実行できなくても、引数にシークレットを入れるとプロセスメタデータ経由で露出する可能性があります。

## テンプレートリテラルでのエラーハンドリング {#error-handling-in-template-literals}

コマンドはデフォルトで失敗時に reject されます。`.nothrow()` を使うと完了したコマンド結果を検査できるため、`ok` または `exitCode` を確認してください。ただし、トランスポートの切断や未確認のキャンセルを成功に変えるわけではありません。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

完了が重要なコマンドは必ず await してください。応答の喪失はリモート操作が何も行わなかった証拠にはならず、コマンドの再実行には操作固有の判断が必要です。

## テンプレートリテラルのデバッグ {#debugging-template-literals}

詳細（verbose）モードと `command:start` イベントは実行内容を記述しますが、ドライラン API ではありません。`ProcessPromise.toString()` は解決済みのコマンドプランを公開しません。レビュー可能な自動化を実現するには、純粋な入力／プラン検証を実行から分離し、副作用のあるプロバイダーをプレビューパスから除外してください。

## 関連項目 {#see-also}

- [ローカルシェルの設定](../../targets/local/shell-config.md)
- [ポータブルなスクリプト](../../introduction/portable-scripts.md)
- [タスク値とプレビュー契約](../../configuration/tasks/overview.md)
- [実行エラー](./features/error-handling.md)
