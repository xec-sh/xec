---
sidebar_position: 4
title: "端口转发"
description: "通过 Kubernetes 端口转发在本地访问 Pod 服务"
slug: "/zh/docs/targets/kubernetes/port-forwarding"
locale: "zh"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# 端口转发 {#port-forwarding}

端口转发会将 `kubectl port-forward` 作为子进程运行，并将本地端口绑定到 Pod 端口。它作用于 Pod 共享的网络命名空间，而非单个容器——请参阅[多容器 Pod](./multi-container.md)。

## 固定本地端口 {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## 动态本地端口 {#dynamic-local-port}

由 kubectl 向操作系统申请本地端口。返回的 `localPort` 是 kubectl 报告的实际监听端口，而非预先猜测的随机候选端口：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## 转发状态 {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

请务必关闭你打开的转发——每一个转发都是一个正在运行的 `kubectl` 子进程：

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## 截止时间、取消与所有权 {#deadlines-cancellation-and-ownership}

两个 Pod 方法都接受 `{ timeout, signal, maxBuffer }` 作为最后一个参数。`timeout` 以毫秒为单位限制就绪等待时间（`0` 表示禁用该截止时间）。`signal` 在就绪后依然保持挂载，因此触发取消同样会关闭已打开的转发。Pod 目标的 context 与 kubeconfig 会自动应用于该操作。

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

如果 kubectl 在报告就绪之前退出，即使退出码为零，返回的 Promise 也会拒绝。`close()` 会等待原生进程终止；适配器释放（disposal）也会等待其已打开或正在启动的转发结束。就绪后的转发随后仍可能断开：`isOpen` 会反映该状态，而应用层的连通性仍需另行检查。

## 多路转发 {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## 底层适配器形式 {#low-level-adapter-form}

在没有 Pod 句柄的情况下，适配器自身的 `portForward` 需要显式调用 `.open()` —— 与 Pod API 不同，它不会自动打开：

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

## 错误处理 {#error-handling}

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

## 最佳实践 {#best-practices}

- 优先使用动态端口（`portForwardDynamic`），以避免本地端口冲突。
- 在 `finally` 块中 `await close()`，并传入所属操作的信号。Xec CLI 脚本请使用其取消作用域，而不是注册相互竞争的进程信号处理器。
- `kubectl port-forward` 默认仅绑定到 localhost；若无额外配置，其他机器无法访问该转发端口。
- 在依赖转发端口前先测试连通性：`` await $`nc -z localhost ${forward.localPort}`.nothrow() ``。
