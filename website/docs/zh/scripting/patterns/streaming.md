---
title: "流式处理模式"
description: "通过 Xec 实现实时输出、背压控制、取消操作与有界处理"
slug: "/zh/docs/scripting/patterns/streaming"
locale: "zh"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# 流式处理模式 {#stream-processing-patterns}

Xec 负责掌控命令的执行与取消，其输出可接入 Node 流与异步迭代器以进行增量处理。

## `.pipe()` 的实际行为 {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` 会等待命令执行完成，然后转发其收集到的输出。请在调用它之前完成命令配置。

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

如需实时输出，请配置 `.stdout()` 和 `.stderr()`、消费命令的异步迭代器，或通过 `await command.spawned` 访问可读流。对于持续跟踪日志的长期运行命令，请配置截止时间或使用 `AbortSignal`。

## 基础输出流 {#basic-output-streaming}

### 输出流到控制台 {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

命令会在进程完成且输出交付后解析完成。非零退出码会导致其拒绝。全局输出流则会保持打开状态。

### 输出流到文件 {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

本地适配器会自动结束传入的文件目标流并等待其写入完成。请为并发命令分配各自独立的目标文件，或者使用一个显式的所有者来串行化写入操作。

## 实时日志处理 {#real-time-log-processing}

### 日志解析与过滤 {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

迭代器会在分块读取时保留完整的 UTF-8 字符和行边界。JSON 解析错误会向外传播。跳出循环会自动取消该命令并等待其结束。

### 多源日志聚合 {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

每个来源都会保留自身的输出顺序。跨机器重建事件时，请同时记录事件源时间戳与接收时间戳。

## 流转换 {#stream-transformation}

### 数据转换流水线 {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Node 的 pipeline 会向上游/下游传播目标流错误并关闭其输入。Xec 的迭代器会将关联进程的生命周期绑定到该流水线上。

### JSON 流处理 {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

在使用字段之前，请先按照应用的模式（schema）校验每条解码后的记录。上报格式错误的输入时，请一并附带其来源与位置信息。

## 进度监控 {#progress-monitoring}

### 进度流 {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

仅当生产者提供了有意义的总量时，才使用百分比展示进度。输出字节数可用于描述已观测到的活动情况。

## 并行流处理 {#parallel-stream-processing}

### 多流处理器 {#multi-stream-processor}

对于彼此独立的命令，`$.parallel.settled()` 提供了并发限制、取消控制，并为每个被接纳的命令返回一个结果。对于单条流的转换处理，请在消费下一组之前先等待当前有界批次全部完成。当转换完成顺序可能与输入顺序不同时，请显式维护顺序。

## 缓冲与批处理 {#buffering-and-batching}

### 批处理流处理器 {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

消费者最多在内存中保留 100 行数据。对于无界生产者，还需限制单行长度与输出留存量。执行引擎的 `maxBuffer` 会限制收集到的命令输出总量，并在溢出时报错。对于超出该捕获预算的字节流，适合直接使用可写目标流。

## 流中的错误处理 {#error-handling-in-streams}

### 弹性流流水线 {#resilient-stream-pipeline}

请同时保留进程执行结果以及任何转换错误。重试读取时应使用全新的命令和目标路径。仅在生产者和写入器都成功完成后，才通过原子重命名（atomic rename）发布完整的文件。未完成的部分输出文件应当保留其未完成状态。

## 完整流式处理示例 {#complete-streaming-example}

以下有限导出流程会校验每条日志记录，并仅在整个流成功完成后才发布输出文件。

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
