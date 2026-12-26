---
title: "任务概览"
description: "具有显式执行与失败契约的命名命令和有界流水线"
slug: "/zh/docs/configuration/tasks/overview"
locale: "zh"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# 任务概览 {#tasks-overview}

当某项操作需要一个稳定的项目命令时，可以使用任务（Task）：例如 `xec run check`、`xec run build` 或 `xec run report --format json`。任务用于命名现有工具并编排其执行流程，但它不会替代这些工具自身的构建图、缓存、Schema 迁移规则或服务生命周期管理。

例如，Xec 本身通过 `.xec` 命令和任务来管理当前仓库；但包的构建/测试依赖图和缓存仍由 Turbo 负责，而 Omnitron 负责管理其托管的应用。编写自己的自动化逻辑时也应保持这种职责划分。

## 版本边界 {#version-boundary}

已发布的 **0.12.0** CLI 支持任务功能，但其执行器存在重要缺陷：YAML 中的命令值会作为原始 shell 文本插入、脚本任务会忽略 dry-run、fail-fast 可能会跳过 `alwaysRun`，且流水线默认值可能会丢失。请勿使用该版本接收不可信的任务参数，或预览带有副作用的操作。在该版本中，对于不可信输入，应使用带有显式 Core 参数数组的 TypeScript 程序作为安全边界。

下文所述的契约已在 **Xec 0.13.0** 中提供。在依赖这些参数、预览和清理保证之前，请先升级旧版本安装。

## 基本任务结构 {#basic-task-structure}

将任务放置在 `.xec/config.yaml` 中：

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

上述命令假设项目中已固定安装了 CLI 依赖，且对应的包提供了 `typecheck` 和 `test` 脚本。CLI 分发器也支持直接使用裸任务名称；当任务名称可能与内置命令或项目命令冲突时，使用 `xec run <name>` 可以消除歧义。

## 任务类型 {#task-types}

每个任务只能定义一种执行形式：

| 形式 | 含义 |
| --- | --- |
| `command: string` | 受信任的 shell 程序，配置值会通过 Core 的转义边界传入 |
| `script: path` | 通过 Xec 加载的本地 JavaScript/TypeScript 文件；该值是文件路径，而非内联代码 |
| `steps: [...]` | 由命令、嵌套任务和脚本文件构成的顺序执行或有界并行流水线 |

对于需要条件分支、类型化数据处理、调用外部 API，或在中断后必须核对状态的操作，请使用 TypeScript 脚本。如果需要带有独立选项和帮助信息的专用 CLI，请使用动态[项目命令](../../commands/custom/creating-commands.md)。YAML 任务在设计上刻意比这些 API 更轻量。

## 参数与数据 {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

在加固后的执行器中，参数、环境变量值、密钥、命令输出以及注册的步骤输出始终仅作为数据对待。包含 `${cmd:...}` 的值不会再次被执行。只有配置中编写的变量模板才能递归引用其他已声明的变量。但这并不会让不可信的配置本身变得安全：配置中的字面量命令和脚本本身仍属于可执行代码。

诸如 `XEC_VARS_NAME` 之类的环境变量覆盖在经过变量引用和保存/重载后依然保持字面量数据属性，且无法注入任务、配置集或扩展定义。独立的配置集 YAML 文件与主配置受限于相同的命令替换信任闸门。这些保护机制均包含在 0.13.0 中。

数组会展开为独立参数，且必须出现在字面量引号之外。支持标准的 POSIX/PowerShell 引号标量值。复杂的 shell 展开、here-document 以及已转义的插值位置会显式报错失败；遇到这类需求时，请将逻辑移至脚本中并使用显式参数数组。

## 执行作用域 {#execution-scope}

流水线会将其 `target`、`workdir`、`env` 和命令 `timeout` 传递到其步骤和嵌套任务中。显式指定的步骤目标会覆盖继承的目标；调用方选项会覆盖任务默认值。环境变量转发仅包含显式配置的目标/任务/步骤/调用方配置。本地命令在本地适配器中仍会继承本地进程环境变量。

命令任务可以通过 `targets` 指定多个目标进行扇出（fan-out）执行。所有目标会在命令启动前完成解析；默认并发上限为 8。当需要更小或更大的有界扇出并发度时，请设置 `maxConcurrent`。`target` 与 `targets` 互斥。脚本或流水线定义不支持指定多个目标，如有需要请调用显式的单目标任务。

脚本在本地运行。继承的命令默认值会配置其 `$target` 句柄；但不会改变 `process.cwd()`、修改 `process.env`、将 JavaScript 移动到远程主机执行，也不会为任意 JavaScript 代码施加超时限制。进程内脚本步骤（包括嵌套脚本任务）不能在并行流水线中运行。

## 完成与失败 {#completion-and-failure}

任务失败时 CLI 会以非零退出码退出。`TaskManager` API 会返回 `TaskResult`；调用方必须检查 `success` 字段，而不能假设 Promise 已兑现（resolved）就代表成功。

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

即使步骤名称重复或步骤并发完成，流水线结果仍会保留源码顺序和索引。被跳过的步骤会包含跳过原因。`alwaysRun` 用于在失败后执行清理；在并行流水线中，它会等待所有已启动的步骤结束后再运行。清理成功不会将已失败的操作变成成功。

`failFast` 会阻止尚未启动的排队任务，但不会取消已在运行中的工作。自动重试仅限于已确认非零退出的单条命令。超时或响应丢失并不能证明操作效果未发生。关键操作的恢复需要针对具体操作的状态/所有权契约；通用任务流水线不提供持久事务或自动回滚。

## 预览 {#preview}

在 Xec 0.13.0 中，`xec run <task> --dry-run` 会校验任务结构并展示已编排的操作，而不会加载脚本、解析目标、求值条件或运行可执行的值提供程序。在配置加载期间需要执行命令或密钥提供程序求值的值会导致显式拒绝 —— 它们会被视为未知值，而不会用编造的值替代。

预览成功仅表示预览流程本身完成，它不是执行凭据，也不能证明目标可达。请使用 0.13.0 及以上版本以获得此预览契约。

## 刻意限制 {#deliberate-limits}

任务执行器未实现 `hooks`、`emits`、通过 `on` 订阅事件、`cache`、`schedule`、`template` 或 `dependsOn`。Xec 0.13.0 会直接拒绝这些键，而不是静默忽略它们，且公开的 `TaskDefinition` 类型（`@xec-sh/ops/config/types`）也不再声明这些字段。`TaskStep.parallel` 同样会被拒绝；并发控制属于包含步骤的任务本身。已实现的 `register`、步骤级 `onSuccess` 以及任务级 `onSuccess`/`onError` 处理程序仍然可用。请按需使用显式步骤、对应操作的 API、外部调度器以及构建工具自身的缓存。

`private` 仅用于在常规任务列表中隐藏任务，并非权限控制：知道名称的调用方仍然可以执行该任务。

## 另请参阅 {#see-also}

- [命令与脚本任务](./simple-tasks.md)
- [流水线执行与恢复](./multi-step-tasks.md)
- [`run` 命令](../../commands/built-in/run.md)
- [选择 CLI、脚本、任务或库 API](../../introduction/when-to-use.md)
