---
title: "链式模式"
description: "使用 Xec 公共 API 组合执行设置、流水线和结果转换"
slug: "/zh/docs/scripting/patterns/chaining"
locale: "zh"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# 方法链式调用模式 {#method-chaining-patterns}

在启动命令前配置选项，await 其结果，随后对结果进行转换。共享引擎可将默认配置跨命令传递，而 Pipeline 与 Workflow 则用于描述跨步骤的依赖关系。

## 基本方法链 {#basic-method-chaining}

### ProcessPromise 链式方法 {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

每条命令只执行一次。重复 await 同一个 `ProcessPromise` 会观测到同一次执行。请在 await、读取 `.spawned` 或对其结果调用管道转换之前应用修饰符。

### 条件链式调用 {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## 构建器模式链 {#builder-pattern-chains}

### 命令构建器 {#command-builder}

通过 `.cd()`、`.env()` 和 `.timeout()` 配置的引擎可提供可复用的默认配置。单条命令的修饰符可以覆盖这些默认配置。

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Pipeline 构建器 {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline 会在执行前校验依赖关系。其结果包含已失败、已跳过和已取消的步骤。调用方在决定是否继续时必须检查 `success`。

## 函数式链式调用 {#functional-chaining}

### Pipe 函数组合 {#pipe-function-composition}

使用普通的类型化函数转换已完成的输出。

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### 可链式调用的包装器 {#chainable-wrapper}

使用公共引擎绑定一次应用目录。一个小型领域函数可以直接返回其 `ProcessPromise`，从而为调用方保留 `.timeout()`、`.signal()` 和 `.nothrow()` 能力。

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## 复杂链式模式 {#complex-chain-patterns}

### 分支链 {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### 链式路由器 {#chain-router}

针对应用允许的命令校验外部传入的选择。保持脚本文本归属于应用自身。

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## 异步链式模式 {#async-chain-patterns}

### 顺序链 {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

默认的命令行为会在退出失败时抛出异常。因此，安装失败会阻止下一条语句继续运行。

### 并行链 {#parallel-chain}

将命令描述提交给调度器，由调度器控制每条命令何时启动。

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

已经启动的 Promise 在传入调度器之前就已经在消耗资源。当必须由并发上限控制调度分发时，请传入字符串或 `Command` 对象。

## 转换链 {#transformation-chains}

### 结果转换链 {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` 会在命令完成后转换已缓冲的输出。实时输出请使用 `.stdout()`、`.stderr()` 或异步行迭代器。参见[流式处理](./streaming.md)。

## 完整链式调用示例 {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
