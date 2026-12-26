---
title: "并行执行"
description: "跨环境并发运行命令"
slug: "/zh/docs/core/execution-engine/performance/parallel-execution"
locale: "zh"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# 并行执行 {#parallel-execution}

跨多个环境并发执行命令，最大化吞吐量并缩短总执行时间。

## 概述 {#overview}

并行执行（`packages/core/src/utils/parallel.ts`）提供：

- 跨环境的**并发命令执行**
- 防止资源耗尽的**并发限制**
- 带错误处理的**结果聚合**
- 面向长时间运行操作的**进度追踪**

## 真实 API {#the-real-api}

`parallel(commands, options)` 会按并发上限运行惰性命令，并返回有序的 `results`、`succeeded`、`failed` 以及耗时 `duration`。带有信号终止或非零退出码的结果会进入 `failed`，即使启用了 `.nothrow()` 也是如此。被拒绝的命令则会作为错误进入 `failed`。

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` 提供 `all`、`settled`、`race`、`map`、`filter`、`some` 和 `every`。其中 map 和 filter 回调会返回一条命令。`$.batch` 接受 `concurrency` 和 `onProgress`。

## 基本并行执行 {#basic-parallel-execution}

### Promise.all 模式 {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` 是一个惰性 thenable，可被原生 Promise 组合器接收。当其中某个输入拒绝时，`Promise.all` 会立即拒绝，而其他命令仍可能继续运行。

### 使用 Promise.allSettled 提升韧性 {#promiseallsettled-for-resilience}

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

上面的 `parallel()` 和 `$.parallel.settled()` 无需手动拆包 `Promise.allSettled` 结果，即可为你提供相同的成功/失败分类。

## 并发控制 {#concurrency-control}

### 限制并行度 {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` 必须是正安全整数或 `Infinity`；无效的限制会在执行前直接拒绝。`maxConcurrency` 是其别名。相同的调度器和限制也适用于 `filter` 和 `some`；二者在返回前都会等待已启动的工作完成。

`timeout` 是以毫秒为单位的单命令超时时间（`0` 表示禁用）。它会与命令现有的取消信号以及外围的 `within()` 作用域组合生效。请保持 `ProcessPromise` 输入处于惰性状态，以便调度器能在执行前应用并发上限和超时时间。已经在其他地方显式启动的命令由其自身管理运行生命周期。

## Map-Reduce 模式 {#map-reduce-pattern}

### 并行 Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### 并行后 Reduce {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## 进度追踪 {#progress-tracking}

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

## 并行中的错误处理 {#error-handling-in-parallel}

### 部分失败处理 {#partial-failure-handling}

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

### 快速失败与故障安全 {#fast-fail-vs-fail-safe}

在有限并发下，`stopOnError: true` 会在观察到一次失败后停止调度新任务，已经启动的命令仍会执行完毕。`stopOnError: false` 是默认行为，会收集所有结果。无限并发会在观察到任何结果之前提交所有命令，因此当需要阻止后续任务启动时，请使用有限的并发上限。

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

在限制器调度之前保持命令为惰性状态。为目标资源选择合适的并发上限，保留输入到结果的对应关系，并报告所有观察到的失败。对于需要顺序保证的操作，请使用任务依赖。

### 避免做法 ❌ {#donts-}

避免在传入限制器之前就启动所有命令。单个 Promise 失败并不会取消同批的其他操作。在重试批次之前，请先检查已启动的变更操作的状态。

## 实现细节 {#implementation-details}

并行执行在以下文件中实现：
- `packages/core/src/utils/parallel.ts` - `parallel()`、`ParallelEngine`（`$.parallel`）
- `packages/core/src/utils/parallel-default.ts` - 绑定到默认 `$` 的独立 `parallel()` 导出
- `packages/core/src/utils/retry-adapter.ts` - 独立的 `retry()` 导出和 `RetryError`

## 另请参阅 {#see-also}

- [性能优化](/zh/docs/core/execution-engine/performance/optimization)
- [连接复用](/zh/docs/core/execution-engine/performance/connection-reuse)
- [错误处理](/zh/docs/core/execution-engine/features/error-handling)
- [组合](/zh/docs/core/execution-engine/api/composition)
