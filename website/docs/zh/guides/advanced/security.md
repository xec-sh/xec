---
sidebar_position: 3
title: "安全最佳实践"
description: "使用 Xec 凭据、命令边界与经过验证的远程目标"
slug: "/zh/docs/guides/advanced/security"
locale: "zh"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# 安全最佳实践 {#security-best-practices}

## 问题 {#problem}

自动化脚本会携带运行它的账号所拥有的权限。请将每条命令绑定到预期目标，验证应用输入，并将凭据限制在确实需要它的操作范围内。

## 前置条件 {#prerequisites}

- Xec CLI 及其公开包
- 拥有操作所需权限的账号
- 针对远程目标独立验证过的 SSH 主机身份
- 为当前环境配置好的凭据提供程序

## 解决方案 {#solution}

### 命令诊断 {#command-diagnostics}

Xec 会在命令错误、捕获的输出和事件中掩码可识别形式的凭据。请在运行时密钥可能出现在命令或其输出中之前完成注册。请使用现有的密钥管理器来获取该值。

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

对于此密钥，默认的环境变量提供程序会读取 `SECRET_SERVICE_PASSWORD`。诊断脱敏覆盖已注册的值。请另外限制对进程内存、环境变量和外部程序的访问。

### 第 1 步：安全凭据管理 {#step-1-secure-credential-management}

`SecretManager` 提供了共享的提供程序契约。已实现的提供程序类型包括 `env`、`local` 和 `git`。请显式配置其中一种，并让缺失的凭据在启动操作前即告失败。环境变量提供程序为当前进程存储值，其来源可以是 CI 密钥存储或运维人员批准的凭据环境。

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

此处令牌通过标准输入传递给 Docker。请将镜像仓库账号的权限限制在其所需的仓库和操作范围内。本地（Local）和 Git 提供程序存储各有其密钥与访问控制要求。[密钥提供程序配置](../../ops/secrets.md)

### 第 2 步：输入验证与清理 {#step-2-input-validation-and-sanitization}

从应用程序自身拥有的操作集合中选择命令。将输入作为参数传递，并在可执行文件支持的情况下使用选项终止符。`shell: false` 会保留本地参数向量。

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

对于 Shell 命令，标签模板插值会针对目标 Shell 对值进行转义。脚本自身应掌控 Shell 语法和可执行文件名称。

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

对于限定在特定目录下的文件访问，请解析真实路径并验证包含关系。下面的读取操作要求该目录及其所有父目录均归受信任的账号所有，以防其他行为者在检查之后替换路径。

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

命令超时和输出限制可以约束资源使用，但它们仍在当前进程的权限范围内运行。在执行不受信任的程序时，请使用操作系统沙箱、容器策略或专用账号。

### 第 3 步：安全 SSH 与远程连接 {#step-3-secure-ssh-and-remote-connections}

请使用由独立验证过的主机身份填充的 known-hosts 文件。Xec 的严格模式会拒绝未知或已变更的密钥。

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

主机密钥发生变更时，需要通过服务器受信任的管理通道进行验证。`ssh-keyscan` 可以收集候选密钥，但在未经独立验证的情况下接受其输出，无异于信任正在被测试的网络路径本身。请使用专用的部署密钥并限制远程账号的权限。

### 第 4 步：安全文件操作 {#step-4-secure-file-operations}

在私有目录中创建临时凭据，使用独占创建模式，并等待清理完成。此示例仅将合成凭据写入其自身新建的目录中。

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

所示权限适用于 POSIX 文件系统。在 Windows 上请配置等效的 ACL。删除文件会释放其目录项。静态加密和密钥生命周期策略可为快照、备份和存储设备保留的副本提供保护。

### 第 5 步：审计日志与监控 {#step-5-audit-logging-and-monitoring}

订阅引擎事件并记录精简、显式的结构化模式。Core 会对命令事件进行脱敏。应用程序额外添加的上下文应仅包含标识符和结果，而不应包含凭据或完整的环境变量。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

将这些记录转发至环境的日志服务，并配置其保留策略、访问控制和投递监控。

## 最佳实践 {#best-practices}

- 固定远程目标、主机身份和部署制品。
- 将密钥值保留在共享提供程序与脱敏流程中。
- 为自动化任务分配仅具有所需作用域的专用凭据。
- 当目标程序支持时，通过标准输入传递凭据。
- 在命令可能变更状态之前，验证路径和操作名称。
- 等待进程终止，并核实应用程序最终所处的状态。

## 常见陷阱 {#common-pitfalls}

命令黑名单仍会留下替代语法和其它可执行文件的可乘之机。请明确定义允许的操作并验证其参数。对于任意代码，请在操作系统或容器边界处强制实施隔离。

传输超时可能导致远程变更的结果处于未知状态。在决定是否重试之前，请先检查应用程序的持久状态。[错误处理](./error-handling.md)

## 故障排查 {#troubleshooting}

### 问题：权限拒绝错误 {#issue-permission-denied-errors}

在修改权限之前，请先检查预期账号和文件权限。

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

对于归属正确的 POSIX 部署密钥，`.ssh` 的常规权限为 `0700`，私钥的常规权限为 `0600`。请仅调整目标文件的权限。

### 问题：SSH 密钥认证失败 {#issue-ssh-key-authentication-failing}

检查密钥路径、远程用户名以及经过验证的主机条目。在服务器的访问策略中使用相同的账号和密钥。

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### 问题：未找到密钥 {#issue-secret-not-found}

在不打印密钥值的情况下测试其是否存在。

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

此提供程序使用 `SECRET_REGISTRY_TOKEN`。当凭据存储在其他前缀或提供程序下时，请检查提供程序配置。

### 问题：审计日志过大 {#issue-audit-log-growing-too-large}

在日志收集器中配置轮换和保留策略。在淘汰本地记录之前验证投递是否成功，并保留部署恢复所需的记录。

## 相关指南 {#related-guides}

- [密钥提供程序](../../ops/secrets.md)
- [错误处理](./error-handling.md)
- [服务器管理](../infrastructure/server-management.md)
