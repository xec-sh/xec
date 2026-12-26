---
title: "鏈式模式"
description: "使用公開 Xec API 組合執行設定、管線與結果轉換"
slug: "/zh-tw/docs/scripting/patterns/chaining"
locale: "zh-tw"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# 方法鏈式模式 {#method-chaining-patterns}

在啟動指令前完成組態、等待其結果，然後轉換其輸出。共用的執行引擎可在多個指令之間攜帶預設值。Pipeline 與 Workflow 則描述跨步驟的相依關係。

## 基本方法鏈式呼叫 {#basic-method-chaining}

### ProcessPromise 鏈式方法 {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

每個指令只會執行一次。重複等待同一個 `ProcessPromise` 會觀察到同一筆執行。請在等待、讀取 `.spawned` 或透過管線傳遞結果之前先套用修飾方法。

### 條件式鏈式呼叫 {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## 建構器模式鏈 {#builder-pattern-chains}

### 指令建構器 {#command-builder}

使用 `.cd()`、`.env()` 與 `.timeout()` 組態的引擎可提供可重複使用的預設值。個別指令的修飾方法可以覆寫這些設定。

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### 管線建構器 {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline 會在執行前驗證相依性。其結果包含失敗、已略過與已取消的步驟。呼叫端在決定是否繼續時必須檢查 `success`。

## 函式式鏈式呼叫 {#functional-chaining}

### Pipe 函式組合 {#pipe-function-composition}

使用一般的強型別函式轉換已完成的輸出。

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### 可鏈式呼叫的包裝器 {#chainable-wrapper}

使用公開引擎一次性繫結應用程式目錄。小型領域函式可直接回傳其 `ProcessPromise`，為呼叫端保留 `.timeout()`、`.signal()` 與 `.nothrow()` 能力。

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## 複雜鏈式模式 {#complex-chain-patterns}

### 分支鏈 {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### 鏈式路由器 {#chain-router}

針對應用程式允許的指令驗證外部選擇。將腳本文字保留由應用程式自身管理。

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

## 非同步鏈式模式 {#async-chain-patterns}

### 循序鏈 {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

預設的指令行為會在結束失敗時擲出例外。因此失敗的安裝動作會阻止下一段陳述式執行。

### 平行鏈 {#parallel-chain}

將指令描述提交給排程器，由它控制每個指令何時啟動。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

已經啟動的 Promise 在排程器收到它之前就已經開始消耗資源。當需要由平行度上限控制分派時，請傳入字串或 `Command` 物件。

## 轉換鏈 {#transformation-chains}

### 結果轉換器鏈 {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` 會在指令完成後轉換已緩衝的輸出。即時輸出請使用 `.stdout()`、`.stderr()` 或非同步行迭代器（async line iterator）。請參閱[串流處理](./streaming.md)。

## 完整鏈式範例 {#complete-chaining-example}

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
