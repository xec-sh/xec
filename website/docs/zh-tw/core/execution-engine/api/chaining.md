---
title: "鏈式呼叫"
description: "執行引擎上的流暢方法鏈式呼叫"
slug: "/zh-tw/docs/core/execution-engine/api/chaining"
locale: "zh-tw"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# 鏈式呼叫 {#chaining}

方法鏈式呼叫讓您在單一運算式中串聯多個操作，實現流暢且易讀的命令組合。

## 概覽 {#overview}

鏈式呼叫支援（`packages/core/src/core/process-context.ts`）提供：

- **流暢介面**，提升程式碼可讀性
- **不可變操作**，避免副作用
- **型別安全的鏈式呼叫**，提供 IntelliSense 支援
- **條件式鏈式呼叫**，依據執行時期的值動態調整
- **管線組合**，應對複雜的流程
- **錯誤傳播**，貫穿整條呼叫鏈

## 基本鏈式呼叫 {#basic-chaining}

### 方法鏈式呼叫 {#method-chaining}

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

`ProcessPromise` 上並沒有 `.retry()` 方法——重試是設定於引擎而非已建立的命令上，因為它必須包裝 `execute()` 以重試整個執行過程。請在樣板標籤前套用它：`` $.retry({ maxRetries: 3 })`command` ``。

### 組態鏈式呼叫 {#configuration-chaining}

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

## 管線鏈式呼叫 {#pipe-chaining}

### 命令管線 {#command-pipes}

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

### 跨環境管線 {#cross-environment-pipes}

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

## 串流鏈式呼叫 {#stream-chaining}

### 輸出串流鏈 {#output-stream-chains}

`.stdout(stream)` 接收單一 `Writable`——多次呼叫它並不會建立管線，而是會覆寫先前的目標，較早傳入的串流將不會收到任何內容。若要讓輸出經過多個轉換器，請先自行將 Node 串流串接起來，再將該鏈的開頭交給單一次 `.stdout()` 呼叫：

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

### 同時處理兩個串流 {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

這些回呼會接收資料區塊（chunks）。若需要處理 stdout 的每一行，請使用 `.pipe((line: string) => ...)`；若需要 Node 串流消費者，則請使用行程控制代碼（process handle）。

## 條件式鏈式呼叫 {#conditional-chaining}

### 執行時期條件 {#runtime-conditions}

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

### 動態鏈式呼叫 {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## 錯誤鏈處理 {#error-chain-handling}

### 錯誤復原鏈 {#error-recovery-chains}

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

## 轉換鏈 {#transformation-chains}

### 輸出轉換 {#output-transformations}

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

### 資料處理鏈 {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## 組合模式 {#composition-patterns}

### 建構者模式 {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### 管線建構器 {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## 非同步鏈式操作 {#async-chain-operations}

### Promise 鏈 {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### 循序執行 {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## 進階鏈式呼叫 {#advanced-chaining}

### 中介軟體模式 {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### 裝飾者模式 {#decorator-pattern}

`ProcessPromise` 上並沒有 `.on()`——命令本身沒有單一實例的事件掛鉤（hooks）。請改為透過包裝 thunk（延遲求值函式）來裝飾執行的動作，而不是直接包裝 `ProcessPromise` 本身：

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

## 最佳實務 {#best-practices}

### 建議做法 ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### 避免做法 ❌ {#donts-}

在條件式套用組態時，務必保留每次回傳的鏈式呼叫值。記得 `await` 最終的命令或輸出方法，並僅對可安全重複執行副作用的操作設定重試。

## 實作細節 {#implementation-details}

鏈式呼叫實作於以下位置：
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 建構與其可鏈式呼叫的方法
- `packages/core/src/core/execution-engine.ts` - 引擎層級的鏈式方法（`.with()`、`.retry()`、`.env()` 等）
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## 另請參閱 {#see-also}

- [執行 API](/zh-tw/docs/core/execution-engine/api/execution-api)
- [組合](/zh-tw/docs/core/execution-engine/api/composition)
- [串流](/zh-tw/docs/core/execution-engine/features/streaming)
- [錯誤處理](/zh-tw/docs/core/execution-engine/features/error-handling)
