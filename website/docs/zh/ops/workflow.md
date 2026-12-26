---
sidebar_position: 4
sidebar_label: "工作流"
title: "DAG 工作流引擎"
description: "具备已验证依赖关系、数据传递与取消机制的异步任务"
slug: "/zh/docs/ops/workflow"
locale: "zh"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# 工作流引擎 {#workflow-engine}

`Workflow` 用于运行异步任务、将其返回值传递给依赖任务，并报告每个任务的执行结果。在调用任何任务之前，它会先校验重名任务、未知依赖、循环依赖、超时设置和重试策略。

## 基本工作流 {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` 使用核心执行引擎。模板字面量会对插值进行转义；字符串则视为受信任的 shell 源码。两者均为异步操作。非零退出码会导致任务失败。在 0.12.0 中，请将诸如 `ctx.exec(command).stdout` 之类的同步读取替换为 `(await ctx.exec(command)).stdout`。

如需检查预期的非零退出码，请传入带有 `throwOnNonZeroExit: false` 的普通 Core `Command`：

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

所有通过 `ctx.exec` 启动的命令都归属于当前任务尝试。任务完成时会等待所有这些命令结束，包括意外未 await 的命令 Promise。非预期的命令失败会使该次尝试失效；当失败属于预期结果时，请使用显式的非抛出（nonthrowing）命令。

## 数据传递 {#data-passing}

`ctx.taskOutput(name)` 会将成功任务的返回值以 `unknown` 类型返回。请将其收窄为这些任务之间约定的契约类型。`ctx.vars` 是当次运行的共享应用状态；`ctx.env` 暴露环境变量及声明的覆盖值。这些机制不能替代依赖声明。

失败的任务会阻塞其后续依赖任务，但独立的分支仍可继续完成。当 `when` 条件为假时，任务会被标记为跳过，而不会被视为失败。

## 并行执行 {#parallel-execution}

具有 `parallel: true` 的就绪任务会并发执行；其他就绪任务则按顺序执行。声明依赖关系可以防止任务在其输入稳定之前启动。

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## 条件执行 {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## 错误处理 {#error-handling}

### 全局失败处理程序 {#global-failure-handler}

配置的 `onFailure` 处理程序会在任务全部落定后运行一次。它拥有一个全新的有界清理作用域，因此原运行被取消并不会阻止所请求的清理操作。该处理程序自身的失败会被记录为 `failureHandlerError`，而不会覆盖原始任务错误。

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### 失败后继续 {#continue-on-error}

`continueOnError: true` 允许后续依赖任务在某个任务失败后继续执行。该任务的结果仍保持 `status: 'failed'` 并带有 `continued: true`；汇总信息中仍会计入此次失败。包含这些显式容忍失败的运行仍可判定为成功。取消操作绝不会被视为可容忍的失败。

### 重试 {#retry}

`retry` 表示包含首次执行在内的最大尝试次数。只有在前一次回调及其启动的命令全部结束后，才会开始下一次重试。请仅对可以安全重复执行的操作设置重试。

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## 取消机制 {#cancellation}

向 `run` 传入 `signal`。Core 命令会继承该信号及单次尝试的截止时间。函数任务必须将 `ctx.signal` 传递给自身的异步工作，并在返回前完成清理。超时不会让未完成的 JavaScript 凭空消失：运行器会等待回调结束，并且在其仍在运行时不会启动重试。
