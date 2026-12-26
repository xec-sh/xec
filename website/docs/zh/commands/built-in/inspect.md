---
title: "inspect"
description: "检查任务、目标、变量、脚本、命令和本地运行时"
slug: "/zh/docs/commands/built-in/inspect"
locale: "zh"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` 通过常规的配置管理器和任务管理器读取项目定义。它会显示所选资源、解析后的值以及执行计划。

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## 资源类型 {#resource-types}

| 类型 | 内容 | 可选名称 |
| --- | --- | --- |
| `tasks` | 任务定义与元数据 | 任务名称 |
| `targets` | 已配置的主机、容器、Pod 与本地目标 | 限定名或裸目标名称 |
| `vars` | 配置变量 | 变量名称 |
| `scripts` | `.xec/scripts` 下的文件 | 脚本名称 |
| `commands` | 内置命令和已发现的自定义命令 | 命令名称 |
| `system` | 本地运行时与环境观测信息 | 系统类别 |
| `cache` | 模块缓存统计信息 | `stats` 或 `clear` |
| `all` | 项目资源与系统观测信息 | 资源名称过滤器 |

不带参数运行 `xec inspect` 会打开一个 Kit 菜单。这需要交互式终端。取消操作会关闭当前的检查视图。在管道和 CI 环境中，请显式指定资源类型。

## 任务与执行计划 {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` 会向任务管理器请求指定任务的执行计划，并将其包含在结果元数据中。`--resolve` 会在原始定义之外附加插值结果或解析错误。

## 目标 {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

限定标识符会选择其配置的作用域。裸名称可能会显示来自多个目标分组的条目。对于指定目标，`--validate` 会解析其定义并报告任何解析错误。如需检测远程连通性，请使用执行命令或健康检查命令。

## 变量 {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

变量检查结果包含存储的值、类型以及是否包含插值表达式。`--resolve` 会将解析后的值或其错误添加到元数据中。

## 脚本与命令 {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

脚本检查会报告 `.xec/scripts` 中脚本的路径与元数据。命令检查使用 CLI 的命令发现机制，报告内置命令和自定义命令定义，包括发现过程中的错误。

## 本地系统 {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

系统类别包括 `runtime`、`os`、`hardware`、`environment`、`network`、`tools` 和 `project`。工具版本来自本地实际的版本查询命令。缺失的工具会报告为不可用。在开发、测试和生产环境配置下均使用相同的检查路径。

`--explain` 在文本模式下会渲染详细的系统信息。机器可读输出会保留结构化结果。

## 模块缓存 {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` 会报告内存条目数、文件系统条目数、占用大小和缓存目录。`clear` 会通过模块加载器显式清除已缓存的模块。

## 过滤与输出 {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` 会对每个资源名称及其数据应用不区分大小写的 JavaScript 正则表达式。`--format` 可选择 `table`、`tree`、`json` 或 `yaml`。共享的 `--output` 标志可为自动化场景选择 `text`、`json`、`yaml` 或 `csv`。JSON 和 YAML 输出包含完整的资源记录，包括元数据。

| 选项 | 作用 |
| --- | --- |
| `-c, --config <path>` | 加载指定的配置文件 |
| `-p, --profile <name>` | 选择配置档案 |
| `-f, --filter <pattern>` | 过滤名称与数据 |
| `-r, --resolve` | 包含插值解析结果 |
| `-e, --explain` | 包含指定任务的执行计划或详细系统视图 |
| `--validate` | 校验指定目标的定义 |
| `-v, --verbose` | 包含额外的文本诊断信息 |

## 相关指南 {#related-guides}

- [Config](./config.md)
- [任务配置](../../configuration/tasks/overview.md)
- [自定义命令](../custom/creating-commands.md)
