---
sidebar_position: 2
title: "エラーハンドリング"
description: "コマンドの失敗を分類し、結果を保持し、復旧を検証する"
slug: "/ja/docs/guides/advanced/error-handling"
locale: "ja"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# エラーハンドリング {#error-handling}

## 課題 {#problem}

コマンドは開始前に失敗することも、エラーで終了することも、タイムアウトすることも、あるいはリモート状態を変更した後に接続を失うこともあります。観測された結果を記録し、どの操作を安全に再実行できるかをアプリケーション側で判断できるようにします。

CLI 診断情報では、ネストされた `Error.cause` の説明および `AggregateError` からの並列失敗が保持されます。テキスト出力では verbose モードを有効にしなくてもこれらが表示され、JSON および YAML 出力には `causes` 配列が含まれます。どちらも同じ認証情報マスキングを使用します。循環参照は重複排除され、上限の 32 件を超えた場合は後続のエントリが省略されたことが明示的に報告されます。

## 前提条件 {#prerequisites}

- Xec CLI とその公開パッケージ
- JavaScript の Promise と `async`/`await`
- デプロイ用のアプリケーション固有のヘルスチェックおよび復旧手順

## 解決策 {#solution}

### ステップ 1: 基本的なエラーハンドリング {#step-1-basic-error-handling}

Xec はデフォルトで非ゼロの終了コードを reject します。`CommandError` は失敗したコマンドの結果を公開します。また、`ExecutionError.kind` はトランスポートおよびライフサイクルの失敗を分類します。

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

非ゼロ終了が想定される場合は、結果を明示的に検査してください。`.nothrow()` を使用した場合でも、トランスポート障害では引き続き reject されます。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### ステップ 2: エラーコンテキストと情報の付加 {#step-2-error-context-and-enrichment}

元のエラーを `cause` として添付します。構造化コンテキストは、操作 ID やターゲット識別子など、オペレーターが必要とするフィールドのみに限定してください。

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

`cause` には Xec のエラー型と分類された結果が保持されます。設定や環境変数全体をシリアライズすると認証情報が含まれる可能性があるため避けてください。

### ステップ 3: リモート実行のエラーハンドリング {#step-3-remote-execution-error-handling}

コマンド自身のタイムアウトと共有の `parallel` ヘルパーを使用します。完了前に返されたエラーも含め、結果には入力順が保持されます。

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

`outcome-unknown` の失敗が発生した場合は、変更操作を再試行する前にリモートアプリケーションの永続状態を読み取る必要があります。接続エラーだけではリモート操作が反映されたかどうかを判断できません。

### ステップ 4: トランザクション形式のエラー復旧 {#step-4-transaction-style-error-recovery}

トランザクションをサポートする操作では、データベースのトランザクション機構を使用してください。以下の PostgreSQL マイグレーションファイルには、トランザクション対応の SQL が含まれている必要があります。`ON_ERROR_STOP` により SQL エラーでコマンドを失敗させ、`--single-transaction` により両方のファイルを 1 つのトランザクションにまとめます。

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

複数サービスにまたがる操作には明示的な復旧処理が必要です。アプリケーションのデプロイ契約の中で、前のバージョン、その復元手順、および検証ステップを定義してください。試行された操作と復旧操作の両方から失敗情報を保持します。このラッパーは呼び出し元からこれらの手順を受け取ります。

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

このラッパーは、アプリケーションが失敗した操作の結果を判別でき、宣言された復旧をサポートしている場合にのみ使用してください。その手順で必要となる永続的なデプロイレコードやバックアップも保持してください。マルチターゲット戦略については、共有デプロイ API を使用してください。[デプロイ操作](../../ops/deploy.md)

### ステップ 5: エラーの集約とレポート {#step-5-error-aggregation-and-reporting}

エンジンはすでに構造化されたコマンドイベントを発行しています。1 度サブスクライブし、ログバックエンドに必要なフィールドのみを転送してください。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## ベストプラクティス {#best-practices}

- スクリプトを終了する前に、各操作とそのクリーンアップを await してください。
- 復旧方法を決定する際は、終了コード、シグナル、および `FailureKind` を使用してください。
- 読み取り専用または冪等なコマンドのみ、上限を設けたポリシーでリトライしてください。
- 復旧を完了として記録する前に、復元された状態を検証してください。
- コンテキストフィールドにシークレットを含めず、共有のマスキング境界を使用してください。

## よくある落とし穴 {#common-pitfalls}

変数に保持されているコマンド文字列は `$.exec(command)` に渡すべきものです。タグ付きテンプレートの展開は 1 つの引数を表します。可能な限り、信頼された実行ファイルと個別の引数から動的なコマンドを構築してください。

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## トラブルシューティング {#troubleshooting}

### 問題: エラーがすでに示している内容を重複して出力する {#issue-restating-what-the-error-already-says}

エラーメッセージにはコマンドの失敗内容と呼び出し元が含まれています。判断には個別フィールドを検査し、診断用にはメッセージをそのまま出力してください。

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### 問題: 単純なファンアウトに対して並行処理を自作している {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` は実行の同時実行数を制限し、成功と失敗の結果を収集します。

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### 問題: コンテキストのないエラー {#issue-errors-without-context}

await されたエントリーポイントでエラーをキャッチしてください。トップレベルの操作が reject された場合は、クリーンアップを await した後に失敗の終了ステータスを残すべきです。

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### 問題: エラー詳細の欠落 {#issue-lost-error-details}

操作レベルのメッセージを追加する際は、標準の `cause` フィールドを使用してください。

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### 問題: タイムアウト処理 {#issue-timeout-handling}

アダプターが終了処理とその確認を所有できるよう、タイムアウトはコマンド自体に付与してください。無関係な Promise のタイムアウトではプロセスが実行されたまま残ります。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 問題: リソースリーク {#issue-resource-leaks}

所有しているエンジンは `finally` で破棄してください。トンネルなど、ターゲット API から取得したリソースは、それを作成したスコープでクローズしてください。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## 関連ガイド {#related-guides}

- [デバッグ](../development/debugging.md)
- [テスト](../automation/testing.md)
- [セキュリティ](./security.md)
