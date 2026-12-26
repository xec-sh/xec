---
title: "錯誤處理"
description: "錯誤型別、結束代碼說明與失敗分類"
slug: "/zh-tw/docs/core/execution-engine/features/error-handling"
locale: "zh-tw"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# 錯誤處理 {#error-handling}

請使用已完成的命令結果來判斷結束代碼，並使用經過分類的錯誤來處理導致無法取得可靠結果的失敗。重試操作是另一項獨立的決策：遺失回應並不證明其遠端效果未發生。

## 概覽 {#overview}

錯誤處理（`packages/core/src/core/error.ts`）提供：

- **Result 模式**，用於明確的錯誤處理
- **穩定的失敗分類**（`kind`），供程式邏輯分支判斷，不受錯誤訊息文字變更影響
- **自動重試邏輯**，支援指數退避（exponential backoff）
- **跨配接器的錯誤內容保留**
- **優雅降級**策略
- **事件驅動的日誌記錄**與復原

## Result 模式 {#result-pattern}

### 基本用法 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Result 型別定義 {#result-type-definition}

從 `@xec-sh/core` 匯入 `ExecutionResult`。其 `ok`、`exitCode`、`signal` 與 `cause` 描述完成狀態。`stdout`、`stderr`、`stdall` 與 `buffer()` 提供擷取到的輸出。中繼資料（Metadata）包含 `command`、`duration`、`startedAt`、`finishedAt`、`adapter`、`host` 與 `container`。`throwIfFailed()` 會將失敗的已完成結果轉換為 `CommandError`。

在 Xec 0.13.0 中，`.nothrow()` 僅會改變已完成但未成功結果的處理方式。輸入解析、驗證、行程產生（spawn）、取消與未知結果錯誤仍會維持拋出拒絕（rejection），包含透過 `.text()` 與 `.cache()` 呼叫時也是如此。遭拒絕或不確定的嘗試不會被快取為已完成結果；當明確使用 `.nothrow()` 時，已完成的非零結束結果則可被快取。配接器在取消後若確認程序已終止，可能會回報帶有該訊號或 `aborted` 證據的結果。配接器必須確立該終止狀態，而非從捕獲的錯誤中推斷。

已發布的 0.12.0 版本存在一個缺陷，可能會在 `.nothrow()` 下將這些失敗轉換為合成的結束代碼 1。切勿將該合成值視為遠端已完成的證據或重試的授權；在升級至已修正的版本前，請使用預設的拋出錯誤路徑。

## 錯誤類別 {#error-classes}

`CommandError`、`ConnectionError`、`TimeoutError`、`AdapterError`、`DockerError`、`KubernetesError` 與 `MaxBufferExceededError` 皆繼承自 `ExecutionError`。其 `code` 識別錯誤型別，`kind` 將失敗分類，而 `details` 包含配接器專屬的內容。

`RetryError` 繼承自 `Error` 並記錄所有嘗試過的結果。請使用公開的類別進行 `instanceof` 檢查。

### 處理特定錯誤 {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### 失敗的原因分析 {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

失敗分類包括 `command-failed`、`outcome-unknown`、`timeout`、`connection-lost`、`connection-refused`、`authentication`、`not-found`、`permission-denied`、`invalid-usage`、`host-key-mismatch` 與 `unknown`。`recoverable` 用於識別在建立新傳輸連線後可能成功的連線失敗。應用程式仍必須另外確認重複執行該操作是否安全。

## 重試邏輯 {#retry-logic}

### 自動重試 {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

用盡所有嘗試次數會拋出 `RetryError`，其中包含 `attempts`、`lastResult` 以及每一次中間嘗試的 `results`：

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

相同的選項也能作為鏈式呼叫使用，套用於透過衍生引擎執行的每個命令——當您不想在每次呼叫時都單獨包裝 `retry(() => ...)` 時特別實用：

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### 條件式重試 {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

此範例針對指定的 curl 連線失敗重試唯讀的健康狀態探測。屬於 `CommandError` 以外的傳輸錯誤會立即向外傳播。

### 退避策略 {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` 會提供固定延遲。`maxRetries` 不包含最初的第一次嘗試。相同的核心選項也可透過 `$.retry(options)` 使用。

## 錯誤內容 {#error-context}

### 從結果或錯誤讀取內容 {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

`ExecutionError` 所掌握關於失敗的所有資訊都在 `.details` 中——其結構取決於錯誤類別。`CommandError.details` 包含 `exitCode`、`signal`、`stdout`、`stderr`、`duration` 與 `callSite`；`ConnectionError.details` 則包含 `host` 與 `originalError`。

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### 新增自訂內容 {#adding-custom-context}

目前沒有內建方法可將任意自訂內容（例如部署名稱、服務版本）附加到拋出的錯誤上。請改用標準的 `cause` 鏈：

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## 錯誤復原 {#error-recovery}

### 備援鏈 {#fallback-chains}

僅對資料一致性允許替換的讀取操作定義替代目標。失敗的部署或遷移需要檢查原始目標的狀態。回報操作無法使用時，請保留原始錯誤。Xec 會揭露失敗分類，讓應用程式能夠做出這項決策。

### 斷路器模式 {#circuit-breaker-pattern}

斷路器（Circuit breaker）屬於呼叫端服務原則的一部分。當工作流程需要時，請明確定義失敗閾值、冷卻時間、唯讀復原探測以及共享狀態。Xec 會為該原則提供經過分類的失敗與執行事件。其 SSH 連線池則會獨立管理傳輸層的重用。

## 逾時處理 {#timeout-handling}

### 命令逾時 {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` 接收一個時間長度與一個可選的訊號——沒有獨立的寬限期（grace-period）選項來在該訊號無法停止行程時強制終止它。

已確認的本機逾時可能會產生 `TimeoutError`。在遠端派發之後，達到期限反而可能產生 `ExecutionOutcomeUnknownError`，因為未收到任何完成確認。請依據實際證據同時處理 `timeout` 與 `outcome-unknown`；僅檢查 `timeout` 會遺漏不確定的遠端操作。僅憑逾時或通道關閉本身並不能證明遠端行程已終止。

### 級聯逾時 {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## 驗證與斷言 {#validation-and-assertions}

### 輸入驗證 {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

請在執行前驗證操作與其參數。樣板插值會跳脫參數值，但僅檢查命令字串是否包含少數禁用子字串，並無法保證整個 shell 程式的安全性。

### 輸出斷言 {#output-assertions}

`ProcessPromise` 上沒有內建的 `.assert()`——請直接檢查結果：

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## 錯誤彙總 {#error-aggregation}

### 並行錯誤處理 {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### 錯誤摘要 {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## 日誌記錄與除錯 {#logging-and-debugging}

### 錯誤日誌記錄 {#error-logging}

`command:complete` 會回報由配接器傳回的結果。因此，搭配 `.nothrow()` 且完成並以非零代碼結束的命令會觸發該事件。而在預設的拋出錯誤原則下，相同的結束狀況會成為 `CommandError` 並與傳輸及執行錯誤一同進入 `command:error`。請保持結果觀察者與拒絕觀察者和命令採用的原則一致：

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### 錯誤遙測 {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## 最佳實務 {#best-practices}

### 建議做法 ✅ {#dos-}

對實際失敗進行分類、保留原因（cause）、限制重試次數與期限，並在遠端結果未知後檢查狀態。在診斷資訊中，務必讓驗證錯誤、授權失敗與已完成的非零結束保持清楚區分。

### 避免做法 ❌ {#donts-}

避免僅因為連線屬於可復原類別就重試帶有副作用的操作、吞掉失敗結果，或在變更結果不確定的情況下切換目標。請將操作與目標資訊連同原始錯誤一併回報。

## 實作細節 {#implementation-details}

錯誤處理實作於以下位置：
- `packages/core/src/types/result.ts` - `ExecutionResult` 型別定義
- `packages/core/src/core/result.ts` - `ExecutionResult` 實作
- `packages/core/src/core/error.ts` - 錯誤類別與 `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - `FailureKind` 分類
- `packages/core/src/utils/retry-adapter.ts` - 重試邏輯實作

## 另請參閱 {#see-also}

- [執行 API](/zh-tw/docs/core/execution-engine/api/execution-api)
- [連線池](/zh-tw/docs/core/execution-engine/features/connection-pooling)
- [效能最佳化](/zh-tw/docs/core/execution-engine/performance/optimization)
- [除錯指南](/zh-tw/docs/guides/development/debugging)
