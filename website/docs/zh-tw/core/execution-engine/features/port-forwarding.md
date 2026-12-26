---
title: "連接埠轉發"
description: "透過受管的 SSH 與 Kubernetes 轉發連線至遠端服務"
slug: "/zh-tw/docs/core/execution-engine/features/port-forwarding"
locale: "zh-tw"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# 連接埠轉發 {#port-forwarding}

轉發會透過本機監聽器公開單一遠端服務。SSH 反向轉發則會透過 SSH 伺服器上的監聽器公開本機服務。請在整個操作期間保留控制代碼（handle），並在 `finally` 中關閉它。

## 概觀 {#overview}

- SSH 本機通道會將連線轉發至遠端主機與連接埠。
- SSH 反向通道會將遠端監聽器轉發至本機主機與連接埠。
- Kubernetes 轉發會透過 kubectl 公開特定 Pod 的連接埠。

當呼叫端能使用回傳的位址時，請採用作業系統指派的連接埠。使用該轉發連線的應用程式仍須自行負責服務驗證與就緒狀態檢查。

## SSH 連接埠轉發 {#ssh-port-forwarding}

### 本機連接埠轉發 {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

回傳的控制代碼提供 `localPort`、`localHost`、`remoteHost`、`remotePort`、`isOpen` 與 `closed`。呼叫 `open()` 可重新開啟已關閉的本機通道。

### 反向連接埠轉發 {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

本機服務必須已經在執行中。遠端監聽器預設繫結至迴圈位址（loopback）。僅在部署的存取原則明確要求對外公開時，才繫結其他位址。

## Kubernetes 連接埠轉發 {#kubernetes-port-forwarding}

Pod API 會等待 kubectl 回報就緒後再回傳控制代碼。即使選擇動態連接埠，也請使用回傳的連接埠號碼。

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

若需使用固定的本機連接埠，請使用 `pod.portForward(8080, 3000, options)`。該轉發物件提供 `localPort`、`remotePort`、`isOpen`、`open()` 與 `close()`。

## 多重轉發 {#multiple-forwards}

批次開啟多個轉發時，即使其中一個開啟失敗，也應保留已成功開啟的控制代碼。請等待所有開啟結果完成後再進行清理，以確保較晚成功的轉發也能一併關閉。

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

相同的擁有權規則也適用於多個 Pod 轉發。

## 安全性考量 {#security-considerations}

請將監聽器繫結至迴圈位址、驗證 SSH 主機身分，並釘選 Kubernetes 的 context 與 namespace。轉發會以 SSH 或 Kubernetes 帳號的權限授予存取能力，因此同時也必須套用目的地服務自身的驗證與授權原則。

## 使用案例 {#use-cases}

### 資料庫存取 {#database-access}

透過回傳的監聽器使用資料庫用戶端。此範例假設已透過核准的密碼檔案或憑證環境為 `psql` 設定好 PostgreSQL 驗證。

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### 對遠端 Pod 進行除錯 {#debugging-a-remote-pod}

在動態本機連接埠上公開 Pod 的檢查器（inspector），並保持開啟直到操作人員完成作業。應用程式必須事先啟用其檢查器。

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## 不支援的功能 {#what-isnt-supported}

這些 API 描述的是個別固定目的地的轉發。SOCKS 代理、Kubernetes Service 選取與自動重新連線需要額外的合約。重新連線會變更傳輸層並可能使作用中的用戶端工作階段失效，因此應用程式必須在恢復作業前先檢查進行中請求的結果。

## 錯誤處理 {#error-handling}

建立轉發失敗會拒絕開啟呼叫的 Promise。在建立完成之後，錯誤可能透過用戶端請求或已關閉的傳輸層浮現。請將服務操作與清理放在同一個 await 作用域內，並將相關錯誤保留於應用程式診斷紀錄中。

### 自動連接埠選擇 {#automatic-port-selection}

省略 SSH 的 `localPort` 或呼叫 `pod.portForwardDynamic(remotePort)`，即可讓作業系統自動選擇監聽連接埠。請在開啟的 Promise 解析完成後讀取實際回傳的連接埠。若指定的固定連接埠已被佔用，可能會導致開啟失敗。

## 最佳實務 {#best-practices}

### 建議做法 ✅ {#dos-}

- 保留每個控制代碼，並在 `finally` 中 `await close()`。
- 開啟監聽器後，驗證目的地服務的狀態。
- 在用戶端組態中使用回傳的連接埠。
- 為建立連線與用戶端請求設定明確的期限（deadline）。
- 同時開啟多個轉發時，追蹤所有已成功的控制代碼。

### 避免做法 ❌ {#donts-}

- 就緒的監聽器並不代表資料庫或應用程式已處於健康狀態。
- 傳輸層失敗並不代表進行中的變更操作已被拒絕。
- 批次開啟失敗並不會自動關閉已經成功的控制代碼。

## 實作細節 {#implementation-details}

SSH 環境使用共用的 SSH 配接器。Kubernetes 則使用 kubectl 通用的本機處理程序生命週期，並從其輸出確認轉發是否就緒。每個控制代碼皆各自擁有其所建立的監聽器或處理程序。

## 延伸閱讀 {#see-also}

- [SSH 配接器](/zh-tw/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes 配接器](/zh-tw/docs/core/execution-engine/adapters/k8s-adapter)
- [連線池](/zh-tw/docs/core/execution-engine/features/connection-pooling)
