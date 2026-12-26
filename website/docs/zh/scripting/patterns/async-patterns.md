---
title: "异步模式"
description: "通过 Xec 实现并发控制、取消操作与依赖调度"
slug: "/zh/docs/scripting/patterns/async-patterns"
locale: "zh"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# 命令执行的异步模式 {#async-patterns-for-command-execution}

Xec 命令本身是可等待的（awaitable）。请使用执行引擎管理进程所有权，并使用标准 Promise API 协调它们的执行结果。

## 串行与并行执行 {#sequential-vs-parallel-execution}

### 串行执行 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### 并行执行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### 混合串行与并行 {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Promise 控制模式 {#promise-control-patterns}

### 使用 Promise.allSettled 实现容错执行 {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

这会等待所有已提交的操作结束。如果配合 `.nothrow()` 使用，还必须检查 `result.ok`，因为一个已兑现（fulfilled）的 Promise 中可能包含非零退出码的失败结果。

### 使用 Promise.race 处理超时 {#promiserace-for-timeouts}

请通过 `.timeout()` 直接为命令设置截止时间。将定时器与命令一起放入 `Promise.race` 只会敲定外层的 Promise，而让底层命令继续留在后台运行。

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### 使用 Promise.any 访问冗余备选服务器 {#promiseany-for-fallback-servers}

读取操作可以同时查询多个冗余端点。在拿到第一个成功结果后，请取消并等待其余尚未完成的尝试结束。仅当请求可以安全地并发执行时，才应使用此模式。

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## 并发控制 {#concurrency-control}

### 受限并行 {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### 批处理 {#batch-processing}

使用 `maxConcurrent` 可以构建滚动工作队列。当下一组任务依赖于当前组全部任务的结果时，使用批次屏障（batch barrier）会更合适——先等待并检查当前组的结果，再提交下一组任务。

## 异步迭代器与生成器 {#async-iterators-and-generators}

### 用于流式结果的异步生成器 {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### 用于进度更新的异步迭代器 {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

该迭代器逐行发出完整的输出行。命令产生的异常依然会正常传播给消费方。

## 事件驱动的异步模式 {#event-driven-async-patterns}

### 用于长耗时操作的事件发射器 {#event-emitter-for-long-operations}

Pipeline 提供了带类型的开始、输出与完成事件，可通过其观察器（observer）监控任务进度。如果观察器抛出异常，Pipeline 会取消整次运行并使 Promise 拒绝。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## 队列管理 {#queue-management}

### 优先级队列 {#priority-queue}

对于有限的任务列表，可在将命令描述提交给 `$.parallel` 前按优先级排序。调度器会在并发上限内保持提交顺序进行派发。若需对运行中的任务动态调整优先级，则需要应用层的自定义调度逻辑。

## 异步协调模式 {#async-coordination-patterns}

### 用于资源限流的信号量 {#semaphore-for-resource-limiting}

竞争同一资源的工作应共享同一个调度器；分别调用 `$.parallel` 会各自维护独立的并发上限。跨进程的临界区控制可以使用 [Ops](../../ops/index.md) 中由内核支撑的 `withFileLock` 工具。

### 屏障同步 {#barrier-synchronization}

带有多个 `dependsOn` 依赖项的 Pipeline 步骤，会在所有依赖全部成功完成后才进入就绪状态。任一依赖失败都会跳过后续依赖任务，并将失败保留在最终结果中。

## 异步流水线 {#async-pipelines}

### Pipeline 构建器 {#pipeline-builder}

使用 [Pipeline](../../ops/pipeline.md) 编排命令依赖图，使用 [Workflow](../../ops/workflow.md) 编排传递类型化应用数据的任务。两者都会在执行前校验依赖关系。函数回调必须响应传入的取消信号。

## 异步流处理 {#async-stream-processing}

### 用于命令输出的转换流 {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

本地适配器会遵循可写流的背压（backpressure）机制与完成信号。关于行级转换和取消处理，参见[流式处理](./streaming.md)。

## 完整异步工作流示例 {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
