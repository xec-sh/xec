---
sidebar_position: 7
sidebar_label: "Thử lại"
title: "Chính sách thử lại"
description: "Chính sách thử lại kèm thời gian chờ tăng dần cho các thao tác thiếu ổn định"
slug: "/vi/docs/ops/retry"
locale: "vi"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Chính sách thử lại {#retry-policies}

Thử lại các thao tác thất bại với chiến lược lùi thời gian theo hàm mũ (exponential backoff), dao động ngẫu nhiên (jitter) và điều kiện tùy chỉnh.

## Thử lại nhanh {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Trình tạo chuỗi phương thức {#fluent-builder}

```typescript
import { RetryPolicy } from '@xec-sh/ops';

const controller = new AbortController();
const policy = RetryPolicy.create()
  .maxAttempts(5)
  .backoff('exponential', { initial: 100, max: 30_000, multiplier: 2 })
  .jitter(0.25)
  .retryOn(err => err.message.includes('ECONNRESET'))
  .onRetry((attempt, err, delay) => {
    console.log(`Retry ${attempt} in ${delay}ms: ${err.message}`);
  })
  .signal(controller.signal)
  .build();

const result = await policy.execute(() => $`node --version`);
```

## Chiến lược lùi thời gian {#backoff-strategies}

| Chiến lược | Hành vi | Ví dụ (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Thời gian chờ giống nhau mỗi lần | 200, 200, 200, 200 |
| `linear` | Thời gian chờ tăng tuyến tính | 200, 400, 600, 800 |
| `exponential` | Thời gian chờ tăng gấp đôi (mặc định) | 200, 400, 800, 1600 |

## Cấu hình {#configuration}

Trong mã nguồn hiện tại, `retry` kiểm tra chính sách trước khi gọi thao tác. Dùng số nguyên dương trong phạm vi số nguyên an toàn của JavaScript cho `maxAttempts` và các số hữu hạn không âm cho thời gian chờ và hệ số nhân. Chọn `jitter` trong khoảng từ 0 đến 1. Thời gian chờ cuối cùng, kể cả phần biến thiên ngẫu nhiên, không vượt quá `maxDelay`. Giá trị tối đa của tham số này là 2.147.483.647 ms. Chỉ thử lại các thao tác có thể lặp lại an toàn. Chỉ dựa vào việc hết thời gian chờ thì không thể biết thao tác từ xa đã có hiệu lực hay chưa.

```typescript
import { BackoffStrategy } from '@xec-sh/ops';

interface RetryConfig {
  maxAttempts: number;      // Default: 3
  backoff: BackoffStrategy; // Default: 'exponential'
  initialDelay: number;     // Default: 200ms
  maxDelay: number;         // Default: 30_000ms
  multiplier: number;       // Default: 2
  jitter: number;           // Default: 0.1 (±10%)
  retryOn?: (error: Error) => boolean;
  onRetry?: (attempt: number, error: Error, delay: number) => void;
  abortSignal?: AbortSignal;
}
```

## Trình sinh thời gian lùi theo hàm mũ {#exponential-backoff-generator}

Dành cho các vòng lặp thử lại thủ công:

```typescript
import { expBackoff } from '@xec-sh/core';

for (const delay of expBackoff(60_000, 50)) {
  try {
    await $`pg_isready -h localhost -p 5432`;
    break;
  } catch {
    await sleep(delay);
  }
}
```
