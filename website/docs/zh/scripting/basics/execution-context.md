---
title: "脚本执行上下文"
description: "选择命令的运行位置，读取脚本参数，并明确区分本地与远程副作用。"
slug: "/zh/docs/scripting/basics/execution-context"
locale: "zh"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# 脚本执行上下文 {#script-execution-context}

脚本运行在本地的 Xec 进程中。脚本中的命令既可以在本地运行，也可以在 CLI 所选定的 SSH 主机、Docker 容器或 Kubernetes Pod 上运行。区分这一点至关重要：读取本地文件与在服务器上执行命令是两种截然不同的副作用。

## 理解 `$target` 与 `$` {#understanding-target-and-}

| 引擎 | 命令运行位置 |
| --- | --- |
| `$` | 运行 Xec 的本地机器 |
| `$target` | 由 `xec run`、`xec on` 或 `xec in` 选定的目标 |

`xec run inspect.ts`、`xec inspect.ts` 和 `xec -e` 都会将这两个引擎绑定到本地机器。`xec on hosts.staging inspect.ts` 则将 `$target` 绑定到所配置的 SSH 主机，而 `$` 依然保持指向本地。选择远程目标并不会将脚本本身迁移过去执行。

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

远程命令失败时绝不能回退到 `$` 执行：那样会改变实际承受操作的机器。应当处理该失败，或终止工作流。

## 全局上下文变量 {#global-context-variables}

Xec 在加载脚本时会提供以下全局值：

| 全局变量 | 含义 |
| --- | --- |
| `$` | 本地可调用执行引擎 |
| `$target` | 绑定到选定目标的可调用执行引擎 |
| `$targetInfo` | 目标身份标识与配置 |
| `args` | 传给脚本的参数（不含可执行文件或脚本路径） |
| `argv` | 解释器、脚本路径，随后是脚本参数 |
| `__filename`、`__dirname` | 脚本所在的本地文件及目录 |

这些全局变量属于 Xec 运行器。普通的 `node inspect.ts` 不会提供它们。如果希望编写的库同时兼容两种环境，应将执行引擎作为参数传入，而不是依赖环境中的全局变量。

### 目标信息 {#target-information}

`$targetInfo.type` 的取值为 `local`、`ssh`、`docker` 或 `kubernetes`。`name` 用于标识选定的目标；`host`、`container`、`pod` 和 `namespace` 则是对应目标类型的可选元数据。

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

可使用该身份标识来校验脚本的前置条件。切勿打印完整的 `config` 对象：其中可能包含认证配置。

## 工具函数 {#utility-functions}

运行器还会提供来自 `@xec-sh/ops` 的工具函数，包括 `fs`、`path`、`os`、`glob`、`which`、`sleep`、`retry`、`within`、`parseArgs`、`yaml` 和 `csv`。终端辅助工具包括 `log`、`echo`、`prism`、`kit` 和 `spinner`。

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

即使 `$target` 是远程目标，文件系统工具依然在本地机器上操作。`glob` 在所有平台上都会返回相对于其工作目录、使用 `/` 分隔符的路径；传入 `{ absolute: true }` 则返回原生绝对路径。`*` 仅在单个目录内匹配，`**` 可以跨目录匹配。完整的全局类型声明与编辑器配置请参见[TypeScript 配置](./typescript-setup.md#type-definitions-for-global-context)。

## 使用多个目标 {#working-with-multiple-targets}

针对已声明的目标运行同一脚本：

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

在脚本内部，应使用 `$target` 执行面向该选定目标的命令。如果脚本要求特定目标类型，请在产生任何变更前拒绝不兼容的选择：

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

如果单个工作流需要操作多个独立配置的目标，请使用 [Core 适配器](../../core/execution-engine/adapters/concept.md)或[流水线](../../ops/pipeline.md)。直接复用它们的连接与取消契约，而不要再调用另一个 CLI 进程来重新构建目标。

## 参数解析 {#parameter-parsing}

脚本接收原始 `args`。内置提供的 `parseArgs` 可处理简单标志、`--key=value` 键值对以及位置参数：

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

解析出的值保持为字符串或布尔值。在产生副作用前请校验必填参数。如果工作流需要强类型选项、帮助文本或命令补全，请使用 Xec 的命令模式定义[项目命令](../../commands/custom/creating-commands.md)，而不要自行再造一套参数解析器。

诸如 `--watch` 和 `--dry-run` 等 CLI 自有标志会被运行器优先消费。如需将它们传递给脚本，请放在 `--` 之后：`xec run inspect.ts -- --dry-run`。接收该参数的脚本必须自行实现其 dry-run 行为。

## 上下文隔离 {#context-isolation}

每次 CLI 调用都运行在独立的进程中。脚本执行完毕后，Xec 会恢复其注入的全局变量。Xec 不会对脚本进行沙箱隔离，也不会追踪挂载到 `globalThis` 上的任意值。

监听模式（Watch mode）会在同一进程中重新运行代码。使用模块级辅助函数和显式清理可以避免在多次执行之间泄漏状态、定时器或资源。请仅运行您信任的脚本和导入模块。

## REPL 上下文 {#repl-context}

使用 `xec run --repl` 启动交互式运行器。它提供相同的本地引擎与全局工具函数。诸如 `.help` 和 `.clear` 之类的 Node REPL 命令属于点命令（dot-commands），而非 JavaScript 函数。

```text
> await $`node --version`
> .help
> .clear
```

## 自定义上下文扩展 {#custom-context-extension}

优先编写带显式引擎参数的普通函数。这样既方便导入、测试，也能在不修改全局变量的前提下用于本地或远程环境：

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## 环境变量 {#environment-variables}

本地命令会继承本地进程的环境变量。远程命令的环境变量则必须通过 `.env()` 显式声明；切勿假设目标机器拥有您的本地变量或工具。

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec 会读取 `XEC_CONFIG` 以选择配置文件，读取 `XEC_PROFILE` 以选择配置档案（profile），并读取 `XEC_DEBUG` 以开启调试输出。环境变量覆盖仅限受支持的数据路径（例如 `XEC_VARS_APP_NAME`）；环境变量不能替换任务命令。完整配置契约请参见[环境变量](../../configuration/variables/environment.md)。请通过专门的环境变量或密钥提供方传递密钥，切勿将其写入命令字符串或日志中。

## 最佳实践 {#best-practices}

- 在产生任何变更前校验目标与参数。
- 本地准备工作留在 `$` 上执行，选定目标上的操作放到 `$target` 上执行。
- 数据传递使用标签模板插值；不需要 shell 时，使用带 `args` 和 `shell: false` 的 `exec`。
- 保留失败信息与取消语义。`.nothrow()` 允许检查已完成命令的退出码，但它并不能证明已丢失响应的远程操作未产生副作用。
- 管好自己创建的资源，并在 `finally` 中 await 其清理流程。

## 完整示例 {#complete-example}

下面这个只读检查要求选定目标上安装了 Node。目标执行失败会直接终止脚本，绝不会在本地重试该命令。

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## 相关指南 {#related-guides}

- [可移植脚本](../../introduction/portable-scripts.md)
- [TypeScript 配置](./typescript-setup.md)
- [项目命令](../../commands/custom/creating-commands.md)
- [错误处理](../../core/execution-engine/features/error-handling.md)
