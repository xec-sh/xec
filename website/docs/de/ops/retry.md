---
sidebar_position: 7
sidebar_label: "Wiederholung"
title: "Wiederholungsrichtlinien"
description: "Wiederholungsrichtlinien mit Backoff für instabile Operationen"
slug: "/de/docs/ops/retry"
locale: "de"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Wiederholungsrichtlinien {#retry-policies}

Wiederholen Sie fehlgeschlagene Operationen mit exponentiellem Backoff, Jitter und benutzerdefinierten Prädikaten.

## Schnelle Wiederholung {#quick-retry}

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

## Backoff-Strategien {#backoff-strategies}

| Strategie | Verhalten | Beispiel (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Jedes Mal dieselbe Verzögerung | 200, 200, 200, 200 |
| `linear` | Verzögerung steigt linear an | 200, 400, 600, 800 |
| `exponential` | Verzögerung verdoppelt sich (Standard) | 200, 400, 800, 1600 |

## Konfiguration {#configuration}

Im aktuellen Quellcode prüft `retry` die Richtlinie vor dem Aufruf der Operation. Verwenden Sie für `maxAttempts` eine positive, in JavaScript sicher darstellbare ganze Zahl und für die Wartezeiten und den Multiplikator endliche, nichtnegative Zahlen. Wählen Sie `jitter` zwischen 0 und 1. Auch mit Zufallsschwankungen überschreitet die Wartezeit nie `maxDelay`. Dieser Wert darf höchstens 2.147.483.647 ms betragen. Wiederholen Sie nur Operationen, die sich gefahrlos wiederholen lassen. Aus einer Zeitüberschreitung allein geht nicht hervor, ob eine entfernte Aktion wirksam wurde.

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

## Generator für exponentiellen Backoff {#exponential-backoff-generator}

Für manuelle Wiederholungsschleifen:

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
