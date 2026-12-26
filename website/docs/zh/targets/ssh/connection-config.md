---
sidebar_position: 3
title: "SSH 连接配置"
description: "连接池、超时设置与适配器级 SSH 全局配置"
slug: "/zh/docs/targets/ssh/connection-config"
locale: "zh"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# SSH 连接配置 {#ssh-connection-configuration}

## 概述 {#overview}

配置分为两个不同的层级。单条命令级选项（`host`、`username`、`privateKey`、`hostKeyChecking` 等）会在每次调用 `$.ssh({...})` 时传入，详见[身份认证](./authentication.md)。本文档介绍的是另一层级：适配器级别的设置——包括连接池大小、SFTP 并发度和 sudo 默认值——它们适用于当前进程发起的所有 SSH 连接，只需全局配置一次，无需每次调用重复指定。

## 连接池 {#connection-pooling}

连接池默认开启。通过同一个 `$.ssh(...)` 上下文向同一主机发起的调用会复用同一个底层连接：

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

连接按用户名、主机、端口**以及**凭据指纹（对密钥/口令/密码进行哈希——绝不会以明文存储或记录日志）进行分池缓存。以不同凭据访问同一 `user@host` 的两次调用会各自获得独立连接，而不会静默共用一条连接。

### 连接池默认配置 {#pool-defaults}

| 设置项 | 默认值 | 含义 |
|---|---|---|
| `enabled` | `true` | 连接池开关 |
| `maxConnections` | `10` | 每个适配器实例的连接数上限 |
| `idleTimeout` | `300000` (5 分钟) | 空闲连接超过此时长后关闭 |
| `maxLifetime` | `3600000` (1 小时) | 空闲连接超过此时长后符合回收条件；正在使用的租约连接会被保留 |
| `keepAlive` | `true` | 按间隔发送保活探测包 |
| `keepAliveInterval` | `30000` (30 秒) | 保活发送间隔 |
| `autoReconnect` | `true` | 检出连接时若发现已断开则自动重连 |
| `maxReconnectAttempts` | `3` | 放弃重连并新建连接前的最大尝试次数 |
| `reconnectDelay` | `1000` | 重连尝试的基础延迟（乘以当前尝试次数） |

保活机制使用 SSH 传输层请求，不会在远端主机上执行 Shell 命令。

### 应用适配器级配置 {#applying-adapter-wide-configuration}

`.xec/config.yaml` 中没有按目标设置的连接池配置——CLI 的目标解析器（`apps/xec/src/utils/command-base.ts`）只会将配置好的目标中的 `host`、`username`、`port`、`privateKey`、`password`、`passphrase`、`hostKeyChecking`、`knownHostsPath` 和 `env` 转发给 `$.ssh(...)`。连接池、SFTP 和 sudo 设置需在代码中为整个进程统一配置一次：

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` 会替换默认的 `$` 实例，因此请在启动时、任何 `$.ssh(...)` 调用之前执行一次。若需在同一进程中使用多套相互独立的配置，请直接构造并注册适配器实例：

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### 连接池行为 {#pool-behavior}

1. 检出连接时会通过 `.isConnected()` 检测状态；若连接已断开且开启了 `autoReconnect`，适配器会先尝试重连（最多 `maxReconnectAttempts` 次，每次延迟递增），若仍失败再回退到新建连接。
2. 在命令派发前发生的连接失败可以进行重试。一旦命令可能已经抵达服务器，响应中断会直接报告给调用方，以便在重试前先核实远端状态与副作用。
3. 后台清理任务每 60 秒运行一次，关闭空闲时间超过 `idleTimeout`、存活时间超过 `maxLifetime` 或已失效的连接——正在执行命令的连接绝不会在使用中途被驱逐。
4. 当需要新建连接而连接池已达 `maxConnections` 上限时，会驱逐最近最少使用的空闲连接以腾出名额。

### 指标 {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## 超时设置 {#timeouts}

系统中存在两个相互独立的超时控制：

- **命令执行超时** — 单条命令在被强行终止前允许运行的最大时长。可在 SSH 上下文上通过 `.timeout(ms)` 按次设置，或通过 `configure({ defaultTimeout: 30_000 })` 全局设置（30 秒为内置默认值，由所有适配器共享，并非 SSH 专用）。

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **连接/握手超时** — 建立 TCP+SSH 握手允许消耗的最大时长。可在 SSH 目标上设置 `readyTimeout`，或在适配器上使用 `defaultConnectOptions` 作为共享默认值。

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

超时的命令会将其使用的连接直接从连接池中移除（该连接上的通道可能正处于写入中途，且调用方已不再持有其所有权），而不会放回池中复用。

## SFTP 并发控制 {#sftp-concurrency}

文件传输（`uploadFile`、`downloadFile`、`uploadDirectory`）使用 SFTP，可按需禁用或调优：

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

当设置 `sftp.enabled: false` 时，调用 `uploadFile`/`downloadFile`/`uploadDirectory` 会直接抛出 `AdapterError` 而不会发起连接。

## 故障排查 {#troubleshooting}

| 现象 | 可能原因 | 调整方式 |
|---|---|---|
| 连接挂起随后超时 | 防火墙拦截或端口错误 | 调整 `defaultConnectOptions.readyTimeout`，并核查端口号 |
| `HOST KEY VERIFICATION FAILED` | 主机已重建，或存在中间人拦截连接 | 通过可信渠道核实新指纹，再替换固定的公钥记录 |
| 连接池耗尽 / 命令排队 | 扇出并发量过大而 `maxConnections` 过低 | 调高 `connectionPool.maxConnections` |
| 每次命令都新建连接 | 连接池被禁用、连接参数不一致或连接不健康 | 检查连接池设置，并保持认证参数与端点配置稳定 |

## 相关文档 {#related-documentation}

- [SSH 概述](./overview.md) - 基础用法与命令执行
- [身份认证](./authentication.md) - 单条命令的连接与认证选项
- [隧道转发](./tunneling.md) - 通过连接池复用通道进行端口转发
- [批量操作](./batch-operations.md) - 同时跨多台主机执行操作
