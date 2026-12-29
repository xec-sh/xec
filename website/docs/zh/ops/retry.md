---
sidebar_position: 7
sidebar_label: "重试"
title: "重试策略"
description: "为不稳定操作提供带退避机制的重试策略"
slug: "/zh/docs/ops/retry"
locale: "zh"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# 重试策略 {#retry-policies}

支持使用指数退避、抖动（jitter）以及自定义谓词对失败的操作进行重试。

## 快速重试 {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## 流式构建器 {#fluent-builder}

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

## 退避策略 {#backoff-strategies}

| 策略 | 行为 | 示例（initial=200ms） |
|----------|----------|------------------------|
| `fixed` | 每次延迟时间相同 | 200, 200, 200, 200 |
| `linear` | 延迟时间线性增长 | 200, 400, 600, 800 |
| `exponential` | 延迟时间翻倍增长（默认） | 200, 400, 800, 1600 |

## 配置 {#configuration}

在当前源码中，`retry` 会在调用操作前校验重试策略。`maxAttempts` 必须是正的安全整数，延迟和倍数必须是非负的有限数值。请将 `jitter` 设为 0 到 1 之间的值（含两端）。计入抖动后的最终延迟不会超过 `maxDelay`，而 `maxDelay` 最大可设为 2,147,483,647 毫秒。只重试可以安全重复执行的操作。仅凭超时无法判断远程操作是否已生效。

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

## 指数退避生成器 {#exponential-backoff-generator}

适用于手动编写的重试循环：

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
