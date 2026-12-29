---
sidebar_position: 7
sidebar_label: "Повторные попытки"
title: "Политики повторных попыток"
description: "Политики повторных попыток с задержкой (backoff) для нестабильных операций"
slug: "/ru/docs/ops/retry"
locale: "ru"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Политики повторных попыток {#retry-policies}

Повторяйте неудавшиеся операции с экспоненциальной задержкой (backoff), случайным разбросом (jitter) и пользовательскими предикатами.

## Быстрый повтор {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Цепочечный конструктор {#fluent-builder}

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

## Стратегии задержки {#backoff-strategies}

| Стратегия | Поведение | Пример (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Одинаковая задержка каждый раз | 200, 200, 200, 200 |
| `linear` | Задержка растёт линейно | 200, 400, 600, 800 |
| `exponential` | Задержка удваивается (по умолчанию) | 200, 400, 800, 1600 |

## Конфигурация {#configuration}

В текущем исходном коде `retry` проверяет политику до вызова операции. Для `maxAttempts` укажите положительное целое число из безопасного диапазона JavaScript, для задержек и множителя — конечные неотрицательные числа. Выберите `jitter` от 0 до 1. Даже с учётом случайного разброса итоговая задержка не превысит `maxDelay`. Максимально допустимое значение этого параметра — 2 147 483 647 мс. Повторяйте только те операции, которые можно безопасно выполнить ещё раз. По одному тайм-ауту нельзя судить, подействовала ли удалённая команда.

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

## Генератор экспоненциальной задержки {#exponential-backoff-generator}

Для циклов повторных попыток с ручным управлением:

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
