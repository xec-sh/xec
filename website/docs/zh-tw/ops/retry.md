---
sidebar_position: 7
sidebar_label: "重試"
title: "重試原則"
description: "為不穩定操作提供具備退避機制的重試原則"
slug: "/zh-tw/docs/ops/retry"
locale: "zh-tw"
canonicalId: "ops/retry"
canonicalSha256: "b87ad24c048b43c5"
---

# 重試原則 {#retry-policies}

透過指數退避（exponential backoff）、隨機抖動（jitter）與自訂述詞重試失敗的操作。

## 快速重試 {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## 流暢建構器 {#fluent-builder}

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

| 策略 | 行為 | 範例（initial=200ms） |
|----------|----------|------------------------|
| `fixed` | 每次延遲時間相同 | 200, 200, 200, 200 |
| `linear` | 延遲時間線性增加 | 200, 400, 600, 800 |
| `exponential` | 延遲時間倍增（預設） | 200, 400, 800, 1600 |

## 組態 {#configuration}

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

## 指數退避產生器 {#exponential-backoff-generator}

適用於手動重試迴圈：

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
