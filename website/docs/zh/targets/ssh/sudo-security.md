---
sidebar_position: 6
title: "安全的 Sudo 密码处理"
description: "SSH 适配器如何传递 sudo 密码，以及每种方式的实际安全属性"
slug: "/zh/docs/targets/ssh/sudo-security"
locale: "zh"
canonicalId: "targets/ssh/sudo-security"
canonicalSha256: "d11210b407d06d3a"
---

# 安全的 Sudo 密码处理 {#secure-sudo-password-handling}

## 概述 {#overview}

在 SSH 命令上设置 `sudo` 会将*整条*命令包裹在 `sudo`（或 `sudo -u <user>`）中——请勿自己在命令字符串中再写 `sudo`，也不要将命令作为单独的参数传给 `$.ssh()`：目标是 `$.ssh()` 接收的唯一参数，而命令来自后面的标签模板字符串。

```typescript
await $.ssh({
  host: 'server.example.com',
  username: 'user',
  sudo: {
    enabled: true,
    password: process.env['SUDO_PASSWORD'],
    passwordMethod: 'secure',
  },
})`apt-get update`;
```

`sudo` 只能在初始调用 `$.ssh({...})`（对象形式）时设置——没有像 `.env()` 或 `.timeout()` 那样的 `.sudo(...)` 链式方法来在事后追加，而字符串简写形式（`$.ssh('user@host')`）也没有位置放置该配置。

## 密码传递方式 {#password-methods}

`sudo.passwordMethod` 用于选择密码如何传递到远程主机上的 `sudo`。以下真实行为已对照 `packages/core/src/adapters/ssh/index.ts` 验证：

### `'secure'`（推荐） {#secure-recommended}

通过 heredoc 在**远程**主机上写入一个一次性 askpass 脚本 `/tmp/.xec-askpass-<random>`，将其权限设为 `chmod 700`，通过 `SUDO_ASKPASS=<path> sudo -A` 运行命令，随后删除该脚本并保留命令的真实退出码——全过程在一次往返内完成。密码绝不会出现在远程主机的 `ps`/进程列表输出中。

```typescript
await $.ssh({ host: 'server.example.com', username: 'deploy', sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' } })`systemctl restart nginx`;
```

### `'stdin'`（设置密码时的默认方式） {#stdin-default-when-a-password-is-set}

使用 `printf` 通过管道将密码传给 `sudo -S`：`printf '%s\n' <password> | sudo -S sh -c '<command>'`。适配器会输出一条 `console.warn` 日志，建议改用 `'secure'`。此时密码会直接嵌入远程 Shell 命令中。传递密码时请优先使用 `secure`。

### `'echo'` {#echo}

在当前实现中，该方式执行的是与 `'stdin'` 完全相同的 `printf ... | sudo -S` 路径——两者在行为上没有任何区别。保留它仅用于向后兼容；请优先使用 `'stdin'`，或者更佳的 `'secure'`。

### `'askpass'` {#askpass}

使用与 `'secure'` 相同的私有随机 askpass 脚本和清理路径。

### 未设置 `password` {#no-password-set}

如果 `sudo.enabled` 为 `true` 但未提供 `password`，命令将以普通的 `sudo sh -c '<command>'` 运行，完全不传递密码。由于 SSH exec 通道没有供 `sudo` 弹出提示的交互式终端，这只有在目标账号具备 `NOPASSWD` sudo 权限时才会成功。

## 以特定用户身份运行 {#running-as-a-specific-user}

```typescript
await $.ssh({
  host: 'db.example.com', username: 'deploy',
  sudo: { enabled: true, user: 'postgres', password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' },
})`psql --version`;
```

会生成 `sudo -u postgres sh -c '<command>'`。用户名在到达远程命令行之前会先通过 `[A-Za-z0-9._][A-Za-z0-9._-]*`（最多 32 个字符）进行校验——像 `root; rm -rf /` 这样的值会被直接拒绝，而不会被引用后静默失败。

## 为每个命令设置默认值 {#setting-a-default-for-every-command}

为避免在每次调用时重复填写 `sudo`，可以在适配器上统一配置一次，而无需逐条命令指定：

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      sudo: { enabled: false, method: 'secure-askpass' }, // per-command sudo.enabled still overrides this
    },
  },
});
```

在适配器配置层级，该字段名为 `method`（而非 `passwordMethod`），并且额外支持 `'secure-askpass'` 作为 `'secure'` 的别名——两者走的是上述同一条代码路径。单条命令上的 `sudo.passwordMethod` 类型仅暴露 `'secure'`。

## `SecurePasswordHandler` {#securepasswordhandler}

`SecurePasswordHandler`（`packages/core/src/adapters/ssh/secure-password.ts`）是一个通用的内存凭据容器：它会对传入的值进行 AES-256-GCM 加密，支持生成*本地* askpass 脚本，并在 `dispose()` 时将缓冲区清零。它**并不**负责为上述 `'secure'` SSH sudo 方式构建远程 askpass 脚本——该方式是通过 Shell heredoc 直接在远程主机上构造脚本的。`sudo.secureHandler` 为保持向前兼容接受一个 `SecurePasswordHandler` 实例，但目前传入该实例对 SSH sudo 行为没有任何影响。

其真实可用的 API 如下：

```typescript
import { SecurePasswordHandler } from '@xec-sh/core';

const handler = new SecurePasswordHandler();
handler.storePassword('id', 'secret');
const value = handler.retrievePassword('id'); // 'secret'
await handler.cleanup(); // wipes memory and any local temp files it created
```

另外还提供了静态方法 `SecurePasswordHandler.maskPassword(command, password)`（用于在记录日志前从字符串中擦除密码），以及静态辅助方法 `generatePassword(length?)` 和 `validatePassword(password)`。该类没有 `getPassword(service)`、`promptPassword()` 或钥匙串（keychain）集成——它既不读取也不提示交互式会话。

## 安全注意事项 {#security-considerations}

1. 进程列表暴露：`'stdin'`/`'echo'` 会在管道执行期间将密码短暂暴露给任何能够读取远程进程表的程序；`'secure'` 则不会。
2. Shell 历史记录：这些方式均不会将密码写入远程 Shell 的历史文件，因为密码是通过管道传递或从脚本读取，而不是作为命令参数输入的。
3. 清理：`'secure'` 会无条件删除其临时脚本，即使被包裹的命令执行失败也不例外。
4. 在完全自动化的场景中，优先使用 SSH 密钥配合 `NOPASSWD` sudoers 配置，尽量避免传递 sudo 密码。

## 故障排除 {#troubleshooting}

- **"sudo: no askpass program specified"** —— 请确认远程账号是否有权创建并执行其私有的临时 askpass 脚本。
- **命令看似成功但未产生任何效果** —— 检查命令本身是否以 `sudo` 开头；将已带有 `sudo` 前缀的命令再次包裹会运行 `sudo sh -c 'sudo …'`，这通常仍能执行，但并非预期行为，且会触发两次密码提示路径。
- **交互式 `ssh` 下正常但通过 Xec 失败** —— 此处的 sudo 命令通过非交互式 exec 通道运行；任何依赖 TTY 的情况（交互式密码提示、要求 TTY 的 `sudo` 策略）都需要使用 `passwordMethod: 'secure'` 或 `NOPASSWD` 配置，而不能使用普通密码方式。

## 另请参阅 {#see-also}

- [SSH 概述](./overview.md) - `sudo` 字段的上下文说明
- [身份认证](./authentication.md) - 连接级凭据（与 sudo 密码属于不同关注点）
- [连接配置](./connection-config.md) - 通过 `configure()` 进行适配器级配置
