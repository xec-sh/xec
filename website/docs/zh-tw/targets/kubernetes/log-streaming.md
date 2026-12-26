---
sidebar_position: 5
title: "日誌串流"
description: "透過有限緩衝區與明確的完成狀態取得或追蹤 Kubernetes 日誌"
slug: "/zh-tw/docs/targets/kubernetes/log-streaming"
locale: "zh-tw"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# 日誌串流 {#log-streaming}

Pod 控制代碼（handle）會使用在 `$.k8s(...)` 上選取的命名空間、上下文與 kubeconfig 執行 `kubectl logs`。單次擷取會傳回純文字；串流則會公開一個具有可觀察完成狀態與可等待關閉機制的控制代碼。

## 靜態擷取 {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` 不會持續追蹤（follow）。當 kubectl 以非零狀態結束時，將會拒絕並擲出帶有 `code: 'KUBERNETES_ERROR'` 的 `ExecutionError`。

## 即時串流 {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

回呼函式會接收完整的日誌行，包含其原始的換行符號。空行、空白字元以及跨原生區塊（chunk）分割的 UTF-8 字元皆會完整保留。未以換行結尾的最後一行會被傳遞一次，且不會額外加上換行符號。修剪（trimming）或格式化皆由呼叫端自行決定。

`stream.completion` 會在子處理程序及其輸出全部結束後完成（settle）。當發生失敗結束、回呼錯誤、取消、超過期限或超出緩衝區限制時，該 Promise 會拒絕。`await stream.stop()` 會請求終止並等待同一個完成結果；重複呼叫會共用該結果。主動停止並不會製造 kubectl 錯誤，但已經觀察到的失敗仍會維持為失敗狀態。

`follow()` 會啟用 `follow: true`；其選項會排除 `follow` 與 `previous`：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## 期限與取消 {#deadlines-and-cancellation}

追蹤串流（follow stream）預設沒有期限限制。`timeout` 的單位為毫秒；設為 `0` 可停用期限。非追蹤串流則會使用配接器設定的期限。`maxBuffer` 用於限制每一行日誌與擷取到的 stderr 大小，而非保留整個串流。達到限制或期限時，會先停止所擁有的 kubectl 處理程序，再使完成狀態拒絕。

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

在嵌入此 API 時，請傳入所屬操作的 `AbortSignal`。在 Xec CLI 腳本中，`getExecutionSignal()` 會公開命令的合作式取消範圍；切勿安裝互相競爭的處理程序訊號處理函式。

## 容器專屬串流 {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## 低階配接器形式 {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## 多個 Pod {#multiple-pods}

目前沒有內建的彙總機制。請自行管理每個串流、附加完成處理函式，並等待所有串流關閉。`finally` 區塊也能涵蓋在先前的串流開啟後，後續串流卻啟動失敗的情況。

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## 最佳實踐 {#best-practices}

- 限制 `tail` 數量，以控制開始追蹤前所傳遞的初始歷史記錄量。
- 觀察 `completion`；僅取得控制代碼並不能證明串流會持續保持健康狀態。
- 在釋放操作所擁有的資源前，先 `await` `stop()`。
- `previous: true` 需要實際存在先前的容器執行個體；此選項沒有備援機制。
