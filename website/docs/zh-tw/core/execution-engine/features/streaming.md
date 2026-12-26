---
title: "串流"
description: "在命令輸出抵達時即時進行串流處理"
slug: "/zh-tw/docs/core/execution-engine/features/streaming"
locale: "zh-tw"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# 串流 {#streaming}

Xec 執行引擎會在命令輸出抵達時即時進行串流，而非緩衝至執行完成才處理，並且可以將該輸出導向（pipe）至另一個命令、逐行處理函式或 Node.js 串流。

## 概觀 {#overview}

串流支援（`packages/core/src/core/process-context.ts`、`packages/core/src/core/pipe-implementation.ts`）提供以下功能：

- **即時逐行疊代**，使用 `for await`
- **導向操作**，可導向至另一個命令、逐行函式、`Transform` 或 `Writable`
- **合併輸出**（`stdall`），保留 stdout 與 stderr 的抵達順序
- **即時程序存取**（`.spawned`/`.child`），用於建構自訂串流管線

## 基本串流 {#basic-streaming}

### 逐行疊代 {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

這僅會疊代 stdout。

### 逐行回呼 {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` 與 `.stderr((line) => ...)` 並**不會**這麼做 — `.stdout()` 與 `.stderr()` 接受的是目標串流、串流模式或區塊（chunk）回呼。`.pipe(fn)` 才會將 stdout 依行分組。

### 串流寫入檔案 {#stream-to-file}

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

## 導向操作 {#pipe-operations}

### 命令導向 {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

管線目標可以是延遲執行的 `ProcessPromise`、命令字串、命令物件或標籤樣板（tagged template）。請在執行管線前先組態每個命令。已完成的結果包含輸出與中繼資料。

### 跨環境導向 {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

目標會保留其配接器與選項。大型檔案或二進位檔案請使用傳輸 API。命令管線可能會依據配接器與管線實作而緩衝輸出。

## 轉換串流 {#transform-streams}

### 資料轉換 {#data-transformation}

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

同樣從 `@xec-sh/core` 匯出的 `pipeUtils` 為此提供了幾個現成的轉換工具：`pipeUtils.toUpperCase()`、`pipeUtils.grep(pattern)`、`pipeUtils.replace(search, replacement)` 與 `pipeUtils.tee(...destinations)`（將每個區塊寫入所有目標後再繼續往下傳遞）。

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### 逐行處理 {#line-processing}

針對以行為單位的處理，`.pipe(fn)`（如上所示）比手寫 `Transform` 更簡單，且已正確實作行緩衝處理 — 原始 `Transform` 的 `transform()` 回呼接收的是任意大小的資料區塊，因此在其中以 `\n` 分割可能會將單一一行拆成兩次呼叫。`.pipe(fn)` 不會有這個問題：

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## 多串流管理 {#multi-stream-management}

### 分別處理串流 {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

若要在 stdout 與 stderr 抵達時做出不同反應，請直接從即時程序控制代碼讀取：

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### 合併輸出 {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## 日誌串流 {#log-streaming}

### 即時日誌 {#real-time-logs}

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

### 多來源日誌彙整 {#multi-source-log-aggregation}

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

## 建構自訂管線 {#building-a-custom-pipeline}

一旦命令開始執行，`.spawned` 便會解析為即時的 `ProcessHandle`，其中包含真正的 Node.js `stdout`/`stderr`/`stdin` 串流 — 這是存取 Node 本身串流 API（例如 `pause()`/`resume()`、`pipeline()`、自訂 `highWaterMark` 等）以處理 `.pipe()`/`.stdout()` 未直接涵蓋情境的方式：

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

## 串流中的錯誤處理 {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## 最佳實務 {#best-practices}

### 建議作法 ✅ {#dos-}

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

### 避免事項 ❌ {#donts-}

在 await 執行之前先選好目標。追蹤完成狀態與目標錯誤，在 `finally` 中釋放擁有的串流，並依配接器的緩衝行為設定適當的輸出上限。回傳的 `ExecutionResult` 代表已完成的命令。

## 實作細節 {#implementation-details}

串流功能實作於：
- `packages/core/src/core/process-context.ts` - 逐行疊代（`for await`）、`.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` 與 `pipeUtils`
- `packages/core/src/types/process-handle.ts` - 統一的即時程序控制代碼

## 延伸閱讀 {#see-also}

- [執行 API](/zh-tw/docs/core/execution-engine/api/execution-api)
- [導向操作](/zh-tw/docs/core/execution-engine/api/chaining)
- [檔案操作](/zh-tw/docs/core/execution-engine/features/file-operations)
- [效能最佳化](/zh-tw/docs/core/execution-engine/performance/optimization)
