---
sidebar_label: "概念"
title: "配接器概念"
description: "跨 Xec 環境共享的執行、生命週期與結果"
slug: "/zh-tw/docs/core/execution-engine/adapters/concept"
locale: "zh-tw"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# 配接器概念 {#adapter-concept}

配接器（Adapter）負責將執行引擎連接至特定環境。命令會保留共通的結果、取消與診斷合約，而每個配接器則各自擁有其目標所需的傳輸機制與處理程序生命週期。

## 配接器系統架構 {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## 基礎配接器類別 {#base-adapter-class}

`BaseAdapter` 是由各具體配接器共享的內部實作。它負責合併命令預設值、建立結果、遮罩診斷資訊並提供串流處理。公開套件會匯出引擎與具體配接器類別。一般命令執行請直接設定引擎即可。

### 配接器組態 {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## 執行生命週期 {#execution-lifecycle}

### 1. 配接器選擇 {#1-adapter-selection}

使用目標 API 或命令的具型別配接器選項來選擇環境。一般的 `$` 命令會使用本地配接器。

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. 命令準備 {#2-command-preparation}

個別命令的值會覆寫預設值。組態設定方法會回傳套用所要求設定的目標，並保留共享的配接器資源。

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. 執行 {#3-execution}

引擎會帶著命令、引數與執行選項呼叫選定的配接器。對於本地可執行檔，`shell: false` 會將引數保留為各自獨立的值。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. 結果處理 {#4-result-processing}

每個已完成的命令都會回傳 `ExecutionResult`。其 `ok` 屬性會同時考量結束代碼與終止訊號。

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## 配接器類型 {#adapter-types}

### LocalAdapter {#localadapter}

本地配接器擁有作業系統處理程序及其標準串流。

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH 目標支援連線重複使用、已驗證的主機身分、檔案傳輸與通道（tunnel）。應用程式應將憑證與主機驗證原則繫結至其組態設定的目標。

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

容器目標會在現有的容器內執行命令。流暢的（fluent）Docker API 亦提供服務生命週期與映像檔建置操作。

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

將叢集內容（context）與命名空間（namespace）連同 Pod 一併固定下來。Pod 操作會在命令、日誌、檔案複製與連接埠轉發之間共享該目標。

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### 遠端 Docker（透過 SSH 組合） {#remote-docker-via-ssh-composition}

透過遠端主機的 SSH 目標在該主機上執行 Docker 命令。

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## 共通配接器能力 {#common-adapter-capabilities}

### 串流處理 {#stream-processing}

在啟動命令之前附加輸出回呼函式。該 Promise 仍可被 `await`，並保留最終的執行結果。

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### 敏感資料遮罩 {#sensitive-data-masking}

註冊可能出現在未標記輸出中的憑證。共享邊界會在診斷資訊中使用已註冊的值與可識別的憑證模式進行遮罩。

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### 逾時處理 {#timeout-handling}

配接器擁有命令期限、取消與終止回報的主控權。

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 配接器事件 {#adapter-events}

在引擎上訂閱具型別的事件。

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## 建立您自己的配接器 {#creating-your-own-adapter}

公開的 `registerAdapter` 方法接受引擎的配接器合約。`BaseAdapter` 目前仍為內部實作，因此第三方實作需要待公開擴充合約就緒後，才能繼承其受保護（protected）的行為。對於具備命令列用戶端的目標，請使用現有的本地或 SSH 執行路徑。新的套件內建配接器必須透過共通實作來保留取消機制、精確的命令結果、憑證遮罩與自有資源清理。

## 資源管理 {#resource-management}

### 連線池 {#connection-pools}

單一 SSH 配接器擁有其連線池。針對相容主機、帳號與憑證設定的命令會重複使用該連線池。請在建立引擎時設定其上限。

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### 延遲初始化 {#lazy-initialization}

建立目標內容（target context）僅是描述操作的目的地。其連線會在命令或目標操作啟動時才取得。請先 `await` 所有工作，然後處置（dispose）擁有的引擎，讓其傳輸資源能夠關閉。

## 錯誤處理 {#error-handling}

### 錯誤類型 {#error-types}

在復原決策中使用匯出的錯誤類別與 `ExecutionError.kind`。當執行開始後連線中斷時，遠端操作可能會處於未知結果狀態。

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 處理策略 {#handling-strategies}

唯讀的就緒檢查命令可以使用共享的有界重試 API。在決定再次嘗試變更狀態的操作之前，請先驗證其持久結果（durable outcome）。

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## 效能 {#performance}

### 配接器指標 {#adapter-metrics}

從引擎事件收集命令量測數據，並從 SSH 指標事件收集連線池量測數據。

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### 最佳化 {#optimizations}

重複使用引擎、依據可用資源限制平行度，並將輸出控制在宣告的緩衝區上限內。僅在重複使用符合應用程式狀態與新鮮度需求時才進行快取。

## 總結 {#conclusion}

共通執行合約讓應用程式能選擇其執行環境，同時保留具型別的結果、生命週期所有權與診斷資訊。透過該合約組合操作，並將應用程式專屬的復原邏輯保留在應用程式邊界層。
