---
title: "API 参考"
description: "Xec 核心包和 CLI 包的完整 API 参考"
slug: "/zh/docs/api"
locale: "zh"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# API 参考 {#api-reference}

## 概述 {#overview}

Xec 生态系统的完整 API 参考，包括核心执行引擎（`@xec-sh/core`）和 CLI（`@xec-sh/cli`）包。

## 包结构 {#package-structure}

### @xec-sh/core {#xec-shcore}
提供跨环境通用命令执行能力的核心执行引擎。

- [执行引擎 API](./execution-engine.md) - 主执行接口
- [Process Promise API](./process-promise.md) - 命令执行结果
- [类型参考](./types.md) - TypeScript 类型定义

### @xec-sh/ssh {#xec-shssh}
SSH 协议、主机密钥信任、连接、通道、SFTP 和隧道。Core 使用此包作为其 SSH 适配器；当你只需要连接或通道而非命令编排时，可以直接导入该包。

- [SSH 概述](../ssh/overview.md) - 连接所有权与示例
- [安全性](../ssh/security.md) - 信任、密码学与限制
- [与 ssh2 的对比](../ssh/comparison.md) - 适用范围与 API 差异

### @xec-sh/ops {#xec-shops}
CLI 所封装的运维操作库——包括部署、流水线、工作流、健康检查、目标发现和密钥管理。

- [运维操作](../ops/index.md) - 概述与入口点
- [部署](../ops/deploy.md)、[流水线](../ops/pipeline.md)、[工作流](../ops/workflow.md)
- [健康检查](../ops/health.md)、[目标发现](../ops/discovery.md)、[密钥管理](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
Xec 的命令行界面。

- [命令系统](../commands/overview.md) - 命令系统概述
- [CLI 参考](../commands/cli-reference.md) - 完整 CLI 参考
- [配置管理](../configuration/overview.md) - 配置管理

### @xec-sh/loader {#xec-shloader}
脚本加载：TypeScript 转换、模块解析器、REPL 和监听模式。通过 `xec run` 使用；也可以直接导入。

- [第一个脚本](../scripting/basics/first-script.md) - 运行脚本
- [TypeScript 配置](../scripting/basics/typescript-setup.md) - 全局变量的类型定义

### @xec-sh/kit {#xec-shkit}
终端 UI：交互提示、加载指示器、表格、进度条和颜色。在脚本中作为全局对象 `kit` 提供。

- [Kit](../kit/index.md) - 组件与用法

### @xec-sh/testing {#xec-shtesting}
测试工具——Docker 夹具管理、kind 集群、SSH 辅助工具。没有运行时依赖边界；仅由测试套件使用。

请参阅[架构](../introduction/architecture.md)了解这些包之间的依赖关系。

## 核心导出 {#core-exports}

### 主函数（`$`） {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` 接受 `[user@]host[:port]` 字符串或选项对象（`Omit<SSHAdapterOptions, 'type'>`）。`$.k8s()` 接受 `[namespace/]pod[:container]` 字符串或选项对象（`Omit<KubernetesAdapterOptions, 'type'>`）。`$.docker()` 接受容器名称字符串、选项对象，或者不传任何参数（此时返回流式 Docker API，而非绑定目标的执行引擎）。

### 编程式执行 {#programmatic-execution}

`$.run` 和 `$.raw` 是标签模板函数。将它们作为普通函数调用（`$.run('echo hello')`）会在执行前被拒绝。对于受信任的命令文本请使用 `$.exec()`，对于显式指定的可执行参数请使用 `Command` 对象。

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### 类型定义 {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## 快速参考 {#quick-reference}

### 执行方法 {#execution-methods}

| 方法 | 说明 | 返回值 |
|--------|-------------|---------|
| `` $`command` `` | 模板字面量执行 | `ProcessPromise` |
| `$.execute(command)` | 执行 `Command` 对象 | `Promise<ExecutionResult>` |
| `$.ssh(target)` | SSH 执行上下文（字符串简写或选项对象） | `SSHExecutionContext` |
| `$.docker(container)` | Docker 执行上下文（容器名称字符串或选项对象） | `ExecutionEngine` |
| `$.docker()` | 流式 Docker API | `DockerFluentAPI` |
| `$.k8s(target?)` | Kubernetes 执行上下文（字符串简写、选项对象或为空） | `K8sExecutionContext` |
| `$.local()` | 本地执行上下文 | `ExecutionEngine` |
| `$.with(config)` | 合并配置后的派生引擎 | `ExecutionEngine` |

### ProcessPromise 方法 {#processpromise-methods}

| 方法 | 说明 | 返回值 |
|--------|-------------|---------|
| `.pipe(target)` | 将输出通过管道传给命令、流或函数 | `ProcessPromise` |
| `.nothrow()` | 非零退出码时不抛出异常 | `ProcessPromise` |
| `.quiet()` | 抑制输出 | `ProcessPromise` |
| `.timeout(ms, signal?)` | 设置超时时间 | `ProcessPromise` |
| `.signal(abortSignal)` | 附加一个 AbortSignal | `ProcessPromise` |
| `.cwd(path)` | 设置工作目录 | `ProcessPromise` |
| `.env(vars)` | 设置环境变量 | `ProcessPromise` |
| `.shell(shell)` | 选择 Shell（字符串或布尔值） | `ProcessPromise` |
| `.interactive()` | 为交互式命令继承 stdio | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | 重定向输出流 | `ProcessPromise` |
| `.cache(options?)` | 缓存执行结果 | `ProcessPromise` |
| `.kill(signal?)` | 终止进程 | `void` |
| `.text()` | 获取去除首尾空白的文本输出 | `Promise<string>` |
| `.json()` | 解析 JSON 输出 | `Promise<T>` |
| `.lines()` | 获取输出行数组 | `Promise<string[]>` |
| `.buffer()` | 获取从文本重新编码为 `Buffer` 的输出 | `Promise<Buffer>` |

`stdin` 是一个属性（`NodeJS.WritableStream`），而不是方法。`ProcessPromise` 也是异步可迭代对象，会在输出行到达时流式读取，而无需等待命令结束：`for await (const line of $`cmd`)`。`ProcessPromise.buffer()` 会对已解码的 `stdout` 字符串重新编码，因此对二进制输出并不安全；请改在已等待完成的 `ExecutionResult` 上调用 `.buffer()`（`(await $`cmd`).buffer()`）以获取命令写入的精确字节。

### 适配器选项类型 {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Command 对象 {#command-object}

`$.execute()` 接收一个 `Command` 对象：

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## 错误处理 {#error-handling}

### 错误类型 {#error-types}

`@xec-sh/core` 导出的错误类：

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### 失败原因分类 {#why-a-failure-failed}

每个 `ExecutionError` 都包含一个 `kind`（稳定、机器可读的分类）以及一个 `recoverable` 标志。请根据这些字段进行分支判断，而不要依赖错误消息文本，因为消息文本会随版本和工具的变化而改变。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` 的取值包括 `command-failed`、`outcome-unknown`、`timeout`、`connection-lost`、`connection-refused`、`authentication`、`not-found`、`permission-denied`、`invalid-usage`、`host-key-mismatch` 或 `unknown`。只有 `connection-lost` 和 `connection-refused` 会标记为 `recoverable`——重试被拒绝的凭据或缺失的容器只会放大错误，而不再与记录匹配的宿主密钥绝不能自动重试，因为对端可能是冒充者。

`classifyFailure(error)` 会将相同的规则应用于任何抛出的值，包括你自己调用外部工具时获得的原始 stderr 字符串。

### Result 模式 {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## 高级用法 {#advanced-usage}

### SSH 连接复用 {#ssh-connection-reuse}

SSH 适配器会自动对连接进行池化——对同一主机的重复命令会复用同一个连接。无需管理单独的连接池对象：

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### 流处理 {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### 并行执行 {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` 会同时运行所有命令。`parallel()` 则增加了并发上限，并按退出码将命令归类到 `succeeded` 和 `failed` 中，因此使用 `.nothrow()` 的失败命令会作为 `ExecutionResult` 进入 `failed`，而不会导致整个批次被拒绝：

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## 相关文档 {#related-documentation}

- [执行引擎](./execution-engine.md) - 详细的引擎 API
- [Process Promise](./process-promise.md) - Promise 链式 API
- [类型定义](./types.md) - TypeScript 定义
- [配置管理](../configuration/overview.md) - 配置系统
- [命令参考](../commands/overview.md) - 命令参考
- [示例](../scripting/basics/first-script.md) - 使用示例
