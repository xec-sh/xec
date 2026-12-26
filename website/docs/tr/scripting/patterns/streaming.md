---
title: "Akış İşleme Kalıpları"
description: "Xec üzerinden canlı çıktı, geri basınç (backpressure), iptal ve sınırlı işleme"
slug: "/tr/docs/scripting/patterns/streaming"
locale: "tr"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Akış İşleme Kalıpları {#stream-processing-patterns}

Xec komut yürütme ve iptal işlemlerine sahiptir. Çıktısı, artımlı işleme için Node akışlarına (streams) ve eşzamansız yineleyicilere (async iterators) bağlanır.

## `.pipe()` Gerçekte Nasıl Davranır {#how-pipe-actually-behaves}

`ProcessPromise.pipe()`, tamamlanmış bir komutu bekler ve topladığı çıktıyı iletir. Çağırmadan önce komutu yapılandırın.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Canlı çıktı için `.stdout()` ve `.stderr()` yöntemlerini yapılandırın, komutun eşzamansız yineleyicisini tüketin veya `await command.spawned` üzerinden okunabilir akışlara erişin. Bir günlüğü süresiz olarak izleyen komutlar için bir son tarih veya bir `AbortSignal` kullanın.

## Temel Çıktı Akışı {#basic-output-streaming}

### Konsola Akış {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Komut, süreç tamamlandıktan ve çıktı teslim edildikten sonra çözümlenir. Sıfır olmayan bir çıkış komutu reddeder. Global çıktı akışları açık kalır.

### Dosyalara Akış {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Yerel bağdaştırıcı sağlanan dosya hedefini sonlandırır ve tamamlanmasını bekler. Eşzamanlı komutlara ayrı hedefler verin veya yazma işlemlerini sıralamak için tek bir açık sahip kullanın.

## Gerçek Zamanlı Günlük İşleme {#real-time-log-processing}

### Günlük Ayrıştırma ve Filtreleme {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

Yineleyici, parçalar (chunks) genelinde UTF-8 karakterlerini ve tam satır sınırlarını korur. JSON ayrıştırma hataları yayılır. Döngüden çıkmak komutu iptal eder ve tamamlanmasını bekler.

### Çoklu Kaynak Günlük Toplama {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Her kaynak kendi sırasını korur. Makineler arası olayları yeniden oluştururken alım zaman damgalarıyla birlikte kaynak zaman damgalarını da kaydedin.

## Akış Dönüşümü {#stream-transformation}

### Veri Dönüşüm Hattı {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Node'un `pipeline` işlevi hedef hatalarını yayar ve girdilerini kapatır. Xec'in yineleyicisi ilişkili süreç yaşam süresini bu hatta bağlı tutar.

### JSON Akışı İşleme {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Alanlarını kullanmadan önce kodu çözülen her kaydı uygulamanın şemasına göre doğrulayın. Hatalı biçimlendirilmiş girdiyi kaynağı ve konumuyla birlikte bildirin.

## İlerleme İzleme {#progress-monitoring}

### İlerleme Akışı {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

Yalnızca üretici anlamlı bir toplam sağladığında yüzde kullanın. Çıktı bayt sayıları gözlemlenen etkinliği tanımlar.

## Paralel Akış İşleme {#parallel-stream-processing}

### Çoklu Akış İşleyicisi {#multi-stream-processor}

Bağımsız komutlar için `$.parallel.settled()` bir eşzamanlılık sınırı, iptal ve kabul edilen her komut için bir sonuç sağlar. Tek bir akışın dönüşümleri için, bir sonrakini tüketmeden önce her sınırlı grubu bekleyin. Dönüşüm tamamlanma sırası girdi sırasından farklı olabildiğinde sıralamayı açıkça koruyun.

## Tamponlama ve Toplu İşleme {#buffering-and-batching}

### Toplu Akış İşleyicisi {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

Tüketici en fazla 100 satır tutar. Sınırsız üreticiler için satır uzunluğunu ve çıktı tutmayı da sınırlayın. Yürütme motorunun `maxBuffer` ayarı toplanan komut çıktısını sınırlar ve taşmayı bildirir. Doğrudan yazılabilir hedefler, bu yakalama bütçesini aşan bayt akışları için uygundur.

## Akışlarda Hata Yönetimi {#error-handling-in-streams}

### Dayanıklı Akış Hattı {#resilient-stream-pipeline}

Hem süreç sonucunu hem de herhangi bir dönüşüm hatasını koruyun. Bir okumayı yeni bir komut ve hedefle yeniden deneyin. Tamamlanmış bir dosyayı yalnızca hem üretici hem de yazıcı başarılı olduktan sonra atomik bir yeniden adlandırma ile yayımlayın. Kısmi bir çıktı dosyası tamamlanmamış durumunu korumalıdır.

## Eksiksiz Akış Örneği {#complete-streaming-example}

Bu sonlu dışa aktarım her günlük kaydını doğrular ve çıktısını yalnızca tüm akış başarılı olduktan sonra yayımlar.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
