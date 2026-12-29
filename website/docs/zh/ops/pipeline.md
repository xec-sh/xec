---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "CI/CD 流水线引擎"
description: "使用 Pipeline 类实现串行与并行步骤执行"
slug: "/zh/docs/ops/pipeline"
locale: "zh"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# 流水线引擎 {#pipeline-engine}

定义支持依赖有向无环图（DAG）、矩阵构建、条件执行与重试机制的多步骤 CI/CD 流水线。

## 基础流水线 {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## 核心特性 {#features}

### 依赖关系 {#dependencies}
步骤仅在其声明的所有依赖步骤完成后才会运行：

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### 矩阵构建 {#matrix-builds}
针对每组参数组合运行相同的步骤。矩阵变量会注入为环境变量。当某个变体需要不同的 Node 版本或操作系统时，请在命令中显式选择匹配的运行时或远程目标。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### 命令环境变量 {#command-environment}

默认情况下，命令会按流水线（pipeline）、运行（run）、矩阵变体（matrix variant）、步骤（step）和命令（command）的顺序接收所声明的环境变量。可以使用步骤的 `env` 将变量传递给 SSH 目标。本地命令还会继承本地进程环境变量。条件判断和函数步骤在本地执行，可通过 `ctx.env` 读取宿主机变量。

**0.13.0 API** 为本地 `Command` 对象新增了 `envMode: 'replace'` 选项。此时只有该命令自身的 `env` 会传递给子进程；省略 `env` 则表示传入空映射。流水线/运行/矩阵/步骤级变量、引擎默认值、环境既有变量以及 `preferLocal` 添加的 PATH 均会被排除。按名称解析可执行文件时，请显式提供 `PATH`。Shell 或启动的工具自身仍可能创建变量；该选项控制的是进程输入环境，而非操作系统级沙箱。远程适配器会拒绝 `replace` 模式，而不是宣称能够清空 SSH 会话、容器或 Pod 的环境。这是一个库级别的命令选项，并非 YAML 任务字段。默认的合并行为保持不变。

### 条件执行 {#conditional-execution}
根据运行时条件跳过步骤：

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### 重试 {#retry}
当前源码会在调度执行前校验所有步骤。尝试次数必须是正的安全整数，步骤的超时时间必须是以毫秒为单位的正整数，重试延迟必须大于或等于 0。命令自身的 `run.timeout` 会覆盖步骤的超时设置，并支持 `'1.5s'` 等 Core 时长写法。在命令上将该值设为 0 可取消该命令的执行时限。超时时间和延迟的上限均为 2,147,483,647 毫秒。

仅对副作用可安全重复的步骤启用重试。该策略会重新执行失败的步骤，但不会核对之前不确定的远程副作用：

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### 失败时继续 {#continue-on-error}
仅当失败属于可接受范围时才使用 `continueOnError`。带有该选项的步骤即使在依赖失败后也能运行。如果其自身所有尝试均失败，流水线会记录 `continued: true` 及对应错误，并在后续依赖检查中将该步骤视为成功。但取消操作仍会停止执行。

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### 函数步骤 {#function-steps}
使用 TypeScript 函数替代 Shell 命令：

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## 上下文 {#context}

条件函数和函数步骤中均可访问流水线上下文：

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## 可观测、可取消的执行 {#observable-cancellable-execution}

命令底层使用异步 Xec 引擎。显式设置 `concurrency` 可并行运行互不依赖的步骤组；其默认值为 1。矩阵变体共享所在分组的并发槽位并按顺序执行。执行前会对整个依赖图进行校验：重复的步骤名称、未知依赖以及循环依赖都会报错。

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

每个步骤都会按输出流保留有界的 UTF-8 输出尾部；`outputTruncated` 用于标识是否有内容被省略。流观察者会带有背压（backpressure）控制地接收所有数据块。输出量大的命令不会仅仅因为保留的日志缓冲区已满而失败。请由宿主程序按自身策略持久化或脱敏输出内容。

**在当前源码中**，失败的步骤会向声明在其之前的依赖方传播跳过状态。保留的输出尾部仅包含完整字符；当最后一个字符超出字节限制时，尾部可能为空。两个输出流（stdout 与 stderr）可能并发通知观察者。即使其中一个流提前关闭，步骤完成也会等待两个流及其所有未决回调结束。首个观察者抛出的错误会导致整次运行拒绝（reject）。

观察者收到的步骤完成通知包含一份快照。修改快照不会影响已记录的输出或依赖检查。在等待 `step-start` 观察者处理完毕期间，如果通过上下文或运行选项取消执行，本次尝试就不会启动。

字符串命令通过 Shell 执行。而 `Command` 对象默认采用直接执行（不经过 Shell），因此当某些值必须作为纯数据传递时，请使用 `{ command: process.execPath, args: ['script.mjs', userInput] }`。`execute` 选项可以传入宿主程序现有的 Xec 引擎。

当宿主程序返回完整的 Core 执行结果时，当前源码除了检查退出码，还会检查 `ok`、`signal` 和 `aborted`。即使输出流提前关闭，步骤也会保留终止信号。如果命令报告已取消，流水线不会重试该步骤，也不会将其视为成功后继续执行。`Command` 对象自身的 `signal` 在调度前、执行期间及重试等待期间始终有效。通过该信号请求中止会取消对应步骤，其他独立步骤仍可执行。

取消操作会停止接收新步骤，并等待当前活跃的执行器完成。函数步骤必须配合 `ctx.signal` 响应取消；在宿主进程内部无法安全地强行终止 JavaScript 函数。对于用户编写的脚本，请使用下文介绍的独立进程 API。远程取消会向 SSH 通道发送信号，但无法保证已守护进程化或忽略信号的远程作业已经停止。在重试具有副作用的操作前，请先核实其状态。重试要求步骤具备幂等性。`cache` 仍为保留字段，目前不会缓存执行结果。

## 在独立进程中运行 TypeScript 脚本 {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` 会通过现有加载器编译 TypeScript，并为 Xec 提供可直接执行的命令，而不会在调用方进程中直接求值源码。脚本会收到 `$`、`$target`、`params`、`args`、`argv`、`__filename` 和 `__dirname`。`$` 指向本地主机。当配置 `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }` 时，`$target` 指向该 SSH 主机，而脚本编排逻辑和 JavaScript 文件系统操作仍在本地运行。

编译后的源码存放在 `cwd` 下的私有临时目录中，从而支持正常的项目模块解析。依赖必须已事先安装。无论命令正常结束还是被取消，完成后都务必调用 `dispose()`；如果宿主崩溃，可能会遗留需要管理员清理的临时目录。参数和 SSH 凭据通过 stdin 传输，而非命令行参数，也不会创建凭据文件。这提供的是进程隔离，**而非安全沙箱**：脚本拥有调用方操作系统用户的全部权限。对于智能体编写的或不受信任的代码，必须使用外部沙箱和独立授权的执行边界。
