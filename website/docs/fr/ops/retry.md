---
sidebar_position: 7
sidebar_label: "Nouvelles tentatives"
title: "Politiques de nouvelle tentative"
description: "Politiques de nouvelle tentative avec backoff pour les opérations instables"
slug: "/fr/docs/ops/retry"
locale: "fr"
canonicalId: "ops/retry"
canonicalSha256: "b87ad24c048b43c5"
---

# Politiques de nouvelle tentative {#retry-policies}

Relancez les opérations en échec avec un backoff exponentiel, du jitter et des
prédicats personnalisés.

## Nouvelle tentative rapide {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Constructeur fluide {#fluent-builder}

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

## Stratégies de backoff {#backoff-strategies}

| Stratégie | Comportement | Exemple (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Même délai à chaque fois | 200, 200, 200, 200 |
| `linear` | Le délai augmente linéairement | 200, 400, 600, 800 |
| `exponential` | Le délai double (par défaut) | 200, 400, 800, 1600 |

## Configuration {#configuration}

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

## Générateur de backoff exponentiel {#exponential-backoff-generator}

Pour les boucles de nouvelle tentative manuelles :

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
