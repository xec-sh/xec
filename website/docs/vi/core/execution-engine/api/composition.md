---
title: "Tổ hợp thực thi"
description: "Xây dựng quy trình làm việc bằng cách kết hợp các thành phần thực thi cơ bản"
slug: "/vi/docs/core/execution-engine/api/composition"
locale: "vi"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Tổ hợp thực thi {#composition}

Tổ hợp thực thi (composition) cho phép xây dựng các quy trình thực thi phức tạp bằng cách kết hợp những thành phần đơn giản, có thể tái sử dụng thành các mẫu tự động hóa linh hoạt.

## Tổng quan {#overview}

Hãy kết hợp các ngữ cảnh đích có định kiểu (typed target contexts), lệnh đánh giá lười (lazy commands), pipe và các lô thực thi song song có giới hạn. Tái sử dụng tác vụ Xec cho những quy trình có phụ thuộc lẫn nhau. Mỗi ví dụ dưới đây tự định nghĩa các đầu vào bắt buộc của riêng nó.

## Tổ hợp hàm {#function-composition}

### Tổ hợp cơ bản {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Factory lệnh {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## Tổ hợp pipeline {#pipeline-composition}

### Pipeline tuyến tính {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Pipeline phân nhánh {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Tổ hợp song song {#parallel-composition}

### Thực thi đồng thời {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Fan-out/Fan-in {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## Tổ hợp tuần tự {#sequential-composition}

### Thao tác theo thứ tự {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Thao tác phụ thuộc {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Tổ hợp có điều kiện {#conditional-composition}

### Phân nhánh tại runtime {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Mẫu chiến lược (Strategy Pattern) {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Tổ hợp bậc cao {#higher-order-compositions}

### Decorator cho lệnh {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Tổ hợp kiểu Monad {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Phương thức đầu ra trả về một promise có thể kết hợp với `then`, `catch` và `finally`. Kiểu JSON generic mô tả cấu trúc dữ liệu kỳ vọng. Hãy xác thực dữ liệu từ các nguồn không đáng tin cậy trước khi sử dụng.

## Tổ hợp quy trình làm việc {#workflow-composition}

### Quy trình phức tạp {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Không nên ❌ {#donts-}

Giữ phần sắp xếp thứ tự phụ thuộc trong các tác vụ Xec và giữ phần biến đổi dữ liệu trong các hàm nhỏ có kiểu rõ ràng. Bảo toàn thông tin lỗi của lệnh và xác định rõ thao tác nào đã thất bại. Việc lặp lại một lần triển khai sau khi gặp kết quả giao vận không xác định đòi hỏi phải kiểm tra trạng thái thực tế của nó trước.

## Chi tiết cài đặt {#implementation-details}

Cấu hình lệnh, thực thi pipeline và xử lý kết quả được triển khai bởi engine lõi. Việc lập lịch phụ thuộc thuộc về các tác vụ Xec. Chạy đồ thị tác vụ ở trên bằng `xec run check`.

## Xem thêm {#see-also}

- [Execution API](/vi/docs/core/execution-engine/api/execution-api)
- [Chaining](/vi/docs/core/execution-engine/api/chaining)
- [Thực thi song song](/vi/docs/core/execution-engine/performance/parallel-execution)
- [Xử lý lỗi](/vi/docs/core/execution-engine/features/error-handling)
