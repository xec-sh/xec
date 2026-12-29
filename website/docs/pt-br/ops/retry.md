---
sidebar_position: 7
sidebar_label: "Nova Tentativa"
title: "Políticas de Nova Tentativa"
description: "Políticas de nova tentativa com backoff para operações instáveis"
slug: "/pt-br/docs/ops/retry"
locale: "pt-br"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Políticas de Nova Tentativa {#retry-policies}

Repita operações que falharam com backoff exponencial, jitter e predicados personalizados.

## Nova Tentativa Rápida {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Builder Fluente {#fluent-builder}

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

## Estratégias de Backoff {#backoff-strategies}

| Estratégia | Comportamento | Exemplo (inicial=200ms) |
|----------|----------|------------------------|
| `fixed` | Mesmo atraso todas as vezes | 200, 200, 200, 200 |
| `linear` | O atraso aumenta linearmente | 200, 400, 600, 800 |
| `exponential` | O atraso dobra (padrão) | 200, 400, 800, 1600 |

## Configuração {#configuration}

No código-fonte atual, `retry` valida a política antes de chamar a operação. Para `maxAttempts`, use um inteiro positivo dentro do intervalo de inteiros seguros do JavaScript. Para os atrasos e o multiplicador, use números finitos maiores ou iguais a zero. Defina `jitter` entre 0 e 1, inclusive. O atraso final, já com o jitter, não ultrapassa `maxDelay`, cujo valor máximo é de 2.147.483.647 ms. Só repita operações que possam ser executadas novamente com segurança. O simples fato de o tempo limite ter expirado não permite saber se uma ação remota surtiu efeito.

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

## Gerador de Backoff Exponencial {#exponential-backoff-generator}

Para loops manuais de nova tentativa:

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
