---
title: "命令结构"
description: "内置 CLI 命令的结构组织与分发方式"
slug: "/zh/docs/commands/custom/command-structure"
locale: "zh"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# 命令结构 {#command-structure}

本文介绍 CLI 内置命令的组织方式以及一次调用是如何路由到对应命令的。这是内部实现文档——编写自定义命令并不需要了解这些内容；如需编写自定义命令，请参阅[创建命令](./creating-commands.md)。

## 源码布局 {#source-layout}

- `apps/xec/src/main.ts` — 程序初始化与调用路由
- `apps/xec/src/utils/command-manifest.ts` — 内置命令的名称、描述和别名
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`、`SubcommandBase` 以及选项处理机制
- `apps/xec/src/commands/*.ts` — 每个内置命令对应一个模块
- `apps/xec/src/utils/cli-command-manager.ts` — 从 `.xec/commands/` 发现并加载动态命令

## 命令清单 {#the-command-manifest}

`xec --help` 只需要每个命令的名称和一行描述，而不需要命令的具体实现。清单保存了帮助信息所需的元数据，从而避免在启动时就急切地导入所有命令实现及其依赖。只有当某个命令被实际调用时，才会导入该命令对应的模块：

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

清单与实际模块之间的不一致会由 `apps/xec/test/command-manifest.test.ts` 捕获，该测试会加载每个模块，并在两者不一致时失败。

在启动时，`registerBuiltInCommands()`（位于 `main.ts`）仅导入已解析的命令词所指向的那一个模块（`findCommand()` 会解析名称和别名，例如 `xec cfg` 会加载 `config` 模块）。其他所有命令都会作为仅包含清单中名称、描述和别名的桩命令（stub）进行注册。根解析器会区分选项值与命令词：`xec --cwd /x config get` 会选择 `config`，而不是 `/x`。如果调用了已描述的桩命令，其 action 会注册真正的原生 schema 并解析本次调用。

动态命令也采用相同的处理方式：它们的名称、描述和字面 `.alias()` 字符串会直接从源码文本中读取，而不会导入文件，模块仅在调用时才会被导入。这就是为什么动态命令的描述和别名无需执行文件即可出现在 `--help` 中。

## BaseCommand {#basecommand}

每个内置命令都是继承自 `BaseCommand`（`apps/xec/src/utils/command-base.ts`）的类。构造函数接收一个声明式配置；`create()` 会将其转换为 commander 的 `Command` 实例：

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` 会为每个命令添加三个选项——`-o, --output <format>`（`text|json|yaml|csv`）、`-c, --config <path>` 和 `--dry-run`——外加声明的参数、别名和自定义选项。短选项 `-v` 和 `-q` 属于根命令；长选项 `--verbose` 和 `--quiet` 也会注册在该命令上。声明了某个标志并不代表每个命令都支持所有输出格式或预览模式：负责执行的 action 会在产生副作用之前校验这些组合。声明的示例会附加到 `--help` 输出中。

### 从 argv 到 execute() {#from-argv-to-execute}

`create()` 安装的 action 处理程序会解包 commander 的 `(...positionals, options, command)` 调用形式，将命令选项与根程序的 `verbose`/`quiet` 合并，保留 Commander 选项来源信息，如果声明了 `validateOptions` 钩子则运行该钩子，配置输出格式化器，并最终调用：

`this.execute([...positionalArgs, this.options])`。这是内部调用形式，而非独立脚本。

因此，在 `execute()` 内部，合并后的选项对象是**最后一个**元素，位置参数位于其前面——每个命令都遵循这一模式：

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

从 `execute()` 抛出的任何异常都会被 action 处理程序捕获，并路由到 `@xec-sh/ops` 的 `handleError()`，由其打印增强后的错误信息并以 `getExitCode()` 映射的退出码退出——退出码对照表见 [CLI 参考](../cli-reference.md#exit-codes)。

### 注册 {#registration}

命令模块会默认导出一个用于注册该命令的函数：

内置命令的注册函数会实例化命令类，并将 `cmd.create()` 传给 `program.addCommand(...)`。项目命令则使用[创建命令](./creating-commands.md)中展示的公开 `command(program)` 注册方式，而不要导入内部的 `RunCommand` 或 `BaseCommand`。

### 配置感知辅助方法 {#configuration-aware-helpers}

`BaseCommand` 提供了命令与项目配置协作所需的机制，所有内容都由 `initializeConfig()` 按需初始化：

- `initializeConfig(options)` — 构建 `ConfigurationManager`（遵循 `--config` 和 profile）、`TargetResolver` 以及 `TaskManager`。
- `getCommandDefaults()` — 从配置的 `commands.<name>` 节获取命令自身的默认值；`applyDefaults()` 仅在通过实际原生 schema 校验后才会合并默认值。显式传入的值优先于配置值，而配置值会覆盖解析器默认值。只有声明支持配置默认值的命令才会参与此机制。
- `resolveTarget(spec)` / `findTargets(pattern)` — 查找已配置的目标（`hosts.web-1`、`containers.*`）。
- `createTargetEngine(target)` — 将解析后的目标映射为执行引擎：`local` 返回全局 `$`，`ssh`/`docker`/`kubernetes` 返回基于目标配置（包括 SSH 主机密钥策略和各目标的 `env`）构建的 `$.ssh(...)`、`$.docker(...)`、`$.k8s(...)`。

### 输出与交互辅助方法 {#output-and-interaction-helpers}

统一的用户体验来自基类，而不是各个命令各自实现：`output()`/`table()` 通过 `OutputFormatter` 输出，并遵循 `-o text|json|yaml|csv`；`startSpinner()`/`stopSpinner()` 和 `log()` 会感知静默模式（quiet）；交互式操作使用 `@xec-sh/kit`，且必须显式处理取消操作；`isDryRun()`/`isVerbose()`/`isQuiet()` 读取合并后的选项。

### SubcommandBase {#subcommandbase}

由一组子命令构成的命令（例如 `docker`）继承自 `SubcommandBase`，实现 `setupSubcommands(command)`，并继承一个在未提供子命令时打印帮助信息的 `execute()`。

`ConfigAwareCommand` 是 `BaseCommand` 的向后兼容别名——部分模块仍以该名称导入它。

## 调用路由 {#invocation-routing}

`main.ts` 中的 `run()` 按以下顺序对当前源码执行路由。显式本地 argv 边界以及修正后的选项作用域是 npm 0.12.0 之后的新增特性：

1. 单独传入 `--version`/`-V` 会直接打印版本号并退出——不加载命令，也不读取配置。
2. 解析根选项并应用 `--cwd`。显式的 `-- <executable> [args]` 会直接以本地 argv 运行，而不加载项目命令、配置或目标。
3. 发现选定的原生命令。根级的 `-e` / `--eval` 和 `--repl` 会路由到 run 命令；在命令词之后出现的相同拼写则属于该命令或脚本。
4. 如果命令词是一个脚本路径，则通过脚本运行时执行。
5. 未被命令占用的已配置任务名称会通过 TaskManager 运行，使用与 `xec run <task>` 相同的命名参数语法。
6. 其他可执行文件名称会在本地以字面 argv 运行。不存在带目标前缀的直接形式；目标选择由 `on`、`in` 和任务定义负责。如果输入了某个未在 PATH 中找到的内置命令的疑似拼写错误，将给出提示并以 `127` 退出。
7. 原生 Commander 分发机制按名称或别名处理内置命令和项目命令。不带参数时显示帮助信息；无效的选项或参数会作为解析器错误报告。

## 相关主题 {#related-topics}

- [创建命令](./creating-commands.md) — 在 `.xec/commands/` 中编写动态命令
- [命令测试](./command-testing.md) — 测试策略
- [CLI 参考](../cli-reference.md) — 标志、环境变量、退出码
