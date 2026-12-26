---
title: "new"
description: "创建可运行的项目、脚本、命令、任务与配置档起步模板"
slug: "/zh/docs/commands/built-in/new"
locale: "zh"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` 会脚手架生成一个由你拥有和审阅的小型起点。它不会部署应用，也不会注册扩展运行时。

:::note Xec 0.13.0 脚手架
以下示例使用 Xec 0.13.10。0.12.0 版本包含较旧的项目、任务和配置档模板、无效的扩展生成器，以及未实现其宣称行为的选项。当前源码修复了这些起步模板，拒绝不受支持的预览，并移除了 `--from` 以及无效的 `new --profile` 选项。在 0.12.0 上请使用经过审阅的显式配置。
:::

## 概要 {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## 参数 {#arguments}

支持的类型有 `project`、`script`、`command`、`task` 和 `profile`。在交互式终端中，省略的选择会进行提示。在管道或 CI 中，请显式提供类型和名称；`new project` 可以初始化当前目录。

## 选项 {#options}

| 选项 | 适用范围 |
| --- | --- |
| `-d, --desc <text>` | 产物描述 |
| `-f, --force` | 显式替换指定名称的现有产物 |
| `-m, --minimal` | 不包含示例脚本和文档的项目 |
| `--skip-git` | 不为项目初始化 Git |
| `--advanced` | 扩展脚本/命令，或多步骤任务/本地目标配置档 |
| `--js` | 为脚本/命令生成 JavaScript 而非 TypeScript |
| `-c, --config <path>` | 由 `new task` 或 `new profile` 编辑的显式文件 |

不存在模板下载或配置档激活操作。当前源码会在写入任何内容之前拒绝 `--dry-run` 和非文本 `--output`：它无法生成忠实的通用脚手架预览或结构化回执。请先在隔离目录中生成，审阅起步模板后再采用。

## 初始化项目 {#project-creation}

在运行 `pnpm add` 之前，请在生成的项目中配置 [pnpm 12 registry](../../introduction/installation.md#project-installation)。

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

在现有的 Node 项目中，该命令会使用当前项目目录及其元数据。请检查检测到的目录；当 `package.json` 已存在时，传入名称不会强制创建嵌套项目。`--force` 授权替换该项目的 Xec 配置。

标准脚手架包含一个可运行的 `hello` 任务，以及一个检查 Node 并调用 `hello` 的 `check` 序列。精简模式仅保留最小配置。该命令不会为你安装依赖项。

:::filetree{title="标准项目"}
- `.xec/`
  - `config.yaml` — 可运行的任务定义
  - `.gitignore` — 生成的本地产物排除规则
  - `scripts/`
    - `example.ts` — 本地脚本示例
  - `commands/` — 原生项目命令
- `package.json` — 新项目元数据与命令类型
- `README.md` — 使用说明；现有 README 内容会被保留
:::

### Git 初始化 {#git-integration}

在交互式终端中，除非提供 `--skip-git`，否则会询问是否初始化 Git。非交互式脚手架不会初始化 Git。当前源码仅在确认后运行 `git init`；它不会暂存工作区或创建提交。请审阅生成的内容并自行提交。

## 脚本 {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### 脚本文件 {#file-permissions}

脚本写入 `.xec/scripts/` 下并标记为可执行。基础起步模板执行本地观测。高级起步模板会自行解析 `--env`、`--dry-run` 和 `--verbose` 参数。`development` 选择本地；`staging`/`production` 需要对应的已配置 SSH 目标，且绝不会回退到本地执行。重试仅涵盖幂等的运行时检查。

在当前源码中，其预览模式禁止配置命令求值，并且不会执行运行时检查。它仍然是一个普通程序，你在添加副作用或更多重试行为之前必须先进行审阅。

## 原生命令 {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

命令写入 `.xec/commands/` 下并通过 Commander 注册。高级示例演示了子命令和显式确认。其中的示例创建/删除操作仅作演示；它们不会持久化清单。在将命令作为应用 API 提供之前，请将其替换为真实的所有权操作。

不需要扩展清单、私有 CLI 基类或第二个转发解析器。参见[原生命令开发](../custom/creating-commands.md)。

## 任务与配置档 {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

任务和配置档会添加到项目文件中，或通过 `--config` 显式选定的文件中。替换已有的命名条目需要 `--force`。生成的配置在保存前会进行校验，即使描述中包含标点符号或换行符，也仍作为字面量 YAML 数据保留。

高级任务包含一个声明的字符串参数、一个任务环境变量映射和两个本地命令步骤。它不会凭空构造调度、事件钩子、自动部署或回滚。

### 配置档 {#profile-creation}

高级配置档添加了本地目标 `NODE_ENV`；它不会引用不存在的基础配置档或远程服务器。最后一个示例使用 POSIX 环境变量赋值语法。

## 不受支持的扩展 {#extension-creation}

由于 Xec 没有扩展加载器，`new extension` 现在会在创建文件之前失败。旧的 `extensions` 配置键也会在提供程序初始化或命令替换之前被拒绝。请改用原生命令、显式任务或普通导入的包。

## 验证与失败 {#validation}

名称不能包含路径分隔符。项目名称使用字母、数字、连字符和下划线；脚本名称额外允许点号；命令/任务/配置档名称额外允许冒号。当前目录属于显式的项目初始化情况，而非任意路径逃逸。

### 失败处理 {#error-handling}

在非交互式进程中，不会假定任何提示会被接受。无效输入、不受支持的特性以及被拒绝的覆盖都会产生失败状态。参见[共享退出码契约](../cli-reference.md#exit-codes)；不保证提供特定于产物的数字退出码。

## 另请参阅 {#see-also}

- [Run](./run.md)
- [配置编辑](./config.md)
- [原生命令开发](../custom/creating-commands.md)
- [安装](../../introduction/installation.md)
