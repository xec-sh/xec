---
sidebar_position: 7
sidebar_label: "Reintentos"
title: "Políticas de reintento"
description: "Políticas de reintento con retroceso exponencial para operaciones inestables"
slug: "/es/docs/ops/retry"
locale: "es"
canonicalId: "ops/retry"
canonicalSha256: "b87ad24c048b43c5"
---

# Políticas de reintento {#retry-policies}

Reintente operaciones fallidas con retroceso exponencial, variación aleatoria (jitter) y predicados personalizados.

## Reintento rápido {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Constructor fluido {#fluent-builder}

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

## Estrategias de retroceso {#backoff-strategies}

| Estrategia | Comportamiento | Ejemplo (inicial=200ms) |
|----------|----------|------------------------|
| `fixed` | Mismo retardo cada vez | 200, 200, 200, 200 |
| `linear` | El retardo aumenta linealmente | 200, 400, 600, 800 |
| `exponential` | El retardo se duplica (predeterminado) | 200, 400, 800, 1600 |

## Configuración {#configuration}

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

## Generador de retroceso exponencial {#exponential-backoff-generator}

Para bucles de reintento manuales:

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
