---
sidebar_position: 1
title: "SSH 目标概述"
description: "通过连接池、sudo 与隧道在 SSH 上执行远程命令"
slug: "/zh/docs/targets/ssh/overview"
locale: "zh"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# SSH 目标概述 {#ssh-target-overview}

## 概述 {#overview}

SSH 目标通过 Xec 的连接池、主机校验、命令生命周期、SFTP 与端口转发 API 在远程主机上运行命令。已发布的 0.13.0 适配器将连接与协议生命周期委托给 [SSH 库](../../ssh/overview.md)。分发前的连接失败可以重试；丢失的命令响应无法安全重放。参见 [SSH 可靠性与所有权](./reliability.md)。

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## 目标配置 {#target-configuration}

在 `.xec/config.yaml` 中定义的目标会由 CLI（`xec on`、`xec in`、脚本中的 `$target`）解析为且仅包含以下字段——目标 YAML 中的其他任何内容都不会转发到连接配置中：

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

连接池、sudo 和 SFTP 并发数不是单个目标的 YAML 设置——它们属于进程级的适配器配置。参见[连接配置](./connection-config.md)。

## 命令执行 {#command-execution}

`$.ssh(target)` 返回一个可调用的上下文。使用模板字面量调用它即可通过 SSH 执行命令；在调用前链式调用方法可配置命令选项：

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

这些方法都会返回一个新的上下文，因此它们可以自由组合：`$.ssh(target).cd('/app').timeout('30s')`。超时参数接受毫秒数或时长字符串。

目标上下文共享带标签的命令执行（tagged command execution）以及流式命令配置。当某个步骤只需要执行命令时，直接接收命令函数即可：

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

在此基础上，SSH 上下文还增加了仅 SSH 才具备的能力：`.tunnel()`、`.reverseTunnel()`、`.uploadFile()`、`.downloadFile()`、`.uploadDirectory()` 和 `.downloadDirectory()`。这些方法在调用 `.with()` 后依然保留，因此配置目标属性不会让你失去选择 SSH 目标的核心原因。

### 流式输出 {#streaming}

调用该上下文返回的对象是一个普通的 `ProcessPromise`：

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## 文件传输 {#file-transfer}

SFTP 操作是 SSH 上下文上的方法，而非独立的客户端：

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

目录传输会保留空目录，并包含隐藏文件，除非 `validate` 回调将其排除。符号链接和特殊文件不会被遍历或复制。可以在适配器全局级别禁用 SFTP（`sftp: { enabled: false }`）；参见[连接配置](./connection-config.md)。

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

设置 `sudo.enabled` 会将整条命令包装在 `sudo`（或 `sudo -u <user>`）中——因此你编写的命令本身不应再以 `sudo` 开头。关于密码传递方式及其真实安全属性，请参见[安全的 Sudo 密码处理](./sudo-security.md)。

## 端口转发 {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

目前不支持动态（SOCKS）转发，也不支持跳板机串联——关于这两种受支持的隧道类型实际如何工作，请参见[隧道](./tunneling.md)。

## 错误处理 {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

适配器抛出的每个错误都继承自 `ExecutionError`，它带有稳定的 `.kind`（`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`）和 `.recoverable` getter——请基于 `.kind` 进行分支判断，而不要依赖会在版本间变化的 `.message`。`error.code` 是类似 `'CONNECTION_FAILED'` 的固定字符串，而不是操作系统的 errno；对于 `ConnectionError`，具体的 errno（如 `ECONNREFUSED` 等）位于 `error.originalError` 上。

无法确认是否完成的命令会以 `kind: 'outcome-unknown'` 和 `recoverable: false` 失败。Xec 不会对其重放，包括通过 `.retry()` 进行的重试。在显式重试前请先核实远程副作用。取消操作与通道关闭并不能证明已脱离的远程进程已经终止。

## 事件 {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

其他真实存在的事件包括：`ssh:disconnect`、`ssh:execute`、`ssh:key-validated`、`ssh:pool-cleanup`、`ssh:tunnel-created`、`ssh:tunnel-closed`，以及与适配器无关的 `connection:open` / `connection:close`。

## 交互式终端 {#interactive-terminals}

如需[交互式 PTY Shell](./interactive-shell.md)、独立验证的主机指纹固定（host pins）、可取消的建立过程以及有界 shell 请求，请通过 `@xec-sh/ssh` 使用现有的 `SSHClient` 类。

## 相关文档 {#related-documentation}

- [身份认证](./authentication.md) - 密码与私钥认证、主机密钥校验
- [连接配置](./connection-config.md) - 连接池、超时与适配器级设置
- [隧道](./tunneling.md) - 本地与反向端口转发
- [批量操作](./batch-operations.md) - 跨多台主机运行命令
- [安全的 Sudo 密码处理](./sudo-security.md) - sudo 密码传递方式
- [SSH 适配器 API](../../core/execution-engine/adapters/ssh-adapter.md) - API 参考
