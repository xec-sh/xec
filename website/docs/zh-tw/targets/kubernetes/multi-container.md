---
sidebar_position: 3
title: "多容器 Pod"
description: "指定多容器 Kubernetes Pod 中的特定容器"
slug: "/zh-tw/docs/targets/kubernetes/multi-container"
locale: "zh-tw"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# 多容器 Pod {#multi-container-pods}

一個 Pod 可以執行多個容器——例如主要處理序搭配用於日誌記錄、代理或指標收集的 Sidecar 容器。每次呼叫 `kubectl exec` 只會在單一容器中執行，因此 Xec 的 `container` 選項可用於指定目標容器。

## 指定目標容器 {#targeting-a-container}

`container` 是在建立目標時設定的——可透過物件形式或簡寫語法的 `:container` 後綴——而不是透過鏈式呼叫設定：

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

若未指定 `container`，`kubectl exec` 會使用 Pod 的預設容器（即第一個容器）。

## 探索容器 {#discovering-containers}

Xec 層級並未提供容器列表功能——請透過配接器直接向 `kubectl` 查詢：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## 在每個容器中執行命令 {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

每個容器都會取得獨立的 `kubectl exec` 處理序——由於沒有批次處理機制，因此每個容器上的每個命令都會啟動一個子處理序。

## 容器共用 Pod 網路 {#containers-share-the-pods-network}

同一個 Pod 中的所有容器會共用單一網路命名空間，因此也共用同一個 IP 位址。監聽 8080 連接埠的容器，可從同一個 Pod 中的任何其他容器透過 `localhost:8080` 存取；此外，[連接埠轉發](./port-forwarding.md)的目標是整個 Pod，而非特定容器——`portForward` 並沒有 `container` 選項。請透過選取正確的遠端連接埠來對應容器，而非藉由命名容器。

## 相關資源 {#related}

- [Pod 執行](./pod-execution.md)——關於 TTY、標準輸入（stdin）、shell／raw 模式與錯誤處理的說明，皆以相同方式套用至每個容器。
- [連接埠轉發](./port-forwarding.md)
- [檔案操作](./file-operations.md)
