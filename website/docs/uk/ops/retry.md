---
sidebar_position: 7
sidebar_label: "Повторні спроби"
title: "Політики повторних спроб"
description: "Політики повторних спроб із затримкою для нестабільних операцій"
slug: "/uk/docs/ops/retry"
locale: "uk"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Політики повторних спроб {#retry-policies}

Повторне виконання невдалих операцій з експоненційною затримкою, джитером (випадковим зсувом) і власними предикатами.

## Швидкий повтор {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Плинний конструктор {#fluent-builder}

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

## Стратегії затримки {#backoff-strategies}

| Стратегія | Поведінка | Приклад (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Однакова затримка щоразу | 200, 200, 200, 200 |
| `linear` | Затримка зростає лінійно | 200, 400, 600, 800 |
| `exponential` | Затримка подвоюється (за замовчуванням) | 200, 400, 800, 1600 |

## Конфігурація {#configuration}

У поточному коді `retry` перевіряє політику перед викликом операції. Для `maxAttempts` укажіть додатне ціле число з безпечного діапазону JavaScript, а для затримок і множника — скінченні невід’ємні числа. Виберіть `jitter` від 0 до 1. Підсумкова затримка з урахуванням випадкового відхилення не перевищить `maxDelay`. Максимальне значення цього параметра становить 2 147 483 647 мс. Повторюйте лише ті операції, які можна безпечно виконати знову. Саме спливання часу очікування не свідчить про те, чи подіяла віддалена команда.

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

## Генератор експоненційної затримки {#exponential-backoff-generator}

Для циклів повторних спроб, керованих вручну:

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
