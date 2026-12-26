---
title: "API 參考"
description: "Xec 核心與 CLI 套件的完整 API 參考文件"
slug: "/zh-tw/docs/api"
locale: "zh-tw"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# API 參考 {#api-reference}

## 概述 {#overview}

Xec 生態系統的完整 API 參考文件，涵蓋核心執行引擎（`@xec-sh/core`）與 CLI（`@xec-sh/cli`）套件。

## 套件結構 {#package-structure}

### @xec-sh/core {#xec-shcore}
核心執行引擎，提供跨環境的通用指令執行能力。

- [執行引擎 API](./execution-engine.md) - 主要執行介面
- [Process Promise API](./process-promise.md) - 指令執行結果
- [型別參考](./types.md) - TypeScript 型別定義

### @xec-sh/ssh {#xec-shssh}
SSH 通訊協定、主機金鑰信任、連線、通道、SFTP 與通道轉發（tunnels）。核心引擎使用此套件作為其 SSH 配接器；當您需要直接操作連線或通道而非指令編排時，可直接匯入此套件。

- [SSH 概述](../ssh/overview.md) - 連線所有權與範例
- [安全性](../ssh/security.md) - 信任機制、密碼學與限制
- [與 ssh2 的比較](../ssh/comparison.md) - 範疇與 API 差異

### @xec-sh/ops {#xec-shops}
CLI 所封裝的維運函式庫——包含部署、管線、工作流程、健康檢查、目標探索與密鑰管理。

- [維運模組](../ops/index.md) - 概述與進入點
- [部署](../ops/deploy.md)、[管線](../ops/pipeline.md)、[工作流程](../ops/workflow.md)
- [健康檢查](../ops/health.md)、[目標探索](../ops/discovery.md)、[密鑰管理](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Xec 的命令列介面。

- [指令系統](../commands/overview.md) - 指令系統概述
- [CLI 參考](../commands/cli-reference.md) - 完整 CLI 參考
- [組態管理](../configuration/overview.md) - 組態管理說明

### @xec-sh/loader {#xec-shloader}
指令碼載入器：包含 TypeScript 轉換、模組解析器、REPL 與監看模式（watch mode）。透過 `xec run` 使用；亦可直接匯入。

- [第一個指令碼](../scripting/basics/first-script.md) - 執行指令碼
- [TypeScript 設定](../scripting/basics/typescript-setup.md) - 全域物件的型別定義

### @xec-sh/kit {#xec-shkit}
終端機 UI：提示輸入、旋轉指示器、表格、進度條與色彩。在指令碼中可透過 `kit` 全域物件使用。

- [Kit](../kit/index.md) - 元件與用法

### @xec-sh/testing {#xec-shtesting}
測試公用程式——Docker 測試裝置管理、kind 叢集與 SSH 輔助工具。無執行階段相依性；僅供測試套件使用。

請參閱[架構](../introduction/architecture.md)以了解各套件間的相依關係。

## 核心匯出項目 {#core-exports}

### 主要函式（`$`） {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` 接受 `[user@]host[:port]` 格式的字串或選項物件（`Omit<SSHAdapterOptions, 'type'>`）。`$.k8s()` 接受 `[namespace/]pod[:container]` 格式的字串或選項物件（`Omit<KubernetesAdapterOptions, 'type'>`）。`$.docker()` 可接受容器名稱字串、選項物件，或不傳入任何引數以回傳流暢式 Docker API（fluent Docker API），而非綁定特定目標的引擎。

### 程式化執行 {#programmatic-execution}

`$.run` 與 `$.raw` 為標籤樣板函式（tagged templates）。將它們當作一般函式呼叫（例如 `$.run('echo hello')`）會在執行前遭到拒絕。對於受信任的指令文字請使用 `$.exec()`，若要明確指定可執行檔與引數則請使用 `Command` 物件。

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### 型別定義 {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## 快速參考 {#quick-reference}

### 執行方法 {#execution-methods}

| 方法 | 說明 | 回傳值 |
|--------|-------------|---------|
| `` $`command` `` | 樣板字面值執行 | `ProcessPromise` |
| `$.execute(command)` | 執行 `Command` 物件 | `Promise<ExecutionResult>` |
| `$.ssh(target)` | SSH 執行內容（字串簡寫或選項物件） | `SSHExecutionContext` |
| `$.docker(container)` | Docker 執行內容（容器名稱字串或選項物件） | `ExecutionEngine` |
| `$.docker()` | 流暢式 Docker API | `DockerFluentAPI` |
| `$.k8s(target?)` | Kubernetes 執行內容（字串簡寫、選項物件或空參數） | `K8sExecutionContext` |
| `$.local()` | 本機執行內容 | `ExecutionEngine` |
| `$.with(config)` | 合併組態後的衍生引擎 | `ExecutionEngine` |

### ProcessPromise 方法 {#processpromise-methods}

| 方法 | 說明 | 回傳值 |
|--------|-------------|---------|
| `.pipe(target)` | 將輸出管線傳輸至指令、串流或函式 | `ProcessPromise` |
| `.nothrow()` | 非零結束代碼時不擲出例外 | `ProcessPromise` |
| `.quiet()` | 抑制輸出 | `ProcessPromise` |
| `.timeout(ms, signal?)` | 設定逾時時間 | `ProcessPromise` |
| `.signal(abortSignal)` | 附加 AbortSignal | `ProcessPromise` |
| `.cwd(path)` | 設定工作目錄 | `ProcessPromise` |
| `.env(vars)` | 設定環境變數 | `ProcessPromise` |
| `.shell(shell)` | 選擇 Shell（字串或布林值） | `ProcessPromise` |
| `.interactive()` | 為互動式指令繼承標準輸入輸出（stdio） | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | 重新導向輸出串流 | `ProcessPromise` |
| `.cache(options?)` | 快取執行結果 | `ProcessPromise` |
| `.kill(signal?)` | 終止行程 | `void` |
| `.text()` | 取得去除頭尾空白的文字輸出 | `Promise<string>` |
| `.json()` | 解析 JSON 輸出 | `Promise<T>` |
| `.lines()` | 取得逐行輸出陣列 | `Promise<string[]>` |
| `.buffer()` | 從文字重新編碼後取得 `Buffer` 輸出 | `Promise<Buffer>` |

`stdin` 是屬性（`NodeJS.WritableStream`），而非方法。`ProcessPromise` 同時也是非同步可疊代物件（async-iterable），會在行資料抵達時即時串流輸出，而不必等待指令結束：`for await (const line of $`cmd`)`。`ProcessPromise.buffer()` 會將已解碼的 `stdout` 字串重新編碼，因此不適用於二進位輸出；若要取得指令寫入的精確位元組，請改為在已等待完成的 `ExecutionResult` 上呼叫 `.buffer()`（即 `(await $`cmd`).buffer()`）。

### 配接器選項型別 {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Command 物件 {#command-object}

`$.execute()` 接受一個 `Command` 物件：

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## 錯誤處理 {#error-handling}

### 錯誤型別 {#error-types}

由 `@xec-sh/core` 匯出的錯誤類別如下：

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### 失敗原因分類 {#why-a-failure-failed}

每個 `ExecutionError` 都帶有 `kind`（穩定且可由機器判讀的分類）與 `recoverable` 旗標。請依據這些屬性進行分支判斷，而非依賴錯誤訊息文字，因為訊息文字會隨著版本與工具而變動。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` 的值為以下之一：`command-failed`、`outcome-unknown`、`timeout`、`connection-lost`、`connection-refused`、`authentication`、`not-found`、`permission-denied`、`invalid-usage`、`host-key-mismatch` 或 `unknown`。只有 `connection-lost` 與 `connection-refused` 會回報為 `recoverable`——重試被拒絕的憑證或不存在的容器只會讓錯誤重複發生；而當主機金鑰與已記錄的金鑰不再相符時，絕不應自動重試，因為對端點可能是冒充者。

`classifyFailure(error)` 會將相同的分類規則套用至任何擲出的值，包含您自行呼叫外部工具時所取得的原始 stderr 字串。

### 結果模式 {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## 進階用法 {#advanced-usage}

### SSH 連線重用 {#ssh-connection-reuse}

SSH 配接器會自動進行連線集區管理（connection pooling）——對同一主機重複執行指令會重用同一條連線，無需另外管理集區物件：

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### 串流處理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### 平行執行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` 會同時執行所有指令。`parallel()` 則增加了並行數上限，並依結束代碼將指令分類至 `succeeded` 與 `failed`，因此經由 `.nothrow()` 處理的失敗會以 `ExecutionResult` 形式落在 `failed` 中，而不會讓整個批次執行遭到拒絕：

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## 相關文件 {#related-documentation}

- [執行引擎 API](./execution-engine.md) - 詳細引擎 API
- [Process Promise API](./process-promise.md) - Promise 鏈結 API
- [型別參考](./types.md) - TypeScript 定義
- [組態管理](../configuration/overview.md) - 組態系統
- [指令系統](../commands/overview.md) - 指令參考
- [範例](../scripting/basics/first-script.md) - 使用範例
