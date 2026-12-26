---
title: "Paralel Yürütme"
description: "Komutları birden fazla ortamda eşzamanlı olarak çalıştırma"
slug: "/tr/docs/core/execution-engine/performance/parallel-execution"
locale: "tr"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Paralel Yürütme {#parallel-execution}

Komutları birden fazla ortamda eşzamanlı olarak yürütün; böylece iş hacmini en üst düzeye çıkarın ve toplam yürütme süresini azaltın.

## Genel Bakış {#overview}

Paralel yürütme (`packages/core/src/utils/parallel.ts`) şunları sağlar:

- Ortamlar arasında **eşzamanlı komut yürütme**
- Kaynak tükenmesini önlemek için **eşzamanlılık sınırlandırması**
- Hata yönetimiyle **sonuç birleştirme**
- Uzun süren işlemler için **ilerleme takibi**

## Gerçek API {#the-real-api}

`parallel(commands, options)` tembel (lazy) komutları bir eşzamanlılık sınırıyla çalıştırır ve sıralı `results`, `succeeded`, `failed` ile geçen `duration` değerlerini döndürür. Sinyal ile sonlandırılmış veya sıfır olmayan çıkış kodlu bir sonuç, `.nothrow()` etkinleştirilmiş olsa bile `failed` listesine girer. Reddedilen bir komut ise hata olarak `failed` listesine girer.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` şu yöntemleri sunar: `all`, `settled`, `race`, `map`, `filter`, `some` ve `every`. map ve filter geri çağrıları (callback) bir komut döndürür. `$.batch` ise `concurrency` ve `onProgress` seçeneklerini kabul eder.

## Temel Paralel Yürütme {#basic-parallel-execution}

### Promise.all Örüntüsü {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise`, yerel promise birleştiricileri tarafından kabul edilen tembel bir thenable'dır. `Promise.all` bir girdi reddedildiğinde reddedilirken diğer komutlar çalışmaya devam edebilir.

### Dayanıklılık için Promise.allSettled {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

Yukarıdaki `parallel()` ve `$.parallel.settled()`, `Promise.allSettled` sarmalını açma adımına gerek kalmadan aynı başarılı/başarısız ayrımını sağlar.

## Eşzamanlılık Denetimi {#concurrency-control}

### Paralelliği Sınırlandırma {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` pozitif bir güvenli tam sayı veya `Infinity` olmalıdır; geçersiz bir sınır yürütmeden önce reddedilir. `maxConcurrency` bunun bir takma adıdır. Aynı zamanlayıcı ve sınır `filter` ve `some` için de geçerlidir; her ikisi de dönmeden önce başlatılmış işlerin tamamlanmasını bekler.

`timeout`, milisaniye cinsinden komut başına zaman aşımıdır (`0` devre dışı bırakır). Komutun mevcut iptal sinyali ve çevreleyen `within()` kapsamıyla birleşir. Zamanlayıcının yürütmeden önce sınırını ve zaman aşımını uygulayabilmesi için `ProcessPromise` girdilerini tembel tutun. Başka bir yerde açıkça başlatılmış bir komut kendi çalışma ömrüne zaten sahiptir.

## Map-Reduce Örüntüsü {#map-reduce-pattern}

### Paralel Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Paralellik ile Reduce {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## İlerleme Takibi {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Paralel Yürütmede Hata Yönetimi {#error-handling-in-parallel}

### Kısmi Başarısızlık Yönetimi {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Hızlı Hata ve Hataya Dayanıklı Yaklaşım {#fast-fail-vs-fail-safe}

Sonlu eşzamanlılıkta `stopOnError: true`, bir başarısızlık gözlemlendikten sonra yeni iş planlamayı durdurur. Halihazırda başlatılmış komutlar tamamlanır. `stopOnError: false` varsayılandır ve tüm sonuçları toplar. Sınırsız eşzamanlılık, sonuçları gözlemlemeden önce tüm komutları gönderir; bu nedenle sonraki işleri durdurmak önemli olduğunda sonlu bir sınır kullanın.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

Sınırlandırıcı komutları planlayana kadar komutları tembel tutun. Hedef kaynaklara uygun bir sınır seçin, girdi-sonuç kimliğini koruyun ve gözlemlenen tüm hataları bildirin. Sıralama gerektiren işlemler için görev bağımlılıklarını kullanın.

### Yapılmaması Gerekenler ❌ {#donts-}

Sınırlandırıcıya geçirmeden önce her komutu başlatmaktan kaçının. Başarısız olan bir promise kardeş işlemleri iptal etmez. Bir toplu işi yeniden denemeden önce başlatılmış değişikliklerin durumunu inceleyin.

## Uygulama Ayrıntıları {#implementation-details}

Paralel yürütme şu dosyalarda uygulanmıştır:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - varsayılan `$` örneğine bağlı tek başına `parallel()` dışa aktarımı
- `packages/core/src/utils/retry-adapter.ts` - tek başına `retry()` dışa aktarımı ve `RetryError`

## Ayrıca Bakınız {#see-also}

- [Performans Optimizasyonu](/tr/docs/core/execution-engine/performance/optimization)
- [Bağlantı Yeniden Kullanımı](/tr/docs/core/execution-engine/performance/connection-reuse)
- [Hata Yönetimi](/tr/docs/core/execution-engine/features/error-handling)
- [Bileşim](/tr/docs/core/execution-engine/api/composition)
