---
sidebar_position: 1
title: "简介"
description: "根据工作流选择 Xec CLI、TypeScript 执行 API、任务或编排能力"
slug: "/zh/docs/introduction"
locale: "zh"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec 将运维命令转化为可复用的 TypeScript 工作流。你可以运行本地检查、巡检多台 SSH 主机、在容器内部执行命令，或者为项目构建专属 CLI。同一套执行 API 能在这些目标之间统一传递输出、退出状态与错误信息；不过目标环境自身的 Shell、权限和已安装工具依然起决定性作用。

## 选择入口点 {#choose-an-entry-point}

| 你的任务 | 使用方式 | 原因 |
| --- | --- | --- |
| 在主机、容器或 Pod 上运行命令 | [内置 CLI 命令](../commands/overview.md) | 无需编写程序即可直接选择目标运行。 |
| 将命令与解析、条件判断或清理逻辑结合 | [TypeScript 脚本](./quick-start.md) | 使用常规控制流和类型化的执行结果。 |
| 在现有应用程序内部执行命令 | [`@xec-sh/core`](../core/execution-engine/overview.md) | 仅导入执行库，无需引入 CLI。 |
| 为仓库提供可重复执行的命名动作 | [YAML 任务](../configuration/tasks/overview.md) | 将命令及其参数集中保留在项目配置中。 |
| 提供选项、帮助文档和精心设计的运维界面 | [动态项目命令](../commands/custom/creating-commands.md) | 在 `.xec/commands/` 中注册项目命令。 |
| 协调依赖图、构建矩阵或发布流程 | [Ops](./ecosystem.md) | 通过所属的编排 API 组合执行引擎。 |
| 构建终端应用程序 | [Kit](../kit/index.md) | 复用交互提示、进度指示、格式化和键盘交互能力。 |

这些能力是可组合的分层结构。项目命令可以调用 Ops 流水线，流水线的步骤底层使用 Core。任务也可以调用现有的包构建工具。你不需要为本地终端、CI 和 AI 智能体分别维护不同的实现。

## 从一个可观测的操作开始 {#your-first-script}

在安装了 `@xec-sh/core` 的项目中，下面这个 ESM 脚本会报告当前的 Git 修订版本及未提交的变更：

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

你可以通过 `xec run inspect.ts` 运行 TypeScript 文件，也可以在现有的 TypeScript 应用中直接导入 Core。[快速开始](./quick-start.md)提供了完整的安装步骤、文件示例和命令序列。

## 选择命令运行的位置 {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Docker 执行会在容器内部运行；Kubernetes 执行会在 Pod 内部运行。像 `kubectl rollout` 这类命令通常使用操作者机器上的集群凭据在本地运行，而不是在应用 Pod 内部运行。关于这些边界的详细说明，请参阅[目标](../configuration/targets/overview.md)。

## Xec 的职责边界 {#-architecture}

Xec 负责命令构建、目标适配器以及你选择使用的工作流机制。它不会从 Shell 命令中推断应用的部署策略。命令执行成功本身并不能证明服务已就绪、备份可恢复或发布可回滚。

请将职责保留在正确的组件中：

- Turbo 或其他构建工具负责管理包依赖图与构建缓存。
- Omnitron 或服务管理器负责管理长期运行的应用生命周期。
- 基础设施编排系统负责维护期望的基础设施状态。
- Xec 负责编排上述工具，并通过统一的项目接口使其执行结果清晰可见。

对于关键变更，请在工作流中明确其目标、期望的前置状态、验收检查和恢复行为。在重复执行具有副作用的操作前，先核对不确定的远程结果。TypeScript 类型和参数转义能提供保障，但无法替代权限校验或状态核验。

## 按目标阅读文档 {#-next-steps}

- [安装](./installation.md)与[快速开始](./quick-start.md)：运行你的第一个项目。
- [核心概念](./core-concepts.md)：理解执行机制、目标与结果。
- [何时使用 Xec](./when-to-use.md)：选择合适的层次与边界。
- [设计项目工作流](../guides/automation/workflow-design.md)：从脚本演进为项目级接口。
- [包生态系统](./ecosystem.md)：选择应用所需的 API。
