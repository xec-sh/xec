---
title: "組合模式"
description: "透過組合執行原語來建構工作流程"
slug: "/zh-tw/docs/core/execution-engine/api/composition"
locale: "zh-tw"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# 組合模式 {#composition}

組合模式（Composition）讓您可以將簡單、可重複使用的元件結合起來，進而建構出結構嚴謹且複雜的自動化執行工作流程。

## 概覽 {#overview}

您可以組合具型別的目標情境（typed target contexts）、延遲執行命令、管線（pipes）以及受限的平行批次處理。針對具有相依性的工作流程，則可重複使用 Xec 任務（tasks）。以下每個範例皆會定義各自所需的輸入。

## 函式組合 {#function-composition}

### 基本組合 {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### 命令工廠 {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## 管線組合 {#pipeline-composition}

### 線性管線 {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### 分支管線 {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## 平行組合 {#parallel-composition}

### 並行執行 {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### 扇出／扇入 {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## 循序組合 {#sequential-composition}

### 有序操作 {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### 相依操作 {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## 條件組合 {#conditional-composition}

### 執行期分支 {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### 策略模式 {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## 高階組合 {#higher-order-compositions}

### 命令裝飾器 {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Monad 組合 {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

輸出方法會回傳一個 Promise，可與 `then`、`catch` 及 `finally` 進行組合。泛型 JSON 型別可用於描述預期的資料結構。在使用來自不可信來源的資料前，請務必先進行驗證。

## 工作流程組合 {#workflow-composition}

### 複雜工作流程 {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## 最佳實務 {#best-practices}

### 建議作法 ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### 避免作法 ❌ {#donts-}

請將相依順序保留在 Xec 任務中管理，並將資料轉換拆分為小巧且具型別的函式。務必保留命令失敗資訊並標明失敗的操作。在發生未知傳輸結果後若要重複部署，必須先檢查目標的實際狀態。

## 實作細節 {#implementation-details}

命令組態、管線執行與結果處理均由核心引擎實作；相依性排程則屬於 Xec 任務的職責。可使用 `xec run check` 執行上述任務圖。

## 延伸閱讀 {#see-also}

- [執行 API](/zh-tw/docs/core/execution-engine/api/execution-api)
- [鏈式呼叫](/zh-tw/docs/core/execution-engine/api/chaining)
- [平行執行](/zh-tw/docs/core/execution-engine/performance/parallel-execution)
- [錯誤處理](/zh-tw/docs/core/execution-engine/features/error-handling)
