---
title: "核心概念"
description: "理解命令、目标、结果与编排边界"
slug: "/zh/docs/introduction/core-concepts"
locale: "zh"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# 核心概念 {#core-concepts}

四个概念串联起 Xec 的各个层级：执行上下文选择目标，命令描述要执行的工作，结果描述观测到的输出与状态，工作流决定下一步动作。

## 执行上下文与命令 {#execution-engine}

来自 `@xec-sh/core` 的 `$` 是默认的执行上下文。将其作为标签模板（tagged template）调用会返回一个 `ProcessPromise`；对其执行 `await` 会运行该命令并生成一个执行结果。

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

插值会自动按所选 shell 的规则进行转义。请确保字面命令本身是受信任的。转义无法对操作进行授权、校验路径，也无法阻止值被解析为目标程序的选项；请在适当位置使用目标程序的 `--` 分隔符。

诸如 `.cd()`、`.env()` 和 `.timeout()` 的方法用于配置执行行为。它们不会安装工具，也不会向远程机器复制文件。

## 目标与适配器 {#targets}

适配器负责针对某一特定环境实现命令执行：

| 目标 | 命令运行位置 | 前置条件 |
| --- | --- | --- |
| Local | CLI / 应用程序所在主机 | 可执行文件及相应的本地权限 |
| SSH | 远程主机 | 连接、凭据与主机密钥验证 |
| Docker | 已存在的容器或显式请求的临时容器内部 | Docker 守护进程/CLI 以及容器或镜像 |
| Kubernetes | Pod 内部 | `kubectl`、集群上下文以及 Pod 权限 |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

编程 API 中的 SSH 配置使用 `username`。YAML 主机定义则使用 `user`。Docker 容器名称不是 Docker 主机，Kubernetes Pod 名称也不是集群上下文。命令与文件系统路径均属于所选定的目标环境。

## 项目配置 {#configuration-system}

配置为目标和任务提供了稳定的项目级名称：

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

运行 `xec run runtime-version`，或在 POSIX shell 中通过 `XEC_PROFILE=staging xec run runtime-version` 选择配置文件（profile）。Profile 会合并配置，它们并不是相互隔离的权限作用域。

执行默认值应放在 `targets.defaults` 下，而不是顶层的 `defaults` 键下。有关优先级规则请参阅[配置参考](../configuration/config-file.md)，有关已发布执行器的限制请参阅[任务参考](../configuration/tasks/overview.md)。

## 结果与错误 {#error-handling}

成功执行的命令会提供 `stdout`、`stderr`、`exitCode` 和 `ok`。命令在失败时默认会 reject。如需检查预期内的非零退出码：

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` 返回去除首尾空白的 stdout；`.json()` 将 stdout 解析为 JSON。当空白字符或独立的 stderr 信息很重要时，请使用完整的执行结果对象。

本地超时或网络连接关闭并不能证明远程副作用没有完成。请将此类不确定性与已知的命令失败分开处理。重试只读观测操作与重试数据库迁移需要采用截然不同的策略。

任务 API 同样会报告显式的成功状态值：

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

此处的 `check` 必须由项目定义。仅对 `tasks.run()` 执行 `await` 并不会断言成功：执行失败可能通过返回结果来体现。

## 顺序、流与并发 {#parallel-execution}

独立的 `await` 表达式决定了执行顺序：

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

管道将一个命令的输出连接到另一个命令的输入；对于互不相关的构建命令，它并不是依赖边。对于独立任务，请使用有界并发：

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

有关流式输出、输出限制和背压（backpressure），请参阅[执行引擎指南](../core/execution-engine/overview.md)。启用流式输出并不意味着所有缓冲限制都会被禁用。

## 资源所有权 {#connection-pooling}

在拥有该资源的整个操作期间复用已配置好的引擎。在操作结束时，于 `finally` 中关闭其连接和资源。不要在辅助函数中释放其他调用方仍在使用的共享引擎。

取消操作需要回滚该操作自身的清理逻辑。当无法确认清理是否完成时，请保留失败或未知结果状态；客户端被取消并不能证明远程命令已经停止。

## 选择工作流层 {#architecture-overview}

- **Core**：将命令执行嵌入现有应用程序中。
- **脚本**：使用 TypeScript 表达数据流、校验逻辑和清理过程。
- **YAML 任务**：为直观的项目命令以及顺序/并行步骤命名。
- **动态命令**：提供带有参数、选项和帮助信息的项目级 CLI。
- **Ops 流水线/工作流/发布**：分别负责各自的编排契约。
- **Kit**：提供共享的终端用户界面。

CLI 注入的全局变量是为 Xec 运行脚本提供的便利特性。在仅导入 Core 的普通程序中，它们并不是环境全局变量。YAML 任务插值也不同于标签模板参数的自动转义机制。

## 另请参阅 {#see-also}

- [架构](./architecture.md)：实现方式与包职责划分。
- [何时使用 Xec](./when-to-use.md)：如何选择入口点。
- [可移植脚本](./portable-scripts.md)：运行时与 shell 边界。
- [任务](../configuration/tasks/overview.md)：0.13.0 版本支持的行为。
