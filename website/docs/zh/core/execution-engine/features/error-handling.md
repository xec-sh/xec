---
title: "错误处理"
description: "错误类型、退出码解释与失败分类"
slug: "/zh/docs/core/execution-engine/features/error-handling"
locale: "zh"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# 错误处理 {#error-handling}

使用已完成的命令结果来判断退出码，使用分类后的错误来处理阻止产生可靠结果的故障。是否重试某项操作是一个独立的决策：响应丢失并不证明其远程效果一定失败。

## 概述 {#overview}

错误处理（`packages/core/src/core/error.ts`）提供：

- **Result 模式**，用于显式错误处理
- **稳定的失败分类**（`kind`），用于不依赖错误消息措辞的程序化分支判断
- **自动重试逻辑**，支持指数退避
- **跨适配器的错误上下文保留**
- **优雅降级策略**
- **基于事件的日志记录与恢复**

## Result 模式 {#result-pattern}

### 基本用法 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Result 类型定义 {#result-type-definition}

从 `@xec-sh/core` 导入 `ExecutionResult`。它的 `ok`、`exitCode`、`signal` 和 `cause` 描述了完成状态。`stdout`、`stderr`、`stdall` 和 `buffer()` 暴露捕获的输出。元数据包含 `command`、`duration`、`startedAt`、`finishedAt`、`adapter`、`host` 和 `container`。`throwIfFailed()` 会将失败的已完成结果转换为 `CommandError`。

在 Xec 0.13.0 中，`.nothrow()` 仅改变对已完成的失败结果的处理方式。输入解析、认证、进程启动（spawn）、取消以及未知结果错误仍然会触发拒绝（rejection），包括通过 `.text()` 和 `.cache()` 调用时也是如此。被拒绝或结果不确定的尝试不会被缓存为已完成的结果；当显式使用了 `.nothrow()` 时，已完成的非零退出码结果可以被缓存。适配器可能会在取消后将已确认的终止状态报告为包含对应信号或 `aborted` 证据的结果。它必须真正确认该终止状态，而不能从捕获的错误中推导出来。

已发布的 0.12.0 版本存在一个缺陷，在 `.nothrow()` 下可能会将这些失败转换为合成的退出码 1。切勿将该合成值视为远程已完成的证据或重试的授权；在升级到已修复的版本之前，请使用抛出异常的默认路径。

## 错误类 {#error-classes}

`CommandError`、`ConnectionError`、`TimeoutError`、`AdapterError`、`DockerError`、`KubernetesError` 和 `MaxBufferExceededError` 均继承自 `ExecutionError`。其 `code` 标识错误类型，`kind` 对失败进行分类，`details` 包含特定于适配器的上下文。

`RetryError` 继承自 `Error`，并记录所有尝试过的结果。请使用这些公开的类进行 `instanceof` 检查。

### 处理特定错误 {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### 失败原因分析 {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

分类包括 `command-failed`、`outcome-unknown`、`timeout`、`connection-lost`、`connection-refused`、`authentication`、`not-found`、`permission-denied`、`invalid-usage`、`host-key-mismatch` 和 `unknown`。`recoverable` 标识那些更换新传输通道后可能会成功的连接故障。应用程序必须单独确认重复执行某个操作是否安全。

## 重试逻辑 {#retry-logic}

### 自动重试 {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

用尽所有尝试次数后会抛出 `RetryError`，其中携带 `attempts`、`lastResult` 以及所有中间结果的数组 `results`：

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

相同的选项也可以通过链式调用应用到派生引擎执行的每一条命令上——当你不想用 `retry(() => ...)` 逐个包裹每次调用时非常有用：

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### 条件重试 {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

此示例针对特定的 curl 连接故障重试只读健康检查探针。`CommandError` 之外的传输错误会立即向上传播。

### 退避策略 {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` 表示固定延迟。`maxRetries` 不包含首次尝试。相同的核心选项也可以通过 `$.retry(options)` 使用。

## 错误上下文 {#error-context}

### 从 Result 或错误中读取上下文 {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

`ExecutionError` 所掌握的所有关于失败的信息都位于 `.details` 中——其结构取决于具体的错误类。`CommandError.details` 包含 `exitCode`、`signal`、`stdout`、`stderr`、`duration` 和 `callSite`；`ConnectionError.details` 包含 `host` 和 `originalError`。

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### 添加自定义上下文 {#adding-custom-context}

没有内置方式向抛出的错误附加任意自定义上下文（例如部署名称、服务版本）。请改用标准的 `cause` 链：

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## 错误恢复 {#error-recovery}

### 降级回退链 {#fallback-chains}

仅针对数据一致性允许替换的读取操作定义备用目标。失败的部署或迁移需要检查原目标的状态。在报告操作不可用时，请保留原始错误。Xec 暴露了失败分类，以便应用程序据此做出决策。

### 熔断器模式 {#circuit-breaker-pattern}

熔断器属于调用方的服务策略。当工作流需要熔断器时，请显式定义失败阈值、冷却时间、只读恢复探针和共享状态。Xec 为该策略提供了分类后的失败信息和执行事件。其 SSH 连接池独立管理传输复用。

## 超时处理 {#timeout-handling}

### 命令超时 {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` 接收一个持续时间和一个可选信号——如果该信号未能停止进程，没有单独的宽限期选项来执行强制终止。

已确认的本地超时会产生 `TimeoutError`。而在远程分派之后，到达截止时间可能会转而产生 `ExecutionOutcomeUnknownError`，因为没有收到完成确认。请根据证据同时处理 `timeout` 和 `outcome-unknown`；仅检查 `timeout` 会漏掉结果不确定的远程操作。单靠超时或通道关闭本身并不足以证明远程进程已经终止。

### 级联超时 {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## 验证与断言 {#validation-and-assertions}

### 输入验证 {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

请在执行前验证操作及其参数。模板插值会对参数值进行转义。仅检查命令字符串中是否包含少数禁用子串，无法确保整个 Shell 程序的安全性。

### 输出断言 {#output-assertions}

`ProcessPromise` 上没有内置的 `.assert()` 方法——请直接检查结果：

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## 错误聚合 {#error-aggregation}

### 并行错误处理 {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### 错误摘要 {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## 日志与调试 {#logging-and-debugging}

### 错误日志记录 {#error-logging}

`command:complete` 报告由适配器返回的结果。因此，使用 `.nothrow()` 时已完成的非零退出会触发该事件。而在默认的抛出策略下，相同的退出会变成 `CommandError`，并与传输错误和执行错误一起触发 `command:error`。请确保结果观察器和拒绝观察器与命令所使用的策略保持一致：

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### 错误遥测 {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## 最佳实践 {#best-practices}

### 推荐做法 ✅ {#dos-}

对实际失败进行分类，保留异常原因（cause），限制重试次数和截止时间，并在远程结果未知后检查状态。在诊断信息中保持认证错误、授权失败和已完成非零退出之间的可区分性。

### 避免做法 ❌ {#donts-}

避免仅仅因为连接可恢复就重试带有副作用的操作，避免吞掉失败的结果，也不要在结果不确定的变更之后切换目标。请将操作和目标连同原始错误一起报告。

## 实现细节 {#implementation-details}

错误处理在以下文件中实现：
- `packages/core/src/types/result.ts` - `ExecutionResult` 类型定义
- `packages/core/src/core/result.ts` - `ExecutionResult` 实现
- `packages/core/src/core/error.ts` - 错误类与 `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - `FailureKind` 分类
- `packages/core/src/utils/retry-adapter.ts` - 重试逻辑实现

## 另请参阅 {#see-also}

- [执行 API](/zh/docs/core/execution-engine/api/execution-api)
- [连接池](/zh/docs/core/execution-engine/features/connection-pooling)
- [性能优化](/zh/docs/core/execution-engine/performance/optimization)
- [调试指南](/zh/docs/guides/development/debugging)
