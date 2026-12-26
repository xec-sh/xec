---
title: "效能最佳化"
description: "快取機制、資源使用與執行效能最佳化"
slug: "/zh-tw/docs/core/execution-engine/performance/optimization"
locale: "zh-tw"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# 效能最佳化 {#performance-optimization}

透過快取、有效率的資源運用以及策略性的命令執行模式，最佳化 Xec 的執行效能。

## 概覽 {#overview}

調校前請先量測命令的執行時間與資源使用量。Xec 提供延遲執行、受限平行批次處理、目標連線集區、單一命令結果快取以及任務層級的相依性排程。善用這些機制可讓工作流程保持精簡且具備可觀測性。

## 命令快取 {#command-caching}

### 結果快取 {#result-caching}

引擎層級或 `$` 層級並沒有提供快取方法。快取是針對單一命令運作，在 `await` 之前串接於 `ProcessPromise` 上：

```typescript
import { $ } from '@xec-sh/core';

// First call executes and caches; the default TTL is 60000ms
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// A second call with the same command, cwd, env and target returns the
// cached result instead of running again
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// Cache with an explicit key, so unrelated commands can share an entry
await $`cat package.json | jq .version`.cache({
  key: 'app-version',
  ttl: 300000,  // 5 minutes
});
```

快取鍵通常涵蓋命令文字、cwd、env 與目標（主機、容器、Pod 等），因此兩台不同的主機絕不會共用快取結果；設定 `key` 則會直接覆寫預設的快取鍵。`invalidateOn: string[]` 可指定 glob 風格的模式，當命令成功執行時，符合模式的其他快取鍵將會被清除。

### 條件式快取 {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## 資源集區 {#resource-pooling}

### 處理程序集區 {#process-pooling}

使用 `parallel` 限制獨立處理程序的數量。Shell 處理程序具有狀態與命令完成邊界，因此請讓每個命令的生命週期保持明確。

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### 連線集區 {#connection-pooling}

SSH 連線會自動進入集區管理——無須手動建立或排空集區物件。只要使用相同目標重複呼叫 `$.ssh(...)` 即可重用連線；集區大小與閒置逾時為配接器層級的全域設定。完整組態格式請參閱[連線重用](/zh-tw/docs/core/execution-engine/performance/connection-reuse)：

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## 批次操作 {#batch-operations}

### 命令批次處理 {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### 檔案操作批次處理 {#file-operation-batching}

```typescript
// Batch file operations
async function batchFileOps(operations: Array<{
  action: 'copy' | 'move' | 'delete';
  source: string;
  dest?: string;
}>) {
  const script = operations.map(op => {
    switch (op.action) {
      case 'copy': return `cp ${op.source} ${op.dest}`;
      case 'move': return `mv ${op.source} ${op.dest}`;
      case 'delete': return `rm ${op.source}`;
    }
  }).join('\n');

  const proc = $`bash`;
  proc.stdin.write(script);
  proc.stdin.end();
  return await proc;
}

// Batch remote operations
const remote = $.ssh('server');
await remote`
  cp file1.txt backup/
  mv file2.txt archive/
  rm temp.txt
  chmod 755 script.sh
`;  // Single SSH session
```

## 延遲求值 {#lazy-evaluation}

### 延後執行 {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### 條件式求值 {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## 記憶體管理 {#memory-management}

### 串流處理大型資料 {#streaming-large-data}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('report.json');
try {
  await $`generate-report`.stdout(output);
} finally {
  output.end();
  await finished(output);
}
```

### 資源清理 {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## 效能剖析與監控 {#profiling-and-monitoring}

### 效能剖析 {#performance-profiling}

```typescript
import { $ } from '@xec-sh/core';

const durations: number[] = [];
const record = ({ duration }: { duration: number }) => { durations.push(duration); };
$.on('command:complete', record);
try {
  await $`pnpm build`;
  console.log({ commands: durations.length, totalMs: durations.reduce((a, b) => a + b, 0) });
} finally {
  $.off('command:complete', record);
}
```

### 資源監控 {#resource-monitoring}

```typescript
import { $ } from '@xec-sh/core';

const start = process.cpuUsage();
let peakHeap = process.memoryUsage().heapUsed;
const timer = setInterval(() => {
  peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
}, 100);
try {
  await $`pnpm build`;
} finally {
  clearInterval(timer);
  console.log({ peakHeap, parentCpu: process.cpuUsage(start) });
}
```

## 最佳化策略 {#optimization-strategies}

### 平行與循序比較 {#parallel-vs-sequential}

```typescript
// Analyze dependencies for optimal execution
class DependencyOptimizer {
  private tasks = new Map<string, {
    command: any;
    dependencies: string[];
  }>();
  
  addTask(name: string, command: any, dependencies: string[] = []) {
    this.tasks.set(name, { command, dependencies });
  }
  
  async execute() {
    const completed = new Set<string>();
    const executing = new Map<string, Promise<any>>();
    
    const canExecute = (name: string) => {
      const task = this.tasks.get(name)!;
      return task.dependencies.every(dep => completed.has(dep));
    };
    
    while (completed.size < this.tasks.size) {
      // Find tasks that can execute
      const ready = Array.from(this.tasks.keys())
        .filter(name => !completed.has(name) && !executing.has(name) && canExecute(name));
      
      // Execute in parallel
      for (const name of ready) {
        const task = this.tasks.get(name)!;
        const promise = task.command.then((result: any) => {
          completed.add(name);
          executing.delete(name);
          return result;
        });
        executing.set(name, promise);
      }
      
      // Wait for at least one to complete
      if (executing.size > 0) {
        await Promise.race(executing.values());
      }
    }
  }
}

// Optimize execution order
const optimizer = new DependencyOptimizer();
optimizer.addTask('fetch', $`git fetch`);
optimizer.addTask('install', $`npm install`, ['fetch']);
optimizer.addTask('build', $`npm run build`, ['install']);
optimizer.addTask('test', $`npm test`, ['build']);
optimizer.addTask('lint', $`npm run lint`, ['install']);  // Can run parallel with build

await optimizer.execute();
```

## 最佳實務 {#best-practices}

### 建議作法 ✅ {#dos-}

透過命令事件進行量測、使用 `parallel` 限制並行度、重複使用目標情境，並將大型輸出串流至擁有所有權的目的地。使用涵蓋所有已宣告輸入的 Xec 任務快取鍵，並將結果快取限定於不可變查詢（immutable queries）。

### 避免作法 ❌ {#donts-}

```typescript
// ❌ Don't create unnecessary processes
for (let i = 0; i < 1000; i++) {
  await $`echo ${i}`;  // 1000 processes!
}

// ❌ Don't buffer large outputs
const huge = await $`cat 10gb-file.txt`;  // OOM risk

// ❌ Don't ignore connection limits
const connections = [];
for (let i = 0; i < 100; i++) {
  connections.push($.ssh('server'));  // Too many connections
}

// ❌ Don't skip cleanup
const temp = await $`mktemp`;
// Missing cleanup
```

## 實作細節 {#implementation-details}

`ProcessPromise.cache()` 實作於以下檔案：
- `packages/core/src/utils/cache.ts` - 結果快取與快取鍵產生邏輯
- `packages/core/src/core/process-context.ts` - 將 `.cache()` 接入 `ProcessPromise` 的位置

目前沒有專屬的資源集區或效能剖析模組——連線集區位於 SSH 配接器中（請參閱[連線重用](/zh-tw/docs/core/execution-engine/performance/connection-reuse)），而效能剖析則交由宿主應用程式處理，如上所示。

## 延伸閱讀 {#see-also}

- [連線重用](/zh-tw/docs/core/execution-engine/performance/connection-reuse)
- [平行執行](/zh-tw/docs/core/execution-engine/performance/parallel-execution)
- [連線集區](/zh-tw/docs/core/execution-engine/features/connection-pooling)
- [串流處理](/zh-tw/docs/core/execution-engine/features/streaming)
