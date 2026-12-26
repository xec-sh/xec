---
title: "錯誤處理模式"
description: "正式環境指令碼的錯誤處理模式"
slug: "/zh-tw/docs/scripting/patterns/error-handling"
locale: "zh-tw"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# 錯誤處理模式 {#error-handling-patterns}

健全的錯誤處理對於正式環境指令碼至關重要。本指南涵蓋 Xec 指令碼的完整錯誤處理模式，從基礎的 try-catch 到進階的復原策略。

## 基礎錯誤處理 {#basic-error-handling}

### Try-Catch 模式 {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### 非擲出例外命令 {#non-throwing-commands}

使用 `.nothrow()` 以防止擲出例外並手動處理錯誤：

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

唯有當命令以零結束且未被訊號終止時，`result.ok` 才會是 `true`；當其為 `false` 時，`result.cause` 會提供簡短的原因（`exitCode: 1` 或 `signal: SIGTERM`）。

## 錯誤復原模式 {#error-recovery-patterns}

### 指數退避重試 {#retry-with-exponential-backoff}

在每次嘗試中建立一個全新的命令。僅重試可安全重複執行的副作用操作。

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

變更操作後的傳輸失敗可能會留下未知的結果。在重複該變更操作之前，請先驗證產生的狀態。

### 斷路器模式 {#circuit-breaker-pattern}

長期執行的呼叫端可以在連續失敗後停止受理工作，並在冷卻期過後探測復原狀況。請將該狀態保留在擁有該行為的服務中，並記錄受影響的目標。Xec 為已受理的命令提供執行與取消機制。短期執行的指令碼則可在第一個先決條件失敗時直接停止。

### 回退策略 {#fallback-strategy}

替代端點必須滿足相同的讀取合約。若兩個來源皆未成功，請同時保留兩者的失敗原因。

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## 結構化錯誤類型 {#structured-error-types}

### 自訂錯誤類別 {#custom-error-classes}

在保留原始原因（cause）的同時，加入領域內容資訊。

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## 錯誤內容與日誌記錄 {#error-context-and-logging}

### 內容錯誤包裝 {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### 結構化日誌記錄 {#structured-logging}

將錯誤寫入診斷資訊時，請使用共享的清理工具（sanitizer）。

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## 優雅降級 {#graceful-degradation}

### 功能旗標 {#feature-flags}

在派發前先檢查選用的先決條件。將刻意跳過的能力記錄在結果中。必要的先決條件若失敗，則應使整個操作失敗。

### 部分成功處理 {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## 清理與資源管理 {#cleanup-and-resource-management}

### Finally 區塊 {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### 具錯誤復原機制的資源池 {#resource-pool-with-error-recovery}

SSH 配接器擁有其連線池。請重複使用引擎與穩定的目標選項，並在擁有的應用程式結束時 `await` 其處置（disposal）完成。命令結果僅是執行資料，本身不帶有釋放資源的方法。

## 錯誤彙總 {#error-aggregation}

### 收集多個錯誤 {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## 完整錯誤處理範例 {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
