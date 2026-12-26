---
title: "性能优化"
description: "缓存、资源使用与执行性能"
slug: "/zh/docs/core/execution-engine/performance/optimization"
locale: "zh"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# 性能优化 {#performance-optimization}

通过缓存、高效的资源利用以及策略性的命令执行模式，优化 Xec 的执行性能。

## 概述 {#overview}

调优前请先测量命令耗时与资源使用情况。Xec 提供了惰性执行、有界并行批处理、目标连接池化、单命令结果缓存以及任务级依赖调度。利用这些机制可以保持工作流精简且可观测。

## 命令缓存 {#command-caching}

### 结果缓存 {#result-caching}

引擎级或 `$` 级不提供缓存方法。缓存作用于单条命令，需要在 `await` 之前链式调用在 `ProcessPromise` 上：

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

缓存键通常会涵盖命令文本、cwd、env 以及目标（主机、容器、Pod 等），因此两台不同的主机绝不会共享同一个缓存结果；传入 `key` 可直接覆盖默认键。`invalidateOn: string[]` 指定一组 glob 风格的模式，用于在命令成功运行时匹配并驱逐其他缓存键。

### 条件缓存 {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## 资源池化 {#resource-pooling}

### 进程池化 {#process-pooling}

使用 `parallel` 限制独立进程的数量。Shell 进程具有状态和命令完成边界，因此请保持每条命令的生命周期清晰明确。

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### 连接池化 {#connection-pooling}

SSH 连接会自动进行池化——无需手动创建或排空连接池对象。通过以相同目标重复调用 `$.ssh(...)` 即可实现复用；连接池大小和空闲超时属于适配器级别的设置。完整配置结构请参阅[连接复用](/zh/docs/core/execution-engine/performance/connection-reuse)：

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## 批量操作 {#batch-operations}

### 命令批处理 {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### 文件操作批处理 {#file-operation-batching}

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

## 惰性求值 {#lazy-evaluation}

### 延迟执行 {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### 条件求值 {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## 内存管理 {#memory-management}

### 流式传输大数据 {#streaming-large-data}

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

### 资源清理 {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## 性能分析与监控 {#profiling-and-monitoring}

### 性能分析 {#performance-profiling}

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

### 资源监控 {#resource-monitoring}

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

## 优化策略 {#optimization-strategies}

### 并行与顺序执行 {#parallel-vs-sequential}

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

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

通过命令事件进行测量，使用 `parallel` 限制并发度，复用目标上下文，并将大型输出流式传输到自有目标端。使用的 Xec 任务缓存键应包含所有声明的输入，并将结果缓存限定在不可变查询范围内。

### 避免做法 ❌ {#donts-}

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

## 实现细节 {#implementation-details}

`ProcessPromise.cache()` 实现于：
- `packages/core/src/utils/cache.ts` - 结果缓存与键生成
- `packages/core/src/core/process-context.ts` - 将 `.cache()` 接入 `ProcessPromise`

不存在独立的资源池化或性能分析模块——连接池化位于 SSH 适配器中（请参阅[连接复用](/zh/docs/core/execution-engine/performance/connection-reuse)），而性能分析则如上所示交由宿主应用负责。

## 另请参阅 {#see-also}

- [连接复用](/zh/docs/core/execution-engine/performance/connection-reuse)
- [并行执行](/zh/docs/core/execution-engine/performance/parallel-execution)
- [连接池](/zh/docs/core/execution-engine/features/connection-pooling)
- [流式传输](/zh/docs/core/execution-engine/features/streaming)
