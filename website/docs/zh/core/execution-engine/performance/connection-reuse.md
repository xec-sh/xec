---
title: "连接复用"
description: "在不共享操作生命周期的前提下避免重复的 SSH 握手"
slug: "/zh/docs/core/execution-engine/performance/connection-reuse"
locale: "zh"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# 连接复用 {#connection-reuse}

对相关操作复用已认证的 SSH 连接，同时为每条命令保持各自独立的取消状态、输出与完成凭证。

## 概览 {#overview}

连接复用取决于具体适配器：

- **SSH** 会按完整的认证和信任身份对活跃连接进行池化管理。
- **Docker** 和 **Kubernetes** 会为每条命令调用各自的原生 CLI。任何守护进程级别的连接复用都属于这些工具自身的行为，而非由 Xec 连接池管理。
- **Local** 执行会启动一个进程，不存在可复用的传输连接。

即将发布的 0.13 实现将 SSH 连接池移入 `@xec-sh/ssh`。Core 将使用这一单一所有者，而不再维护自己重复的连接池。有关版本边界、默认配置和失败行为，请参阅[连接池](/zh/docs/core/execution-engine/features/connection-pooling)。

## SSH 连接池 {#ssh-connection-pooling}

### 自动复用 {#automatic-reuse}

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

两个上下文共享同一个执行引擎和有效连接身份。创建上下文时不会立即建立连接；第一条命令才会打开并认证传输连接。不同的密码、密钥、Agent 或信任策略会使用不同的连接。

### 连接池配置 {#pool-configuration}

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

容量上限涵盖处于认证等待中的连接以及长生命周期的隧道租约。当连接池已满时，系统会拒绝新的连接身份，而不是驱逐正在进行的活跃操作。最大存活时间（max-age）和空闲清理仅在连接不再被使用时生效。旧的 `multiplexing` 设置并未真正实现 OpenSSH 控制套接字，在 0.13 中将被拒绝。

### 观测连接池状态 {#observing-the-pool}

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

`activeConnections` 统计的是连接数量，而非命令数量。重连事件仅表示发起了一次重连尝试，并不代表重连成功。这两个指标都不能作为远端变更已完成的凭证；请务必检查命令结果，并对结果未知的操作进行对账。

## Docker 与 Kubernetes {#docker-and-kubernetes}

每条命令都是一次独立的 `docker exec`/`docker run` 或 `kubectl exec` 调用。请继续使用目标上下文来保持代码可读性并复用公共配置；不要指望这里存在类似 SSH 的持久传输连接，也不要为这些适配器配置不存在的连接池。

## 最佳实践 {#best-practices}

在相关联的工作之间复用同一个执行引擎，在工作结束后释放它，并将并发度限制在服务器实际承载能力之内。将失败的握手与命令延迟分开观测。不要将已预热的连接作为冷登录进行基准测试，也不要为了降低延迟而绕过主机验证。在 0.13 中，每次从连接池借用连接时都会根据当前的信任策略重新校验证书或已保存的主机密钥。

## 实现 {#implementation}

- `packages/ssh/src/connection-pool.ts`：连接与监听器的所有权管理。
- `packages/core/src/adapters/ssh/index.ts`：Core 的命令/流/结果适配层。

## 另请参阅 {#see-also}

- [连接池](/zh/docs/core/execution-engine/features/connection-pooling)
- [性能优化](/zh/docs/core/execution-engine/performance/optimization)
- [SSH 适配器](/zh/docs/core/execution-engine/adapters/ssh-adapter)
- [并行执行](/zh/docs/core/execution-engine/performance/parallel-execution)
