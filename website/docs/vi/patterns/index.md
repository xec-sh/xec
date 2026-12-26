---
title: "Các mẫu thiết kế phổ biến & Thực hành tốt nhất"
description: "Các mẫu thiết kế và thực hành tốt nhất cho tự động hóa với Xec"
slug: "/vi/docs/patterns"
locale: "vi"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Các mẫu thiết kế phổ biến & Thực hành tốt nhất {#common-patterns--best-practices}

## Tổng quan {#overview}

Phần này trình bày các mẫu thiết kế phổ biến, thực hành tốt nhất và phương pháp tiếp cận để xây dựng quy trình tự động hóa bền vững với Xec.

## Danh mục mẫu thiết kế {#pattern-categories}

### Mẫu thực thi {#execution-patterns}
- [Xử lý lỗi](../guides/advanced/error-handling.md) - Quản lý lỗi chặt chẽ
- [Thực thi song song](../core/execution-engine/performance/parallel-execution.md) - Thực thi lệnh đồng thời
- [Mẫu bất đồng bộ](../scripting/patterns/async-patterns.md) - Sử dụng async/await

### Mẫu đích thực thi {#target-patterns}
- [Thực thi đa đích](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Chạy một bước trên nhiều máy chủ
- [Xử lý lỗi trên đích thực thi](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Đọc lỗi trung thực và dừng triển khai sớm
- [Pipeline đa giai đoạn](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Các giai đoạn phụ thuộc lẫn nhau

### Mẫu dữ liệu {#data-patterns}
- [Xử lý luồng dữ liệu](../scripting/patterns/streaming.md) - Xử lý dữ liệu theo thời gian thực
- [Thao tác tệp](../core/execution-engine/features/file-operations.md) - Quản lý tệp xuyên suốt các môi trường
- [Quản lý bí mật](../commands/built-in/secrets.md) - Xử lý thông tin xác thực an toàn

### Mẫu luồng công việc {#workflow-patterns}
- [Xâu chuỗi lệnh](../scripting/patterns/chaining.md) - Các mẫu gọi nối tiếp phương thức
- [Xử lý lỗi](../scripting/patterns/error-handling.md) - Các mẫu try/catch
- [Tự động hóa tác vụ](../guides/automation/first-automation.md) - Xây dựng các luồng tự động hóa

### Mẫu tích hợp {#integration-patterns}
- [Tích hợp CI/CD](../guides/automation/ci-cd-pipelines.md) - Tự động hóa pipeline
- [Thao tác cơ sở dữ liệu](../recipes/development/database-setup.md) - Tự động hóa cơ sở dữ liệu
- [Điều phối container](../guides/infrastructure/container-orchestration.md) - Các mẫu Docker/K8s
- [Tự động hóa triển khai](../guides/automation/deployment.md) - Các mẫu triển khai

## Ví dụ nhanh {#quick-examples}

### Mẫu xử lý lỗi {#error-handling-pattern}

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

### Mẫu thực thi song song {#parallel-execution-pattern}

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

### Mẫu pipeline {#pipeline-pattern}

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

### Mẫu quản lý trạng thái {#state-management-pattern}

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

### Mẫu xử lý luồng dữ liệu {#stream-processing-pattern}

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

## Thực hành tốt nhất {#best-practices}

### 1. Xử lý lỗi {#1-error-handling}

Xử lý các lỗi đã dự liệu và bảo toàn các lỗi ngoài dự kiến:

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

### 2. Quản lý tài nguyên {#2-resource-management}

Luôn dọn dẹp tài nguyên:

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

### 3. Cấu hình thời gian chờ {#3-timeout-configuration}

Đặt thời gian chờ (timeout) phù hợp:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Ghi nhật ký và giám sát {#4-logging-and-monitoring}

Bổ sung ghi nhật ký đầy đủ:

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

### 5. Quản lý cấu hình {#5-configuration-management}

Tách cấu hình ra bên ngoài:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Các phản mẫu cần tránh {#anti-patterns-to-avoid}

### 1. Bỏ qua mã thoát {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Không đặt thời gian chờ cho thao tác dài {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Trộn lẫn trách nhiệm {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Mẫu tối ưu hiệu năng {#performance-patterns}

### Tái sử dụng kết nối {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Thao tác hàng loạt {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Mẫu bảo mật {#security-patterns}

### Quản lý bí mật {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Xác thực đầu vào {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Mẫu kiểm thử {#testing-patterns}

### Kiểm thử đơn vị cho lệnh {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Kiểm thử tích hợp {#integration-testing}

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

## Tài liệu liên quan {#related-documentation}

- [Xử lý lỗi](../guides/advanced/error-handling.md) - Các mẫu xử lý lỗi chi tiết
- [Thực thi song song](../core/execution-engine/performance/parallel-execution.md) - Chiến lược thực thi đồng thời
- [Xử lý luồng dữ liệu](../scripting/patterns/streaming.md) - Xử lý dữ liệu theo thời gian thực
- [Tham chiếu API](../api/index.md) - Tài liệu Core API
- [Ví dụ](../recipes/index.md) - Các ví dụ thực tiễn
