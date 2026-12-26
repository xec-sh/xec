---
title: "连接池"
description: "有界 SSH 连接复用、并发租约与恢复机制"
slug: "/zh/docs/core/execution-engine/features/connection-pooling"
locale: "zh"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# 连接池 {#connection-pooling}

SSH 认证开销较大。对于共享相同凭据和信任策略的命令，可以复用已认证的连接，同时保持每个操作的取消控制和生命周期彼此独立。

> 下文描述的所有权和严格信任契约适用于即将发布的 0.13 实现。已发布的 0.12 版本尚未提供独立的 `@xec-sh/ssh` 包，也不会在每次从连接池借用连接前重新检查 `known_hosts`。

## 概述 {#overview}

`@xec-sh/ssh` 负责管理连接、有界准入、租约以及隧道监听器。Core 的 SSH 适配器使用该连接池来执行命令和传输文件。它负责处理 Shell 引用转义、sudo 以及执行结果；它不会维护第二个连接池。

一个连接池归属于单个适配器。在同一个引擎上创建另一个目标上下文的开销很低，且可以复用该连接池。不同的引擎之间不共享连接。

## SSH 连接池 {#ssh-connection-pooling}

### 基本用法 {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

请先在选定的 `known_hosts` 文件中信任服务器经验证的密钥。目标必须声明认证方式；仅创建上下文并不会触发认证。

### 连接池配置 {#pool-configuration}

应在适配器上配置连接所有权，而不是在每个目标上单独配置：

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

以上为默认值。时间单位均为毫秒。`maxConnections` 必须为正整数，且包含待处理的握手、活跃连接和空闲连接。达到容量上限时，连接池可能会淘汰一个空闲连接；如果只剩下活跃连接，则会以 `ENOBUFS` 拒绝准入。它不会为了腾出空间而终止正在执行的命令，也不会为等待容量而维护无界等待队列。

`idleTimeout: 0` 会禁用空闲驱逐。`maxLifetime: 0` 会禁用基于存活时间的轮换。定期清理每分钟运行一次，且永远不会驱逐活跃租约。已过期的连接会在其最后一个租约释放时关闭。`enabled: false` 会为每个操作创建单独的连接并在释放时关闭；容量限制依然适用。

### 连接池指标 {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` 统计的是持有一个或多个租约的连接数，而不是命令数量。`totalConnections` 统计的是已建立的连接池条目数；待处理的握手会占用容量，但尚未计入已建立条目。该快照还包含 `connectionsCreated`、`connectionsDestroyed`、`connectionsFailed`、`averageIdleTime`、`averageUseCount` 和 `lastCleanup`。

销毁所属引擎即可关闭所有资源。目标上下文没有单独的 `disconnect`、`warmPool` 或 `drainPool` 操作。

## 连接生命周期事件 {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

重连事件宣告的是下一次握手尝试；它并非连接成功的凭据。请确保观察器不抛出异常。准入观察器失败会释放该准入并报告 `SSH_OBSERVER_ERROR`。后台观察失败会在销毁阶段报告，而不会中断无关的活跃工作。

### 健康检查 {#health-checks}

协议保活（keepalive）用于检测损坏的传输通道。在复用活跃连接之前，客户端会对照当前的 `known_hosts`、显式固定密钥（pin）或验证器检查其保存的主机密钥。被吊销或被拒绝的密钥会立即阻止新准入且不进行重连，并在现有租约结束后退役该连接。后续对信任文件的编辑不会静默中断正在进行的远程工作。

## 多主机连接池 {#multi-host-pooling}

连接标识涵盖有效的连接配置：主机、端口、账号、认证材料、代理身份、算法以及验证策略。凭据会在内部键中经过哈希处理，不会暴露在指标中。不同的密码、密钥字节或信任策略无法共享同一连接。每次获取连接时都会在大小上限内读取私钥文件；这些精确字节同时用于标识计算和认证，因此轮换密钥文件会改变连接标识。取消信号属于单次操作，而非连接标识的一部分。

发往同一目标的并发请求通过独立租约共享其连接。发往不相关目标的请求则独立获取连接，直至达到连接池容量上限。

## 性能优化 {#performance-optimization}

### 连接复用模式 {#connection-reuse-patterns}

在执行一组相关操作期间保持引擎存活。为每条命令重新创建引擎会抵消节省认证开销的好处。相反，应将引擎的作用域限定在拥有可靠 `finally` 清理的所有者内；不要在作业结束后让全局套接字继续存活。

根据不同并发连接标识的数量来规划容量，而不仅仅是根据命令数量。单个 SSH 连接可以承载多个命令通道，但 SSH 服务端的通道数限制仍然有效。

## 连接多路复用 {#connection-multiplexing}

SSH 通道通过池化连接对命令和传输进行多路复用。这不使用 OpenSSH 的 `ControlMaster` 套接字。旧的 `multiplexing` 配置没有任何运行时实现；0.13 版本已将其移除并会拒绝传入的值。请配置 `connectionPool` 以实现真正的连接复用。

## 错误处理 {#error-handling}

`autoReconnect` 仅在尚未分派任何命令之前，因权威性的 `ECONNRESET` 或 `EPIPE` 导致握手失败时才进行重试。`maxReconnectAttempts` 表示额外尝试的次数；设为 `3` 时最多允许四次握手。中止（Abort）、认证被拒和主机密钥被拒永远不会重试。

连接池永远不会重放已分派的命令。丢失确认响应、取消正在执行的命令或达到超时截止时间，都可能导致远程结果处于未知状态。Core 会报告 `ExecutionOutcomeUnknownError`；`.nothrow()` 不会将该不确定性转换为已完成的命令结果。在考虑再次尝试之前，请先核实远程状态的影响。请参阅 [SSH 可靠性](/zh/docs/targets/ssh/reliability)。

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

- 显式声明认证方式与经过验证的信任配置。
- 为相关操作复用同一个受控引擎，并等待其销毁完成。
- 按不同并发标识和长生命周期隧道的数量合理配置容量。
- 使用指标与实际执行结果来区分资源压力和真正的故障。

### 避免做法 ❌ {#donts-}

- 不要将超时或响应丢失视为远程变更必然失败的证明。
- 不要为了使池化连接可复用而禁用主机验证。
- 不要通过盲目调大容量来掩盖租约泄漏或未关闭的隧道句柄。
- 不要在所属引擎完成清理之前退出进程。

## 实现细节 {#implementation-details}

- `packages/ssh/src/connection-pool.ts`：准入控制、租约管理、连接退役与隧道。
- `packages/ssh/src/connection-identity.ts`：有效认证/信任标识计算。
- `packages/ssh/src/connection-pool-metrics.ts`：连接池指标快照。
- `packages/core/src/adapters/ssh/index.ts`：命令与结果适配。

## 另请参阅 {#see-also}

- [SSH 适配器](/zh/docs/core/execution-engine/adapters/ssh-adapter)
- [连接复用](/zh/docs/core/execution-engine/performance/connection-reuse)
- [SSH 隧道](/zh/docs/targets/ssh/tunneling)
- [错误处理](/zh/docs/core/execution-engine/features/error-handling)
