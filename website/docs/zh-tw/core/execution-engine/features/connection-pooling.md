---
title: "連線池"
description: "有界的 SSH 連線重用、並行租用與復原機制"
slug: "/zh-tw/docs/core/execution-engine/features/connection-pooling"
locale: "zh-tw"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# 連線池 {#connection-pooling}

SSH 驗證的成本相當高昂。對於共用相同憑證與信任原則的命令，應重用已驗證的連線，同時讓每個操作的取消與生命週期保持獨立。

> 下方所述的擁有權與嚴格信任契約適用於即將推出的 0.13 實作。已發布的 0.12 版本並未提供獨立的 `@xec-sh/ssh` 套件，也不會在每次從連線池借用連線前重新檢查 `known_hosts`。

## 概覽 {#overview}

`@xec-sh/ssh` 負責管理連線、有界准入（bounded admission）、租用（leases）與通道（tunnel）監聽器。Core 的 SSH 配接器會使用該連線池來執行命令與傳輸檔案。Core 負責管理 shell 引號跳脫、sudo 與執行結果；它不會另外維護第二個連線池。

一個連線池屬於單一個配接器。在同一個引擎上建立另一個目標內容（target context）成本很低，且可重用該連線池。不同的引擎之間不會共用連線。

## SSH 連線池 {#ssh-connection-pooling}

### 基本用法 {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

請先在選定的 `known_hosts` 檔案中信任伺服器經過驗證的金鑰。目標必須宣告驗證方式；僅建立目標內容並不會進行驗證。

### 連線池組態 {#pool-configuration}

請在配接器上設定連線擁有權，而非在每個目標上個別設定：

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

以上為預設值。時間長度的單位皆為毫秒。`maxConnections` 必須為正整數，且計入進行中的交握（pending handshakes）、使用中的連線與閒置連線。達到上限時，連線池可能會淘汰閒置連線；若只剩下使用中的連線，則會以 `ENOBUFS` 拒絕准入。它不會為了騰出空間而終止正在執行的命令，也不會維護無界限的等候佇列。

`idleTimeout: 0` 會停用閒置淘汰。`maxLifetime: 0` 會停用連線壽命輪替。定期清理每分鐘執行一次，且絕不會淘汰使用中的租用連線。已過期的連線會在其最後一個租用釋放時關閉。`enabled: false` 會為每個操作建立獨立的連線並在釋放時關閉；連線數上限仍然適用。

### 連線池指標 {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` 計算具有一個或多個租用的連線數量，而非命令的數量。`totalConnections` 計算已建立的連線池項目數；進行中的交握會佔用容量，但尚未計入已建立的項目。指標快照還包含 `connectionsCreated`、`connectionsDestroyed`、`connectionsFailed`、`averageIdleTime`、`averageUseCount` 與 `lastCleanup`。

釋放所屬的引擎即可關閉所有資源。目標內容沒有獨立的 `disconnect`、`warmPool` 或 `drainPool` 操作。

## 連線生命週期事件 {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

重連事件僅宣告下一次交握嘗試，並非成功連線的憑據。請確保觀察者（observers）不會拋出例外。准入觀察者若發生失敗，會釋放該次准入並回報 `SSH_OBSERVER_ERROR`。背景觀察失敗會在資源釋放期間回報，而不會中斷無關的使用中工作。

### 健康檢查 {#health-checks}

協定層的心跳維持（keepalives）會偵測中斷的傳輸。在重用既有的存活連線前，用戶端會比對其儲存的主機金鑰與目前的 `known_hosts`、明確指定的 pin 或驗證器。遭撤銷或拒絕的金鑰會停止准入而不進行重連，並在現有租用結束後淘汰該連線。正在執行的遠端工作不會因為後續修改信任檔案而遭到靜默中斷。

## 多主機連線池 {#multi-host-pooling}

連線身分涵蓋了實際的連線組態：主機、連接埠、帳號、驗證資料、agent 身分、演算法與驗證原則。憑證在內部鍵值中會經過雜湊處理，且不會暴露在指標中。不同的密碼、金鑰位元組或信任原則無法共用同一條連線。每次取得連線時都會在大小上限內讀取私鑰檔案；這些確切的位元組同時用於身分識別與驗證，因此輪替金鑰檔案將會改變連線身分。取消訊號屬於單一操作，而非連線身分的一部分。

對同一目標的並行請求會透過獨立的租用共用其連線。無關的目標則在連線池的容量上限內各自獨立取得連線。

## 效能最佳化 {#performance-optimization}

### 連線重用模式 {#connection-reuse-patterns}

為一組相關的操作保留同一個運作中的引擎。為每個命令重新建立引擎會失去節省驗證成本的優勢。相對地，應將引擎的作用域限定在具備可靠 `finally` 清理機制的擁有者中；工作結束後切勿讓全域 socket 持續存活。

請依據不同並行連線身分的數量來規劃容量，而不僅是命令數量。一條 SSH 連線可以承載多個命令通道，但 SSH 伺服器的通道數量限制仍然適用。

## 連線多工處理 {#connection-multiplexing}

SSH 通道會在連線池中的連線上進行命令與檔案傳輸的多工處理。此機制不使用 OpenSSH 的 `ControlMaster` socket。舊的 `multiplexing` 組態並無執行時期實作；0.13 已將其移除，若傳入該值將會遭到拒絕。請改為設定 `connectionPool` 以實現真正的連線重用。

## 錯誤處理 {#error-handling}

`autoReconnect` 僅會在尚無任何命令派發前、交握因具權威性的 `ECONNRESET` 或 `EPIPE` 而失敗時進行重試。`maxReconnectAttempts` 代表額外的嘗試次數；設為 `3` 時最多允許四次交握。中止（Abort）、驗證拒絕與主機金鑰拒絕絕不會重試。

連線池絕不會重播已派發的命令。遺失確認回應、取消正在執行的命令或達到逾時上限，都可能使遠端執行結果處於未知狀態。Core 會回報 `ExecutionOutcomeUnknownError`；`.nothrow()` 並不會將這種不確定性轉換為已完成的命令結果。在考慮再次嘗試之前，請先核對（reconcile）遠端狀態的實際影響。請參閱 [SSH 可靠性](/zh-tw/docs/targets/ssh/reliability)。

## 最佳實務 {#best-practices}

### 建議做法 ✅ {#dos-}

- 明確宣告驗證方式與已驗證的信任原則。
- 為相關操作重用單一所屬引擎，並等待其釋放資源完成。
- 針對不同的並行身分與長生命週期通道來規劃連線池容量。
- 利用指標與實際結果區分資源壓力與執行失敗。

### 避免做法 ❌ {#donts-}

- 切勿將逾時或遺失回應視為遠端變更已經失敗的證明。
- 切勿為了讓連線池的連線可重用而停用主機驗證。
- 切勿透過調高容量來掩蓋洩漏的租用或未關閉的通道控制代碼。
- 切勿在所屬引擎完成清理前結束行程。

## 實作細節 {#implementation-details}

- `packages/ssh/src/connection-pool.ts`：准入、租用、淘汰與通道。
- `packages/ssh/src/connection-identity.ts`：有效的驗證與信任身分。
- `packages/ssh/src/connection-pool-metrics.ts`：連線池快照。
- `packages/core/src/adapters/ssh/index.ts`：命令與結果配接。

## 另請參閱 {#see-also}

- [SSH 配接器](/zh-tw/docs/core/execution-engine/adapters/ssh-adapter)
- [連線重用](/zh-tw/docs/core/execution-engine/performance/connection-reuse)
- [SSH 通道](/zh-tw/docs/targets/ssh/tunneling)
- [錯誤處理](/zh-tw/docs/core/execution-engine/features/error-handling)
