---
title: "Thực thi song song"
description: "Chạy lệnh đồng thời trên nhiều môi trường"
slug: "/vi/docs/core/execution-engine/performance/parallel-execution"
locale: "vi"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Thực thi song song {#parallel-execution}

Thực thi lệnh đồng thời trên nhiều môi trường, tối đa hóa thông lượng và giảm tổng thời gian thực thi.

## Tổng quan {#overview}

Thực thi song song (`packages/core/src/utils/parallel.ts`) cung cấp:

- **Thực thi lệnh đồng thời** trên nhiều môi trường
- **Giới hạn mức độ đồng thời** để tránh cạn kiệt tài nguyên
- **Tổng hợp kết quả** kèm xử lý lỗi
- **Theo dõi tiến độ** cho các tác vụ chạy lâu

## API thực tế {#the-real-api}

`parallel(commands, options)` chạy các lệnh trì hoãn (lazy commands) với giới hạn mức độ đồng thời và trả về `results` theo thứ tự, `succeeded`, `failed` và thời gian trôi qua `duration`. Kết quả có tín hiệu kết thúc hoặc mã thoát khác 0 sẽ đi vào `failed`, kể cả khi bật `.nothrow()`. Lệnh bị reject sẽ đi vào `failed` dưới dạng lỗi.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` cung cấp `all`, `settled`, `race`, `map`, `filter`, `some` và `every`. Các callback của `map` và `filter` trả về một lệnh. `$.batch` chấp nhận `concurrency` và `onProgress`.

## Thực thi song song cơ bản {#basic-parallel-execution}

### Mẫu Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` là một thenable trì hoãn được các hàm tổ hợp promise gốc chấp nhận. `Promise.all` sẽ reject ngay khi một đầu vào bị reject trong khi các lệnh khác vẫn có thể tiếp tục chạy.

### Promise.allSettled để tăng khả năng phục hồi {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` và `$.parallel.settled()` ở trên mang lại cho bạn sự phân tách thành công/thất bại tương tự mà không cần bước giải gói `Promise.allSettled`.

## Kiểm soát mức độ đồng thời {#concurrency-control}

### Giới hạn tính song song {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` phải là một số nguyên an toàn dương hoặc `Infinity`; giới hạn không hợp lệ sẽ bị reject trước khi thực thi. `maxConcurrency` là tên bí danh (alias). Cùng một bộ lập lịch và giới hạn được áp dụng cho `filter` và `some`; cả hai đều chờ các công việc đã khởi chạy hoàn tất trước khi trả về.

`timeout` là thời hạn cho từng lệnh tính bằng mili-giây (`0` để tắt). Nó kết hợp với tín hiệu hủy hiện có của lệnh và phạm vi `within()` bao quanh. Hãy giữ các đầu vào `ProcessPromise` ở trạng thái trì hoãn để bộ lập lịch có thể áp dụng giới hạn và thời hạn trước khi thực thi. Một lệnh đã được khởi chạy tường minh ở nơi khác đã tự sở hữu vòng đời chạy của chính nó.

## Mẫu Map-Reduce {#map-reduce-pattern}

### Map song song {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce cùng tính song song {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Theo dõi tiến độ {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Xử lý lỗi khi chạy song song {#error-handling-in-parallel}

### Xử lý thất bại một phần {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Dừng nhanh so với An toàn khi lỗi {#fast-fail-vs-fail-safe}

Với mức độ đồng thời hữu hạn, `stopOnError: true` dừng lập lịch công việc mới sau khi ghi nhận một lỗi. Các lệnh đã khởi chạy sẽ chạy cho tới khi hoàn tất. `stopOnError: false` là mặc định và thu thập mọi kết quả. Mức độ đồng thời không giới hạn sẽ gửi tất cả lệnh đi trước khi quan sát kết quả, vì vậy hãy dùng giới hạn hữu hạn khi việc dừng các công việc tiếp theo là quan trọng.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Thực hành tốt nhất {#best-practices}

### Nên làm ✅ {#dos-}

Giữ các lệnh ở trạng thái trì hoãn cho đến khi bộ giới hạn lập lịch cho chúng. Chọn mức giới hạn phù hợp với tài nguyên target, giữ nguyên danh tính ánh xạ từ đầu vào sang kết quả và báo cáo tất cả các lỗi ghi nhận được. Sử dụng phụ thuộc tác vụ (task dependencies) cho các thao tác yêu cầu thứ tự.

### Không nên làm ❌ {#donts-}

Tránh khởi chạy mọi lệnh trước khi truyền vào bộ giới hạn. Một promise thất bại không hủy các thao tác anh em cùng chạy. Kiểm tra trạng thái của các thao tác thay đổi dữ liệu đã khởi chạy trước khi thử lại cả lô.

## Chi tiết triển khai {#implementation-details}

Thực thi song song được triển khai trong:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - hàm `parallel()` xuất độc lập được gắn với `$` mặc định
- `packages/core/src/utils/retry-adapter.ts` - hàm `retry()` xuất độc lập và `RetryError`

## Xem thêm {#see-also}

- [Tối ưu hóa hiệu năng](/vi/docs/core/execution-engine/performance/optimization)
- [Tái sử dụng kết nối](/vi/docs/core/execution-engine/performance/connection-reuse)
- [Xử lý lỗi](/vi/docs/core/execution-engine/features/error-handling)
- [Kết hợp lệnh](/vi/docs/core/execution-engine/api/composition)
