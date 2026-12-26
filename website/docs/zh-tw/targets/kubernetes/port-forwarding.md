---
sidebar_position: 4
title: "連接埠轉發"
description: "透過 Kubernetes 連接埠轉發從本機存取 Pod 服務"
slug: "/zh-tw/docs/targets/kubernetes/port-forwarding"
locale: "zh-tw"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# 連接埠轉發 {#port-forwarding}

連接埠轉發會將 `kubectl port-forward` 作為子行程執行，並將本機連接埠繫結到 Pod 連接埠。它針對的是 Pod 共用的網路命名空間，而非個別容器——請參閱[多容器 Pod](./multi-container.md)。

## 固定本機連接埠 {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## 動態本機連接埠 {#dynamic-local-port}

讓 kubectl 向作業系統要求一個本機連接埠。傳回的 `localPort` 是 kubectl 回報的實際接聽連接埠，而非事先猜測的隨機候選埠：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## 轉發狀態 {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

務必關閉您開啟的轉發連線——每一個轉發都是一個作用中的 `kubectl` 子行程：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## 期限、取消與擁有權 {#deadlines-cancellation-and-ownership}

兩個 Pod 方法都接受 `{ timeout, signal, maxBuffer }` 作為最後一個引數。`timeout` 會以毫秒為單位限制就緒等待時間（`0` 表示停用該期限）。`signal` 在就緒之後仍會保持附加狀態，因此取消信號也會關閉開啟中的轉發。來自 Pod 目標的 context 與 kubeconfig 會套用到該操作。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

如果 kubectl 在回報就緒之前就結束，即使結束代碼為零，該 Promise 仍會拒絕（reject）。`close()` 會等待原生行程終止；配接器處置（disposal）也會等待其所有開啟中或啟動中的轉發結束。已就緒的轉發之後仍可能停止運作：`isOpen` 會反映該狀態，而應用程式層級的連線能力仍需另行檢查。

## 多重轉發 {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## 低階配接器形式 {#low-level-adapter-form}

若沒有 Pod 控制代碼（handle），配接器本身的 `portForward` 需要明確呼叫 `.open()`——與 Pod API 不同，它不會自動開啟：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## 錯誤處理 {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## 最佳實務 {#best-practices}

- 優先使用動態連接埠（`portForwardDynamic`），以避免本機連接埠衝突。
- 在 `finally` 區塊中等待 `close()` 完成，並傳入所屬操作的取消信號（signal）。Xec CLI 腳本應使用其取消作用域，而非互相競爭的行程信號處理常式。
- `kubectl port-forward` 預設僅繫結到 localhost；若無額外設定，其他機器無法連線至該轉發。
- 在依賴轉發之前先測試連線性：`` await $`nc -z localhost ${forward.localPort}`.nothrow() ``。
