---
sidebar_label: "概觀"
title: "通用執行引擎"
description: "Xec 通用命令執行引擎的架構與原理"
slug: "/zh-tw/docs/core/execution-engine/overview"
locale: "zh-tw"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# 通用執行引擎 {#universal-execution-engine}

執行引擎（`ExecutionEngine`）是 Xec 系統的核心，為各種不同環境提供統一的命令執行能力。它提供單一的通用 API，讓您操作本地端行程、SSH 連線、Docker 容器以及 Kubernetes Pod。

## 核心概念 {#core-concepts}

### 通用執行 {#universal-execution}

引擎會抽象化各環境的實作細節，讓同一份程式碼能夠跨不同的目標系統運作：

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### 引擎架構 {#engine-architecture}

引擎會解析範本字面值（template literal）、組建並跳脫命令，然後將其路由至目標環境對應的轉接器（adapter）：

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## 命令生命週期 {#command-lifecycle}

### 1. 命令組建 {#1-command-building}

命令透過範本字面值組建，並具備自動跳脫機制：

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. 情境組態 {#2-context-configuration}

為命令注入執行情境：

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. 轉接器選擇 {#3-adapter-selection}

引擎會自動選擇合適的轉接器：

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. 執行與結果處理 {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## ProcessPromise API {#processpromise-api}

`ProcessPromise` 是一個擴充的 Promise，提供額外方法以控制命令執行：

### 串流管理 {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### 錯誤處理 {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### 執行控制 {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### 結果轉換 {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## 管線串接 {#piping}

引擎支援類似 Unix 的管線（pipe）：

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## 平行執行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## 事件與監控 {#events-and-monitoring}

引擎提供用於監控的事件系統：

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## 結果快取 {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## 情境式執行 {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## 命令範本 {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## 公用程式與輔助函式 {#utilities-and-helpers}

### 暫存檔案 {#temporary-files}

`$.withTempDir` 會建立一個新的私有目錄（在 POSIX 上權限為 `0700`），並在回呼完成時（包括擲出例外時）將其清理乾淨。可使用 `dir` 選項指定父目錄，並用 `prefix` 命名該目錄。

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### 輔助函式 {#helper-functions}

套件匯出的獨立輔助函式：

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### 檔案傳輸 {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### 互動式提示 {#interactive-prompts}

互動式提示並不屬於 `@xec-sh/core`——它們位於獨立的 TUI／CLI 元件套件 `@xec-sh/kit` 中：

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## 錯誤處理 {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## 執行時期支援 {#runtime-support}

`@xec-sh/core` 可在 Node.js 20+、Bun 與 Deno 上以相同 API 執行。本地端轉接器使用各執行時期共通的 `node:child_process` API，共用同一套取消、串流與清理實作。匯入此套件時只會載入 Node 內建模組——SSH、Docker 與 Kubernetes 轉接器則會在首次使用時才延遲載入（lazy load）。

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## 效能與最佳化 {#performance-and-optimizations}

### 連線池 {#connection-pooling}

SSH 與其他轉接器會自動管理連線池：

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### 延遲初始化 {#lazy-initialization}

轉接器僅在首次使用時才會建立：

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### 串流處理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## 安全性 {#security}

### 自動跳脫 {#automatic-escaping}

所有範本字面值中的插值都會自動跳脫——每個插值都會成為剛好一個 shell 參數：

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

切勿在範本內自己替插值加上引號（`` $`mysql -e "... ${userInput} ..."` ``）。Xec 是針對沒有外層引號的位置進行跳脫；將該已跳脫的值拼接在您自己寫的引號內，會讓它脫離原先跳脫時所假設的語境，只要值裡面包含 `"` 就可能提前關閉引號並觸及 shell——請改為如上方範例那樣，將整個參數建構成單一插值。

### 敏感資料遮罩 {#sensitive-data-masking}

每個轉接器預設皆啟用遮罩功能：符合內建樣式的密碼、權杖（token）與金鑰會在事件與錯誤訊息中替換為 `[REDACTED]`。此功能可依轉接器個別組態：

每條內建規則都會宣告遮罩後應保留的結構，因此憑證周圍的格式得以留存——會呈現為 `PGPASSWORD=[REDACTED]` 與 `postgres://user:[REDACTED]@host/db`，而非光禿禿的 `[REDACTED]`，也不會像以前那樣變成連 `:` 和 `@` 都被吃掉的 `postgres://user[REDACTED]host`。您自行提供的樣式若未宣告結構，則會從比對結果推斷應保留的結構。

一個名稱是否被視為機密，取決於其大小寫。任何包含 `PASSWORD`、`TOKEN`、`KEY`、`SECRET`、`PWD` 或 `APIKEY` 的**全大寫**識別字都會被遮罩——例如 `PGPASSWORD`、`APIKEY`、`DB_PASSWORD`、`GOOGLE_API_KEY`——因為全大寫識別字通常就是環境變數。而**小寫**名稱則必須是複合詞：`db_password` 與 `stripe_api_key` 會被遮罩，但 `monkey=banana` 與 `whiskey=irish` 不會，因為包含「key」的小寫單字通常只是普通英文單字。

大寫規則的代價是像 `MONKEY=` 這樣的寫法也會中標，但實務上幾乎不會有人這樣寫。無論哪一側規則抓得不準，代價都很真實：太寬鬆會改寫所有輸出正常文字的命令，太嚴格則會漏掉最常見的機密命名方式。

組態會在每次使用時即時讀取，因此透過 `updateConfig` 修改 `sensitiveDataMasking` 會從下一個受遮罩的字串開始生效。

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### 您已知的機密值 {#values-you-already-know}

樣式是透過外觀來辨識憑證。當對文字內容一無所知時，這是最好的猜測方式，但就像所有猜測一樣仍可能有漏網之魚：單獨占滿一行、旁邊沒有鍵名的密碼，看起來就與一般輸出毫無二致。

當您手邊已經取得機密值本身——例如從機密儲存區讀出、由使用者輸入或解密後取得——呼叫 `registerSecret` 即可登錄該值，從那一刻起，該行程中的每一個遮罩器都會依內容本身精準遮罩它：

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

此登錄表為行程全域且僅支援附加（append-only）。它的保證是該字串絕不會出現在此行程輸出的任何內容中——包括從從未聽過機密儲存區的轉接器深處擲出的訊息——而且不會移除已登錄的值，因為只要有一段停止遮罩的空窗期，就可能成為資料外洩的破口。

長度小於四個字元的值會被拒絕，且 `registerSecret` 會回傳 `false` 以便您得知：遮罩採用字面替換，若允許登錄 `"ok"` 就會改寫每個串流中的每一個 `ok`。在未登錄任何機密值時，這項檢查的成本僅為一次屬性讀取。

## 與 async/await 整合 {#integration-with-asyncawait}

此引擎與 async/await 及 Promise API 完全相容：

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## 可擴充性 {#extensibility}

### 註冊轉接器 {#registering-adapters}

`$.registerAdapter(name, adapter)` 確實存在，但目前無法在外部自行撰寫轉接器：所有轉接器都繼承自抽象類別 `BaseAdapter`，而該類別並未從 `@xec-sh/core` 匯出，且依賴數個僅供內部使用的類別（`StreamHandler`、`ProgressReporter` 以及遮罩串流過濾器）。目前沒有受支援的方式可在套件外部實作自訂轉接器——`registerAdapter` 是為了讓四個內建轉接器自行註冊而存在，而非公開的擴充點。

### 事件監聽器 {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## 使用範例 {#usage-examples}

### CI/CD 管線 {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### 資料處理 {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### 系統監控 {#system-monitoring}

`$.parallel.map()` 會為每個項目建構一個命令，並在並行上限下執行——它的回呼必須回傳 `string`、`Command` 或 `ProcessPromise`，不能是任意計算值，且該方法本身會解析為 `ParallelResult`，而非您回呼回傳值的陣列。若要為每台伺服器收集數個不同指標並彙整為每台伺服器一個物件，改用一般的並行 map 模式即可：

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## 結語 {#conclusion}

ExecutionEngine 為跨越各種環境的命令執行提供了強大且具彈性的 API。其核心優勢包括：

- **通用性**：所有環境皆採用單一 API
- **安全性**：自動跳脫與敏感資料遮罩
- **效能**：連線池與結果快取
- **便利性**：直覺的 API 並支援現代 JavaScript 特性
- **可擴充性**：轉接器與事件系統架構

該引擎是建構複雜自動化系統、CI/CD 管線與基礎設施管理工具的堅實基礎。
