---
title: "連線重複使用"
description: "避免重複的 SSH 交握，同時不共用操作生命週期"
slug: "/zh-tw/docs/core/execution-engine/performance/connection-reuse"
locale: "zh-tw"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# 連線重複使用 {#connection-reuse}

針對相關操作重複使用已驗證的 SSH 連線，同時為每個命令維持獨立的取消、輸出與完成證據。

## 概觀 {#overview}

連線重複使用的機制依配接器而異：

- **SSH** 會依據完整的驗證與信任識別資訊來集區化即時連線。
- **Docker** 與 **Kubernetes** 則會為每個命令呼叫其原生 CLI。任何守護行程連線的重複使用皆屬於這些工具本身的行為，而非 Xec 的連線池。
- **本機**執行會啟動新處理程序，沒有可重複使用的傳輸連線。

即將推出的 0.13 實作會將 SSH 連線池移至 `@xec-sh/ssh`。Core 會使用該單一擁有者，而不再維護自己的重複連線池。關於版本邊界、預設值與失敗行為，請參閱[連線池](/zh-tw/docs/core/execution-engine/features/connection-pooling)。

## SSH 連線池 {#ssh-connection-pooling}

### 自動重複使用 {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

這兩個上下文會共用相同的引擎與有效連線識別資訊。建立上下文時並不會立即建立連線；第一個命令執行時才會開啟並驗證傳輸連線。不同的密碼、金鑰、代理程式或信任原則將會取得不同的連線。

### 連線池組態 {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

容量計算包含等待中的驗證作業與長生命週期的通道租約。忙碌的連線池會拒絕新的識別資訊，而不會逐出正在執行中的操作。最大存留期（max-age）與閒置清理會在連線不再使用時套用。舊有的 `multiplexing` 設定並未實作 OpenSSH 控制 Socket，因此將在 0.13 版本中遭到拒絕。

### 觀察連線池 {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` 計算的是連線數量，而非命令數量。重新連線事件僅宣告正在嘗試重新連線，並不代表其成功。這些事件皆不能作為遠端變更已完成的證據；請使用命令結果並協調（reconcile）未知的執行結果。

## Docker 與 Kubernetes {#docker-and-kubernetes}

每個命令都會是一次獨立的 `docker exec`/`docker run` 或 `kubectl exec` 呼叫。請保留目標上下文以維持可讀性與通用組態；切勿預期會有類似 SSH 的持續性傳輸連線，或為這些配接器設定不存在的連線池。

## 最佳實踐 {#best-practices}

在相關作業間重複使用同一個引擎，作業結束後加以處置（dispose），並將並行數限制在伺服器的實際容量範圍內。將失敗的交握與命令延遲分開觀察。切勿將已預熱的連線當作冷登入（cold login）進行基準測試，也不要為了降低延遲而略過主機驗證。在 0.13 版本中，每次從連線池借用連線時，都會根據目前的信任原則重新檢查已儲存的主機金鑰。

## 實作細節 {#implementation}

- `packages/ssh/src/connection-pool.ts`：連線與接聽器所有權。
- `packages/core/src/adapters/ssh/index.ts`：Core 命令/串流/結果配接。

## 延伸閱讀 {#see-also}

- [連線池](/zh-tw/docs/core/execution-engine/features/connection-pooling)
- [效能最佳化](/zh-tw/docs/core/execution-engine/performance/optimization)
- [SSH 配接器](/zh-tw/docs/core/execution-engine/adapters/ssh-adapter)
- [平行執行](/zh-tw/docs/core/execution-engine/performance/parallel-execution)
