---
sidebar_position: 7
sidebar_label: "リトライ"
title: "リトライポリシー"
description: "不安定な操作向けのバックオフ付きリトライポリシー"
slug: "/ja/docs/ops/retry"
locale: "ja"
canonicalId: "ops/retry"
canonicalSha256: "b87ad24c048b43c5"
---

# リトライポリシー {#retry-policies}

指数バックオフ、ジッター、およびカスタム述語（predicate）を使用して、失敗した操作をリトライします。

## クイックリトライ {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## 流暢なビルダー（Fluent Builder） {#fluent-builder}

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

## バックオフ戦略 {#backoff-strategies}

| 戦略 | 動作 | 例（初期値 = 200ms） |
|----------|----------|------------------------|
| `fixed` | 毎回同じ遅延時間 | 200, 200, 200, 200 |
| `linear` | 遅延時間が線形に増加 | 200, 400, 600, 800 |
| `exponential` | 遅延時間が倍増（デフォルト） | 200, 400, 800, 1600 |

## 設定 {#configuration}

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

## 指数バックオフジェネレーター {#exponential-backoff-generator}

手動のリトライループ向け:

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
