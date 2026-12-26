---
title: "ProcessPromise API"
description: "用於命令執行的可鏈結 Promise 介面"
slug: "/zh-tw/docs/api/process-promise"
locale: "zh-tw"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# ProcessPromise API {#processpromise-api}

## 實作參考 {#implementation-reference}

**原始碼檔案：**
- `packages/core/src/core/process-context.ts` - 建構並附加所有 ProcessPromise 方法
- `packages/core/src/core/result.ts` - ProcessPromise 解析後回傳的 `ExecutionResult`
- `packages/core/src/types/process.ts` - `ProcessPromise` 與 `ProcessHandle` 型別

## 類別：ProcessPromise {#class-processpromise}

代表一個命令的可鏈結、延遲（lazy）Promise。在被 `await`、使用 `for await` 迭代，或讀取 `.start()` / `.spawned` / `.child` / `.pid` 其中之一之前，不會實際執行任何動作。它實作了 `Promise<ExecutionResult>` 介面。可使用 `` $`cmd` `` 或 `$.exec()` 建立命令並 `await` 其結果。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### 屬性 {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` 與 `stderr` **並非** `ProcessPromise` 上的串流屬性——這些名稱已被下方的組態設定方法佔用。若要在輸出到達時即時讀取，請使用 `.child.stdout` / `.child.stderr`（在 `.spawned` 解析後即可使用），或使用 `for await` 直接迭代該 Promise 本身。

## 鏈結方法 {#chaining-methods}

### pipe() {#pipe}

將命令的輸出導向（pipe）至其他目標。

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**參數：**
- `target` - 命令字串、另一個 `ProcessPromise`、`Command` 物件、`Transform`/`Writable` 串流、逐行處理函式 `(line: string) => void`、條件函式 `(result: ExecutionResult) => Command | string | null`，或是範本字面值（將 `.pipe` 本身作為標籤函式呼叫）

**回傳值：**導向後命令的新 `ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

內插值會針對目標 shell 進行跳脫處理，行為與主標籤函式完全相同：上述的 `pattern` 無論包含什麼字元，都會作為單一引數傳遞給 `grep`。當您希望交由 shell 解譯該語法時，請使用一般字串。

:::caution 在 0.11.0 版中的變更
在 0.11.0 版之前，標籤形式並**不會**對其內插值進行跳脫處理，而是直接串接它們——因此帶有 `;` 或 `|` 的值會被當作 shell 語法讀取。如果您先前依賴這種行為來建構管線（pipeline），請改用字串形式傳入命令。
:::

### nothrow() {#nothrow}

避免在結束代碼（exit code）非零時擲出例外。

`nothrow(): ProcessPromise`

**回傳值：**發生錯誤時不會擲出例外的 `ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

抑制輸出至終端機的 stdout/stderr（結果物件上仍會擷取輸出）。

`quiet(): ProcessPromise`

**回傳值：**已抑制終端機輸出的 `ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

沒有 `.verbose()` 鏈結方法。等效的做法是在頂層 `$` 上設定 `$.verbose = true`（會在執行前將每個命令與已遮罩的機密資訊輸出至 stderr），或在任何引擎執行個體上使用 `.config.set({ verbose: true })`。

### timeout() {#timeout}

在指定時間後使命令失敗。

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**參數：**
- `duration` - 毫秒數，或如 `'30s'`、`'5m'` 的持續時間字串
- `timeoutSignal` - 逾時時傳送的訊號（預設：`'SIGTERM'`）

**回傳值：**帶有逾時設定的 `ProcessPromise`

逾時會拒絕（reject）該命令。可依據 `ExecutionError.kind` 進行分支處理，以跨配接器處理其分類後的原因。Node 本地配接器會保留 `TimeoutError`。無法確認處理程序是否已終止時，會有其專屬的錯誤。


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## 環境方法 {#environment-methods}

### cwd() {#cwd}

設定工作目錄。

`cwd(path: string): ProcessPromise`

**參數：**
- `path` - 工作目錄路徑

**回傳值：**已設定工作目錄的 `ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

設定環境變數。

`env(variables: Record<string, string>): ProcessPromise`

**參數：**
- `variables` - 環境變數物件

**回傳值：**已設定環境變數的 `ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

設定執行所使用的 shell。

`shell(shell: string | boolean): ProcessPromise`

**參數：**
- `shell` - Shell 路徑，或設為 `false` 以不使用 shell 直接執行

**回傳值：**已設定 shell 組態的 `ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## 輸入/輸出方法 {#inputoutput-methods}

### stdin {#stdin}

並非方法，而是立即可用的可寫入串流屬性。寫入的內容會先進行緩衝，並在處理程序實際產生（spawn）後轉送，因此不需要先呼叫 `.start()`。

`readonly stdin: NodeJS.WritableStream`

**範例：**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

若要改為在一開始就提供完整輸入，請透過 `.exec()` / `execute()` 將其作為 `Command` 的一部分傳入，或如上所示先寫入再結束串流；並沒有接受值作為引數的 `.stdin(input)` 鏈結方法。

### kill() {#kill}

終止處理程序——以及由它產生的所有子處理程序。對於本地、Docker 與 Kubernetes 目標，這會對整個處理程序樹發送訊號，而不僅是直接子處理程序，因此 `sh -c 'node server.js'` 不會留下孤兒伺服器處理程序。

`kill(signal?: NodeJS.Signals): void`

**參數：**
- `signal` - 要傳送的訊號（預設：`'SIGTERM'`）

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

命令是延遲執行的——在 Promise 被 `await`、迭代或存取其中任一成員之前，不會執行任何動作。

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` 會開始執行但不等待結果。`.spawned` 會在命令實際執行時解析（產生處理程序是非同步的——例如 SSH「處理程序」需要先建立連線）。`.child` 與 `.pid` 則是同步讀取，且會隱含呼叫 `.start()`——因此存取兩者任一都會作為副作用觸發執行。

`ProcessHandle`（`.child` 的型別，也是 `.spawned` 解析後的物件）在不同環境中具有一致的結構：

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## 輸出方法 {#output-methods}

### lines() {#lines}

在命令完成後，以字串陣列形式取得每一行輸出。這是一般的 Promise，而非非同步可迭代物件（async iterable）——無法直接對其回傳值使用 `for await`。

`lines(): Promise<string[]>`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

每行以 `\n` 或 `\r\n` 結尾，且行尾字元永遠不會包含在該行字串中：在 Windows 上執行的命令，或從任何地方叫用的 Windows 工具，都會回傳與其 POSIX 等效工具相同的陣列。單獨的 `\r` 會被保留——那是進度條用來回到行首的控制字元，而非換行符號。

若要在輸出到達時即時逐行處理，而非等待命令完成後才處理，請直接迭代 `ProcessPromise` 本身——請參閱下方的[非同步迭代](#async-iteration)。

### json() {#json}

將修剪空白後的輸出解析為 JSON。

`json<T = any>(): Promise<T>`

**型別參數：**
- `T` - 預期的 JSON 型別

**回傳值：**解析為已剖析 JSON 的 Promise

**範例：**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

以字串形式取得修剪空白後的輸出。

`text(): Promise<string>`

**回傳值：**解析為輸出文字的 Promise

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

以 `Buffer` 形式取得輸出。以這種方式呼叫——在 `await` 之前直接於 `ProcessPromise` 上呼叫——會將已解碼的 `stdout` 字串重新編碼，因此**不適合**用於二進位資料。

`buffer(): Promise<Buffer>`

**範例：**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

快取此單一命令的結果。快取鍵由命令 + 工作目錄 + 環境變數 + 目標（主機/容器/Pod）組成，因此針對不同機器的相同命令永遠不會發生衝突。

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**參數：**
- `options.key` - 覆寫計算出的快取鍵
- `options.ttl` - 存活時間，單位為毫秒（預設：60000）
- `options.invalidateOn` - 用於比對其他快取鍵的 glob 風格模式，在執行成功時清除這些快取

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## 進階方法 {#advanced-methods}

### retry {#retry}

`ProcessPromise` 上沒有 `.retry()` 方法。實際上有兩種替代方案，兩者皆接受相同的 `RetryOptions`：

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

獨立匯出的 `retry()` 函式會包裝單一呼叫，並在擲出 `CommandError` 時進行重試（擲出非 `CommandError` 的例外會被視為程式錯誤並立即向外傳播）。重試次數耗盡後會擲出 `RetryError`，其中攜帶每次嘗試的結果：

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` 則是**引擎**鏈結方法——它會回傳一個新引擎，將重試套用至透過該引擎執行的每個命令，而非 `ProcessPromise` 的方法：

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

提供一個中止訊號（abort signal）。

`signal(signal: AbortSignal): ProcessPromise`

**參數：**
- `signal` - 用於取消執行的 `AbortSignal`

**範例：**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## 非同步迭代 {#async-iteration}

`ProcessPromise` 本身就是非同步可迭代的，會在輸出到達時串流逐行內容，而不必等待命令完成——這也是它能支援 follow 類型命令的原因：

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` 會將輸出導向至該可寫入串流。在消費文字區塊時可使用回呼函式，或是在將處理程序連接至可寫入目標時使用 `.pipe(writable)`。請在啟動命令前設定串流行為。命令結果會反映該目標的擷取策略。

## 結果屬性 {#result-properties}

### ExecutionResult {#executionresult}

已 `await` 的 `ProcessPromise` 所解析回傳的物件：

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` 是公開的已完成輸出合約。其 `.buffer()` 方法會揭露原始擷取的位元組，而 `.text()`、`.json()` 與 `.lines()` 則提供解碼後的檢視。

## 錯誤處理 {#error-handling}

### CommandError {#commanderror}

當命令以非零代碼結束時擲出（除非使用了 `nothrow()`）。沒有名為 `ProcessError` 的類別——真正的名稱是 `CommandError`，且它繼承自基礎的 `ExecutionError`：

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**範例：**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## 效能特性 {#performance-characteristics}

延遲建構允許在執行前先為命令完成組態設定。請使用您工作負載實際採用的配接器與擷取策略來量測吞吐量與記憶體用量。除非另外設定，否則 `Command` 層級預設未設定 `maxBuffer` 上限（不會截斷）；若有設定且超過上限，將會擲出 `MaxBufferExceededError`，而非靜默截斷。

## 使用模式 {#usage-patterns}

### 循序執行 {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### 平行執行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### 錯誤復原 {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### 串流處理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## 相關文件 {#related-documentation}

- [執行引擎](./execution-engine.md) - 建立 ProcessPromise 的引擎
- [型別定義](./types.md) - TypeScript 型別定義
- [錯誤處理](../guides/advanced/error-handling.md) - 錯誤處理模式
- [串流處理](../scripting/patterns/streaming.md) - 串流模式
