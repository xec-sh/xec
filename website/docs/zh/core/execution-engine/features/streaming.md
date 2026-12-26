---
title: "流式输出"
description: "在命令输出到达时进行实时流式处理"
slug: "/zh/docs/core/execution-engine/features/streaming"
locale: "zh"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# 流式输出 {#streaming}

Xec 执行引擎会在命令输出到达时立即对其进行流式处理，而不是缓冲到命令执行完成后才返回；同时还可以将该输出通过管道传递给另一个命令、逐行处理函数或 Node.js 流。

## 概述 {#overview}

流式输出支持（`packages/core/src/core/process-context.ts`、`packages/core/src/core/pipe-implementation.ts`）提供以下能力：

- 使用 `for await` 进行**实时逐行迭代**
- 通过**管道操作**传递给另一个命令、逐行处理函数、`Transform` 或 `Writable`
- 保留 stdout 和 stderr 到达顺序的**合并输出**（`stdall`）
- 用于构建自定义流管道的**活动进程访问**（`.spawned`/`.child`）

## 基础流式处理 {#basic-streaming}

### 逐行迭代 {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

此方式仅迭代 stdout。

### 逐行回调 {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` 和 `.stderr((line) => ...)` **不会**按行分组——`.stdout()` 和 `.stderr()` 接收的是目标流、流模式或数据块（chunk）回调。只有 `.pipe(fn)` 会将 stdout 按行分组。

### 流式写入文件 {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## 管道操作 {#pipe-operations}

### 命令管道 {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

管道目标可以是惰性的 `ProcessPromise`、命令字符串、命令对象或标签模板（tagged template）。请在执行管道之前配置好每个命令。执行完成后的结果包含输出和元数据。

### 跨环境管道 {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

目标会保留其自身的适配器和选项。对于大型文件或二进制文件，请使用传输 API。命令管道可能会根据适配器和管道实现方式对输出进行缓冲。

## 转换流 {#transform-streams}

### 数据转换 {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

同样从 `@xec-sh/core` 导出的 `pipeUtils` 提供了几个现成的转换工具：`pipeUtils.toUpperCase()`、`pipeUtils.grep(pattern)`、`pipeUtils.replace(search, replacement)` 以及 `pipeUtils.tee(...destinations)`（将每个数据块写入所有目标，然后将其透传）。

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### 逐行处理 {#line-processing}

对于面向行的处理，上面展示的 `.pipe(fn)` 比手写 `Transform` 更简单，并且已经正确实现了行缓冲——原生 `Transform` 的 `transform()` 回调接收的是任意大小的数据块，因此在其内部按 `\n` 拆分可能会把同一行拆散到两次调用中。`.pipe(fn)` 则不存在这个问题：

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## 多流管理 {#multi-stream-management}

### 分离流处理 {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

如需在 stdout 和 stderr 到达时分别作出不同响应，可直接从活动进程句柄中读取它们：

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### 合并输出 {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## 日志流式传输 {#log-streaming}

### 实时日志 {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### 多源日志聚合 {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## 构建自定义管道 {#building-a-custom-pipeline}

一旦命令开始运行，`.spawned` 会解析为活动的 `ProcessHandle`，其中包含真实的 Node.js `stdout`/`stderr`/`stdin` 流——当 `.pipe()`/`.stdout()` 无法直接满足需求时，可通过这种方式访问 Node 原生的流 API（如 `pause()`/`resume()`、`pipeline()`、自定义 `highWaterMark` 等）：

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## 流中的错误处理 {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### 避免做法 ❌ {#donts-}

在 await 执行前先选择好目标。持续跟踪完成状态与目标错误，在 `finally` 中释放自有流，并根据适配器的缓冲行为设置恰当的输出限制。返回的 `ExecutionResult` 代表一个已完成的命令。

## 实现细节 {#implementation-details}

流式处理实现位于以下文件：
- `packages/core/src/core/process-context.ts` - 逐行迭代（`for await`）、`.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` 与 `pipeUtils`
- `packages/core/src/types/process-handle.ts` - 统一的活动进程句柄

## 另请参阅 {#see-also}

- [执行 API](/zh/docs/core/execution-engine/api/execution-api)
- [管道操作](/zh/docs/core/execution-engine/api/chaining)
- [文件操作](/zh/docs/core/execution-engine/features/file-operations)
- [性能优化](/zh/docs/core/execution-engine/performance/optimization)
