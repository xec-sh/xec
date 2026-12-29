---
sidebar_position: 7
sidebar_label: "Nuovi tentativi"
title: "Politiche di retry"
description: "Politiche di retry con backoff per operazioni instabili"
slug: "/it/docs/ops/retry"
locale: "it"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Politiche di retry {#retry-policies}

Ripeti le operazioni non riuscite con backoff esponenziale, jitter e predicati
personalizzati.

## Retry rapido {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Builder fluente {#fluent-builder}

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

## Strategie di backoff {#backoff-strategies}

| Strategia | Comportamento | Esempio (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Stesso ritardo ogni volta | 200, 200, 200, 200 |
| `linear` | Il ritardo aumenta linearmente | 200, 400, 600, 800 |
| `exponential` | Il ritardo raddoppia (predefinito) | 200, 400, 800, 1600 |

## Configurazione {#configuration}

Nel codice sorgente attuale, `retry` convalida la politica prima di invocare l'operazione. Per `maxAttempts` usa un intero positivo compreso nell'intervallo degli interi sicuri di JavaScript. Per i ritardi e il moltiplicatore usa numeri finiti maggiori o uguali a zero. Imposta `jitter` su un valore compreso tra 0 e 1 inclusi. Il ritardo finale, compreso il jitter, non supera `maxDelay`, il cui valore massimo è 2.147.483.647 ms. Riprova solo le operazioni che puoi ripetere in sicurezza. Il solo scadere del timeout non permette di stabilire se un'azione remota abbia avuto effetto.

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

## Generatore di backoff esponenziale {#exponential-backoff-generator}

Per cicli di retry manuali:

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
