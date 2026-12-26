---
title: "執行 API"
description: "用於跨環境執行命令的核心介面"
slug: "/zh-tw/docs/core/execution-engine/api/execution-api"
locale: "zh-tw"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# 執行 API {#execution-api}

核心執行 API 提供了在所有環境中以一致且強大的語法執行命令的基礎介面。

## 概觀 {#overview}

執行 API（`packages/core/src/core/execution-engine.ts`）提供：

- **範本字面值語法**，實現直覺的命令執行
- **方法鏈式呼叫**，支援可組合的操作
- **環境切換**，可在不同轉接器之間切換
- **組態合併**，結合預設值進行設定
- **事件發射**，用於監控執行狀態
- **結果處理**，具備型別安全性

## 核心 API {#core-api}

### 範本字面值執行 {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### ExecutionEngine 類別 {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

此處的 `shell` 同時決定兩件事：由哪個 Shell 執行命令，以及插值會依據哪種語法方言進行跳脫（quoting）。在 Linux 上指定 `cmd.exe`，或在 Windows 上指定 `bash`，都會採用與負責解析該命令的 Shell 相符的跳脫規則 — 兩者絕不會出現不一致。

:::caution 0.11.0 版變更
先前傳入建構函式的 `shell` 不會套用任何設定：只有 `$.defaults({ shell })` 與單次命令的 `.shell(...)` 會生效。若您曾在建構時設定該參數並在其他地方撰寫過權宜做法，請移除該權宜做法。
:::

### 轉接器選擇 {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## 命令建構 {#command-building}

### 字串插值 {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

系統不會自動將物件轉換為命令列旗標 — 對物件進行插值只會將其序列化為 JSON，這通常不是您想要的結果。請自行建構旗標清單：

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### 命令選項 {#command-options}

系統沒有單一的 `.options()` 呼叫方法 — 每個選項都是 `ProcessPromise` 上各自的可鏈式呼叫方法；至於未公開為方法的選項（例如 `maxBuffer`），則可在執行範本標籤前，透過引擎上的 `.with()` 傳入該欄位：

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## 環境組態 {#environment-configuration}

### 工作目錄 {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` 是獨立函式，而非引擎方法 — 並不存在 `$.within`。它也能接收完整的組態物件而非單純的 `cwd` 字串（`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`），並提供同步對應函式 `withinSync` 供非 async 回呼使用。

### 環境變數 {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` 只會將變數合併至繼承的環境中 — 它只接受單一的 `Record<string, string>` 引數，沒有第二個選項引數，也無法完全取代或清除原有環境變數。

### Shell 組態 {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` 只接受字串（Shell 路徑或名稱）或布林值 — 沒有可傳入額外 Shell 旗標的物件形式。請改為將這些設定直接寫在命令本身之中：`` await $`set -eo pipefail; complex-script` ``。

## 程序控制 {#process-control}

### 訊號與終止 {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### 中止控制器 {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## 輸入／輸出控制 {#inputoutput-control}

### 標準輸入 {#standard-input}

`stdin` 是一個屬性 — 即時的可寫入串流（writable stream）— 而非方法。依據您是否已備妥資料或希望串流寫入，有兩種方式可為命令提供輸入。

若您已備妥資料，可在執行範本標籤前，將其作為命令組態的一部分傳入：

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

或者直接寫入 `.stdin` — 寫入的資料會先緩衝，並在命令啟動後立即轉發，因此無須額外的啟動步驟：

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### 標準輸出 {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### 標準錯誤 {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`／`.stderr()` 接受 `'pipe' | 'ignore' | 'inherit'` 或 `Writable` — 不接受逐行回呼函式。若要在資料行抵達時分別處理 stdout 與 stderr，請從執行中的程序控點（handle）讀取即時串流：

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

如果只需要處理 stdout，更簡潔的選擇是使用非同步疊代器：
`for await (const line of $\`test-command\`)` — 它會在資料行抵達時即時串流輸出，不過僅涵蓋 stdout。

## 結果處理 {#result-handling}

### 結果物件 {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

結果中沒有 `killed` 欄位 — 收到訊號而終止的程序可透過 `signal` 與 `ok` 來區分（只要有訊號觸發，即使 `exitCode` 剛好為 `0`，`ok` 仍會是 `false`）。

### 錯誤處理 {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## 事件系統 {#event-system}

### 命令事件 {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

系統沒有 `command:output` 事件，且 `command:start` 不包含 `id` — 除了每個事件都會攜帶的 `timestamp`／`adapter` 之外，僅包含 `command`、`args`、`cwd`、`shell` 與 `envKeys`（僅環境變數「名稱」，絕不包含其值）。

### 自訂事件 {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## 公用方法 {#utility-methods}

### 文字處理 {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### 布林檢查 {#boolean-checks}

系統沒有 `.succeeds()`／`.fails()` 方法 — 請使用 `.nothrow()` 並檢查 `.ok`：

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## 效能選項 {#performance-options}

### 逾時管理 {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` 接受持續時間（毫秒數值或如 `'30s'` 的字串）與可選的訊號 — 沒有物件形式。只要是接受 `Command` 組態的位置，都能以純 `timeout` 選項使用相同的持續時間字串，而不僅限於 `.timeout()`：`` $.with({ timeout: '30s' })`server` ``。

### 緩衝區限制 {#buffer-limits}

`maxBuffer` 是 `Command` 組態欄位，而非 `ProcessPromise` 方法 — 請在執行範本標籤前透過 `.with()` 設定。超過限制時會擲出 `MaxBufferExceededError`，而非靜默截斷輸出。

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### 平行執行 {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## 最佳實務 {#best-practices}

### 建議做法 ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### 避免做法 ❌ {#donts-}

務必透過範本標籤進行值插值、保留命令 Promise 直到執行完成，並使用 `maxBuffer` 限制緩衝輸出大小。請在 `finally` 區塊關閉資源，並在回報失敗操作時保留原始原因（cause）。

## 實作細節 {#implementation-details}

執行 API 實作於以下檔案：
- `packages/core/src/core/execution-engine.ts` - 主引擎、轉接器選擇、鏈式呼叫方法
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 建構與其可鏈式呼叫方法
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - 範本字面值插值與跳脫處理

## 另請參閱 {#see-also}

- [範本字面值](/zh-tw/docs/core/execution-engine/template-literals)
- [鏈式呼叫](/zh-tw/docs/core/execution-engine/api/chaining)
- [組合模式](/zh-tw/docs/core/execution-engine/api/composition)
- [錯誤處理](/zh-tw/docs/core/execution-engine/features/error-handling)
