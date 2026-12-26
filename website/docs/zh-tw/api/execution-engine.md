---
title: "執行引擎 API"
description: "核心執行引擎 API 參考文件"
slug: "/zh-tw/docs/api/execution-engine"
locale: "zh-tw"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# 執行引擎 API {#execution-engine-api}

## 實作參考 {#implementation-reference}

**原始碼檔案：**
- `packages/core/src/core/execution-engine.ts` - 主要引擎實作
- `packages/core/src/core/process-context.ts` - `ProcessPromise` 建構與狀態
- `packages/core/src/adapters/base-adapter.ts` - 基礎配接器介面（內部使用 — 不對外匯出）

## 類別：ExecutionEngine {#class-executionengine}

執行引擎透過本地、SSH、Docker 與 Kubernetes 配接器執行命令。`$` 是一個可呼叫的引擎。`new ExecutionEngine(config)` 提供 `.run` 作為範本標籤，並提供 `.execute()` 供命令物件使用。`createCallableEngine()` 則將同一個執行個體公開為可呼叫的標籤。

### 建構函式 {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

第二個建構函式參數可讓衍生引擎重複使用現有的配接器對應表（及其作用中的連線池），而不需建立全新的配接器 — 這就是 `.with()`、`.cd()`、`.env()` 等方法保持低開銷，並在整個呼叫鏈中維持 SSH 連線存活的原因。

### 組態更新 {#configuration-updates}

建構函式與 `engine.config.set()` 接受相同的別名：`env` / `defaultEnv`、`cwd` / `defaultCwd`、`shell` / `defaultShell` 以及 `timeout` / `defaultTimeout`。持續時間會正規化為毫秒。當同時提供兩種寫法時，以 `default*` 的值優先；環境變數對應表合併時，重複的鍵會由 `defaultEnv` 勝出。

`config.set()` 會在變更狀態前先驗證整個更新、合併環境變數鍵，並保持呼叫端物件不變。`config.get()` 會回傳純組態資料的快照。後續命令會收到各自解析後的預設值，包括 `encoding`、`maxBuffer` 與非零結束原則。執行中的命令會保留其原始快照，而衍生引擎在共用連線的同時也會保留各自的預設值。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

配接器組態在建構引擎時即固定。`config.set({ adapters: ... })` 會在套用任何部分更新前直接拒絕。若要變更連線池、叢集身分識別或傳輸原則，請使用所需的配接器設定建立新引擎；`config.set()` 不會靜默重新組態共用連線。個別命令的設定仍可透過 `.with()` 與 `execute()` 提供。

### 精確 API 酬載 {#exact-api-payloads}

預設會對擷取的輸出進行遮罩處理（redaction）。針對結構化 API 資料，請使用個別命令的 `redactOutput: false` 快照。這會保留確切的 `stdout`、`stderr`、`stdall` 與解碼後的 JSON。錯誤物件、診斷事件與進度訊息仍會保留憑證遮罩。父引擎會維持其現有預設值。原生處理程序串流與呼叫端提供的可寫入目的地則會傳遞其原始位元組。

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

遮罩處理是一種診斷轉換，而非結構描述驗證器。例如，名為 `token` 的 JSON 欄位可能是憑證，也可能是應用程式資料；Xec 無法推斷其含義。請對機器決策使用精確酬載模式，在 API 邊界驗證解碼後的值，並僅記錄診斷所需的欄位。切勿印出完整未遮罩的 Docker 檢查結果：其中可能包含環境憑證。

### 方法 {#methods}

#### execute() {#execute}

直接執行完整指定的 `Command` 物件 — 這是最底層的進入點，也是其他所有執行方法最終都會呼叫的進入點。

`execute(command: Command): Promise<ExecutionResult>`

**參數：**
- `command` - 一個 `Command` 物件（請參閱[型別](./types.md)）。至少需要包含 `command: string`。

**回傳值：** `Promise<ExecutionResult>` — 一個普通的 Promise，而非 `ProcessPromise`。此處沒有 `.nothrow()`/`.pipe()`/`.timeout()` 等鏈式呼叫；這些方法屬於下方的標籤範本與 `.exec()` 形式。

**範例：**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

直接傳入裸字串而非 `Command` 物件無法運作 — 配接器會讀取 `command.command`，但字串的該屬性為 `undefined`，因此呼叫將會失敗。若您已有字串形式的命令，請改用 `$.exec(command, options)`，它會回傳完整的 `ProcessPromise`：

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

指定 SSH 主機作為目標。回傳的是 `SSHExecutionContext`，而非單純的 `ExecutionEngine` — 除了下方完整的引擎介面外，它還具備僅限 SSH 使用的成員（`.tunnel()`、`.reverseTunnel()`、`.uploadFile()`、`.downloadFile()`、`.uploadDirectory()`）。

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**參數：**
- `target` - `[user@]host[:port]` 簡寫格式，或選項物件（請注意欄位名稱為 `username`，而非 `user`）

**回傳值：** `SSHExecutionContext`

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

指定 Docker 容器作為目標，或使用流暢 API（fluent API）建立容器。

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**參數：**
- `container` - 容器名稱/ID，或選項物件。完全省略參數則可取得流暢 API（`.compose()`、`.network()`、`.volume()`、`.swarm()`、`.pull()`、`.ps()` 等）。

**回傳值：** 指定容器時回傳 `ExecutionEngine`；無參數呼叫時回傳 `DockerFluentAPI`。

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

指定 Kubernetes Pod 作為目標，或透過 `.pod(name)` 建構目標。沒有 `kubernetes()` 別名 — `k8s()` 是唯一的拼寫方式。

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**參數：**
- `target` - `[namespace/]pod[:container]` 簡寫格式、選項物件，或省略以透過 `.pod(name)` 流暢建構目標

**回傳值：** `K8sExecutionContext`

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

建立本地執行內容。

`local(): ExecutionEngine`

**回傳值：** `ExecutionEngine` - 具備本地執行內容的新引擎

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

衍生一個具備新工作目錄的引擎。會相對於目前工作目錄解析 `~` 與相對路徑；不會變更 `engine` 本身。

`cd(path: string): ExecutionEngine`

**參數：**
- `path` - 目錄路徑，可為絕對路徑、相對路徑或以 `~` 開頭的路徑

**回傳值：** `ExecutionEngine` - 具備解析後工作目錄的新引擎

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

設定環境變數。

`env(variables: Record<string, string>): ExecutionEngine`

**參數：**
- `variables` - 環境變數物件

**回傳值：** `ExecutionEngine` - 具備環境變數的引擎

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

設定執行逾時時間。

`timeout(duration: number | string): ExecutionEngine`

**參數：**
- `duration` - 毫秒數，或持續時間字串，例如 `'30s'`、`'5m'`

**回傳值：** `ExecutionEngine` - 具備逾時設定的引擎

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

在並行數量上限內執行多個命令。這是一個**屬性**，而非可呼叫的方法 — 呼叫 `engine.parallel(...)` 會擲出例外；請改為呼叫其下的方法。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| 方法 | 結果 |
| --- | --- |
| `all(commands, options?)` | 成功的結果，若有命令失敗則拒絕（reject） |
| `settled(commands, options?)` | 依 `succeeded` 與 `failed` 分組的結果 |
| `race(commands)` | 第一個完成（settled）的命令 |
| `map(items, fn, options?)` | 映射命令產生的分組結果 |
| `filter(items, fn, options?)` | 命令執行成功的項目 |
| `some(commands, options?)` | 是否至少有一個命令執行成功 |
| `every(commands, options?)` | 是否所有命令皆執行成功 |

`ParallelOptions.maxConcurrent` 限制同時執行的命令數量（未設定表示不限制）。`ParallelResult` 會依結束代碼將命令分類至 `succeeded` 與 `failed` — 使用 `.nothrow()` 且以非零代碼結束的命令會進入 `failed`，並持有一個 `ExecutionResult`，而不會擲出例外。

**範例：**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

針對預設 `$` 引擎執行批次命令的常見情境，使用獨立匯出的 `parallel()` 函式會更簡潔：

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### 可執行檔查詢 {#executable-lookup}

`await $.which(name)` 會在選取的目標上回傳第一個符合的可執行檔路徑，或在查詢確認不存在時回傳 `null`。`await $.isCommandAvailable(name)` 使用相同的檢查邏輯並回傳布林值。兩者皆會傳播取消、逾時、驗證失敗與無法使用的傳輸錯誤；目標無法連線並不能證明其命令不存在。本地 Windows 環境會使用 `where.exe`；POSIX 目標則透過其 shell 確認 `which` 的結果。兩種情況下名稱皆作為字面參數傳遞；失敗的遠端傳輸絕不會被當成缺少可執行檔。

## ProcessPromise API {#processpromise-api}

由 `` $`cmd` `` 與 `.exec()` 回傳的可鏈式延遲（lazy）Promise。在被 await、疊代，或讀取 `.start()`/`.spawned`/`.child`/`.pid` 其中之一之前，不會實際執行任何動作。

### 屬性 {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` 在此**並非**屬性 — 它們是組態方法（`.stdout(stream)`，見下文），用於設定輸出目的地。若要讀取執行中命令的即時串流，請使用 `.child.stdout` / `.child.stderr`，或先 await `.spawned`。

### 精確 API 酬載 {#exact-api-payloads-1}

await `ProcessPromise` 時，請採用相同的[個別命令酬載原則](#exact-api-payloads)。其解析後的結果擁有擷取到的位元組；延遲 Promise 則負責設定執行與串流目的地。

### 方法 {#methods-1}

#### pipe() {#pipe}

將命令的輸出導向（pipe）其他地方 — 另一個命令、串流或函式。

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` 接受範本字面值、命令字串、`Command` 物件、另一個 `ProcessPromise`、`Transform` 或 `Writable` 串流、逐行處理函式 `(line: string) => void`，或條件函式 `(result: ExecutionResult) => Command | string | null`。

**範例：**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

不在非零結束代碼時擲出例外。

`nothrow(): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

抑制輸出。

`quiet(): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

在指定時間後使命令失敗。

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

附加一個 `AbortSignal`。中止時會終止處理程序；await 呼叫會以 `CommandError`（因訊號結束）拒絕，而非一般的 `AbortError`。

`signal(signal: AbortSignal): ProcessPromise`

**範例：**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

設定此執行的工作目錄。

`cwd(path: string): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

設定此執行的環境變數。

`env(variables: Record<string, string>): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

不進行 await 即開始執行。當您需要在命令結束前取得 `.child`/`.spawned`/`.pid` 時相當實用。

`start(): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

快取此單一命令的結果。鍵值由命令 + cwd + env + 目標組成，因此針對不同主機或容器執行的相同命令絕不會發生碰撞。

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

終止處理程序及其產生的所有子處理程序（整個處理程序樹，而不僅僅是直接子處理程序）。

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

不是方法 — 而是一個可寫入串流屬性。寫入內容會先緩衝，並在處理程序產生後轉送，因此無需先呼叫 `.start()`。

`readonly stdin: NodeJS.WritableStream`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

以字串陣列形式取得輸出行。

`lines(): Promise<string[]>`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

將修剪空白後的輸出剖析為 JSON。

`json<T = any>(): Promise<T>`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

以修剪空白後的字串形式取得輸出。

`text(): Promise<string>`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

以 `Buffer` 形式取得輸出。以這種方式呼叫 — 直接在尚未 await 的 `ProcessPromise` 上呼叫 — 會重新編碼已解碼的 `stdout` 字串，因此**不**適用於二進位輸出。若要取得命令寫入的確切位元組，請改在已 await 的 `ExecutionResult` 上呼叫 `.buffer()`：

`buffer(): Promise<Buffer>`

**範例：**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### 非同步疊代 {#async-iteration}

疊代會在取用端處理每一行時套用背壓（backpressure）。擷取的命令輸出仍受 `maxBuffer` 限制。除非要求 `.nothrow()`，否則會在所有輸出行皆傳遞完畢後回報正常的非零結束狀態。中斷迴圈會停止該命令並等待其完成；若無法確認清理完成，仍會拒絕而非回報停止成功。本地取消會在確認處理程序結束與輸出清理後，於結果與 `CommandError` 中記錄為 `aborted: true`。這與 Windows 上的一般失敗保持區別，因為在 Windows 上停止處理程序樹可能會在沒有 POSIX 訊號的情況下產生結束代碼 1。原生結束代碼與訊號維持不變；即使已中止命令的關閉處理常式以零結束，`ok` 仍為 false。

`ProcessPromise` 支援非同步疊代，會在資料到達時即時串流輸出行，而非等到命令結束 — 這是處理追蹤類（follow-style）命令的理想工具：

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## 執行結果 {#execution-result}

已 await 的 `ProcessPromise`（或 `execute()`）所解析回傳的結果物件。

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## 錯誤處理 {#error-handling}

### ExecutionError 與 CommandError {#executionerror-and-commanderror}

`ExecutionError` 是執行與配接器失敗的基底類別。它帶有穩定的 `kind: FailureKind` 與 `recoverable` getter，讓您可以根據失敗*原因*而非訊息文字來進行分支處理。

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` 是當命令以非零代碼結束時實際擲出的錯誤 — 它擴充了 `ExecutionError` 並新增大多數呼叫端會用到的欄位：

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
    console.log('Stderr:', error.stderr);
  }
}
```

請參閱[型別](./types.md)以取得完整的 `FailureKind` 清單與其他錯誤類別（`TimeoutError`、`MaxBufferExceededError`、`RetryError`、`AdapterError`、`ConnectionError`、`DockerError`、`KubernetesError`）。

## 進階功能 {#advanced-features}

### 連線池管理 {#connection-pooling}

SSH 連線會針對每個配接器進行池化並自動重複使用。若要微調連線池，請直接組態 SSH 配接器：

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### 串流處理 {#stream-processing}

透過非同步疊代器在輸出到達時即時處理 — 而非使用會等待命令結束才回傳陣列的 `.lines()`：

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

若要對即時串流進行更底層的存取，請在命令啟動後使用 `.child`：

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### 中止訊號 {#abort-signal}

取消長時間執行的作業。命令會因產生的訊號而終止，因此拒絕結果為 `CommandError`，而非一般的 `AbortError`：

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## 效能特性 {#performance-characteristics}

命令建構採用延遲機制。衍生引擎會共用配接器執行個體與 SSH 連線池。`maxBuffer` 限制擷取的輸出大小，而 `parallel` 則提供並行數量限制。請使用您的應用程式實際採用的已建置套件、目標 shell 與傳輸方式來測量執行開銷。連線延遲與子處理程序記憶體用量取決於該環境。

## 相關文件 {#related-documentation}

- [Process Promise](./process-promise.md) - 詳細的 ProcessPromise API
- [型別](./types.md) - TypeScript 型別定義
- [組態](../configuration/overview.md) - 組態系統
- [命令](../commands/overview.md) - 命令參考
- [範例](../scripting/basics/command-execution.md) - 使用範例
