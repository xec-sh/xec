---
sidebar_position: 7
sidebar_label: "Percobaan Ulang"
title: "Kebijakan Percobaan Ulang"
description: "Kebijakan percobaan ulang dengan backoff untuk operasi yang tidak stabil"
slug: "/id/docs/ops/retry"
locale: "id"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# Kebijakan Percobaan Ulang {#retry-policies}

Ulangi operasi yang gagal dengan *exponential backoff*, *jitter*, dan predikat kustom.

## Percobaan Ulang Cepat {#quick-retry}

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

## Strategi Backoff {#backoff-strategies}

| Strategi | Perilaku | Contoh (awal=200ms) |
|----------|----------|------------------------|
| `fixed` | Jeda sama setiap kali | 200, 200, 200, 200 |
| `linear` | Jeda meningkat secara linear | 200, 400, 600, 800 |
| `exponential` | Jeda berlipat ganda (default) | 200, 400, 800, 1600 |

## Konfigurasi {#configuration}

Dalam kode sumber saat ini, `retry` memvalidasi kebijakan sebelum memanggil operasi. Gunakan bilangan bulat positif dalam rentang aman JavaScript untuk `maxAttempts` serta bilangan nonnegatif dan berhingga untuk jeda dan faktor pengali. Pilih nilai `jitter` antara 0 dan 1. Jeda akhir, termasuk variasi acak, tidak akan melebihi `maxDelay`. Nilai maksimum parameter ini adalah 2.147.483.647 ms. Ulangi hanya operasi yang aman untuk diulang. Terlampauinya batas waktu saja tidak menunjukkan apakah tindakan jarak jauh sudah berdampak.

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

## Generator Exponential Backoff {#exponential-backoff-generator}

Untuk perulangan percobaan ulang manual:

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
