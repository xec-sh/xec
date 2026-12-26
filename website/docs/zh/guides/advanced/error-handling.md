---
sidebar_position: 2
title: "错误处理"
description: "对命令失败进行分类、保留执行结果并验证恢复过程"
slug: "/zh/docs/guides/advanced/error-handling"
locale: "zh"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# 错误处理 {#error-handling}

## 问题 {#problem}

命令可能在启动前失败、以非零状态退出、超时，或者在修改远程状态后断开连接。请记录观测到的结果，并由应用程序决定哪些操作可以安全地重复执行。

CLI 诊断信息会保留嵌套的 `Error.cause` 解释以及来自 `AggregateError` 的并行失败。文本输出无需开启详细模式即可显示这些信息；JSON 和 YAML 输出则会包含一个 `causes` 数组。两者使用相同的凭据脱敏机制。循环引用会被去重；当超出 32 个原因的上限而省略后续条目时，会显式报告。

## 前置条件 {#prerequisites}

- Xec CLI 及其公开包
- JavaScript Promise 与 `async`/`await`
- 针对部署场景的特定应用健康检查与恢复流程

## 解决方案 {#solution}

### 步骤 1：基础错误处理 {#step-1-basic-error-handling}

默认情况下，Xec 会在退出码非零时拒绝执行。`CommandError` 会暴露失败命令的结果。`ExecutionError.kind` 还会对传输失败与生命周期失败进行分类。

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

对于预期可能出现非零退出的情况，请显式检查执行结果。使用 `.nothrow()` 时，传输层面的失败依然会抛出异常。

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### 步骤 2：错误上下文与信息补充 {#step-2-error-context-and-enrichment}

请将原始错误作为 `cause` 附加到新错误上。将结构化上下文限制在运维人员真正需要的字段范围内，例如操作名称和目标标识符。

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

`cause` 会保留 Xec 的错误类型及分类后的结果。请避免序列化整个配置对象或环境对象，因为其中可能包含凭据。

### 步骤 3：远程执行错误处理 {#step-3-remote-execution-error-handling}

使用命令自身的超时设置以及共享的 `parallel` 辅助函数。返回结果会保持输入顺序，包括命令尚未完成前即返回的错误。

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

遇到 `outcome-unknown` 失败时，必须在重试变更操作之前读取远程应用的持久化状态。仅凭连接错误无法判断远程操作是否已经生效。

### 步骤 4：事务式错误恢复 {#step-4-transaction-style-error-recovery}

对于支持事务的操作，请使用数据库自身的事务机制。以下 PostgreSQL 迁移文件必须包含兼容事务的 SQL。`ON_ERROR_STOP` 会使 SQL 错误导致命令失败，而 `--single-transaction` 会将两个文件放在同一个事务中执行。

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

跨服务操作需要显式的恢复机制。请在应用的部署契约中定义上一版本、其还原流程以及验证步骤，并同时保留原操作与恢复过程产生的失败信息。以下包装函数会接收来自调用方的这些流程。

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

仅当应用能够确定失败操作的结果并支持所声明的恢复流程时，才应使用此包装函数。请保留持久化部署记录及该流程所需的任何备份。对于多目标策略，请使用共享的部署 API：[部署操作](../../ops/deploy.md)。

### 步骤 5：错误聚合与上报 {#step-5-error-aggregation-and-reporting}

执行引擎已经会发出结构化的命令事件。只需订阅一次，并将日志后端所需的字段转发出去即可。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## 最佳实践 {#best-practices}

- 在脚本结束前等待每个操作及其清理逻辑完成。
- 在决定如何恢复时，综合使用退出码、信号和 `FailureKind`。
- 为只读或幂等命令配置有界重试策略。
- 在将恢复记录为完成之前，先验证已还原的状态。
- 避免将密钥放入上下文字段中，并使用共享的脱敏边界。

## 常见陷阱 {#common-pitfalls}

保存在变量中的命令字符串应当传入 `$.exec(command)`。模板标签中的插值始终代表参数。请尽可能使用受信任的可执行文件与分离的参数来构建动态命令。

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## 故障排查 {#troubleshooting}

### 问题：重复输出错误中已有的信息 {#issue-restating-what-the-error-already-says}

错误消息中已经包含了命令失败详情与调用位置。请检查单个字段用于逻辑判断，直接打印错误消息用于诊断。

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### 问题：为简单扇出手动编写并发控制 {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` 提供了有界并发执行能力，并会收集成功与失败的结果。

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### 问题：缺少上下文的错误 {#issue-errors-without-context}

在 await 的入口点捕获错误。顶层操作失败时，应在等待清理完成后留下一个表示失败的退出状态码。

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### 问题：丢失错误详情 {#issue-lost-error-details}

在添加操作层面的错误消息时，请使用标准的 `cause` 字段。

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### 问题：超时处理 {#issue-timeout-handling}

请将截止时间直接附加到命令本身，这样适配器才能负责终止进程并确认其状态。如果把超时放在无关的 Promise 上，会导致底层进程仍在后台继续运行。

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 问题：资源泄漏 {#issue-resource-leaks}

在 `finally` 块中释放由当前代码持有的引擎实例。对于从目标 API 获取的资源（如隧道），请在创建它们的作用域内将其关闭。

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## 相关指南 {#related-guides}

- [调试](../development/debugging.md)
- [测试](../automation/testing.md)
- [安全性](./security.md)
