---
title: "端口转发"
description: "通过受托管的 SSH 和 Kubernetes 转发访问远程服务"
slug: "/zh/docs/core/execution-engine/features/port-forwarding"
locale: "zh"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# 端口转发 {#port-forwarding}

正向转发通过本地监听器暴露单个远程服务。SSH 反向转发则通过 SSH 服务器上的监听器暴露本地服务。请在整个操作期间保留转发句柄，并在 `finally` 中将其关闭。

## 概述 {#overview}

- SSH 本地隧道将流量转发到远程主机和端口。
- SSH 反向隧道将远程监听器转发到本地主机和端口。
- Kubernetes 转发通过 kubectl 暴露指定的 Pod 端口。

当调用方可以使用返回的地址时，优先采用操作系统分配的端口。使用该转发的应用仍需自行负责服务认证与就绪检查。

## SSH 端口转发 {#ssh-port-forwarding}

### 本地端口转发 {#local-port-forwarding}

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

返回的句柄暴露了 `localPort`、`localHost`、`remoteHost`、`remotePort`、`isOpen` 和 `closed` 属性。`open()` 可重新打开已关闭的本地隧道。

### 反向端口转发 {#reverse-port-forwarding}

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

本地服务必须已经处于运行状态。远程监听器默认绑定到回环地址。仅当部署的访问策略明确要求对外暴露时，才绑定其他地址。

## Kubernetes 端口转发 {#kubernetes-port-forwarding}

Pod API 在返回句柄之前会等待 kubectl 报告就绪状态。请始终使用返回的端口，包括选择动态端口的场景。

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

如需使用固定本地端口，请调用 `pod.portForward(8080, 3000, options)`。该转发对象提供 `localPort`、`remotePort`、`isOpen`、`open()` 和 `close()`。

## 多端口转发 {#multiple-forwards}

批量开启多个转发时，即使其中某个开启失败，也要保留已成功的句柄。在清理前先等待所有开启结果完成，以确保延迟成功的句柄也能被关闭。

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

同样的资源所有权规则也适用于多个 Pod 转发。

## 安全注意事项 {#security-considerations}

将监听器绑定到回环地址、验证 SSH 主机身份，并固定 Kubernetes 的 context 和 namespace。端口转发通过 SSH 或 Kubernetes 账户的权限授予访问能力。同时，也应在目标服务上应用其自身的认证与授权策略。

## 使用场景 {#use-cases}

### 数据库访问 {#database-access}

通过返回的监听器使用数据库客户端。以下示例假设 `psql` 已通过受认可的密码文件或凭据环境变量配置了 PostgreSQL 认证。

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

### 调试远程 Pod {#debugging-a-remote-pod}

在动态本地端口上暴露 Pod 的调试器（inspector），并保持开启直到操作人员完成调试。应用程序必须提前启用调试器。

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

## 不支持的功能 {#what-isnt-supported}

这些 API 仅描述针对单个固定目标的转发。SOCKS 代理、Kubernetes Service 选择以及自动重连需要额外的契约支持。重连会更换传输连接并可能使活动客户端会话失效，因此应用在恢复工作前必须先检查在途（in-flight）请求的执行结果。

## 错误处理 {#error-handling}

建立连接失败会使开启调用产生拒绝（reject）。建立完成之后，故障可能通过客户端请求或已关闭的传输连接暴露出来。请将服务操作与清理逻辑放在同一个 `await` 作用域中，并在应用诊断信息中保留它们的错误。

### 自动端口选择 {#automatic-port-selection}

省略 SSH 的 `localPort` 或调用 `pod.portForwardDynamic(remotePort)`，可由操作系统自动选择监听端口。在开启 Promise 解析完成后读取实际返回的端口。如果请求的固定端口已被占用，则会失败。

## 最佳实践 {#best-practices}

### 建议做法 ✅ {#dos-}

- 保留每个句柄，并在 `finally` 中对 `close()` 执行 `await`。
- 打开监听器后验证目标服务的可用性。
- 在客户端配置中使用返回的端口。
- 为建立连接和客户端请求设置显式的超时上限。
- 并发开启多个转发时追踪所有成功的句柄。

### 避免做法 ❌ {#donts-}

- 监听器就绪并不代表数据库或应用本身处于健康状态。
- 传输层故障并不代表在途变更请求已被拒绝。
- 批量开启失败不会自动关闭已经成功建立的句柄。

## 实现细节 {#implementation-details}

SSH 上下文使用共享的 SSH 适配器。Kubernetes 则对 kubectl 使用通用的本地进程生命周期管理，并从其输出中确认转发就绪状态。每个句柄各自拥有其创建的监听器或进程。

## 另请参阅 {#see-also}

- [SSH 适配器](/zh/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes 适配器](/zh/docs/core/execution-engine/adapters/k8s-adapter)
- [连接池](/zh/docs/core/execution-engine/features/connection-pooling)
