---
sidebar_position: 4
title: "SSH 隧道"
description: "本地与反向 SSH 端口转发"
slug: "/zh/docs/targets/ssh/tunneling"
locale: "zh"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH 隧道 {#ssh-tunneling}

## 概述 {#overview}

SSH 上下文暴露两种隧道类型：本地转发（`ssh -L`）和反向转发（`ssh -R`），两者均由 `@xec-sh/ssh` 所有，并在即将推出的 0.13 版本中通过 Core 适配器暴露。适配器中没有任何地方提供动态/SOCKS 转发或内置跳板机链式转发。

以下示例需要正在运行的 SSH agent（包含正确密钥）以及 `known_hosts` 中已验证的条目；缺少 agent 不会作为隐式身份验证。两种方法都会在需要时建立连接。两种转发方式都会直接绑定到 SSH 上下文的目标，包括当不同目标并发打开隧道时；不需要预先执行准备命令。

## 本地转发 {#local-forwarding}

将本地端口转发到远程主机可达的目标：

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` 反映当前状态。当 `tunnel()` 解析时，隧道已经开始监听。旧的无操作 `open()` 方法已在 0.13 中移除；请打开一个新隧道以创建另一个监听器。

可以同时打开多个隧道，包括通过同一台主机打开多个隧道：

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## 生命周期与恢复 {#lifetime-and-recovery}

每个本地或反向隧道都会在其池化的 SSH 连接上持有一个租约，直到它关闭为止。在隧道打开期间，空闲清理与最大存活时间清理无法驱逐该连接。`connectionPool.maxLifetime` 默认为一小时；设为 `0` 可禁用按年龄轮换。当连接不再被使用时才会应用轮换。

`await tunnel.close()` 是幂等的。它会停止接受新客户端、取消待处理的转发请求并销毁现有的已转发套接字；它不会等待半关闭的客户端自行发送 FIN。放弃隧道时请显式关闭。如果底层 SSH 传输失败，`closed` Promise 也会解析，并且 `isOpen` 会变为 false：

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

打开每个转发通道都有 15 秒的截止时间。底层 `SSHClient.forwardOut` API 接受可选的 `{ timeoutMs, signal }` 参数；取消、超时或传输关闭都会拒绝该请求，并释放在取消后返回的任何通道。已关闭的隧道不会被静默重建：由调用方负责重连/退避策略，并决定哪些操作可以安全重试。

## 反向转发 {#reverse-forwarding}

使本地服务能够从远程主机访问：

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` 默认为 `127.0.0.1`，而不是 `0.0.0.0`——除非你显式绑定更宽的范围，否则远程监听器仅限回环地址访问。将本地服务暴露给整个远程网络需要你主动选择开启，而不是默认行为。

反向隧道绑定到其 SSH 上下文的目标。不同服务器上的相同远程端口仍然是相互独立的资源，即使并发打开也是如此。不需要先运行任何命令。反向隧道拥有独占连接租约，因此不确定的全局分配不会使另一条命令的传输失效。与本地转发一样，它也暴露了 `closed`。

对于反向转发，`close()` 会在服务器确认移除监听器后才解析。它还会销毁本地桥接套接字。确认失败会使 `isOpen` 保持为 true 并保留连接租约；请重试同一个句柄。未收到响应的关闭操作会在 15 秒后以 `ETIMEDOUT` 拒绝，因为其结果未得到确认。迟到的成功确认仍会完成 `closed`。丢失 SSH 传输会释放本地资源并解析 `closed`；这表明本地隧道已不可用，而不能证明断开连接的服务器何时察觉到连接丢失。Xec 绝不会静默重连反向监听器。

底层的 TCP 和 Unix 远程转发（`SSHClient.forwardIn` 和 `forwardInStreamLocal`）使用相同的 `dispose()`/`closed` 契约。本地转发的关闭通过关闭其本地监听器来确认；失败的关闭操作同样会保留租约，直到重试成功或传输关闭。

## 相关文档 {#related-documentation}

- [SSH 概述](./overview.md) - 基础知识与命令执行
- [连接配置](./connection-config.md) - 隧道运行所依赖的连接池
- [身份验证](./authentication.md) - 连接到隧道经过的主机
