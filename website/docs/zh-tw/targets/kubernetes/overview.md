---
sidebar_position: 1
title: "Kubernetes 目標概觀"
description: "透過 kubectl exec 在 Kubernetes Pod 內執行命令，支援 Pod/命名空間/容器鎖定與多叢集上下文"
slug: "/zh-tw/docs/targets/kubernetes/overview"
locale: "zh-tw"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Kubernetes 目標概觀 {#kubernetes-target-overview}

## 概觀 {#overview}

Kubernetes 目標透過呼叫 `kubectl exec` 在 Pod 內執行命令。Xec 不會直接與 Kubernetes API 通訊——而是以與您在終端機中相同的方式驅動 `kubectl` 二進位檔。此配接器位於 `packages/core/src/adapters/kubernetes/`。

## 事前準備 {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

配接器會在常見的安裝位置（Homebrew、Docker Desktop、標準 Linux 路徑）尋找 `kubectl`，若找不到則會退回使用 `PATH` 上的 `kubectl`。如果您的 `kubectl` 位於其他位置，請明確設定 `kubectlPath`。

## 基本執行 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` 只接受剛好一個引數，可以是簡寫字串或選項物件——兩者無法混用。後續沒有 `.container(...)` 可以串接；請在初始呼叫中設定，或使用簡寫字串的 `:container` 後綴。

## 鏈式呼叫 {#chaining}

`$.k8s(...)` 會傳回一個可以在執行任何命令前進一步調整的上下文：

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

每次呼叫都會傳回一個新的上下文，而不會變更目前的上下文，因此可以像其他配接器一樣進行組合。`.env(...)` 會與現有的設定合併；其餘方法則會直接取代。

## Pod API {#the-pod-api}

`.pod(name)` 會傳回一個繫結至單一 Pod 的控制代碼（位於上下文已設定的命名空間中），提供比單純 exec 更豐富的功能：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec` 與 `pod.raw` 都會傳回與其他 Xec 命令相同的 `ProcessPromise`——`.nothrow()`、`.timeout()`、`for await` 逐行疊代、`.pipe()` 全皆適用。請參閱 [Pod 執行](./pod-execution.md)與[多容器 Pod](./multi-container.md)以了解容器選取，以及[日誌串流](./log-streaming.md)、[連接埠轉發](./port-forwarding.md)與[檔案操作](./file-operations.md)以深入了解各項功能。

## 叢集與上下文 {#cluster-and-context}

每次呼叫皆可指定自己的叢集：

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

若未指定 `context`，目標將會對執行環境機器上 `kubectl config current-context` 目前指向的叢集執行——對於必須準確落於特定叢集而不受操作者本機 kubectl 狀態影響的操作，請務必明確設定它。

若想為每個 `$.k8s(...)` 呼叫設定預設值而無需重複指定，請預先設定配接器一次：

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

傳給個別 `$.k8s(...)` 呼叫的個別目標值將會覆寫這些預設值。

## 低階配接器存取 {#low-level-adapter-access}

針對 Pod API 未涵蓋的操作——例如檢查 Pod 就緒狀態、解析標籤選擇器、執行任意 `kubectl` 命令——可直接存取配接器：

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` 會在引擎外部建立一個獨立的執行個體，其接收的組態結構與上述 `configure()` 相同。它並不受 `$` 管理，因此在使用完畢後請呼叫其自身的 `.dispose()`。

## 錯誤處理 {#error-handling}

預設情況下，`executeKubectl` 針對一般的非零結束狀態會傳回 `{ stdout, stderr, exitCode }`。傳入 `throwOnNonZeroExit: true` 可改為拒絕該結果。啟動失敗、超出輸出限制、逾時或取消仍會觸發拒絕；這類錯誤永遠不會被轉換為成功的空結果。逾時與取消操作會等待所擁有的處理程序完成清理。

遭拒絕的 kubectl 結束狀態會使用帶有 `code: 'KUBERNETES_ERROR'` 的 `ExecutionError`——stdout/stderr 位於 `.details` 上，而非直接位於錯誤物件上：

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## 相關文件 {#related}

- [Pod 執行](./pod-execution.md)
- [多容器 Pod](./multi-container.md)
- [連接埠轉發](./port-forwarding.md)
- [日誌串流](./log-streaming.md)
- [檔案操作](./file-operations.md)
- [`.xec/config.yaml` 中的 Kubernetes 目標](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — CLI Pod 執行](../../commands/built-in/in.md)
