---
title: "run"
description: "执行项目任务、本地 JavaScript 或 TypeScript 程序，或进行交互式求值"
slug: "/zh/docs/commands/built-in/run"
locale: "zh"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` 用于选择命名任务或加载本地 JavaScript/TypeScript 文件。当某个操作需要拥有自己的选项、帮助文档和可复用的 CLI 接口时，请使用[项目命令](../custom/creating-commands.md)。

## 语法概要 {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

使用 `pnpm exec xec` 来调用固定到当前项目的 CLI。`run` 在启动 Xec 的同一个运行时下执行；它不会通过按命令设置的运行时标志来切换 Node、Bun 或 Deno。

## 选择文件或任务 {#choosing-a-file-or-task}

包含 `.`、`/` 或 `\` 的名称会被视为文件路径。否则 Xec 会先查找已配置的任务，然后再查找已存在的无扩展名文件。使用 `./script` 可以显式选择文件。JavaScript 和 TypeScript 文件会交由脚本加载器处理；它不是通用的 shebang 或任意二进制文件执行器。

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

任务配置中的 `script:` 字段同样是文件路径，而不是内联源码。

## 选项 {#options}

| 选项 | 行为 |
| --- | --- |
| `-e, --eval <code>` | 在 Xec 脚本上下文中求值本地 JavaScript |
| `--typescript` | 为内联求值/REPL 启用 TypeScript 转换；`.ts` 文件由加载器自动处理 |
| `--repl` | 启动交互式求值器 |
| `--watch` | 监听脚本文件变化并在新进程中重新运行 |
| `-p, --param <key=value>` | 命名任务参数；可重复传递以指定多个参数 |
| `-c, --config <path>` | 选择显式的任务配置文件，而不是执行项目文件自动发现 |
| `--dry-run` | 加固版 `main`：在不加载/求值程序或可执行配置值的情况下进行预览 |
| `--verbose`, `--quiet` | 控制命令诊断输出 |

监听模式仅适用于文件执行，不适用于命名任务或 `--eval`。它只是重新运行程序；不提供应用所有权、健康检查或回滚能力。当需要这些保障时，请使用应用自身的运行时所有者。

通用的输出格式标志不会将任意脚本的 `console.log` 输出转换为结构化 JSON。面向自动化的程序应自行输出稳定的机器可读结果，并通过非零退出码或抛出错误来表示失败。

## 脚本参数 {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

`--` 分隔符可防止脚本专属标志被 Xec 自身解析。脚本通过 `args` 及其脚本上下文接收剩余的字符串参数；Xec 不会推断应用参数模式。

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

即使脚本选择了 SSH/容器/Pod 命令目标，脚本本身仍在本地运行。只有通过该目标调用的命令才会在目标上执行。任意的文件系统和 HTTP 操作仍保留在本地 JavaScript 进程中。

## 任务参数 {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

参数值支持识别布尔值、数字和有效的 JSON。Shell 引号规则依然适用；JSON 字符串需要在 Shell 引号包裹的参数内部使用双引号。带点号的名称会保持为字面量键，而不会创建嵌套对象。显式传入的 `-p` 键值对优先级高于从尾部任务令牌解析的参数。不带名称的任务参数会被拒绝。

任务的参数定义控制必需值、默认值、类型和取值范围。传入参数并不代表允许将其内容当作 Shell 源码来执行。请参阅[任务参数](../../configuration/tasks/simple-tasks.md#parameters)。

## 预览与版本边界 {#preview-and-release-boundary}

已发布的 **0.12.0** 版本在脚本/eval 执行时未遵守 dry-run，并且存在不安全的原始 YAML 命令插值问题。请勿将该版本的 dry-run 视为无副作用保证，也不要向其 YAML 命令传入不受信任的输入。

在 **Xec 0.13.0** 中，`--dry-run` 不会加载脚本、求值内联代码、启动 REPL、解析任务目标、运行条件判断或初始化密钥提供程序。如果配置需要 `${cmd:...}` 或密钥提供程序的值，预览会以明确的不明值原因失败，即使该配置此前受信任也是如此。任务预览展示的是未求值的已编写操作。它们不是执行回执、目标就绪检查或模拟回滚。

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

在依赖新行为之前，请确认已安装包含这些修复的版本。

## 错误与结果 {#errors-and-results}

任务失败会导致 CLI 失败。已完成命令的非零退出码会被保留。取消操作或确认丢失可能会留下未知结果；在重试具有副作用的操作之前，请先检查底层操作状态。

库调用方可使用 `TaskManager.run()` 并检查 `TaskResult.success`。任务失败可能会作为结果对象返回，而不是以 Promise 拒绝形式抛出。如果脚本捕获了失败并正常退出，则相当于向调用方宣告成功。

`run` 由 `RunCommand`、`TaskManager`、`TaskExecutor` 和共享的 `ScriptLoader` 适配器实现。配置与任务系统位于 `@xec-sh/ops` 中；不存在独立的 `ScriptRunner` 或 CLI 专用的重复配置引擎。

## 另请参阅 {#see-also}

- [任务](../../configuration/tasks/overview.md)
- [CLI、脚本与库 API](../../introduction/when-to-use.md)
- [项目命令](../custom/creating-commands.md)
- [命令参考](../cli-reference.md)
