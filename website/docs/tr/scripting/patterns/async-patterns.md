---
title: "Eşzamansız Kalıplar"
description: "Xec aracılığıyla eşzamanlılık, iptal ve bağımlılık zamanlaması"
slug: "/tr/docs/scripting/patterns/async-patterns"
locale: "tr"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Komut Çalıştırma için Eşzamansız Kalıplar {#async-patterns-for-command-execution}

Xec komutları beklenebilir (awaitable) yapıdadır. İşlem sahipliği için çalıştırma motorunu ve sonuçlarını koordine etmek için standart promise API'lerini kullanın.

## Sıralı ve Paralel Çalıştırma {#sequential-vs-parallel-execution}

### Sıralı Çalıştırma {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Paralel Çalıştırma {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Karışık Sıralı ve Paralel {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Promise Denetim Kalıpları {#promise-control-patterns}

### Dayanıklı Çalıştırma için Promise.allSettled {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Bu, gönderilen her işlemin tamamlanmasını bekler. `.nothrow()` ile birlikte `result.ok` değerini de inceleyin çünkü yerine getirilen (fulfilled) bir promise başarısız bir çıkış kodu içerebilir.

### Zaman Aşımları için Promise.race {#promiserace-for-timeouts}

Komuta son tarihini `.timeout()` aracılığıyla verin. Bir komuta karşı yarıştırılan bir zamanlayıcı yalnızca dış promise'i sonuçlandırır ve komutu çalışır halde bırakır.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Yedek Sunucular için Promise.any {#promiseany-for-fallback-servers}

Bir okuma işlemi yedekli uç noktaları sorgulayabilir. İlk başarılı sonuçtan sonra bekleyen denemeleri iptal edin ve birleştirin (join). Bu kalıbı yalnızca istekler güvenli bir şekilde eşzamanlı çalıştırılabildiğinde kullanın.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Eşzamanlılık Denetimi {#concurrency-control}

### Sınırlı Paralellik {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Toplu İşleme {#batch-processing}

Yuvarlanan (rolling) bir iş kuyruğu için `maxConcurrent` kullanın. Bir sonraki grup geçerli grubun tam sonucuna bağlı olduğunda bir toplu iş bariyeri (batch barrier) yararlıdır. Başka bir grup göndermeden önce bu sonucu bekleyin ve inceleyin.

## Eşzamansız Yineleyiciler ve Üreteçler {#async-iterators-and-generators}

### Akış Sonuçları için Eşzamansız Üreteç {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### İlerleme Güncellemeleri için Eşzamansız Yineleyici {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Yineleyici tam çıktı satırlarını yayar. Komuttan gelen istisnalar yine de tüketiciye yayılır.

## Olay Güdümlü Eşzamansız Kalıplar {#event-driven-async-patterns}

### Uzun İşlemler için Olay Yayıcı {#event-emitter-for-long-operations}

Pipeline tür güvenli başlatma, çıktı ve tamamlanma olayları sağlar. Görev ilerlemesi için gözlemcisini kullanın. Bir gözlemci başarısız olursa Pipeline çalıştırmayı iptal eder ve reddeder.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Kuyruk Yönetimi {#queue-management}

### Öncelik Kuyruğu {#priority-queue}

Sonlu bir iş listesi için komut açıklamalarını `$.parallel` içine göndermeden önce önceliğe göre sıralayın. Zamanlayıcı eşzamanlılık sınırı dahilinde dağıtım sırasını korur. Halihazırda çalışan işleri yeniden önceliklendirmek uygulamaya özgü zamanlama gerektirir.

## Eşzamanlı Koordinasyon Kalıpları {#async-coordination-patterns}

### Kaynak Sınırlama için Semafor {#semaphore-for-resource-limiting}

Tek bir kaynak için yarışan işler adına bir zamanlayıcıyı paylaşın. `$.parallel` için ayrı çağrıların bağımsız sınırları vardır. İşlemler arası kritik bir bölüm [Ops](../../ops/index.md) içindeki çekirdek destekli `withFileLock` yardımcısını kullanabilir.

### Bariyer Senkronizasyonu {#barrier-synchronization}

Birden fazla `dependsOn` girdisine sahip bir Pipeline adımı, bu bağımlılıklar başarıyla sonuçlandıktan sonra uygun hale gelir. Başarısızlık bağımlı işleri atlar ve son sonuçta görünür kalır.

## Eşzamansız İş Hatları {#async-pipelines}

### Pipeline Oluşturucu {#pipeline-builder}

Komut grafikleri için [Pipeline](../../ops/pipeline.md), tür güvenli uygulama verisi aktaran görevler için ise [Workflow](../../ops/workflow.md) kullanın. Her ikisi de çalıştırmadan önce bağımlılıkları doğrular. Fonksiyon geri çağrıları iptal sinyallerine uymalıdır.

## Eşzamansız Akış İşleme {#async-stream-processing}

### Komut Çıktısı için Dönüşüm Akışı {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Yerel bağdaştırıcı yazılabilir geri basıncı (backpressure) ve tamamlanmayı gözlemler. Satır dönüşümleri ve iptal için [akış](./streaming.md) sayfasına bakın.

## Tam Eşzamansız İş Akışı Örneği {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
