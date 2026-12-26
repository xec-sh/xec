---
title: "连接与故障"
description: "管理 SSH 连接租约、取消操作与远程结果，避免重复执行不确定的操作。"
slug: "/zh/docs/ssh/connections"
locale: "zh"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# 连接与故障 {#connections-and-failures}

一次成功的连接会建立经过身份认证的传输通道，但这并不会让后续命令具备事务性。请区分连接失败、显式的远程失败以及从未收到响应这三种情况。

## 连接所有权 {#connection-ownership}

每个 `SSHClient` 独占一条传输通道。并发调用 `connect` 或替换仍处于活动状态的连接会被拒绝。使用完毕后请调用 `dispose()`；它会启动优雅的本地关闭流程，并带有受限的强制清理机制。释放连接（disposal）并不代表远程进程已停止。

当需要让独立操作复用经过身份认证的连接时，请使用连接池：

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

租约具有幂等的 `release()` 方法：连续调用两次不会释放其他借用方的所有权。容量上限包含正在建立中的连接。连接淘汰会等待活跃借用方完成；空闲清理不会打断其正在执行的工作。当所有容量均处于活跃或预留状态，且没有可复用的匹配连接时，`acquire` 会以 `ENOBUFS` 拒绝请求；它不会驱逐活跃租约，也不会在无界的全局队列中等待。显式调用 `pool.dispose()` 会终止池中其余的连接与隧道，因此请先等待活跃操作汇聚完成再释放连接池。

连接池标识涵盖身份认证与信任策略，包括回调标识、算法以及私钥字节内容。因此，轮换密钥文件时绝不会借用到使用旧密钥内容认证的连接。外部传入的套接字是独占的。在再次借出已缓存的连接之前，连接池会重新检查当前的主机信任策略，但不会追溯撤销正在进行中的活跃操作。

## 截止时间与取消 {#deadlines-and-cancellation}

| 边界 | 控制项 | 含义 |
| --- | --- | --- |
| 连接与主机验证 | `readyTimeout`、连接 `signal` | 限制建立连接与等待验证器的时间 |
| 排队中或运行中的命令 | `exec(..., { signal })` | 取消准入排队或已占有的通道 |
| 命令请求确认 | `channelOpenTimeoutMs` | 限制服务器接受请求的确认等待时间 |
| Shell、子系统或转发请求 | `timeoutMs`、`signal` | 限制打开操作并安全处理迟到的回复 |
| SFTP 活动 | `operationTimeoutMs` | 限制无活动超时；有传输进展会续期截止时间 |
| SFTP 准入 | `maxPendingRequests` | 限制未完成的请求与流数量 |

请求确认截止时间并非命令执行的持续超时时间。请使用带有预期命令截止时间的 `AbortSignal`。在命令派发前取消会报告 `ABORT_ERR`；派发之后若丢失完成证据，则会报告 `SSHOutcomeUnknownError`。关闭本地通道无法证明远程写入或进程已被撤销。

## 显式处理结果 {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` 是机器可读的错误码。`SSHOutcomeUnknownError` 带有 `outcome: 'unknown'` 并保留其原始原因（cause）。`SSHOutputLimitError` 同样带有未知结果状态、触发限制的流与字节上限，以及受限的部分 stdout/stderr。请将部分输出视为应用数据：其中可能包含敏感凭据，不应写入不受限制的诊断日志。

连接池可以对建连阶段的 `ECONNRESET` 与 `EPIPE` 失败进行重试。默认情况下会额外尝试三次、每次间隔一秒；可通过 `autoReconnect`、`maxReconnectAttempts` 和 `reconnectDelay` 进行配置。连接池绝不会重放已派发的命令。身份认证被拒、主机密钥被拒以及取消操作均不属于可自动重试的瞬态权限失败。

## 资源限制 {#resource-limits}

默认情况下，客户端允许最多八个并发命令通道以及至多 256 个等待中的请求。这些命令准入限制在当前版本中是固定的；其他类型的通道同样会消耗服务器的会话容量。命令输出默认每路流保留 10 MiB。请求打开的默认截止时间为 15 秒；SFTP 无活动超时默认为 30 秒，每个子系统最多支持 256 个挂起的请求与流。对于大数据量输出，请使用禁用数据保留的流式传输模式，并保持下游背压（backpressure）完好。

连接池默认容量为 10 个连接，空闲生命周期为 5 分钟，最大生命周期为 1 小时。这些属于准入与复用策略，并非远程进程的截止时间。将某项生命周期设为零会禁用该特定的过期机制，但不会禁用容量限制。

## 另请参阅 {#see-also}

- [信任与加密](./security.md)
- [通道与文件](./channels-and-files.md)
- [Core 错误处理](../core/execution-engine/features/error-handling.md)
- [SSH 目标可靠性](../targets/ssh/reliability.md)
