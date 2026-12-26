---
title: "平行執行"
description: "跨環境並行執行命令"
slug: "/zh-tw/docs/core/execution-engine/performance/parallel-execution"
locale: "zh-tw"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# 平行執行 {#parallel-execution}

跨多個環境並行執行命令，以最大化吞吐量並縮短總執行時間。

## 概觀 {#overview}

平行執行（`packages/core/src/utils/parallel.ts`）提供：

- **跨環境並行命令執行**
- **並行數量限制**以防止資源耗盡
- 附帶錯誤處理的**結果彙整**
- 適用於長時間執行操作的**進度追蹤**

## 實際 API {#the-real-api}

`parallel(commands, options)` 會在設定的並行數量限制下執行惰性（lazy）命令，並傳回依序排列的 `results`、`succeeded`、`failed` 與經過時間 `duration`。收到訊號中止或非零結束碼的結果都會進入 `failed`，即使啟用了 `.nothrow()` 亦同。被拒絕（rejected）的命令會以錯誤的形式進入 `failed`。

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` 提供 `all`、`settled`、`race`、`map`、`filter`、`some` 與 `every`。`map` 與 `filter` 的回呼函式會傳回一個命令。`$.batch` 則接受 `concurrency` 與 `onProgress`。

## 基本平行執行 {#basic-parallel-execution}

### Promise.all 模式 {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` 是一個可供原生 Promise 組合子（combinators）接受的惰性 thenable 物件。當某個輸入被拒絕時，`Promise.all` 會立即拒絕，而其他命令仍可能會繼續執行。

### 使用 Promise.allSettled 提升韌性 {#promiseallsettled-for-resilience}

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

上述的 `parallel()` 與 `$.parallel.settled()` 會直接為您提供相同的 `succeeded`/`failed` 區分結果，無須手動進行 `Promise.allSettled` 的解包步驟。

## 並行控制 {#concurrency-control}

### 限制平行度 {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` 必須為正的安全整數（safe integer）或 `Infinity`；無效的限制會在執行前即遭拒絕。`maxConcurrency` 為其別名。相同的排程器與限制也適用於 `filter` 與 `some`；兩者皆會等待已啟動的工作完成後才傳回結果。

`timeout` 為個別命令的期限，單位為毫秒（`0` 代表停用）。它會與命令既有的取消訊號（cancellation signal）及外圍的 `within()` 作用域結合。請讓 `ProcessPromise` 輸入保持惰性，以便排程器在執行前套用其限制與期限。已在其他地方明確啟動的命令已經擁有其自身的執行生命週期。

## Map-Reduce 模式 {#map-reduce-pattern}

### 平行 Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### 搭配平行處理的 Reduce {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## 進度追蹤 {#progress-tracking}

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

## 平行執行中的錯誤處理 {#error-handling-in-parallel}

### 部分失敗處理 {#partial-failure-handling}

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

### 快速失敗與容錯模式 {#fast-fail-vs-fail-safe}

在有限的並行數量下，設定 `stopOnError: true` 會在觀察到失敗後停止排程新的工作，已啟動的命令則會繼續完成。預設值為 `stopOnError: false`，會收集每一個結果。無限制的並行數量會在觀察到結果前就送出所有命令，因此當停止後續工作很重要時，請務必使用有限的並行限制。

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## 最佳實踐 {#best-practices}

### 應該做的事 ✅ {#dos-}

在限制器（limiter）排程命令之前，讓命令保持惰性。選擇適合目標資源的並行限制，保留輸入與結果之間的對應識別，並回報所有觀察到的失敗。對於需要順序的操作，請使用任務相依性。

### 避免做的事 ❌ {#donts-}

避免在將命令傳遞給限制器之前就啟動所有命令。失敗的 Promise 並不會取消同級（sibling）操作。在重試整批操作之前，請先檢查已啟動之狀態變更（mutations）的目前狀態。

## 實作細節 {#implementation-details}

平行執行實作於：
- `packages/core/src/utils/parallel.ts` - `parallel()`、`ParallelEngine`（`$.parallel`）
- `packages/core/src/utils/parallel-default.ts` - 繫結至預設 `$` 的獨立 `parallel()` 匯出項目
- `packages/core/src/utils/retry-adapter.ts` - 獨立的 `retry()` 匯出項目與 `RetryError`

## 延伸閱讀 {#see-also}

- [效能最佳化](/zh-tw/docs/core/execution-engine/performance/optimization)
- [連線重複使用](/zh-tw/docs/core/execution-engine/performance/connection-reuse)
- [錯誤處理](/zh-tw/docs/core/execution-engine/features/error-handling)
- [組合與串接](/zh-tw/docs/core/execution-engine/api/composition)
