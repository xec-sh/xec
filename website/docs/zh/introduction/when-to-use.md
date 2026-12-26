---
sidebar_position: 4
sidebar_label: "何时使用 Xec"
title: "何时使用 Xec"
description: "在命令执行、脚本、项目任务与运维编排之间做出选择"
slug: "/zh/docs/introduction/when-to-use"
locale: "zh"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# 何时使用 Xec {#when-to-use-xec}

当运维命令需要一个可复用、可检查的接口时，请选择 Xec：无论是本地开发者工具、远程诊断、容器检查、版本发布交付，还是它们的组合。请从最适合您需求的最小抽象层开始。

## 选择您的入口点 {#choose-your-entry-point}

| 需求 | 从这里开始 | 边界 |
| --- | --- | --- |
| 运行单次远程观察 | [`xec on` / `xec in`](../commands/overview.md) | 目标与命令本身必须已经明确有意义。 |
| 解析输出并做出决策 | [TypeScript 脚本](./quick-start.md) | 需显式验证输入并自行负责清理。 |
| 在服务/工具内部执行命令 | [`@xec-sh/core`](../core/execution-engine/overview.md) | 无需 CLI 全局对象或任务配置。 |
| 命名可重复的项目操作 | [YAML 任务](../configuration/tasks/overview.md) | 适用于简单执行，不提供持久调度或自动回滚。 |
| 为人类和代理提供结构化选项/帮助 | [动态命令](../commands/custom/creating-commands.md) | 命令代码自身负责策略与校验。 |
| 协调依赖项或矩阵运行 | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | 需审阅所选 API 的缓存、取消和重试契约。 |
| 发布已验收的 npm 制品 | [发布工作流](../ops/release.md) | 准备、验收与发布保持彼此分离。 |
| 构建终端界面 | [Kit](../kit/index.md) | UI 配合相同的底层操作 API 使用。 |

## 本地项目自动化 {#development-tooling}

使用项目锁定的 CLI，让每位开发者和 CI 都运行相同的命令。任务可以命名构建或检查操作；TypeScript 可以处理路径、解析 JSON 或组合执行结果。即使没有远程基础设施，您也能从中受益。

如果 Turbo 已经负责管理包依赖图和缓存，请保留由它管理。Xec 任务可以调用 Turbo；再增加一套包依赖调度器只会引入相互冲突的事实来源。

## 远程诊断与维护 {#system-administration}

请使用显式目标、最小权限账号和有界并发。在引入变更操作之前，先编写只读检查工作流是一个很好的起点。

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

此示例假设目标主机上已安装 Node 和 POSIX `df` 工具。选择 SSH 会改变命令执行的位置，但不会将本地路径或程序自动带到远程主机上。

## 容器与测试环境 {#container-management}

当测试拥有一个临时容器或需要在现有容器中执行命令时，Core 会非常有用。若其辅助工具适用，请使用 [测试](../guides/automation/testing.md) 管理一次性测试夹具。请注意区分容器文件系统与宿主机文件系统，也不要将应用命令与 Docker 守护进程管理混为一谈。

运行中的应用部署仍然需要生命周期所有者、就绪标准和恢复策略。单次成功的 `docker exec` 只是一次观察结果。

## CI、发布与代理工作流 {#cicd-pipelines}

将同一个项目命令暴露给人类、CI 和 AI 代理。将验证和状态检查保留在操作自身之中，并提供结构化的输入与可检查的结果。代理不应为了完成一次常规发布而重新拼凑未公开的 Shell 命令序列。

生产级工作流应当区分准备与激活、精确标识制品、保留回滚输入，并在重试前核实不确定的远程效果。这些保证来自工作流本身的实现，而不是靠把任意命令塞进名为 `deploy` 的任务里。

## 何时需要其他所有者 {#when-not-to-use-xec}

- **基础设施期望状态管理：** 请使用基础设施供给/配置管理系统；需要时可通过 Xec 编排其公开接口。
- **长生命周期应用托管：** 请使用 Omnitron 或平台的服务管理器来负责重启策略和持久生命周期管理。
- **持久化分布式任务：** 请使用能够在进程/机器故障后记录并恢复任务的调度器。0.12.0 中的 YAML `schedule:` 不提供此能力。
- **硬实时或进程内计算：** 将对时延敏感或数据密集的工作保留在对应的运行时中。Xec 可以在进程边界处协调它们。
- **简单的一次性 Shell 命令：** 可能根本不需要额外工具。

这些边界并不妨碍在本地脚本或应用后端中使用 Xec。导入 Core 与选择 UI 框架或进程监控器相互独立。

## 性能与安全性 {#performance-considerations}

请分别度量启动耗时、连接建立、命令执行与清理开销。在其所有者作用域内复用连接、限制并发，并避免在已验收输入输出未变更时重复构建。不存在适用于所有主机和目标的通用延迟或内存指标。

标签模板转义保护的是参数构造，而非权限控制。请将项目命令模块和 YAML Shell 文本视为代码。不要将凭据放入参数或诊断信息中，务必验证 SSH 主机密钥，并限制目标账号权限。不要将脚本执行或 `--dry-run` 当作安全沙箱。

## 另请参阅 {#see-also}

- [设计项目工作流](../guides/automation/workflow-design.md)
- [核心概念](./core-concepts.md)
- [与其他工具的对比](./comparison.md)
- [任务能力与已发布版本的限制](../configuration/tasks/overview.md)
