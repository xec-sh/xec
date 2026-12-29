---
sidebar_position: 7
sidebar_label: Retry
title: Retry Policies
description: Retry policies with backoff for flaky operations
---

# Retry Policies {#retry-policies}

Retry failed operations with exponential backoff, jitter, and custom predicates.

## Quick Retry {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Fluent Builder {#fluent-builder}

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

## Backoff Strategies {#backoff-strategies}

| Strategy | Behavior | Example (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Same delay every time | 200, 200, 200, 200 |
| `linear` | Delay increases linearly | 200, 400, 600, 800 |
| `exponential` | Delay doubles (default) | 200, 400, 800, 1600 |

## Configuration {#configuration}

In the current source, `retry` validates the policy before calling the operation.
Use a positive safe integer for `maxAttempts` and finite nonnegative numbers for
delays and the multiplier. Choose `jitter` between 0 and 1. The final delay,
including jitter, stays within `maxDelay`, which can be at most 2,147,483,647 ms.
Retry only repeatable operations. A timeout alone cannot tell you whether a
remote action took effect.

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

## Exponential Backoff Generator {#exponential-backoff-generator}

For manual retry loops:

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
