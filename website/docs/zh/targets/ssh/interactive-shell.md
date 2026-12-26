---
sidebar_position: 8
title: "交互式 SSH Shell"
description: "使用现有的 Xec SSHClient 连接，实现支持固定指纹、取消操作与有界 Shell 请求的交互式 PTY。"
slug: "/zh/docs/targets/ssh/interactive-shell"
locale: "zh"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# 交互式 SSH Shell {#interactive-ssh-shells}

在构建交互式终端时，直接导入现有的 SSH 实现：

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

这个已发布的 0.13.0 包提供了与 Core 的 SSH 适配器相同的客户端与连接池。有关其公开边界，请参阅[库指南](../../ssh/overview.md)。

## 发送凭据前固定主机指纹 {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` 可在不进行认证的情况下探测 SHA256 主机指纹。在与其他独立来源比对之前，探测到的值是不可信的。`sshHostFingerprint(rawPublicKey)` 会根据二进制公钥计算相同 OpenSSH 格式的指纹；authorized keys 文本行必须先进行 base64 解码。

将事先验证过的指纹传递给 `connect`：

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

在使用此示例之前，必须要求同时提供这两个配置值。未指定指纹固定（pin）时，客户端默认采用严格的 known-hosts 验证。切勿在未经独立验证的情况下，直接将 `probeHostKey()` 的结果作为受信任指纹。

指纹不匹配会在认证之前以 `EHOSTKEY` 失败。`expectedHostFingerprint` 不能与自定义的 `hostVerifier` 同时使用；它会对原始密钥计算哈希。旧版 `hostHash` 选项会被拒绝。现有适配器用户仍可继续使用 `hostKeyChecking` 和 `knownHostsPath`：信任策略会参与连接池键（pool key）的构成，并在重连时保持不变。

## 生命周期与字节处理 {#lifecycle-and-byte-handling}

`connect` 接收一个用于连接建立阶段的 abort signal。`requestShell` 接收其自身的 `{ timeoutMs, signal }`；默认超时时间为 15 秒。超时、中止或连接关闭都会使请求拒绝，移除对应监听器，并销毁延迟到达的通道。这些选项仅限定建立阶段的边界；已建立的 shell 的生命周期由调用方全权负责。

`dispose()` 会请求优雅断开连接，并设有 1 秒回退超时。`dispose(true)` 会立即销毁连接。当所有者离开或失去授权时，请务必调用释放方法。连接失败后，绝对不能自动重放交互式命令。

在终端输出到达流式解码器或终端仿真器之前，请始终将其保留为原始字节。接收输入时请使用通道的背压机制。将该 API 暴露给远程访问的应用程序，还必须自行实现授权、主机信任存储、按所有者划分的会话限制、输出限制、断开超时以及审计。Omnitron 的终端服务就是这样一个使用方；这些控制平面职责不属于 Xec 传输层的实现范畴。
