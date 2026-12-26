---
sidebar_position: 2
title: "SSH 身份验证"
description: "通过共享的 Xec SSH 连接契约配置密钥、代理、密码与严格主机信任。"
slug: "/zh/docs/targets/ssh/authentication"
locale: "zh"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# SSH 身份验证 {#ssh-authentication}

## 概述 {#overview}

Xec 已发布的 0.13.0 API 使用来自 `@xec-sh/ssh` 的统一 `SSHConnectionConfig`。Core 在 `$.ssh(...)` 中接收该连接策略。身份验证可以使用私钥内容或路径、密码、代理，或 keyboard-interactive 处理器。主机身份验证是一项独立要求，默认启用严格的已知主机校验。

## 私钥身份验证 {#private-key-authentication}

`privateKey` 包含密钥内容，而 `privateKeyPath` 指定文件路径。请只提供其中一个字段，不要同时设置。文件系统 API 不会自动展开 `~`；请构造基于用户主目录的绝对路径：

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

OpenSSH 容器和未加密的 PEM 密钥在校验和身份验证阶段使用同一个解码器。加密的 PEM/PKCS8 密钥会在进入原生解析之前被拒绝；请改用受工作量限制的加密 OpenSSH 密钥或 SSH 代理。受支持的算法以及大小/工作量限制记录在[信任与密码学](../../ssh/security.md#keys-and-signing)中。PuTTY PPK 和旧版 DSA 密钥均会被拒绝。

### 使用前校验密钥 {#validating-a-key-before-use}

当设置表单或配置工具需要在连接前进行检查时，可使用 SSH 包提供的校验函数。校验并不会对主机进行身份验证，也不表示已授权使用该密钥。

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` 和 `validatePublicKey` 是异步函数，会对真实的密钥材料进行解码。`validateSSHOptions` 会检查连接输入以及是否提供了显式的身份验证方法。身份验证只解析一次密钥；连接池在将密钥交给传输层之前不会再次单独解析。

权限检查独立于密码学校验。POSIX 检查会拒绝同组用户或其他用户的访问权限，并要求文件为所有者可读的常规文件。Windows ACL 保护需要采用适配平台的方法进行检查，POSIX 辅助函数会将其报告为不支持。

## 密码身份验证 {#password-authentication}

在构造目标之前先获取凭据，并避免其出现在命令参数和诊断信息中：

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

对于代理（agent），请提供其套接字路径或类型化的 `SSHAgent` 实现。转发代理会授予远端使用其签名能力的权限；请仅对预期目标启用 `agentForward`。`authHandler` 用于控制显式的身份验证序列；`tryKeyboard` 和 `onKeyboardInteractive` 用于处理交互式质询。

## 主机密钥验证 {#host-key-verification}

| 配置 | 效果 |
| --- | --- |
| `hostKeyChecking: 'strict'` | 默认：拒绝未知、已变更或已吊销的密钥 |
| `hostKeyChecking: 'accept-new'` | 显式记录未知密钥；拒绝变更和吊销的密钥 |
| `hostKeyChecking: 'off'` | 显式禁用主机身份验证 |
| `expectedHostFingerprint` | 要求提供经过独立验证的 SHA256 指纹 |
| `hostVerifier` | 应用由调用方提供的原始密钥布尔值/Promise 校验器 |

设置 `knownHostsPath` 可指定显式的信任文件；否则客户端会使用 `~/.ssh/known_hosts`。不要同时混用指纹固定（pin）和自定义校验器。旧版 `hostHash` 选项已被拒绝。支持算法约束，但无法启用运行时或包策略不支持的算法。

身份验证或主机密钥拒绝不会自动重试。通过 `probeHostKey` 观测到的新密钥在经过独立验证之前仍处于未受信任状态。有关首次使用时的写入恢复与吊销行为，请参阅[主机信任](../../ssh/security.md#host-trust)。

## 安全最佳实践 {#security-best-practices}

在建立生产连接前先预置主机信任。将私钥和密码保存在合适的凭据提供程序中。优先使用具有最小必要权限的代理或密钥。当远程操作可以使用专用凭据时，避免转发代理。

密钥轮换会改变连接池的身份验证凭据。在重新借出缓存的连接前会重新检查主机信任，但修改文件并不会远程吊销已处于活动状态的会话。请根据应用自身的授权策略主动回收这些会话。

SSH 登录与 sudo 属于不同的安全边界：sudo 凭据传递方式请参阅 [sudo 安全性](./sudo-security.md)。

## 相关文档 {#related-documentation}

- [SSH 库](../../ssh/overview.md)
- [连接配置](./connection-config.md)
- [交互式 Shell 与主机指纹固定](./interactive-shell.md)
- [信任与密码学](../../ssh/security.md)
