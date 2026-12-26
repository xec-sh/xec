---
title: "SSH 库"
description: "独立于 Xec 命令执行之外，使用 @xec-sh/ssh 实现类型化的连接、通道、SFTP 与端口转发。"
slug: "/zh/docs/ssh/overview"
locale: "zh"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# SSH 库 {#ssh-library}

`@xec-sh/ssh` 是 Xec Core 所使用的连接与协议层。当你在构建终端、文件管理器、传输服务或其他需要直接持有 SSH 通道的应用时，可以使用它。如果是进行命令自动化，请使用 [SSH 目标](../targets/ssh/overview.md)：Core 额外提供了参数转义、工作目录、环境变量、sudo 策略以及统一的执行结果模型。

**可用性：** `@xec-sh/ssh` 自 Xec 0.13.0 起发布。使用本指南时请固定到该版本或更高版本。Xec 0.12.0 不包含此 SSH 包。

## 从单个连接开始 {#start-with-one-connection}

以下示例使用已配置好套接字的 SSH agent。请先在 `~/.ssh/known_hosts` 中配置经过独立验证的服务器密钥。

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` 接收一条由远程服务器解释执行的完整命令字符串。它不会对插入该字符串的任意文本进行转义。对于动态参数，请优先使用 Core 的标签模板。返回的输出会保留空白字符。远程返回非零退出码属于正常命令结果；如果丢失了完成确认，则会以显式的未知结果（unknown-outcome）错误拒绝。

## 选择所属 API {#choose-the-owning-api}

| 需求 | 公开入口点 |
| --- | --- |
| 以带引号的参数和统一结果运行命令 | `@xec-sh/core` 中的 `$` |
| 持有连接及其通道 | `@xec-sh/ssh` 中的 `SSHClient` |
| 在有界容量下共享已认证的连接 | `SSHConnectionPool` |
| 在不建立连接的情况下检查密钥 | `SSHKeyValidator` |
| 检查或维护显式的主机信任 | `KnownHostsVerifier` 和 `sshHostFingerprint` |
| 实现由应用控制的签名机制 | `SSHAgent` |
| 编排部署与可恢复工作流 | `@xec-sh/ops` |

该包负责认证、主机信任、多路复用、通道限制、SFTP、端口转发以及传输层清理。Core 直接使用这套实现，而不再单独维护第二套连接池或协议包装器。协议内部实现不对外提供公开包导出。

## 运行时契约 {#runtime-contract}

最低 Node.js 版本要求为 20.19.0。该实现采用 ESM，并使用标准的 `node:crypto`、`node:net`、`node:fs` 和 `node:stream` API。它不包含任何 C++ 原生插件、NAN 依赖、WASM 加密模块或安装时编译步骤。

Bun 和 Deno 通过其 Node 兼容 API 运行，且需要针对所使用的发行版进行互操作性验证。算法可用性是根据实际运行时能力动态检测的，而非根据版本号推断。缺失的能力会从协商中移除对应算法，而不会退回到更弱的替代算法。

这是一个客户端库。它不提供 SSH 服务端，不复刻 OpenSSH 的配置文件解析器，也不实现浏览器端 SSH 传输。私有实现测试并不构成对所有操作系统或服务端的认证保证。

## 另请参阅 {#see-also}

- [连接与故障处理](./connections.md)
- [通道与文件](./channels-and-files.md)
- [信任与加密](./security.md)
- [与 ssh2 的对比及迁移](./comparison.md)
