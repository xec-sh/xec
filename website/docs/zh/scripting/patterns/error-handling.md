---
title: "错误处理模式"
description: "面向生产环境脚本的错误处理模式"
slug: "/zh/docs/scripting/patterns/error-handling"
locale: "zh"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# 错误处理模式 {#error-handling-patterns}

健壮的错误处理对生产环境脚本至关重要。本指南涵盖了适用于 Xec 脚本的全面错误处理模式，从基础的 try-catch 到高级恢复策略。

## 基础错误处理 {#basic-error-handling}

### Try-Catch 模式 {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### 不抛异常的命令 {#non-throwing-commands}

使用 `.nothrow()` 阻止抛出异常，从而手动处理错误：

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

仅当命令退出码为 0 且未被信号终止时，`result.ok` 才为 `true`；当其为 `false` 时，`result.cause` 会给出简短原因（`exitCode: 1` 或 `signal: SIGTERM`）。

## 错误恢复模式 {#error-recovery-patterns}

### 指数退避重试 {#retry-with-exponential-backoff}

在每次尝试内部创建一条全新命令。仅对那些副作用可安全重复执行的操作进行重试。

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

在发生变更操作后若出现传输失败，可能会留下未知的结果状态。请先核实最终状态，再决定是否重复执行该变更操作。

### 熔断器模式 {#circuit-breaker-pattern}

长时间运行的调用方可以在连续失败达到阈值后停止接纳新任务，并在冷却期结束后探测恢复情况。请在所属服务中维护该状态，并记录受影响的目标。Xec 负责为已接纳的命令提供执行与取消能力。短生命周期脚本则可以在首个前置条件失败时直接停止。

### 回退策略 {#fallback-strategy}

备用端点必须满足相同的读取契约。如果两个数据源均未成功，请同时保留两者的失败原因。

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## 结构化错误类型 {#structured-error-types}

### 自定义错误类 {#custom-error-classes}

在保留原始异常原因（cause）的同时补充业务域上下文。

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## 错误上下文与日志记录 {#error-context-and-logging}

### 上下文错误包装 {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### 结构化日志 {#structured-logging}

向诊断输出写入错误时，请使用共享的脱敏器。

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## 优雅降级 {#graceful-degradation}

### 特性开关 {#feature-flags}

在派发执行前检查可选的前置条件，并将有意跳过的能力记录在结果中。若是必需的前置条件缺失，则应使操作直接失败。

### 部分成功处理 {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## 清理与资源管理 {#cleanup-and-resource-management}

### Finally 代码块 {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### 带错误恢复的资源池 {#resource-pool-with-error-recovery}

SSH 适配器拥有并管理其自身的连接池。请复用引擎实例与稳定的目标选项，并在所属应用结束时 await 销毁操作。命令结果本身只是执行数据，不携带任何资源释放方法。

## 错误聚合 {#error-aggregation}

### 收集多个错误 {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## 完整错误处理示例 {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
