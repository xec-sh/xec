---
title: "常见模式与最佳实践"
description: "Xec 自动化的设计模式与最佳实践"
slug: "/zh/docs/patterns"
locale: "zh"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# 常见模式与最佳实践 {#common-patterns--best-practices}

## 概述 {#overview}

本节介绍使用 Xec 构建健壮自动化流程的常见模式、最佳实践及设计方法。

## 模式分类 {#pattern-categories}

### 执行模式 {#execution-patterns}
- [错误处理](../guides/advanced/error-handling.md) - 健壮的错误管理
- [并行执行](../core/execution-engine/performance/parallel-execution.md) - 并发命令执行
- [异步模式](../scripting/patterns/async-patterns.md) - async/await 用法

### 目标模式 {#target-patterns}
- [多目标执行](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - 在多台主机上运行单个步骤
- [处理目标失败](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - 如实读取失败信息并提前中止发布
- [多阶段流水线](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - 存在相互依赖的多个阶段

### 数据模式 {#data-patterns}
- [流处理](../scripting/patterns/streaming.md) - 实时数据处理
- [文件操作](../core/execution-engine/features/file-operations.md) - 跨环境文件管理
- [密钥管理](../commands/built-in/secrets.md) - 安全凭据处理

### 工作流模式 {#workflow-patterns}
- [命令链式调用](../scripting/patterns/chaining.md) - 方法链式调用模式
- [错误处理](../scripting/patterns/error-handling.md) - try/catch 模式
- [任务自动化](../guides/automation/first-automation.md) - 构建自动化工作流

### 集成模式 {#integration-patterns}
- [CI/CD 集成](../guides/automation/ci-cd-pipelines.md) - 流水线自动化
- [数据库操作](../recipes/development/database-setup.md) - 数据库自动化
- [容器编排](../guides/infrastructure/container-orchestration.md) - Docker/K8s 模式
- [部署自动化](../guides/automation/deployment.md) - 部署模式

## 快速示例 {#quick-examples}

### 错误处理模式 {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### 并行执行模式 {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### 流水线模式 {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### 状态管理模式 {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### 流处理模式 {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## 最佳实践 {#best-practices}

### 1. 错误处理 {#1-error-handling}

妥善处理可预期的失败，并保留非预期错误：

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. 资源管理 {#2-resource-management}

始终清理占用的资源：

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. 超时配置 {#3-timeout-configuration}

设置合理的超时时间：

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. 日志与监控 {#4-logging-and-monitoring}

添加完善的日志记录：

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. 配置管理 {#5-configuration-management}

将配置外部化：

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## 应避免的反模式 {#anti-patterns-to-avoid}

### 1. 忽略退出码 {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. 长时间操作未设置超时 {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. 混合关注点 {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## 性能模式 {#performance-patterns}

### 连接复用 {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### 批量操作 {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## 安全模式 {#security-patterns}

### 密钥管理 {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### 输入验证 {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## 测试模式 {#testing-patterns}

### 单元测试命令 {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### 集成测试 {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## 相关文档 {#related-documentation}

- [错误处理](../guides/advanced/error-handling.md) - 详细的错误处理模式
- [并行执行](../core/execution-engine/performance/parallel-execution.md) - 并发执行策略
- [流处理](../scripting/patterns/streaming.md) - 实时数据处理
- [API 参考](../api/index.md) - 核心 API 文档
- [示例集](../recipes/index.md) - 实用示例
