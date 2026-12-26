---
title: "链式调用"
description: "执行引擎上的流畅方法链式调用"
slug: "/zh/docs/core/execution-engine/api/chaining"
locale: "zh"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# 链式调用 {#chaining}

方法链式调用通过将多个操作链接在单个表达式中，实现流畅且易读的命令组合。

## 概述 {#overview}

链式调用支持（`packages/core/src/core/process-context.ts`）提供：

- **流畅接口**，使代码更易读
- **不可变操作**，防止意外副作用
- **类型安全的链式调用**，具备完整的 IntelliSense 智能提示
- **基于运行时值的条件链式调用**
- **管道组合**，用于构建复杂流程
- **沿调用链传播错误**

## 基础链式调用 {#basic-chaining}

### 方法链式调用 {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

`ProcessPromise` 上没有 `.retry()` 方法——重试用于配置执行引擎，而不是配置已创建的命令，因为它必须包裹 `execute()` 才能重试整个运行过程。请在模板标签之前应用它：`` $.retry({ maxRetries: 3 })`command` ``。

### 配置链式调用 {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## 管道链式调用 {#pipe-chaining}

### 命令管道 {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### 跨环境管道 {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## 流链式调用 {#stream-chaining}

### 输出流链 {#output-stream-chains}

`.stdout(stream)` 接收单个 `Writable`——多次调用它并不会构建管道，而是直接替换前一个目标，之前的流将不会收到任何数据。若要让输出依次经过多个转换流，请先自行将 Node 流通过管道连接起来，再将该链的头部传给单次 `.stdout()` 调用：

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### 处理两个输出流 {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

这些回调接收的是数据块（chunk）。若需按行处理 stdout，请使用 `.pipe((line: string) => ...)`，或在需要 Node 流消费者时使用进程句柄。

## 条件链式调用 {#conditional-chaining}

### 运行时条件 {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### 动态链式调用 {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## 错误链处理 {#error-chain-handling}

### 错误恢复链 {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Try-Chain 模式 {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## 转换链 {#transformation-chains}

### 输出转换 {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### 数据处理链 {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## 组合模式 {#composition-patterns}

### 构建器模式 {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### 管道构建器 {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## 异步链式操作 {#async-chain-operations}

### Promise 链 {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### 顺序执行 {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## 高级链式调用 {#advanced-chaining}

### 中间件模式 {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### 装饰器模式 {#decorator-pattern}

`ProcessPromise` 上没有 `.on()` 方法——命令没有针对单个实例的事件钩子。请通过包装 thunk 而非 `ProcessPromise` 本身，来装饰运行命令的行为：

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### 避免做法 ❌ {#donts-}

在条件性地应用配置时，请保留每次返回的链式值。务必 `await` 最终的命令或输出方法，并且仅对效果可安全重复的操作配置重试。

## 实现细节 {#implementation-details}

链式调用在以下文件中实现：
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 的构造及其可链式调用的方法
- `packages/core/src/core/execution-engine.ts` - 引擎级链式方法（`.with()`、`.retry()`、`.env()` 等）
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## 另请参阅 {#see-also}

- [执行 API](/zh/docs/core/execution-engine/api/execution-api)
- [命令组合](/zh/docs/core/execution-engine/api/composition)
- [流式传输](/zh/docs/core/execution-engine/features/streaming)
- [错误处理](/zh/docs/core/execution-engine/features/error-handling)
