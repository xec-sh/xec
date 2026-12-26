---
title: "常見模式與最佳實務"
description: "Xec 自動化的設計模式與最佳實務"
slug: "/zh-tw/docs/patterns"
locale: "zh-tw"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# 常見模式與最佳實務 {#common-patterns--best-practices}

## 概觀 {#overview}

本節涵蓋使用 Xec 建構穩健自動化的常見模式、最佳實務與設計方法。

## 模式分類 {#pattern-categories}

### 執行模式 {#execution-patterns}
- [錯誤處理](../guides/advanced/error-handling.md) - 穩健的錯誤管理
- [平行執行](../core/execution-engine/performance/parallel-execution.md) - 並行命令執行
- [非同步模式](../scripting/patterns/async-patterns.md) - Async/await 使用方式

### 目標模式 {#target-patterns}
- [多目標執行](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - 跨多台主機執行單一步驟
- [處理目標失敗](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - 確實判讀失敗並及早中止部署推出
- [多階段管線](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - 彼此相依的階段

### 資料模式 {#data-patterns}
- [串流處理](../scripting/patterns/streaming.md) - 即時資料處理
- [檔案操作](../core/execution-engine/features/file-operations.md) - 跨環境檔案管理
- [機密管理](../commands/built-in/secrets.md) - 安全的憑證處理

### 工作流程模式 {#workflow-patterns}
- [鏈式命令](../scripting/patterns/chaining.md) - 方法鏈結模式
- [錯誤處理](../scripting/patterns/error-handling.md) - Try/catch 模式
- [任務自動化](../guides/automation/first-automation.md) - 建構自動化工作流程

### 整合模式 {#integration-patterns}
- [CI/CD 整合](../guides/automation/ci-cd-pipelines.md) - 管線自動化
- [資料庫操作](../recipes/development/database-setup.md) - 資料庫自動化
- [容器編排](../guides/infrastructure/container-orchestration.md) - Docker/K8s 模式
- [部署自動化](../guides/automation/deployment.md) - 部署模式

## 快速範例 {#quick-examples}

### 錯誤處理模式 {#error-handling-pattern}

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

### 平行執行模式 {#parallel-execution-pattern}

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

### 管線模式 {#pipeline-pattern}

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

### 狀態管理模式 {#state-management-pattern}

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

### 串流處理模式 {#stream-processing-pattern}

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

## 最佳實務 {#best-practices}

### 1. 錯誤處理 {#1-error-handling}

處理預期的失敗並保留非預期的失敗：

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

### 2. 資源管理 {#2-resource-management}

務必清理資源：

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

### 3. 逾時組態 {#3-timeout-configuration}

設定適當的逾時時間：

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. 日誌與監控 {#4-logging-and-monitoring}

加入完整的日誌記錄：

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

### 5. 組態管理 {#5-configuration-management}

將組態外部化：

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## 應避免的反模式 {#anti-patterns-to-avoid}

### 1. 忽略結束代碼 {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. 長時間操作未設定逾時 {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. 混合關注點 {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## 效能模式 {#performance-patterns}

### 連線重複使用 {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### 批次操作 {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## 安全性模式 {#security-patterns}

### 機密管理 {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### 輸入驗證 {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## 測試模式 {#testing-patterns}

### 單元測試命令 {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### 整合測試 {#integration-testing}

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

## 相關文件 {#related-documentation}

- [錯誤處理](../guides/advanced/error-handling.md) - 詳細的錯誤處理模式
- [平行執行](../core/execution-engine/performance/parallel-execution.md) - 並行執行策略
- [串流處理](../scripting/patterns/streaming.md) - 即時資料處理
- [API 參考](../api/index.md) - Core API 文件
- [範例](../recipes/index.md) - 實用範例
