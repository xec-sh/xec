---
title: "串流模式"
description: "透過 Xec 進行即時輸出、背壓控制、取消操作與有界處理"
slug: "/zh-tw/docs/scripting/patterns/streaming"
locale: "zh-tw"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# 串流處理模式 {#stream-processing-patterns}

Xec 負責管理指令執行與取消操作。其輸出可連接至 Node 串流與非同步疊代器（async iterators）以進行漸進式處理。

## `.pipe()` 的實際行為 {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` 會等待指令完成並轉發其收集到的輸出。請在呼叫它之前完成指令的組態設定。

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

若需要即時輸出，請設定 `.stdout()` 與 `.stderr()`、取用指令的非同步疊代器，或透過 `await command.spawned` 存取可讀取的串流。對於持續追蹤日誌而不主動結束的指令，請使用期限（deadline）或 `AbortSignal`。

## 基本輸出串流 {#basic-output-streaming}

### 串流輸出至主控台 {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

指令會在處理程序完成且輸出傳遞完畢後解析（resolve）。非零的結束代碼會導致指令拒絕（reject）。全域輸出串流會保持開啟狀態。

### 串流輸出至檔案 {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

本機轉接器會結束所提供的檔案目的地並等待其寫入完成。請為並行執行的指令指定各自獨立的目的地，或使用單一明確的擁有者來序列化其寫入操作。

## 即時日誌處理 {#real-time-log-processing}

### 日誌解析與篩選 {#log-parsing-and-filtering}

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

疊代器會跨資料區塊（chunk）保留完整的 UTF-8 字元與行邊界。JSON 解析錯誤會向上傳播。提前離開迴圈會取消指令並等待其結束。

### 多來源日誌彙整 {#multi-source-log-aggregation}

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

每個來源都會保留其自身的順序。在跨機器重建事件時，請將來源時間戳記與接收時間戳記一併記錄。

## 串流轉換 {#stream-transformation}

### 資料轉換管線 {#data-transformation-pipeline}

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

Node 的 `pipeline` 會傳播目的地錯誤並關閉其輸入。Xec 的疊代器會將相關聯的處理程序生命週期持續綁定於該管線。

### JSON 串流處理 {#json-stream-processing}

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

在使用解碼後的紀錄欄位前，請先依據應用程式的結構描述進行驗證。回報格式錯誤的輸入時，請一併附上其來源與位置。

## 進度監控 {#progress-monitoring}

### 進度串流 {#progress-stream}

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

僅當生產端提供有意義的總量時，才使用百分比顯示。輸出位元組數則用來描述觀察到的活動量。

## 平行串流處理 {#parallel-stream-processing}

### 多串流處理器 {#multi-stream-processor}

對於彼此獨立的指令，`$.parallel.settled()` 提供了並行數限制、取消控制，以及每個獲准執行指令的結果。對於單一串流的轉換操作，請先等待每個有界群組完成後再取用下一組。當轉換完成的順序可能與輸入順序不同時，請明確保留順序。

## 緩衝與批次處理 {#buffering-and-batching}

### 批次串流處理器 {#batch-stream-processor}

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

取用端最多保留 100 行。對於無限制的生產端，也請同時限制單行長度與輸出保留量。執行引擎的 `maxBuffer` 會限制收集的指令輸出量並在溢位時回報錯誤。針對超過該擷取預算的位元組串流，適合使用直接的可寫入目的地（writable destination）。

## 串流中的錯誤處理 {#error-handling-in-streams}

### 具韌性的串流管線 {#resilient-stream-pipeline}

請同時保留處理程序的結果與任何轉換錯誤。重試讀取時，應使用全新的指令與目的地。僅當生產端與寫入端皆已成功時，才透過原子重新命名（atomic rename）發布完成的檔案。未完成的輸出檔案應保留其不完整狀態。

## 完整串流範例 {#complete-streaming-example}

此有限匯出作業會驗證每筆日誌紀錄，並且僅在整個串流成功完成後才發布其輸出。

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
