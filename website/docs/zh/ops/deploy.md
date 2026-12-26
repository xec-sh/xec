---
sidebar_position: 2
sidebar_label: "部署"
title: "部署引擎"
description: "显式部署钩子、目标并发、验证与恢复"
slug: "/zh/docs/ops/deploy"
locale: "zh"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# 部署引擎 {#deployment-engine}

`Deployer` 负责为一组目标标识符协调钩子（hook）执行。部署操作以及任何流量切换均由钩子执行。仅凭目标名称本身并不会选择 SSH 连接：除非 `Command` 显式指定适配器，否则 `ctx.exec` 会在本地执行。

## 基本用法 {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

此示例中的 `deployctl` 是应用自有的部署命令。Xec 负责管理传输、取消与执行结果；具体如何激活一个版本由应用自行定义。

## 策略 {#strategies}

| 策略 | 调度方式 |
| --- | --- |
| `rolling` | 最多同时处理 `maxConcurrent` 个目标；默认上限为 1。 |
| `canary` | 先对第一个目标执行一次并验证，然后再滚动部署其余目标。 |
| `all-at-once` | 并发启动所有目标。 |
| `blue-green` | 采用相同的并发钩子调度；资源置备（provisioning）与流量切换仍属于显式钩子的职责。 |

`strategy` 为必填项。启用 `abortOnFirstFailure` 时，滚动调度在某个目标失败后会停止接纳新目标，但仍会等待所有进行中的目标完成。未被尝试的目标会记录为 `skipped: true` 且 `success: false`。

## 健康检查 {#health-checks}

除非自定义 `verify` 钩子将其替代，否则配置的健康检查会在 deploy 钩子之后运行。如果同时提供了 URL 和命令，则两者都必须通过。`retries` 表示尝试次数；`interval` 表示失败尝试之间的延迟。

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` 是受信任的本地 shell 源码。未加引号的 `{{target}}` 占位符会被替换为经过 shell 转义的参数。不要在该占位符外层再添加额外的 shell 引号。对于更复杂的检查，请优先使用 `verify` 配合普通的 `ctx.exec` 模板或字面量参数向量。

## 钩子 {#hooks}

| 钩子 | 时机 |
| --- | --- |
| `beforeDeploy` | 在目标部署之前。 |
| `deploy` | 必需的部署动作。 |
| `verify` | 可选验证；返回 false 会使该目标失败。 |
| `afterDeploy` | 在验证成功之后。 |
| `rollback` | 目标失败后的显式恢复动作。 |
| `onError` | 恢复动作结束后的错误处理。 |

上下文包含 `target`、`version`、`previousVersion`、`attempt`、`signal`、`exec`、`healthCheck()` 和 `log()`。模板会对插值数据进行转义。字符串命令仍然作为受信任的 shell 源码予以支持。两种形式都会返回核心 `ExecutionResult` 的 Promise，并在出现意外的非零退出时拒绝。

在钩子操作完成之前，所有已启动的 `ctx.exec` 命令都会被等待汇合（joined）。对于预期的非零结果，请使用带有 `throwOnNonZeroExit: false` 的 `Command`。部署配置中的 `env` 和 `cwd` 会应用于本地钩子命令。

## 回滚 {#rollback}

只有当原操作已经结束后，目标失败才会调用其配置的 rollback 钩子。恢复过程会获得一个新的有界取消作用域。`rolledBack: true` 表示该钩子已成功完成；`rollbackError` 和 `handlerError` 会暴露恢复或错误处理程序的失败信息。

显式调用 `deployer.rollback()` 方法会通过部署钩子重新部署上一个已知正常的版本。在一次成功的部署之后，该版本是前一个成功版本；在一次失败的部署之后，该版本是最后一次成功的版本。版本历史保存在内存中，而首次部署即失败时没有可恢复的已知正常版本。

## 结果 {#result}

`success` 要求每一个目标都返回成功结果。`targets` 保留配置顺序，并包含错误、耗时和恢复字段。`summary` 统计总目标数、成功目标数、失败数和成功执行的回滚钩子数。

## 取消 {#cancellation}

`deploy(version, { signal })` 和 `rollback({ signal })` 均接受一个 `AbortSignal`。核心命令会继承取消信号以及单目标期限（`timeout`，默认 5 分钟）。自定义钩子必须将 `ctx.signal` 传递给异步工作。操作会等待钩子清理与原生命令完成；在它们仍在运行时不会返回成功。
