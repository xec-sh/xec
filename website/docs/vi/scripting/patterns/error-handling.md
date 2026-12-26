---
title: "Các mẫu xử lý lỗi"
description: "Các mẫu xử lý lỗi cho script chạy trên môi trường production"
slug: "/vi/docs/scripting/patterns/error-handling"
locale: "vi"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Các mẫu xử lý lỗi {#error-handling-patterns}

Xử lý lỗi vững chắc là yếu tố then chốt đối với các script chạy trên môi trường production. Hướng dẫn này bao quát các mẫu xử lý lỗi toàn diện cho script Xec, từ `try-catch` cơ bản đến các chiến lược phục hồi nâng cao.

## Xử lý lỗi cơ bản {#basic-error-handling}

### Mẫu Try-Catch {#try-catch-pattern}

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

### Lệnh không ném ngoại lệ {#non-throwing-commands}

Dùng `.nothrow()` để tránh ném ngoại lệ và tự tay xử lý lỗi:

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

`result.ok` chỉ bằng `true` khi lệnh thoát với mã 0 và không bị kết thúc bởi tín hiệu; khi bằng `false`, `result.cause` cung cấp lý do ngắn gọn (`exitCode: 1` hoặc `signal: SIGTERM`).

## Các mẫu phục hồi sau lỗi {#error-recovery-patterns}

### Thử lại với thời gian chờ tăng theo cấp số nhân {#retry-with-exponential-backoff}

Tạo một lệnh mới trong mỗi lần thử. Chỉ thử lại những thao tác mà tác động của chúng có thể lặp lại an toàn.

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

Lỗi truyền tải xảy ra sau một thao tác ghi/thay đổi trạng thái có thể để lại kết quả không xác định. Hãy kiểm chứng trạng thái thu được trước khi lặp lại thao tác thay đổi đó.

### Mẫu ngắt mạch (Circuit Breaker) {#circuit-breaker-pattern}

Một thành phần gọi tồn tại lâu dài có thể ngừng tiếp nhận công việc sau nhiều lần thất bại liên tiếp và thăm dò phục hồi sau một khoảng nghỉ (cooldown). Hãy giữ trạng thái đó trong dịch vụ sở hữu và ghi nhận đích thực thi bị ảnh hưởng. Xec cung cấp khả năng thực thi và hủy bỏ cho các lệnh đã được tiếp nhận. Một script ngắn hạn có thể dừng ngay ở điều kiện tiên quyết thất bại đầu tiên.

### Chiến lược dự phòng (Fallback) {#fallback-strategy}

Endpoint thay thế phải đáp ứng cùng một giao ước đọc. Hãy giữ lại cả hai nguyên nhân lỗi nếu không có nguồn nào thành công.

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

## Các kiểu lỗi có cấu trúc {#structured-error-types}

### Lớp lỗi tùy chỉnh {#custom-error-classes}

Bổ sung ngữ cảnh nghiệp vụ trong khi vẫn bảo toàn nguyên nhân gốc.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Ngữ cảnh lỗi và ghi log {#error-context-and-logging}

### Bao bọc lỗi kèm ngữ cảnh {#contextual-error-wrapping}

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

### Ghi log có cấu trúc {#structured-logging}

Sử dụng bộ che lọc dùng chung khi ghi lỗi vào thông tin chẩn đoán.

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

## Giảm tải duyên dáng (Graceful Degradation) {#graceful-degradation}

### Cờ tính năng {#feature-flags}

Kiểm tra các điều kiện tiên quyết tùy chọn trước khi điều phối. Ghi nhận các khả năng bị bỏ qua có chủ đích vào kết quả. Một điều kiện tiên quyết bắt buộc phải làm thao tác thất bại.

### Xử lý thành công một phần {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Dọn dẹp và quản lý tài nguyên {#cleanup-and-resource-management}

### Khối Finally {#finally-blocks}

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

### Pool tài nguyên kèm phục hồi lỗi {#resource-pool-with-error-recovery}

SSH adapter tự quản lý pool kết nối của nó. Hãy tái sử dụng một engine với các tùy chọn đích ổn định, rồi `await` bước giải phóng (disposal) khi ứng dụng sở hữu kết thúc. Kết quả của một lệnh là dữ liệu thực thi và không mang phương thức giải phóng tài nguyên.

## Tổng hợp lỗi {#error-aggregation}

### Thu thập nhiều lỗi {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Ví dụ xử lý lỗi hoàn chỉnh {#complete-error-handling-example}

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
