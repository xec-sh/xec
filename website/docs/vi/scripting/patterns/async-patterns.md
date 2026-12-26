---
title: "Mẫu Bất đồng bộ"
description: "Xử lý đồng thời, hủy bỏ và lập lịch phụ thuộc thông qua Xec"
slug: "/vi/docs/scripting/patterns/async-patterns"
locale: "vi"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Các mẫu Bất đồng bộ cho Thực thi lệnh {#async-patterns-for-command-execution}

Các lệnh Xec đều có thể `await`. Hãy sử dụng execution engine để quản lý quyền sở hữu tiến trình và các API Promise chuẩn để điều phối kết quả của chúng.

## Thực thi tuần tự so với song song {#sequential-vs-parallel-execution}

### Thực thi tuần tự {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Thực thi song song {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Kết hợp tuần tự và song song {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Các mẫu điều khiển Promise {#promise-control-patterns}

### Promise.allSettled để thực thi bền bỉ {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Mẫu này chờ mọi thao tác đã gửi hoàn tất. Khi dùng `.nothrow()`, hãy kiểm tra thêm `result.ok` vì một promise hoàn thành vẫn có thể chứa mã thoát thất bại.

### Promise.race cho thời gian chờ {#promiserace-for-timeouts}

Hãy đặt hạn thời gian cho lệnh thông qua `.timeout()`. Một bộ đếm thời gian chạy đua với lệnh chỉ giải quyết promise bên ngoài và vẫn để lệnh tiếp tục chạy ngầm.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any cho máy chủ dự phòng {#promiseany-for-fallback-servers}

Một thao tác đọc có thể truy vấn các điểm cuối dự phòng. Hãy hủy và chờ thu dọn các lần thử còn lại sau khi có kết quả thành công đầu tiên. Chỉ sử dụng mẫu này khi các yêu cầu có thể chạy đồng thời một cách an toàn.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Kiểm soát đồng thời {#concurrency-control}

### Song song có giới hạn {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Xử lý theo lô {#batch-processing}

Dùng `maxConcurrent` cho một hàng đợi công việc cuốn chiếu. Rào chắn theo lô (batch barrier) hữu ích khi nhóm tiếp theo phụ thuộc vào kết quả hoàn chỉnh của nhóm hiện tại. Hãy `await` và kiểm tra kết quả đó trước khi gửi nhóm tiếp theo.

## Async Iterator và Generator {#async-iterators-and-generators}

### Async Generator cho kết quả dạng luồng {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Async Iterator cho cập nhật tiến độ {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Bộ lặp phát ra các dòng đầu ra hoàn chỉnh. Các ngoại lệ từ lệnh vẫn tiếp tục lan truyền tới bên tiêu thụ.

## Các mẫu bất đồng bộ hướng sự kiện {#event-driven-async-patterns}

### Event Emitter cho các thao tác dài {#event-emitter-for-long-operations}

Pipeline cung cấp các sự kiện bắt đầu, đầu ra và hoàn tất có kiểu dữ liệu rõ ràng. Hãy dùng observer của nó để theo dõi tiến độ tác vụ. Nếu một observer gặp lỗi, Pipeline sẽ hủy lượt chạy và từ chối (reject) nó.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Quản lý hàng đợi {#queue-management}

### Hàng đợi ưu tiên {#priority-queue}

Đối với danh sách công việc hữu hạn, hãy sắp xếp mô tả lệnh theo mức độ ưu tiên trước khi gửi vào `$.parallel`. Bộ lập lịch bảo toàn thứ tự điều phối trong phạm vi giới hạn đồng thời. Việc thay đổi mức độ ưu tiên cho công việc đang chạy đòi hỏi cơ chế lập lịch riêng ở tầng ứng dụng.

## Các mẫu điều phối bất đồng bộ {#async-coordination-patterns}

### Semaphore để giới hạn tài nguyên {#semaphore-for-resource-limiting}

Hãy dùng chung một bộ lập lịch cho các công việc cạnh tranh cùng một tài nguyên. Các lời gọi `$.parallel` riêng lẻ có giới hạn độc lập với nhau. Một đoạn găng xuyên tiến trình có thể dùng tiện ích `withFileLock` được nhân hệ điều hành hỗ trợ trong [Ops](../../ops/index.md).

### Đồng bộ hóa rào chắn {#barrier-synchronization}

Một bước Pipeline có nhiều mục `dependsOn` sẽ đủ điều kiện chạy sau khi các phụ thuộc đó hoàn tất thành công. Lỗi sẽ khiến các công việc phụ thuộc bị bỏ qua và vẫn hiển thị rõ trong kết quả cuối cùng.

## Đường ống bất đồng bộ {#async-pipelines}

### Trình xây dựng Pipeline {#pipeline-builder}

Dùng [Pipeline](../../ops/pipeline.md) cho các đồ thị lệnh và [Workflow](../../ops/workflow.md) cho các tác vụ truyền dữ liệu ứng dụng có kiểu. Cả hai đều kiểm tra hợp lệ các phụ thuộc trước khi thực thi. Các callback dạng hàm phải tuân thủ tín hiệu hủy bỏ của chúng.

## Xử lý luồng bất đồng bộ {#async-stream-processing}

### Transform Stream cho đầu ra lệnh {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Adapter cục bộ tuân thủ áp lực ngược (backpressure) và trạng thái hoàn tất của luồng ghi. Xem [streaming](./streaming.md) để biết các phép biến đổi theo dòng và cơ chế hủy bỏ.

## Ví dụ quy trình bất đồng bộ hoàn chỉnh {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
