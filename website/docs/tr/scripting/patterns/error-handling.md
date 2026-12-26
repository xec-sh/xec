---
title: "Hata İşleme Desenleri"
description: "Üretim betikleri için hata işleme desenleri"
slug: "/tr/docs/scripting/patterns/error-handling"
locale: "tr"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Hata İşleme Desenleri {#error-handling-patterns}

Sağlam hata işleme, üretim betikleri için kritik öneme sahiptir. Bu kılavuz, temel try-catch yapısından gelişmiş kurtarma stratejilerine kadar Xec betikleri için kapsamlı hata işleme desenlerini kapsar.

## Temel Hata İşleme {#basic-error-handling}

### Try-Catch Deseni {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Fırlatma Yapmayan Komutlar {#non-throwing-commands}

İstisnaları önlemek ve hataları elle işlemek için `.nothrow()` kullanın:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` yalnızca komut sıfırla sonlandığında ve bir sinyalle öldürülmediğinde `true` olur; `false` olduğunda, `result.cause` kısa nedeni verir (`exitCode: 1` veya `signal: SIGTERM`).

## Hata Kurtarma Desenleri {#error-recovery-patterns}

### Üstel Geri Çekilme ile Yeniden Deneme {#retry-with-exponential-backoff}

Her denemenin içinde yeni bir komut oluşturun. Etkileri güvenle tekrarlanabilen işlemleri yeniden deneyin.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Bir mutasyondan sonra oluşan taşıma hatası bilinmeyen bir sonuç bırakabilir. Bu mutasyonu tekrarlamadan önce ortaya çıkan durumu doğrulayın.

### Devre Kesici Deseni {#circuit-breaker-pattern}

Uzun ömürlü bir çağırıcı, tekrarlanan hataların ardından iş kabul etmeyi durdurabilir ve bir soğuma süresinin ardından kurtarmayı deneyebilir. Bu durumu sahip olan serviste tutun ve etkilenen hedefi kaydedin. Xec, kabul edilen komutlar için yürütme ve iptal sağlar. Kısa ömürlü bir betik ilk başarısız önkoşulda durabilir.

### Yedekleme Stratejisi {#fallback-strategy}

Alternatif uç nokta aynı okuma sözleşmesini karşılamalıdır. Her iki kaynak da başarılı olmazsa her iki nedeni de koruyun.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Yapılandırılmış Hata Türleri {#structured-error-types}

### Özel Hata Sınıfları {#custom-error-classes}

Özgün nedeni koruyarak alan bağlamı ekleyin.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Hata Bağlamı ve Günlükleme {#error-context-and-logging}

### Bağlamsal Hata Sarmalama {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Yapılandırılmış Günlükleme {#structured-logging}

Hataları tanılama çıktılarına yazarken paylaşılan temizleyiciyi (sanitizer) kullanın.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Zarif Bozulma {#graceful-degradation}

### Özellik Bayrakları {#feature-flags}

Dağıtımdan önce isteğe bağlı önkoşulları kontrol edin. Kasıtlı olarak atlanan yetenekleri sonuçta kaydedin. Gerekli bir önkoşul işlemi başarısız kılmalıdır.

### Kısmi Başarı İşleme {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Temizlik ve Kaynak Yönetimi {#cleanup-and-resource-management}

### Finally Blokları {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Hata Kurtarmalı Kaynak Havuzu {#resource-pool-with-error-recovery}

SSH adaptörü kendi bağlantı havuzuna sahiptir. Bir motoru ve kararlı hedef seçeneklerini yeniden kullanın, ardından sahip olan uygulama sonlandığında elden çıkarmayı (disposal) bekleyin. Bir komut sonucu yürütme verisidir ve herhangi bir kaynak serbest bırakma yöntemi taşımaz.

## Hata Toplama {#error-aggregation}

### Birden Fazla Hatayı Toplama {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Tam Hata İşleme Örneği {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
