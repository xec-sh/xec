---
title: "チェーンパターン"
description: "Xec の公開 API を用いて実行設定、パイプライン、および結果の変換を組み立てます"
slug: "/ja/docs/scripting/patterns/chaining"
locale: "ja"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# メソッドチェーンパターン {#method-chaining-patterns}

コマンドを開始する前に設定を行い、その結果を待機（`await`）してから結果を変換します。共有エンジンは複数のコマンド間でデフォルト設定を引き継ぎます。Pipeline と Workflow はステップ間の依存関係を記述します。

## 基本的なメソッドチェーン {#basic-method-chaining}

### ProcessPromise のチェーンメソッド {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

各コマンドは 1 回だけ実行されます。同じ `ProcessPromise` を繰り返し `await` すると、同じ実行結果を観測します。修飾メソッドは、`await` する前、`.spawned` を読み取る前、またはその結果をパイプする前に適用してください。

### 条件付きチェーン {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## ビルダーパターンのチェーン {#builder-pattern-chains}

### コマンドビルダー {#command-builder}

`.cd()`、`.env()`、`.timeout()` で設定されたエンジンは再利用可能なデフォルト設定を提供します。コマンドごとの修飾メソッドでこれらを上書きできます。

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### パイプラインビルダー {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline は実行前に依存関係を検証します。その結果には失敗、スキップ、およびキャンセルされたステップが含まれます。呼び出し元は続行するかどうかを判断する際、`success` を確認する必要があります。

## 関数型チェーン {#functional-chaining}

### パイプ関数の合成 {#pipe-function-composition}

通常の型付き関数を使用して完了した出力を変換します。

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### チェーン可能なラッパー {#chainable-wrapper}

公開エンジンを使用してアプリケーションディレクトリを一度だけバインドします。小さなドメイン関数が `ProcessPromise` を返すことで、呼び出し元でも引き続き `.timeout()`、`.signal()`、`.nothrow()` を利用できるようになります。

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## 複雑なチェーンパターン {#complex-chain-patterns}

### 分岐チェーン {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### チェーンルーター {#chain-router}

アプリケーションが許可するコマンドに対して外部からの選択を検証します。スクリプトテキストはアプリケーションの所有下に置いてください。

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## 非同期チェーンパターン {#async-chain-patterns}

### 順次チェーン {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

デフォルトのコマンド動作では終了が失敗するとエラーをスローします。そのため、インストールが失敗すると次の文が実行されるのを防ぐことができます。

### 並列チェーン {#parallel-chain}

各コマンドの開始タイミングを制御できるように、コマンド記述をスケジューラーへ送信します。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

すでに開始された Promise は、スケジューラーがそれを受け取る前にリソースを消費してしまいます。同時実行数の上限によってディスパッチを制御する必要がある場合は、文字列または `Command` オブジェクトを渡してください。

## 変換チェーン {#transformation-chains}

### 結果変換チェーン {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` は完了後にバッファリングされたコマンド出力を変換します。ライブ出力には `.stdout()`、`.stderr()`、または非同期行イテレーターを使用します。[ストリーム処理](./streaming.md) を参照してください。

## 完全なチェーンの例 {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
