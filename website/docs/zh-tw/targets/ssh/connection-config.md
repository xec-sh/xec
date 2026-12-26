---
sidebar_position: 3
title: "SSH 連線組態"
description: "連線池、逾時與轉接器層級的 SSH 組態設定"
slug: "/zh-tw/docs/targets/ssh/connection-config"
locale: "zh-tw"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# SSH 連線組態 {#ssh-connection-configuration}

## 概觀 {#overview}

組態分為兩個不同層級。單次命令選項（`host`、`username`、`privateKey`、`hostKeyChecking` 等）已在[驗證](./authentication.md)中說明，並套用於每次 `$.ssh({...})` 呼叫。本頁說明另一個層級：轉接器層級的設定 — 包含連線池大小、SFTP 並行數、sudo 預設值 — 這些設定只需一次組態，即套用於該程序所建立的每條 SSH 連線，而非每次呼叫單獨設定。

## 連線池 {#connection-pooling}

連線池預設為啟用。透過同一個 `$.ssh(...)` 內容物件對同一主機發出的呼叫會重複使用同一條底層連線：

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

連線會依據使用者名稱、主機、連接埠，**以及**憑證指紋（key／passphrase／password，經雜湊處理 — 絕不會以明文儲存或記錄）進行池化分組。對同一 `user@host` 使用不同憑證的兩次呼叫會取得各自的連線，而不會靜默共用同一條連線。

### 連線池預設值 {#pool-defaults}

| 設定 | 預設值 | 說明 |
|---|---|---|
| `enabled` | `true` | 開啟／關閉連線池 |
| `maxConnections` | `10` | 每個轉接器執行個體的連線上限 |
| `idleTimeout` | `300000`（5 分鐘） | 閒置連線超過此時間後將會關閉 |
| `maxLifetime` | `3600000`（1 小時） | 閒置連線超過此時間即符合回收資格；使用中的租約會予以保留 |
| `keepAlive` | `true` | 依間隔傳送 keep-alive 封包 |
| `keepAliveInterval` | `30000`（30 秒） | 傳送頻率 |
| `autoReconnect` | `true` | 取出連線時若發現已斷線則自動重新連線 |
| `maxReconnectAttempts` | `3` | 放棄並改為開啟新連線前的最大重試次數 |
| `reconnectDelay` | `1000` | 重新連線嘗試之間的基本延遲（乘以嘗試次數） |

Keep-alive 使用 SSH 傳輸層請求，不會在遠端主機上執行 Shell 命令。

### 套用轉接器層級組態 {#applying-adapter-wide-configuration}

`.xec/config.yaml` 中沒有針對個別目標的連線池組態 — CLI 的目標解析器（`apps/xec/src/utils/command-base.ts`）只會將已組態目標中的 `host`、`username`、`port`、`privateKey`、`password`、`passphrase`、`hostKeyChecking`、`knownHostsPath` 與 `env` 轉發至 `$.ssh(...)`。連線池、SFTP 與 sudo 設定是在程式碼中於整個程序層級進行一次性組態：

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` 會取代預設的 `$` 執行個體，因此請在啟動時、於任何 `$.ssh(...)` 使用前呼叫一次。若需在同一個程序中擁有多組獨立組態，請改為直接建構並註冊轉接器：

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### 連線池行為 {#pool-behavior}

1. 借出的連線會透過 `.isConnected()` 進行測試；若已斷線且 `autoReconnect` 為開啟狀態，轉接器會在改為開啟新連線前先重試連線（最多 `maxReconnectAttempts` 次，每次嘗試的延遲遞增）。
2. 若在命令分派前發生連線失敗，可進行重試。一旦命令可能已送達伺服器，中斷的回應會回報給呼叫端，以便在重試前先協調實際影響。
3. 背景清理工作每 60 秒執行一次，關閉閒置超過 `idleTimeout`、存活超過 `maxLifetime` 或已失效的連線 — 正在執行命令的連線絕不會在使用中途遭驅逐。
4. 若需要新連線時連線池已達 `maxConnections` 上限，系統會驅逐最久未使用的閒置連線以騰出空間。

### 指標 {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## 逾時設定 {#timeouts}

有兩種各自獨立的逾時設定：

- **命令執行逾時** — 單一命令在被終止前可執行的最長時間。可在 SSH 內容物件上以 `.timeout(ms)` 針對單次呼叫設定，或透過 `configure({ defaultTimeout: 30_000 })` 全域設定（30 秒為所有轉接器共用的內建預設值，並非 SSH 專用）。

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **連線／交握逾時** — 建立 TCP+SSH 交握的最長允許時間。請在 SSH 目標上設定 `readyTimeout`，或在轉接器上使用 `defaultConnectOptions` 設定共用預設值。

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

逾時的命令會將其連線從連線池中移除（因為該通道可能處於寫入中途，且呼叫端已不再擁有該通道），而不會將其歸還供重複使用。

## SFTP 並行性 {#sftp-concurrency}

檔案傳輸（`uploadFile`、`downloadFile`、`uploadDirectory`）使用 SFTP，可予以停用或調整：

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

當 `sftp.enabled: false` 時，`uploadFile`／`downloadFile`／`uploadDirectory` 會擲出 `AdapterError`，而不會建立連線。

## 疑難排解 {#troubleshooting}

| 徵兆 | 可能原因 | 調整方式 |
|---|---|---|
| 連線停滯後逾時 | 防火牆阻擋或連接埠錯誤 | 調整 `defaultConnectOptions.readyTimeout`，確認連接埠 |
| `HOST KEY VERIFICATION FAILED` | 主機已重建，或有中間程序攔截連線 | 透過受信任的管道驗證新的指紋，然後取代已釘選的金鑰 |
| 連線池耗盡／命令排隊等待 | 針對扇出（fan-out）並發量而言 `maxConnections` 過低 | 調高 `connectionPool.maxConnections` |
| 每個命令都開啟新連線 | 連線池已停用、連線設定不同，或連線不健康 | 檢查連線池設定並保持驗證與端點選項一致 |

## 相關文件 {#related-documentation}

- [SSH 概觀](./overview.md) - 基礎知識與命令執行
- [驗證](./authentication.md) - 單次命令的連線與驗證選項
- [通道建立](./tunneling.md) - 透過連線池連線進行連接埠轉發
- [批次操作](./batch-operations.md) - 同時在多台主機上執行操作
