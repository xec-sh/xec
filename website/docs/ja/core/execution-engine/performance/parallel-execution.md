---
title: "並列実行"
description: "複数の環境にわたるコマンドの並列実行"
slug: "/ja/docs/core/execution-engine/performance/parallel-execution"
locale: "ja"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# 並列実行 {#parallel-execution}

複数の環境にわたってコマンドを並列に実行し、スループットを最大化して合計実行時間を短縮します。

## 概要 {#overview}

並列実行（`packages/core/src/utils/parallel.ts`）は以下の機能を提供します：

- 環境をまたいだ**コマンドの並列実行**
- リソース枯渇を防ぐための**同時実行数の制限**
- エラーハンドリングを伴う**結果の集約**
- 長時間実行される操作のための**進捗の追跡**

## 実際の API {#the-real-api}

`parallel(commands, options)` は、同時実行数制限付きで遅延コマンドを実行し、順序付けられた `results`、`succeeded`、`failed`、および経過時間 `duration` を返します。シグナル終了または非ゼロ終了の結果は、`.nothrow()` が有効な場合も含めて `failed` に入ります。拒否されたコマンドはエラーとして `failed` に入ります。

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` は `all`、`settled`、`race`、`map`、`filter`、`some`、および `every` を提供します。map および filter のコールバックはコマンドを返します。`$.batch` は `concurrency` と `onProgress` を受け付けます。

## 基本的な並列実行 {#basic-parallel-execution}

### Promise.all パターン {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` は、ネイティブの Promise コンビネーターが受け入れる遅延 thenable です。`Promise.all` は、いずれかの入力が拒否されると即座に拒否されますが、他のコマンドは実行を継続する可能性があります。

### 耐障害性のための Promise.allSettled {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

上記の `parallel()` および `$.parallel.settled()` を使用すると、`Promise.allSettled` のアンラップ手順なしで同じ成功・失敗の振り分けが得られます。

## 同時実行数の制御 {#concurrency-control}

### 並列数の制限 {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` は正の安全な整数または `Infinity` でなければならず、無効な上限値は実行前に拒否されます。`maxConcurrency` はそのエイリアスです。同じスケジューラと上限値は `filter` および `some` にも適用され、どちらも開始された処理の完了を待ってから返ります。

`timeout` はコマンドごとの期限（ミリ秒単位、`0` で無効）です。これはコマンド既存のキャンセルシグナルおよび周囲の `within()` スコープと組み合わされます。スケジューラが実行前に上限と期限を適用できるよう、`ProcessPromise` の入力は遅延状態のまま保持してください。他の場所で明示的に開始されたコマンドは、すでに独自の実行ライフタイムを所有しています。

## Map-Reduce パターン {#map-reduce-pattern}

### 並列 Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### 並列実行と Reduce {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## 進捗の追跡 {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## 並列実行でのエラーハンドリング {#error-handling-in-parallel}

### 部分的な失敗のハンドリング {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Fail-Fast と Fail-Safe {#fast-fail-vs-fail-safe}

有限の同時実行数では、`stopOnError: true` を指定すると失敗を観測した後に新しい作業のスケジュールを停止します。すでに開始されたコマンドは完了まで実行されます。`stopOnError: false` がデフォルトであり、すべての結果を収集します。無制限の同時実行数では結果を観測する前にすべてのコマンドを投入してしまうため、後続処理の停止が重要な場合は有限の上限値を使用してください。

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## ベストプラクティス {#best-practices}

### 推奨事項 ✅ {#dos-}

リミッターがスケジュールするまでコマンドは遅延状態に保ってください。ターゲットのリソースに適した上限値を選択し、入力と結果の対応関係を維持し、観測されたすべての失敗を報告してください。順序付けが必要な操作にはタスクの依存関係を使用してください。

### 禁止事項 ❌ {#donts-}

リミッターに渡す前にすべてのコマンドを開始してしまうことは避けてください。失敗した Promise は兄弟操作をキャンセルしません。バッチを再試行する前に、すでに開始された変更処理の状態を調査してください。

## 実装の詳細 {#implementation-details}

並列実行は以下のファイルに実装されています：
- `packages/core/src/utils/parallel.ts` - `parallel()`、`ParallelEngine`（`$.parallel`）
- `packages/core/src/utils/parallel-default.ts` - デフォルトの `$` にバインドされたスタンドアロン `parallel()` エクスポート
- `packages/core/src/utils/retry-adapter.ts` - スタンドアロン `retry()` エクスポートおよび `RetryError`

## 関連項目 {#see-also}

- [パフォーマンスの最適化](/ja/docs/core/execution-engine/performance/optimization)
- [接続の再利用](/ja/docs/core/execution-engine/performance/connection-reuse)
- [エラーハンドリング](/ja/docs/core/execution-engine/features/error-handling)
- [合成（Composition）](/ja/docs/core/execution-engine/api/composition)
