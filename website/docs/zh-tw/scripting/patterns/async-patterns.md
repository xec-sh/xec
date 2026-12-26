---
title: "非同步模式"
description: "透過 Xec 實現並行、取消與相依性排程"
slug: "/zh-tw/docs/scripting/patterns/async-patterns"
locale: "zh-tw"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# 命令執行的非同步模式 {#async-patterns-for-command-execution}

Xec 命令皆為可等待的（awaitable）。請使用執行引擎管理程序擁有權，並使用標準 Promise API 協調其執行結果。

## 循序執行與平行執行 {#sequential-vs-parallel-execution}

### 循序執行 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### 平行執行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### 混合循序與平行 {#mixed-sequential-and-parallel}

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

### 使用 Promise.allSettled 實現具彈性的執行 {#promiseallsettled-for-resilient-execution}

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

此模式會等待所有提交的操作完成。搭配 `.nothrow()` 時，請同時檢查 `result.ok`，因為已實現（fulfilled）的 Promise 仍可能包含失敗的結束狀態。

### 使用 Promise.race 設定逾時 {#promiserace-for-timeouts}

請透過 `.timeout()` 為命令設定期限。將計時器與命令進行 race 只會結算外層的 Promise，而使底層命令繼續執行。

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### 使用 Promise.any 實現備援伺服器 {#promiseany-for-fallback-servers}

讀取操作可同時查詢備援端點。取得第一個成功結果後，請取消並彙整（join）其餘未完成的操作。僅在請求可安全地同時執行時才使用此模式。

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

## 並行控制 {#concurrency-control}

### 受限的平行處理 {#limited-parallelism}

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

### 批次處理 {#batch-processing}

使用 `maxConcurrent` 可建立滾動式工作佇列。當下一組任務相依於目前這組任務的完整結果時，批次屏障（batch barrier）會特別有用。請在提交下一組任務前，先等待並檢查該組結果。

## 非同步疊代器與產生器 {#async-iterators-and-generators}

### 用於串流結果的非同步產生器 {#async-generator-for-streaming-results}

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

### 用於進度更新的非同步疊代器 {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

疊代器會逐行發出完整的輸出。來自命令的例外仍會傳播至取用端。

## 事件驅動非同步模式 {#event-driven-async-patterns}

### 用於長時間操作的事件發射器 {#event-emitter-for-long-operations}

Pipeline 提供具型別的開始、輸出與完成事件，可使用其觀察者（observer）追蹤任務進度。若觀察者發生失敗，Pipeline 會取消本次執行並拒絕該 Promise。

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

## 佇列管理 {#queue-management}

### 優先順序佇列 {#priority-queue}

對於有限的作業清單，請先依優先順序排序命令描述，再提交給 `$.parallel`。排程器會在並行上限內保留分派順序。若要重新調整已執行中之作業的優先順序，則需要特定於應用程式的排程邏輯。

## 非同步協調模式 {#async-coordination-patterns}

### 用於資源限制的號誌 {#semaphore-for-resource-limiting}

針對競爭同一資源的工作，請共用同一個排程器；分開呼叫 `$.parallel` 各自擁有獨立的並行限制。跨程序的臨界區段（critical section）則可使用 [Ops](../../ops/index.md) 中由核心支援的 `withFileLock` 公用程式。

### 屏障同步 {#barrier-synchronization}

設有多個 `dependsOn` 項目的 Pipeline 步驟，會在所有相依步驟都成功結算後才符合執行資格。任何相依步驟失敗都會略過相依於它的後續工作，並在最終結果中保持可見。

## 非同步管線 {#async-pipelines}

### 管線建構器 {#pipeline-builder}

命令圖請使用 [Pipeline](../../ops/pipeline.md)，傳遞具型別應用程式資料的任務則使用 [Workflow](../../ops/workflow.md)。兩者皆會在執行前驗證相依性。函式回呼必須遵守其取消訊號。

## 非同步串流處理 {#async-stream-processing}

### 用於命令輸出的轉換串流 {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

本機轉接器會遵循可寫入串流的背壓（backpressure）與完成狀態。關於行轉換與取消處理，請參閱[串流處理](./streaming.md)。

## 完整非同步工作流程範例 {#complete-async-workflow-example}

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
