---
sidebar_label: "Kavram"
title: "Adaptör Kavramı"
description: "Xec ortamları genelinde ortak yürütme, yaşam döngüsü ve sonuçlar"
slug: "/tr/docs/core/execution-engine/adapters/concept"
locale: "tr"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Adaptör Kavramı {#adapter-concept}

Bir adaptör, yürütme motorunu bir ortama bağlar. Komutlar ortak bir sonuç, iptal ve tanılama sözleşmesini korurken her adaptör kendi hedefinin gerektirdiği taşıma ve işlem yaşam döngüsünün sahipliğini üstlenir.

## Adaptör Sistemi Mimarisi {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Temel Adaptör Sınıfı {#base-adapter-class}

`BaseAdapter`, somut adaptörler tarafından paylaşılan dahili uygulamadır. Komut varsayılanlarını birleştirir, sonuçları oluşturur, tanılama verilerini maskeler ve akış işleme sağlar. Genel paket, motoru ve somut adaptör sınıflarını dışa aktarır. Normal komut yürütmesi için motoru yapılandırın.

### Adaptör Yapılandırması {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Yürütme Yaşam Döngüsü {#execution-lifecycle}

### 1. Adaptör Seçimi {#1-adapter-selection}

Hedef API'si veya komutun tipli adaptör seçenekleriyle ortamı seçin. Sıradan bir `$` komutu yerel adaptörü kullanır.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Komut Hazırlığı {#2-command-preparation}

Komut başına değerler varsayılanları geçersiz kılar. Yapılandırma yöntemleri, istenen ayarlara sahip bir hedef döndürür ve paylaşılan adaptör kaynaklarını korur.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Yürütme {#3-execution}

Motor, seçilen adaptörü komut, argümanlar ve yürütme seçenekleriyle çağırır. Yerel bir çalıştırılabilir dosya için `shell: false` argümanları ayrı değerler olarak korur.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Sonuç İşleme {#4-result-processing}

Tamamlanan her komut `ExecutionResult` döndürür. `ok` özelliği hem çıkış kodunu hem de sonlandırma sinyalini dikkate alır.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Adaptör Türleri {#adapter-types}

### LocalAdapter {#localadapter}

Yerel adaptör, işletim sistemi işleminin ve standart akışlarının sahipliğini taşır.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

SSH hedefleri bağlantı yeniden kullanımını, doğrulanmış sunucu kimliklerini, dosya aktarımlarını ve tünelleri destekler. Bir uygulama, kimlik bilgilerini ve sunucu doğrulama politikasını yapılandırılmış hedefine bağlamalıdır.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Bir konteyner hedefi, mevcut bir konteyner içinde komutları yürütür. Akıcı Docker API'si ayrıca servis yaşam döngüsü ve imaj oluşturma işlemlerini de sunar.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Küme bağlamını (context) ve ad alanını (namespace) pod ile birlikte sabitleyin. Pod işlemleri komutlar, günlükler, dosya kopyalama ve port yönlendirme boyunca bu hedefi paylaşır.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Uzak Docker (SSH Bileşimi Üzerinden) {#remote-docker-via-ssh-composition}

Uzak sunucuda Docker komutlarını SSH hedefi üzerinden yürütün.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Ortak Adaptör Yetenekleri {#common-adapter-capabilities}

### Akış İşleme {#stream-processing}

Komutu başlatmadan önce çıktı geri çağırmalarını (callback) ekleyin. Promise `await` edilebilir kalır ve nihai yürütme sonucunu korur.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Hassas Veri Maskeleme {#sensitive-data-masking}

Etiketsiz çıktıda görünebilecek kimlik bilgilerini kaydedin. Paylaşılan sınır, tanılama çıktılarında kayıtlı değerleri ve tanınan kimlik bilgisi desenlerini kullanır.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Zaman Aşımı İşleme {#timeout-handling}

Adaptör, komutun son tarihini (deadline), iptalini ve sonlandırma raporlamasını yönetir.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Adaptör Olayları {#adapter-events}

Motor üzerindeki tipli olaylara abone olun.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Kendi Adaptörünüzü Oluşturma {#creating-your-own-adapter}

Genel `registerAdapter` yöntemi motorun adaptör sözleşmesini kabul eder. `BaseAdapter` şu anda dahili kalmaktadır; bu nedenle üçüncü taraf uygulamaların korumalı davranışını miras alabilmesi için genel bir genişletme sözleşmesine ihtiyaç vardır. Komut satırı istemcisine sahip bir hedef için mevcut yerel veya SSH yürütme yolunu kullanın. Paket içi yeni adaptörler ortak uygulama aracılığıyla iptal, kesin komut sonuçları, kimlik bilgisi maskeleme ve sahip olunan kaynak temizliğini korumalıdır.

## Kaynak Yönetimi {#resource-management}

### Bağlantı Havuzları {#connection-pools}

Tek bir SSH adaptörü kendi havuzuna sahiptir. Uyumlu sunucu, hesap ve kimlik bilgisi ayarlarını hedefleyen komutlar bu havuzu yeniden kullanır. Sınırlarını motor oluşturma aşamasında yapılandırın.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Tembel Başlatma {#lazy-initialization}

Bir hedef bağlamı oluşturmak bir işlemin hedefini tanımlar. Bağlantısı, bir komut veya hedef işlemi başladığında alınır. Tüm işlerin tamamlanmasını bekleyin ve ardından taşıma kaynaklarının kapanabilmesi için sahip olan motoru elden çıkarın (dispose).

## Hata İşleme {#error-handling}

### Hata Türleri {#error-types}

Kurtarma kararlarında dışa aktarılan hata sınıflarını ve `ExecutionError.kind` alanını kullanın. Yürütme başladıktan sonra bağlantı kesildiğinde uzak bir işlemin sonucu bilinmeyen (unknown) durumda kalabilir.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### İşleme Stratejileri {#handling-strategies}

Salt okunur hazırlık komutları paylaşılan sınırlı yeniden deneme API'sini kullanabilir. Başka bir denemeye karar vermeden önce durum değiştiren bir işlemin kalıcı sonucunu doğrulayın.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Performans {#performance}

### Adaptör Metrikleri {#adapter-metrics}

Motor olaylarından komut ölçümlerini ve SSH metrik olayından havuz ölçümlerini toplayın.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Optimizasyonlar {#optimizations}

Motoru yeniden kullanın, paralelliği kullanılabilir kaynaklarla sınırlayın ve çıktıyı bildirilen arabellek sınırının içinde tutun. Yalnızca yeniden kullanımı uygulamanın durum ve güncellik gereksinimleri için geçerli olan gözlemleri önbelleğe alın.

## Sonuç {#conclusion}

Ortak yürütme sözleşmesi, uygulamaların tipli sonuçları, yaşam döngüsü sahipliğini ve tanılamayı korurken ortamlarını seçmelerine olanak tanır. İşlemleri bu sözleşme üzerinden birleştirin ve uygulamaya özgü kurtarma mantığını uygulama sınırında tutun.
