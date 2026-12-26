---
title: "Kubernetes 配接器"
description: "透過 kubectl 在 Kubernetes Pod 中執行命令"
slug: "/zh-tw/docs/core/execution-engine/adapters/k8s-adapter"
locale: "zh-tw"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Kubernetes 配接器 {#kubernetes-adapter}

Kubernetes 配接器支援在現有的 Kubernetes Pod 中執行命令，並建構於 `kubectl` 之上，提供連接埠轉發、日誌存取與檔案複製功能。

## 概觀 {#overview}

Kubernetes 配接器（`packages/core/src/adapters/kubernetes/index.ts`）會呼叫 `kubectl` 並提供以下功能：

- **Pod 命令執行**，包含指定多容器 Pod 中的特定容器
- **連接埠轉發**至 Pod
- **日誌擷取與串流**
- **檔案複製**至 Pod 或從 Pod 複製（透過 `kubectl cp`）
- **命名空間與上下文鎖定**

它不會建立、修補或刪除叢集資源——不處理 Pod、Job、ConfigMap、Secret 或 Namespace。此處所有操作皆針對已存在的 Pod；建立 Pod 不在支援範圍內，如同 SSH 配接器不會佈建其所連線的主機一樣。

## 基本用法 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` 會傳回一個 `K8sExecutionContext`，具備與其他所有目標相同的串接 API（`.env()`、`.cd()`、`.timeout()`、`.shell()`、`.retry()`、`.with()`、`.pwd()`、`.which()`、`.transfer` 等）——針對 K8s 目標編寫的步驟，其執行方式與 SSH、Docker 或本機目標完全一致。

## Pod 組態 {#pod-configuration}

### 使用現有 Pod {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` 也接受 `context`（指定要使用的叢集上下文——若未指定，則使用目前的 `kubectl config current-context`）與 `kubeconfig`（指定特定 kubeconfig 檔案的路徑）：

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## 命名空間與上下文 {#namespace-and-context}

目前沒有命名空間管理 API（不存在 `createNamespace`、`deleteNamespace` 等方法）——目標上的 `namespace` 僅用於指定 `kubectl` 搜尋目標 Pod 的命名空間：

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### 在 Pod 之間搬移資料 {#moving-data-between-pods}

目前沒有專屬的跨命名空間複製方法；請擷取輸出並將其內插至下一個命令中，與在本機操作的方式相同：

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## 連接埠轉發 {#port-forwarding}

連接埠轉發是**Pod** 上的方法，需透過 `.pod(name)` 呼叫——不存在 `$.k8s.portForward(...)`；`k8s` 是一個方法而非命名空間，且轉發功能並未直接公開於執行上下文上：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` 具備 `.localPort`、`.remotePort`、`.isOpen` 與 `.close()` 屬性及方法。若要在同一個 Pod 上轉發多個連接埠，請開啟多個轉發連線——目前沒有批次或多連接埠的表單 API。

## 日誌 {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### 串流日誌 {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### 跨多個 Pod 的日誌 {#logs-across-several-pods}

目前沒有基於標籤的日誌彙總呼叫。請直接使用 `kubectl` 列出符合條件的 Pod，然後逐一讀取：

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` 與 `.isPodReady(pod, namespace?)` 也同樣存在，並提供單一 Pod 版本的相同功能（取得符合標籤選擇器的第一個項目，以及就緒狀態檢查），可透過 `($.getAdapter('kubernetes'))` 並轉型為 `KubernetesAdapter` 來呼叫，但若涉及一個以上的 Pod，直接使用 `kubectl get pods` 會更簡單。

## 檔案操作 {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

目前沒有壓縮選項——`copyTo`/`copyFrom` 會完全比照命令列的行為執行 `kubectl cp`。這些是 Pod 原生呼叫；統一的跨目標介面會透過 `$.k8s(pod).transfer.upload(local, remote)` 與 `.download(remote, local)` 呼叫相同的 `kubectl cp`，並自動帶入目標的命名空間、容器與叢集上下文。僅 `$.transfer.copy()` 的 URL 語法不支援 Kubernetes 路徑——它只處理本機/SSH/Docker 路徑。

## 多容器 Pod {#multi-container-pods}

Sidecar 容器——例如像 Istio 這類的服務網格 Proxy、日誌收集代理程式，或任何與主容器在同一 Pod 中執行的容器——其存取方式與其他容器相同：明確指定其名稱。

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

目前沒有專屬的「列出此 Pod 中的容器」呼叫——請直接從 `kubectl get pod` 讀取：`` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``。

## 錯誤處理 {#error-handling}

失敗時會擲出 `KubernetesError` 或 `CommandError`，兩者皆繼承自 `ExecutionError` 且帶有可供分支判斷的 `kind`，而非特定的錯誤碼：

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## 實作細節 {#implementation-details}

Kubernetes 配接器實作於以下檔案：
- `packages/core/src/adapters/kubernetes/index.ts` — 主要配接器、`kubectl` 呼叫、連接埠轉發、日誌串流、檔案複製
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`，即本頁所展示的流暢 API 介面
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — 目標解析與輔助函式

## 延伸閱讀 {#see-also}

- [SSH 配接器](/zh-tw/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker 配接器](/zh-tw/docs/core/execution-engine/adapters/docker-adapter)
- [串流](/zh-tw/docs/core/execution-engine/features/streaming)
