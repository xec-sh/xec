---
sidebar_position: 8
title: "SSH 可靠性与所有权"
description: "Xec 负责管理连接策略、有界操作以及明确的失败报告。"
slug: "/zh/docs/targets/ssh/reliability"
locale: "zh"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# SSH 可靠性与所有权 {#ssh-reliability-and-ownership}

面向目标的操作请使用 `@xec-sh/core`；当应用需要交互式通道或完整的 SFTP 客户端时，请使用 `@xec-sh/ssh`。公共类型、认证适配器和操作生命周期均归属于 Xec。应用程序只需导入所拥有的 SSH 包及其契约；其私有协议层派生自 ssh2。无需系统级 SSH 可执行文件或额外的独立传输类型。本页描述已发布的 0.13.0 API。

## 命令与不确定结果 {#commands-and-uncertain-outcomes}

成功的命令必须具有退出状态码或终止信号，并完成通道交付。如果通道在未收到这两者之一的情况下关闭，则会以 `EXECUTION_OUTCOME_UNKNOWN`、`kind: 'outcome-unknown'` 和 `recoverable: false` 失败。当命令派发后连接断开或确认丢失时也是如此。适配器与 `.retry()` 均不会重放该操作，从而避免仅仅因为响应丢失而将部署或数据库变更重复执行两次。

在派发命令之前，连接建立阶段可以进行重试。由于命令尚未开始执行，显式的通道打开拒绝也可以在有界预算内重试。一旦执行可能已经开始，恢复就必须通过检查其实际副作用，或使用应用级操作 ID 与持久化凭证（receipt）来进行。

`SSHClient.exec` 默认将每个流保留的输出限制为 10 MiB。您可以配置 `maxBuffer`，或配合流式消费者使用 `collectStdout: false` / `collectStderr: false`。UTF-8 输出会在数据包组装后进行解码；`Buffer` 输入则保留原始字节。`AbortSignal` 会同时取消排队中与运行中的工作，但它无法保证远端进程及其子进程必然已终止。

## 受管文件传输 {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

相同的请求选项适用于 `uploadFile`、`downloadFile` 和 `uploadDirectory`。`timeoutMs` 限制子系统的打开时间；`operationTimeoutMs` 衡量请求的非活动超时。传输进度会刷新该非活动截止时间。取消操作或请求停滞会关闭该 SFTP 子系统并结算其所有未完成操作，而不会关闭无关的 SSH 通道。流会尊重消费者背压；已打开的空闲写入器不会仅仅因为调用方尚未提供更多数据而超时。

默认值为：打开子系统 15 秒、无请求进展 30 秒，以及每个子系统最多 256 个并发未完成请求/流。文件操作会在清理完成前持续保留池化的连接；空闲连接池驱逐不会中断该操作。失败的批次会停止派发新工作，并在释放子系统前等待已派发的工作排空。高阶目录传输在传输不完整时会直接拒绝，而不会静默地将部分复制视为成功。

写入中断会报告未知结果：目标端可能已经写入部分字节。传输不具备原子替换、快照、可恢复事务或自动跨服务器复制的语义。请在重试前根据应用策略校验或清理部分写入的目标。隐藏文件和空目录会被包含；符号链接和特殊文件不会被复制。包含路径分隔符的待下载目录名将被拒绝。调用方仍需选择可信的本地目标路径：这些辅助函数不是文件系统沙箱，也无法防范在并发修改下的本地目录中发生符号链接替换。

## 连接与反向监听器 {#connections-and-reverse-listeners}

`connectionPool.maxConnections` 限制就绪连接**以及正在进行中的握手**总数（默认为 10）。命令、传输和本地隧道在连接可被驱逐前会先获取租约。达到容量上限时，Xec 可以替换一个空闲连接；如果所有槽位都在忙碌中，新操作将因 `ENOBUFS` 而失败。此时请取消或等待现有工作完成，或显式提高预算。即便禁用连接复用，系统仍会跟踪连接、应用预算限制并在最后一个操作结束后关闭它们。`dispose()` 是终态操作，会取消所有等待中的握手；若要开启新生命周期，请创建新的适配器。

连接池诊断会将持有活跃租约的连接统计为活跃连接，未持有租约的统计为空闲连接。SSH 协议保活（keepalive）可在不在目标上执行命令的情况下检查链路存活。已过期的空闲连接及其针对单目标的锁状态会被回收；清理操作不会拆散活跃的锁队列。

反向隧道拥有一条**专用连接**，并沿用与其他操作相同的目标、凭据、主机校验与连接预算。这可以将不确定的全局 SSH 请求与命令和文件传输隔离开来。`reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` 会等待服务器确认分配的端口。`timeoutMs` 限制认证完成后的分配确认时间；连接的 `readyTimeout` 限制认证时间。取消操作仅作用于连接建立和端口分配阶段，不会作用于已经返回的隧道；请显式关闭该隧道。

`SSHClient.forwardIn(address, port, onConnection, request)` 和 `forwardInStreamLocal(path, onConnection, request)` 使用相同的 15 秒默认确认截止时间。显式的服务器拒绝会让底层连接保持可复用状态。派发后发生超时、断连或取消则会报告 `SSH_OUTCOME_UNKNOWN`（由 Core 映射为 `EXECUTION_OUTCOME_UNKNOWN`）并使该连接失效，因为监听器可能已在远端存在，且 SSH 全局回复没有请求 ID。延迟到达的回复也无法恢复该监听器。共享同一个客户端的底层调用方必须妥善处理这种连接级故障；建议为反向监听器使用专用客户端。

成功的 `close()` 会等待解绑确认。如果解绑被拒绝或超时，句柄仍归属当前所有方，可重试关闭。当传输断开时，`closed` 同样会 resolve；但这仅表示释放了**本地所有权**，并不证明网络分区期间远端已立即完成清理。对于结果未知的端口分配，切勿盲目重复执行。

## 交互式与高级客户端 {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

该客户端提供 shell、exec、子系统、TCP 与 Unix 套接字转发、反向转发、SFTP 流/句柄/元数据/扩展、键盘交互式认证、主机密钥固定（pin）以及自定义 Agent。导入 `SSHAgent` 即可实现硬件支持或应用受控的签名器；Xec 会将其适配到自身传输层。`connection` 仅暴露生命周期事件。请使用 `requestSubsystem`、`setNoDelay`、`denyNewSessions`、`requestSFTP`、转发或命令方法来替代直接的传输层调用。在将已有客户端连接到另一台主机之前，请先销毁它。直接调用 `SSHAdapter.tunnel` 和 `reverseTunnel` 时需要显式传入目标参数；使用 `$.ssh(target).tunnel(...)` 则可自动绑定目标。预先执行命令不再用于隐式选择转发目的地。

请使用 `stat` 来区分文件缺失与连接错误。兼容接口 `exists` 的回调也会在其第二个参数中提供可选的错误信息。仅凭一个否定的布尔值无法断定文件确实不存在。

## 统一连接契约 {#one-connection-contract}

`$.ssh(...)`、`SSHAdapter` 目标以及 `SSHClient.connect(...)` 共享 Xec 的 `SSHConnectionConfig`。Agent 套接字与普通 `SSHAgent` 对象、键盘交互式处理器、显式主机指纹、算法限制以及握手取消都不需要引入底层传输库。适配器默认值提供统一策略；明确定义的目标选项会覆盖默认策略。

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

连接池身份涵盖完整的有效连接策略，包括 Agent/回调身份及算法约束。密钥文件会在获取连接前读取，因此轮换后的密钥字节不会误借用先前的连接。由外部传入的套接字始终保持独占。已取消的借用请求无法获取现有的已认证套接字。命令超时会取消对应的通道；连续多次失败会在其余用户完成后淘汰该连接。每次复用前都会重新校验当前的主机信任策略；吊销 Agent 或授权不会追溯终止正在运行的活跃操作。请根据应用策略显式销毁这些会话。

## 自主拥有的传输层与发布产物 {#transport-patches-and-release-artifacts}

协议与底层生命周期归属于 @xec-sh/ssh。Core 委托该包处理传输；仅存在于根仓库的依赖补丁、传输层捆绑以及特殊的预打包副本均已移除。有关源码渊源、具体修复项及有意为之的兼容性变更，请参阅[对比说明](../../ssh/comparison.md)。

SSH 发布门禁会安装已获准发布的精确 Core 和 SSH 归档文件，并检查其公共 API、严格类型声明以及面对恶意对端时的行为。在开发检出目录中，同一命令可对现有构建产物打包一次。发布准备阶段会提供其已打包的文件；验收阶段不会重新构建或重新打包它们。合成网络检查使用回环地址与外部截止时间，无需 Docker 或真实可用的应用凭据。

## 验证与局限 {#verification-and-limits}

原生协议测试涵盖密码学、密钥、Agent 帧编解码、密钥重协商（rekeying）、通道流控信用（channel credit）以及 SFTP 确认机制。生命周期测试覆盖回调缺失、取消操作、回复丢失、有界队列以及文件系统路径处理。OpenSSH 互操作性夹具属于独立测试套件；若必需的夹具不可用，将视为环境准备失败，而非通过测试。

这些都是针对特定场景的检查，并不等同于声称所有潜在的协议缺陷都已被消除。软件包发布与生产机群启用拥有各自独立的证据与授权边界。

## 另请参阅 {#see-also}

- [SSH 库概览](../../ssh/overview.md)
- [信任与密码学](../../ssh/security.md)
- [与 ssh2 的对比](../../ssh/comparison.md)
