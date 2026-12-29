---
sidebar_position: 7
sidebar_label: "Yeniden Deneme"
title: "Yeniden Deneme Politikaları"
description: "Kararsız işlemler için geri çekilme (backoff) destekli yeniden deneme politikaları"
slug: "/tr/docs/ops/retry"
locale: "tr"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Yeniden Deneme Politikaları {#retry-policies}

Başarısız işlemleri üstel geri çekilme (exponential backoff), rastgele sapma (jitter) ve özel doğrulama işlevleriyle yeniden deneyin.

## Hızlı Yeniden Deneme {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## Akıcı Oluşturucu {#fluent-builder}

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

## Geri Çekilme Stratejileri {#backoff-strategies}

| Strateji | Davranış | Örnek (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | Her seferinde aynı gecikme | 200, 200, 200, 200 |
| `linear` | Gecikme doğrusal olarak artar | 200, 400, 600, 800 |
| `exponential` | Gecikme ikiye katlanır (varsayılan) | 200, 400, 800, 1600 |

## Yapılandırma {#configuration}

Güncel kaynak kodunda `retry`, işlemi çağırmadan önce politikayı doğrular. `maxAttempts` için JavaScript’in güvenli tam sayı aralığında pozitif bir tam sayı, gecikmeler ve çarpan için sonlu ve negatif olmayan sayılar kullanın. `jitter` değerini 0 ile 1 arasında seçin. Rastgele sapma dâhil son gecikme `maxDelay` değerini aşmaz. Bu değer en fazla 2.147.483.647 ms olabilir. Yalnızca güvenle tekrarlanabilen işlemleri yeniden deneyin. Uzak sistemdeki işlemin etkili olup olmadığını yalnızca zaman aşımına bakarak anlayamazsınız.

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

## Üstel Geri Çekilme Üreteci {#exponential-backoff-generator}

Manuel yeniden deneme döngüleri için:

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
