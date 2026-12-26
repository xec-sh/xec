---
sidebar_position: 2
title: "錯誤處理"
description: "分類指令失敗、保留執行結果並驗證復原"
slug: "/zh-tw/docs/guides/advanced/error-handling"
locale: "zh-tw"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# 錯誤處理 {#error-handling}

## 問題 {#problem}

指令可能在啟動前失敗、以錯誤狀態結束、逾時，或在改變遠端狀態後斷開連線。請記錄觀察到的結果，並讓應用程式決定哪些操作可以安全地重複執行。

CLI 診斷資訊會保留巢狀的 `Error.cause` 說明以及來自 `AggregateError` 的平行失敗。文字輸出無需開啟詳細模式即可顯示這些資訊；JSON 與 YAML 輸出則包含 `causes` 陣列。兩者皆採用相同的憑證遮罩機制。循環參照會被去除重複；當省略超過 32 個原因項目時，系統會明確回報此上限。

## 先決條件 {#prerequisites}

- Xec CLI 與其公開套件
- JavaScript Promise 與 `async`/`await`
- 針對部署作業的應用程式專屬健康檢查與復原程序

## 解決方案 {#solution}

### 步驟 1：基本錯誤處理 {#step-1-basic-error-handling}

Xec 預設會在非零結束代碼時拒絕（reject）。`CommandError` 會公開失敗指令的執行結果。`ExecutionError.kind` 亦會分類傳輸與生命週期失敗。

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

針對預期的非零結束代碼，請明確檢查結果。即使使用 `.nothrow()`，傳輸失敗仍然會拒絕。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### 步驟 2：錯誤脈絡與資訊補充 {#step-2-error-context-and-enrichment}

請將原始錯誤附加為 `cause`。結構化脈絡應僅限於操作人員所需的欄位，例如操作名稱與目標識別碼。

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

`cause` 會保留 Xec 的錯誤型別與已分類的執行結果。請避免序列化整個組態或環境變數，因為其中可能包含憑證。

### 步驟 3：遠端執行錯誤處理 {#step-3-remote-execution-error-handling}

請使用指令自身的逾時設定與共用的 `parallel` 輔助函式。結果會保留輸入順序，包含在指令完成前傳回的錯誤。

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

發生 `outcome-unknown` 失敗時，必須先讀取遠端應用程式的持久狀態（durable state），再決定是否重試變更操作。單憑連線錯誤本身無法確定遠端操作是否已生效。

### 步驟 4：交易式錯誤復原 {#step-4-transaction-style-error-recovery}

針對支援交易的系統，請使用資料庫本身的交易機制。下列 PostgreSQL 遷移檔案必須包含相容於交易的 SQL。`ON_ERROR_STOP` 會使 SQL 錯誤導致指令失敗，而 `--single-transaction` 則將兩個檔案保持在同一個交易中。

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

跨服務操作需要明確的復原機制。請在應用程式的部署契約中定義前一版本、其還原程序與驗證步驟。同時保留來自嘗試操作與復原過程的失敗資訊。此包裝函式會從呼叫端接收這些程序。

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

僅當應用程式能夠判定失敗操作的結果且支援宣告的復原程序時，才可使用此包裝函式。請保留持久部署紀錄與該程序所需的任何備份。針對多目標策略，請使用共用的部署 API。[部署操作](../../ops/deploy.md)

### 步驟 5：錯誤彙整與回報 {#step-5-error-aggregation-and-reporting}

執行引擎本身就會發出結構化的指令事件。訂閱一次並僅轉發您的日誌後端所需的欄位。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## 最佳實務 {#best-practices}

- 在結束腳本前，請先 `await` 每個操作及其清理作業。
- 決定復原方式時，請依據結束代碼、訊號與 `FailureKind` 進行判斷。
- 僅針對唯讀或具冪等性（idempotent）的指令採用有界限的重試原則。
- 將復原標記為完成前，請先驗證已還原的狀態。
- 請將機密資訊排除在脈絡欄位之外，並使用共用的遮罩邊界。

## 常見陷阱 {#common-pitfalls}

保存在變數中的指令字串應傳入 `$.exec(command)`。標籤插值代表的是引數。請盡可能從受信任的可執行檔與分離的引數建構動態指令。

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## 疑難排解 {#troubleshooting}

### 問題：重複陳述錯誤已提供的資訊 {#issue-restating-what-the-error-already-says}

錯誤訊息中已包含指令失敗原因與呼叫位置。請檢查個別欄位以進行邏輯判斷，並直接印出訊息供診斷使用。

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### 問題：為簡單扇出操作自行實作並行控制 {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` 會限制並行數量並收集成功與失敗的結果。

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### 問題：缺乏脈絡的錯誤 {#issue-errors-without-context}

請在 `await` 的進入點捕捉錯誤。頂層操作遭拒絕時，應在完成 `await` 清理作業後留下失敗的結束狀態。

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### 問題：遺失錯誤詳細資訊 {#issue-lost-error-details}

加入操作層級的訊息時，請使用標準的 `cause` 欄位。

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### 問題：逾時處理 {#issue-timeout-handling}

請將期限（deadline）直接附加到指令上，讓轉接器擁有終止程序與確認終止的主導權。在無關的 Promise 上設定逾時會導致處理程序繼續在背景執行。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 問題：資源洩漏 {#issue-resource-leaks}

請在 `finally` 區塊中處置（dispose）所擁有的執行引擎。從目標 API 取得的資源（例如通道 tunnel）應在建立它們的範疇內關閉。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## 相關指南 {#related-guides}

- [偵錯](../development/debugging.md)
- [測試](../automation/testing.md)
- [安全性](./security.md)
