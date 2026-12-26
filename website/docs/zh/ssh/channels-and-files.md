---
title: "通道与文件"
description: "以明确的所有权与有界清理方式使用强类型 PTY、SFTP 流和端口转发。"
slug: "/zh/docs/ssh/channels-and-files"
locale: "zh"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# 通道与文件 {#channels-and-files}

命令执行、交互式终端、文件传输和端口转发共享同一套 SSH 连接实现。请将资源的生命周期控制在拥有它的回调作用域之内，或者显式释放所返回的句柄。

## 交互式通道 {#interactive-channels}

`withShell` 在回调的生命周期内持有 PTY 的所有权。在返回之前请等待远程通道关闭。请求超时仅限制通道打开阶段；应用程序需单独约束所返回通道的使用时长：

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

当回调之外的另一个所有方需要持有该通道时，请使用 `requestShell`。该通道是一个带 `stdout`、`stderr`、`resize` 和 `signal` 操作的强类型双工流。发送信号只是向远程请求相应动作，并不证明信号一定送达或进程已被终止。请在写入前先挂载错误监听器与终止监听器。请求阶段的 signal 会中止打开操作；完成交接后，通道的所有方必须负责其后续生命周期。在示例中，同一个 signal 同时约束了等待通道关闭的过程，而 `withShell` 会在回调落定时销毁通道。

关于终端应用的完整连接与公钥固定（pinned-key）示例，请参阅[交互式 SSH](../targets/ssh/interactive-shell.md)。

## SFTP 流 {#sftp-streams}

使用 Node 流组合，使读取错误、写入错误和背压都能传递到同一所有方：

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

deadline 约束总耗时；SFTP 空闲超时限制则约束停滞的请求。正常的下游背压不会被计为网络停滞。中断的下载可能会留下不完整的本地文件。若要用于正式发布，请先写入由应用持有所有权的临时文件，校验通过后再执行应用预期的提交操作。

当回调所有权不便使用时，`requestSFTP` 会暴露强类型的回调/流接口。调用方必须负责结束或销毁该子系统。会话关闭会结算所有挂起中的操作；延迟到达的回调无法重新获得所有权。

对于小文件，`sftp.readFile(path, options, callback)` 默认最多收集 64 MiB 数据。其 `maxBytes` 选项接受 0 到 1 GiB 之间的整数，并在打开文件之前进行校验；超过限制会使读取失败并关闭所持有的句柄。该限制针对实际接收的字节数，而非服务器声称的文件大小。对于更大的文件请使用流。传输工作线程数与分块大小均受有界控制；失败的句柄操作不会静默退回到按路径重试。

## 便捷传输方法 {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

`putFile` 和 `getFile` 都是**本地路径在前**。若要控制单次传输的截止时间或 SFTP 准入限制，请在 `withSFTP` 内部调用并将该子系统作为第三个参数传入。第四个参数用于传递传输选项，而非子系统生命周期选项。这些传输方法不提供部署事务、内容校验或回滚能力。写入成功的确认并不等同于远程文件系统的持久化落盘保证。当服务器和应用需要落盘保证时，请使用受支持的 SFTP fsync 扩展并检查其实际返回结果。

目录传输方法会保留空目录，不会穿越符号链接或特殊文件，并在拼接路径前拒绝不安全的远程条目名称。遍历默认限制为最大深度 64、最多 10,000 个条目（包括被过滤的条目）；可通过目录选项调整这些限制。下载会在替换目标前将每个文件私密暂存，拒绝覆盖已存在的符号链接目标，并校验观测到的目录身份。在操作期间，目标路径必须由调用方独占所有权。跨平台文件系统 API 无法防止另一本地写入方并发替换任意祖先目录；整个目录的下载并非原子事务。`mkdir` 通过 SFTP 执行，不会退回到构造 shell 命令的方式。

## 转发 {#forwarding}

| API | 所有权 |
| --- | --- |
| `forwardOut` | 由调用方拥有的出站 TCP 通道 |
| `forwardOutStreamLocal` | 出站 Unix 套接字通道 |
| `forwardIn` / `forwardInStreamLocal` | 带 `dispose()` 和 `closed` 的已确认远程监听器 |
| `SSHConnectionPool.tunnel` | 本地监听器及其连接租约 |
| `SSHConnectionPool.reverseTunnel` | 专用连接及远程监听器所有权 |

两个 StreamLocal 方法都要求对端兼容 OpenSSH。在默认厂商检查下，对端必须声明为 OpenSSH 5 或更高版本。对端还必须支持 Unix 套接字转发并在其服务端配置中允许该功能。

在命令自动化场景中，请优先使用 [Core 的绑定目标隧道 API](../targets/ssh/tunneling.md)。连接池的直接转发方法要求提供显式的连接配置。

SSH 响应 FIFO 中没有用于远程监听请求的应用程序请求 ID。丢失分配确认会使该连接失效并报告未知结果；绝不能静默发起第二次分配。关闭远程监听器时会等待解绑确认。被拒绝或超时的解绑操作会保留所有权，以便后续进行对账或有意识地重试。

## 另请参阅 {#see-also}

- [连接与故障](./connections.md)
- [信任与密码学](./security.md)
- [Core 中的文件操作](../core/execution-engine/features/file-operations.md)
