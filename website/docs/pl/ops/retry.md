---
sidebar_position: 7
sidebar_label: "Ponawianie"
title: "Polityki ponawiania"
description: "Polityki ponawiania z opóźnieniem (backoff) dla niestabilnych operacji"
slug: "/pl/docs/ops/retry"
locale: "pl"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Polityki ponawiania {#retry-policies}

Ponawiaj nieudane operacje z wykładniczym opóźnieniem (backoff), losowym rozrzutem (jitter) oraz własnymi predykatami.

## Szybkie ponawianie {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Płynny kreator (Fluent Builder) {#fluent-builder}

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

## Strategie opóźnień (Backoff) {#backoff-strategies}

| Strategia | Zachowanie | Przykład (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Takie samo opóźnienie za każdym razem | 200, 200, 200, 200 |
| `linear` | Opóźnienie rośnie liniowo | 200, 400, 600, 800 |
| `exponential` | Opóźnienie podwaja się (domyślne) | 200, 400, 800, 1600 |

## Konfiguracja {#configuration}

W aktualnym kodzie źródłowym `retry` sprawdza zasady przed wywołaniem operacji. Dla `maxAttempts` wybierz dodatnią liczbę całkowitą z bezpiecznego zakresu JavaScript. Opóźnienia i mnożnik muszą być skończonymi liczbami nieujemnymi. Ustaw `jitter` w zakresie od 0 do 1. Końcowe opóźnienie wraz z losową zmianą nie przekroczy `maxDelay`, które może wynosić najwyżej 2 147 483 647 ms. Ponawiaj tylko operacje, które można bezpiecznie powtórzyć. Samo przekroczenie limitu czasu nie przesądza o tym, czy zdalna operacja odniosła skutek.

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

## Generator wykładniczego opóźnienia {#exponential-backoff-generator}

Do ręcznych pętli ponawiania:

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
