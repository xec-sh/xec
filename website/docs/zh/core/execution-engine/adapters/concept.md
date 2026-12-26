---
sidebar_label: "概念"
title: "适配器概念"
description: "跨 Xec 环境的共享执行、生命周期与结果契约"
slug: "/zh/docs/core/execution-engine/adapters/concept"
locale: "zh"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# 适配器概念 {#adapter-concept}

适配器将执行引擎连接到具体运行环境。命令始终保持统一的结果、取消和诊断契约，而每个适配器则负责其目标环境所需的传输层与进程生命周期管理。

## 适配器系统架构 {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## 基础适配器类 {#base-adapter-class}

`BaseAdapter` 是各具体适配器共享的内部实现。它负责合并命令默认配置、创建结果对象、对诊断信息进行脱敏，并提供流处理能力。公共包仅导出引擎和具体适配器类。常规命令执行只需配置引擎即可。

### 适配器配置 {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## 执行生命周期 {#execution-lifecycle}

### 1. 选择适配器 {#1-adapter-selection}

通过目标 API 或命令的强类型适配器选项来选择执行环境。普通的 `$` 命令默认使用本地适配器。

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. 命令准备 {#2-command-preparation}

单条命令的参数值会覆盖默认配置。配置方法会返回一个带有指定设置的目标对象，并继续保留共享的适配器资源。

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. 执行 {#3-execution}

引擎会携带命令、参数和执行选项调用所选适配器。对于本地可执行文件，`shell: false` 会将各个参数作为独立值保留，而不经过 shell 解析。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. 结果处理 {#4-result-processing}

每条已完成的命令都会返回 `ExecutionResult`。其 `ok` 属性会同时考量退出码和终止信号。

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## 适配器类型 {#adapter-types}

### LocalAdapter {#localadapter}

本地适配器负责管理操作系统进程及其标准流。

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH 目标支持连接复用、经过验证的主机身份校验、文件传输和端口隧道。应用程序应将凭据和主机校验策略绑定到其配置的目标上。

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

容器目标用于在现有容器内部执行命令。流式 Docker API 还暴露了服务生命周期管理与镜像构建等操作。

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

将集群上下文（context）和命名空间（namespace）与 Pod 绑定在一起。同一 Pod 上的命令执行、日志查看、文件复制和端口转发将共享该目标配置。

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### 远程 Docker（通过 SSH 组合） {#remote-docker-via-ssh-composition}

通过远程主机的 SSH 目标来执行该主机上的 Docker 命令。

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## 通用适配器能力 {#common-adapter-capabilities}

### 流式处理 {#stream-processing}

在启动命令之前挂载输出回调。返回的 Promise 依然可以 await，并保留最终的执行结果。

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### 敏感数据脱敏 {#sensitive-data-masking}

注册可能出现在未加标记输出中的凭据。共享边界会在诊断信息中使用已注册的值以及可识别的凭据模式进行脱敏。

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### 超时处理 {#timeout-handling}

适配器负责管理命令的截止时间、取消操作以及终止状态报告。

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 适配器事件 {#adapter-events}

在引擎上订阅强类型事件。

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## 创建自定义适配器 {#creating-your-own-adapter}

公共方法 `registerAdapter` 接收引擎的适配器契约。`BaseAdapter` 目前仍为内部实现，因此第三方实现需要等待公共扩展契约发布后才能继承其受保护的行为。对于自带命令行客户端的目标环境，建议直接复用现有的本地或 SSH 执行路径。包内新增的适配器必须通过公共实现保留取消语义、精确的命令结果、凭据脱敏以及所拥有资源的清理逻辑。

## 资源管理 {#resource-management}

### 连接池 {#connection-pools}

单个 SSH 适配器管理其自身的连接池。面向兼容的主机、账号和凭据设置的命令会复用该连接池。可在创建引擎时配置其限制参数。

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### 延迟初始化 {#lazy-initialization}

创建目标上下文只是描述了操作的目的地。连接只会在命令或目标操作实际启动时才获取。请 await 所有任务完成，然后销毁所属引擎，以便关闭其传输资源。

## 错误处理 {#error-handling}

### 错误类型 {#error-types}

在恢复决策中使用导出的错误类以及 `ExecutionError.kind`。当远程操作开始执行后连接断开时，可能会出现结果未知（unknown outcome）的状态。

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 处理策略 {#handling-strategies}

只读的就绪检查命令可以使用共享的有界重试 API。对于会修改状态的操作，在决定是否重试前请先验证其持久化结果。

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## 性能 {#performance}

### 适配器指标 {#adapter-metrics}

通过引擎事件收集命令指标，并通过 SSH 指标事件收集连接池指标。

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### 优化建议 {#optimizations}

复用引擎实例、根据可用资源限制并发度，并将输出控制在声明的缓冲区限制以内。仅当复用符合应用的状态与时效性要求时，才对观测结果进行缓存。

## 总结 {#conclusion}

统一的执行契约使应用程序能够在选择不同运行环境的同时，保留类型化结果、生命周期所有权和诊断能力。应通过该契约组合操作，并将特定于应用的恢复逻辑保留在应用边界处。
