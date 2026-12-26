---
title: "命令系统概述"
description: "选择内置命令、脚本、任务或原生项目命令"
slug: "/zh/docs/commands/overview"
locale: "zh"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# 命令系统概述 {#command-system-overview}

Xec 为本地和远程执行提供了统一的操作员接口。对于单次操作，可从内置命令开始；将可复用的编排逻辑保留在 TypeScript 或配置中；当操作需要独立的参数、选项和帮助信息时，再公开为原生命令。

## 选择接口 {#command-types}

| 需求 | 接口 | 示例 |
| --- | --- | --- |
| 检查已配置的 SSH 主机 | 内置命令 | `xec on hosts.staging node --version` |
| 复用命名序列 | 配置任务 | `xec run check` |
| 根据强类型结果分支或实现恢复逻辑 | TypeScript 脚本 | `xec run .xec/scripts/check.ts` |
| 提供经过验证的项目操作 | 原生项目命令 | 定义后执行 `xec deploy --help` |
| 在其他应用中嵌入执行能力 | Core/Ops 库 | 在该应用中导入相应 API |

项目通常会定义 `deploy`、`build`、`test` 和 `release`。可复用 [`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace) 来执行带有原生选项和恢复能力的 pnpm 发布。现有的构建工具可以保留各自的包依赖图和缓存。

## 内置命令 {#1-built-in-commands}

| 命令 | 用途 |
| --- | --- |
| [run](built-in/run.md) | 运行脚本、任务、内联程序或 REPL |
| [on](built-in/on.md) | 在 SSH 主机上执行命令 |
| [in](built-in/in.md) | 在容器或 Kubernetes Pod 中执行命令 |
| [copy](built-in/copy.md) | 在源路径与目标路径之间传输文件 |
| [forward](built-in/forward.md) | 转发端口 |
| [logs](built-in/logs.md) | 读取或实时跟踪目标日志 |
| [watch](built-in/watch.md) | 在文件变更后运行声明的操作 |
| `docker` | 通过共享的 Docker API 操作 Docker 资源 |
| [config](built-in/config.md) | 检查与编辑配置 |
| [inspect](built-in/inspect.md) | 检查目标、任务及项目元数据 |
| [secrets](built-in/secrets.md) | 通过密钥提供方管理敏感值 |
| [new](built-in/new.md) | 生成项目、脚本、命令、任务或配置文件骨架 |
| [doctor](built-in/doctor.md) | 检查本地执行环境 |
| [completion](built-in/completion.md) | 生成 Shell 自动补全脚本 |

请使用固定版本的安装（例如 `pnpm exec xec`），以确保本地终端、CI 和 AI Agent 使用同一版本。已安装命令的 `--help` 即为该版本的选项参考。

## 命令结构 {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

根标志位于命令之前。`--config`、`--profile` 和 `--dry-run` 属于特定命令的选项，而非通用的根控制参数。`--` 用于将脚本自身的参数与 Xec 的选项分隔开。

### 命令解析 {#command-resolution}

当没有已注册命令占用某个任务名称时，也可以直接通过名称调用该任务（`xec check`）。`xec run check` 则能显式表达运行任务的意图。内置命令和动态命令的优先级高于任务简写形式。若要无歧义地运行本地可执行文件，请使用 `xec -- <executable> [arguments]`。当前源码对该形式会保留字面 argv 并跳过项目发现；远程执行则需要显式的 `on`、`in` 或任务目标。

## 原生项目命令 {#command-development}

将 JavaScript 或 TypeScript 文件放置在 `.xec/commands/` 目录下，并导出 `command(program)`、`setup(program)` 或默认的注册函数。使用传入的 Commander program 注册参数、选项、子命令和操作。该模式会提供参数解析和自动生成的帮助文档；请勿在其后额外添加转发命令和第二个解析器。

项目代码可以使用 Xec 脚本全局变量以及公共的 Core/Ops API。请勿导入 Xec 的私有 CLI 基类。有关注册和发现机制，请参阅[自定义命令](custom/creating-commands.md)。

## 目标与并发 {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### 并行执行 {#parallel-execution}

`on` 默认按顺序执行；对于相互独立的操作，可请求受限并发。请为目标模式加上引号，避免调用方 Shell 对其进行通配符展开。使用 `hosts.staging`、`containers.worker` 和 `pods.api` 等限定名称可以消除歧义。`copy` 命令接收两个端点，而不是将源、目标和目的地拆分为三个独立参数。

## 计划、输出与失败 {#error-handling}

### 预览 {#dry-run-mode}

在需要时，可在产生实际副作用前使用命令支持的 `--dry-run`。这是由对应命令自身维护的预览契约，而非任意代码的沙箱。当前源码在受支持的试运行期间会拒绝加载时命令求值；已发布的 0.12.0 版本尚未包含全部此类保护。

### 输出与退出状态 {#exit-codes}

机器可读输出同样是特定于命令的。例如，`xec config --output json validate` 会返回一个校验文档。通用的输出标志无法将脚本的任意标准输出转换为结构化回执。

SSH 响应丢失或本地超时并不能证明远程副作用从未发生。重试前请先检查同一操作及其目标状态。有关已处理的失败与取消操作，请参阅[退出码](cli-reference.md#exit-codes)。

## 另请参阅 {#see-also}

- [CLI 参考](./cli-reference.md)
- [配置](../configuration/overview.md)
- [创建自定义命令](./custom/creating-commands.md)
- [可移植脚本](../introduction/portable-scripts.md)
