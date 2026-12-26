---
title: "创建自定义命令"
description: "在 .xec/commands 下添加项目专属命令"
slug: "/zh/docs/commands/custom/creating-commands"
locale: "zh"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# 创建自定义命令 {#creating-custom-commands}

当某项操作需要自定义参数、校验逻辑和帮助信息时，可以使用项目命令。将其放入 `.xec/commands/` 目录，并通过 `xec <name>` 调用。对于固定的配置序列请使用任务（task），对于可复用的程序请使用 TypeScript 脚本；自定义命令无需额外的 CLI 运行器。

## 命令结构 {#command-structure}

命令文件导出一个函数，该函数接收 CLI 的 [Commander](https://github.com/tj/commander.js) 程序实例并完成自身注册：

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

导出名称可以是 `command`、`setup`，或使用默认导出（`default`）——加载器支持这三种形式。注册的命令名称必须与发现的文件名（或其嵌套名称）一致。TypeScript 会按需转换；导入命令文件时应仅注册其模式（schema），而将实际副作用放在 action 回调中，以确保帮助输出和命令发现过程保持安全。请安装 `commander` 作为开发依赖，以获取这些示例中使用的 `Command` 类型。

0.13.0 版本的加载器会保留嵌套 TypeScript 导入的原始目录，包括后续在 action 中执行的动态导入。这依赖于 Node 的同步模块钩子（需要 Node 22.15 及以上版本提供该 API；CLI 要求 Node 22.18）。相比之下，npm 上的 0.12.0 版本会将转换后的入口文件重定位到 `.xec/.tmp/`，因此相对导入和 `import.meta.url` 可能指向错误的位置。该修正已在 0.13.0 中提供。

## 命令中可用的能力 {#what-a-command-can-use}

### 脚本全局变量——无需导入 {#script-globals--no-imports}

在 `xec run` 脚本中可用的每个全局变量，在命令中同样可用：`$`、`kit`、`log`、`prism`、`glob`、`fs`、`retry`、`sleep`、`within`、`yaml` 等。完整列表请参阅[执行上下文](../../scripting/basics/execution-context.md)。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### 类型化导入——即使在空项目中 {#typed-imports--even-in-a-bare-project}

为了获得 IntelliSense 智能提示和显式依赖声明，可以静态导入相关包。在受支持的 Node CLI 环境中，`@xec-sh/core`、`@xec-sh/ops`、`@xec-sh/kit` 和 `@xec-sh/loader` 是内置传递依赖；如果项目本身未安装它们，系统会自动为你的命令提供这些包。如果项目*已经*安装了其中某个包（例如为了锁定特定版本），则会保留项目自己的副本：常规模块解析始终优先。当你需要编辑器类型提示或固定运行时版本时，请在项目中安装这些包。其他第三方导入则必须由项目声明并安装。

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### 执行目标 {#targets}

执行引擎负责管理远程执行及其传输策略。在创建引擎或运行任何命令之前请先进行预览（preview）；仅凭一个标志位并不足以保证操作可安全预览。下面这个只读示例需要经过独立验证的主机密钥指纹和 SSH 代理（SSH agent）：

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

此外，完整的部署还需要应用程序自身的产物（artifact）、所有权与恢复契约。仅仅上传目录并重启进程并不是事务性部署。请复用所属的部署 API，而不是在 CLI action 中内嵌另一套发布协议。

### 项目配置 {#project-configuration}

CLI 其余部分使用的项目配置只需一次导入即可获取：

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## 命令发现 {#discovery}

Xec 会在以下位置查找命令文件：

1. 当前目录下的 `.xec/commands/` 和 `.xec/cli/`
2. 父目录中的 `.xec/commands/`，最多向上查找三级
3. `XEC_COMMANDS_PATH` 环境变量中的目录，按平台路径分隔符分隔（当前源码中 Unix 为 `:`，Windows 为 `;`；npm 0.12.0 仅按 `:` 分隔）

扩展名为 `.js`、`.mjs`、`.ts`、`.tsx` 的文件会被注册；`.test.*`、`.spec.*` 以及点开头的文件会被跳过。与内置命令同名的动态命令会覆盖内置命令。

### 嵌套命令 {#nested-commands}

子目录会映射为以冒号分隔的命令名称：

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — 对应 `xec db:migrate`
  - `backup.ts` — 对应 `xec db:backup`
- `cache/`
  - `clear.ts` — 对应 `xec cache:clear`
:::
## 无需执行的描述与别名解析 {#descriptions-and-aliases-without-execution}

`xec --help` 必须在不执行每个命令文件的前提下为每条命令打印一行摘要——如果为了打印一句话而加载所有文件，就会触发所有文件的 TypeScript 转换以及它们导入的全部模块。因此，命令发现阶段会直接*读取*文件内容并依次提取：

1. 第一个字面量 `.description('...')` 参数，或字面量 `description: '...'` 属性
2. 若未找到，则取文件开头的 `/** ... */` 注释的第一行
3. 若仍未找到，则取 `// Description: ...` 单行注释

别名的解析方式相同：在文件被加载之前，字面量 `.alias('...')` 和 `.aliases([...])` 字符串就会生效，因此 `xec dep` 可以找到你的 `deploy` 命令。在运行时*动态计算*的描述或别名在命令实际被调用前不可见——请保持它们为字面量。

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

实际被调用的命令始终会完整加载，因此它自身的选项和 `--help` 都是真实完整的。

## 错误与退出码 {#errors-and-exit-codes}

在 action 中抛出异常会被报告并以非零状态码退出——在 CI 中，这就是可观测的执行结果。失败的命令可能已经应用了部分变更；在重试之前，请保留其错误原因并检查目标状态：

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## 测试命令 {#testing-commands}

命令文件本质上就是一个模块，可以像普通模块一样进行测试：

在 Vitest 测试套件中从实际的命令文件导入导出的 `command` 函数，然后将其注册到一个全新的 Commander `Command` 实例上。断言注册的名称、选项和描述是否符合预期，并调用真实的 CLI 以验证其可观测的执行行为。[命令测试指南](./command-testing.md#output-capture)中提供了针对已安装 CLI 的完整测试示例。

在端到端测试中，CLI 本身就是测试框架（harness）：

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## 故障排查 {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

在 0.13.0 加载器中，不会再写入重定位后的 TypeScript 源码。`import.meta.url` 会保留带有私有图查询参数的原始文件 URL；使用 `fileURLToPath(import.meta.url)` 可获取其路径，或使用 `new URL('./asset', import.meta.url)` 访问相对数据文件。每次加载都会获得独立的本地 ESM 状态；裸包名（bare packages）和 CommonJS 模块则保留 Node 的常规缓存。CLI 会在 action 执行与清理期间保持模块图存活，然后注销其钩子。这属于受信任的本地代码执行环境，而非安全沙箱。

库作者可以在 0.13.0 中使用来自 `@xec-sh/loader` 的 `ModuleGraph`。在延迟回调期间请保持其存活，并在回调完成后销毁它。销毁操作不会撤销副作用，也不会驱逐 Node 的 ESM 注册表；对于无边界的监听/重载循环，请使用全新进程。npm 0.12.0 仍会写入临时入口文件，并在启用 `XEC_DEBUG` 时保留该文件。

## 共享命令 {#sharing-commands}

- 通过 `XEC_COMMANDS_PATH=/path/to/shared/commands` 可向发现路径添加额外目录
- 父目录中的 `.xec/commands/` 会服务于其下的每个子项目——monorepo 根目录天然适合存放共享命令
