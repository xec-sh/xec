---
sidebar_position: 2
title: "Docker Konteyner Yaşam Döngüsü"
description: "Xec ile Docker konteyner yaşam döngüsünü yönetme"
slug: "/tr/docs/targets/docker/container-lifecycle"
locale: "tr"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Docker Konteyner Yaşam Döngüsü {#docker-container-lifecycle}

İki akıcı oluşturucu (fluent builder) konteyner yaşam döngüsünü kapsar: zaten var olan (veya olacak) bir konteyner için `$.docker().container(name)` ve bir görüntüden sıfırdan oluşturulan bir konteyner için `$.docker().ephemeral(image)`. Her ikisi de argümansız `$.docker()` çağrısından gelir ve aynı `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` yüzeyini uygular — ancak her birinin gerçekten dikkate aldığı seçenekler aşağıda anlatıldığı gibi farklılık gösterir.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Kalıcı Konteynerler {#persistent-containers}

`.container(name)` bir konteyneri adıyla hedefler. `exec`/`run` çağrılarını gerçekten etkileyen ayarlayıcılar `.workdir()`, `.user()`, `.env()`/`.addEnv()` ve `.lifecycle()` yöntemleridir:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` ve `.entrypoint()` yöntemleri de bu oluşturucuda bulunur (geçici olanla paylaşılan bir temel sınıftan miras alınmıştır), ancak kalıcı bir konteyner üzerinde hiçbir etkisi yoktur — `.exec()`/`.start()`/`.stop()` içindeki hiçbir şey bunları okumaz. Yalnızca `.ephemeral()` için önemlidirler.

## Geçici Konteynerler {#ephemeral-containers}

`.ephemeral(image)` bir `docker run` çağrısı oluşturur. Aşağıdaki her ayarlayıcı gerçek komuta ulaşır:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()`, `.exec()` davranışını belirler. Adlandırılmış **ve** başlatılmışsa, `.exec()`/`.run` kalıcı oluşturucuda olduğu gibi aynı çalışan konteynerin içinde yürütülür:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

`.start()` bir ad atamadan önce, adlandırılmamış bir oluşturucunun `.exec()` çağrısı her çağrı için yeni bir konteyner olan tek seferlik bir `docker run --rm ... sh -c '<command>'` çalıştırır:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Tekrarlanan komutlar için `.start()` yöntemini bir kez çağırın. Adlandırılmamış bir servis, `.build().name` aracılığıyla erişilebilen üretilmiş bir ad alır. Sonraki yürütme ve temizleme işlemleri bu servise yönelir. Mevcut durdurulmuş bir serviste `.start()` çağırmak kayıtlı Docker kimliğini başlatır. Adlandırılmış bir oluşturucu, `.exec()` çalışabilmesi için hedefinin var olmasını gerektirir.

`status()` gözlemlenen Docker durumunu bildirir. Geçici oluşturucu, görüntü tanımlı sağlık kontrolleri ve dinamik olarak atanan portlar dahil olmak üzere aynı incelemeden `running`, `healthy` ve yayınlanan `endpoints` bilgilerini türetir. İsteğe bağlı bir `lifecycle({ healthCheck })` geri çağrısı uygulama hazırlığını sağlar. Başarısız envanter okumaları ve bozuk biçimli yanıtlar reddedilir. Onaylanmış yokluk `info() === null` ve `isRunning() === false` üretir.

## Komutları Yürütme {#executing-commands}

Her iki oluşturucu da aynı iki çağrı kuralını sunar:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Hazırlık İçin Bekleme {#waiting-for-readiness}

`.waitForReady(timeout?)` varsayılan olarak 30000ms'dir. Geçici oluşturucu, görüntüsünden devralınan kontroller dahil olmak üzere çalışma durumunu ve konteyner sağlık kontrolünü gözlemler. Sağlanan bir yaşam döngüsü `healthCheck` geri çağrısı uygulama hazırlığını sağlar. Sağlık kontrolü olmayan bir konteyner çalışmaya başladığında hazır kabul edilir. Kalıcı oluşturucu çalışma durumunu bekler.

Alt düzeydeki `DockerAdapter.waitForHealthy(container, timeout?)` daha katıdır — doğrudan `docker inspect` çıktısının `State.Health.Status` alanını yoklar ve yalnızca `"healthy"` olduğunda çözümlenir. Konteynerin `HEALTHCHECK` tanımı yoksa (görüntüde ayarlanmamış veya `runContainer` işlevine iletilmemişse), sağlık durumu hiçbir zaman bildirilmez ve bu çağrı süreyi doldurup hata fırlatır.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Alttaki Bağdaştırıcı {#the-adapter-underneath}

Adlandırılmış `.exec()` çağrıları, doğrudan `$.getAdapter('docker')` üzerinden erişilebilen `DockerAdapter` sınıfını kullanır. Yaşam döngüsü komutları yapılandırılmış ana bilgisayar yürütme motorunu ve bağdaştırıcıyla aynı konteyner kimliği ayrıştırıcısını kullanır. Daha alt düzeydedir — zincirleme yoktur, düz konteyner adları ve seçenek nesneleri alır — ancak oluşturucularda olmayan birkaç şeye sahiptir: `getStats()` ve yalnızca birleşik `run` yerine iki adımlı create/start.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)`, `docker stats --no-stream --format json <container>` komutundan ayrıştırılmış JSON döndürür — CLI'ın insan tarafından okunabilir dizeler olarak biçimlendirilmiş düz konteyner başına satırı (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, ayrıca `Container`/`ID`/`Name`). Docker Engine HTTP API'sindeki iç içe `cpu_stats`/`memory_stats`/`precpu_stats` biçimi değildir — sonuç üzerinde bayt düzeyinde matematik yapmaya gerek yoktur, yalnızca alanları okuyun.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Otomatik Oluşturma ve Temizleme {#auto-creation-and-cleanup}

`configure({ adapters: { docker: { autoCreate: {...} } } })` üzerinden bir kez yapılandırılır (bkz. [Bağdaştırıcı Yapılandırması](./overview.md#adapter-configuration)): henüz var olmayan bir konteyner adına yapılan ilk exec, şeffaf bir şekilde `autoCreate.image` görüntüsünden bir konteyner oluşturur ve başlatır; `autoCreate.autoRemove` ayarlıysa `dispose()` bu şekilde oluşturduğu her konteyneri kaldırır.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Hata Yönetimi {#error-handling}

Reddedilen bir durdurma veya kaldırma işlemi reddedilir ve hatasını çağırana erişilebilir kılar. `afterStop` yalnızca onaylanmış bir durdurma veya doğrulanmış yokluk sonrasında çalışır. Kaldırma işlemi, değişiklikten önce değişmez konteyner kimliğini çözümler ve sonrasında yokluğunu doğrular. Aynı ada sahip bir yenileme açıkça raporlanır.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

`autoCreate` olmadan exec modunda, var olmayan bir konteyner komut yürütülmeden önce reddedilir. `.nothrow()` yalnızca tamamlanmış sıfır olmayan bir komutun işlenmesini değiştirir; hedef çözümleme veya aktarım hatalarını sentetik bir sonuca dönüştürmez.

## Onaylanmış kaldırma {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` referansı başarılı bir Docker envanterine karşı çözümler, o değişmez kimliği kaldırır ve çözümlenmeden önce yokluğunu doğrular. Zaten var olmayan bir konteyner eşpotansiyel (idempotent) bir başarıdır. Kullanılamayan bir arka plan programı (daemon) veya bir izin hatası yokluk olarak yorumlanamaz. Kaldırma sırasında orijinal adın yerini başka bir konteyner alırsa işlem reddedilir ve yerine geçen konteynere dokunulmaz. Çağıranlar çakışan bir işlemi yeniden denemeden önce envanterlerini yenilemelidir.

`main` üzerinde kimlik kontrolleri yalnızca konteyner adlarını ve tam kimlikleri okur. Başka bir konteynerin yazılabilir katmanı kaldırılırken Docker hedefi çözümleyebilir.

Kaldırmadan önce düzenli bir kapatma için `removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })` kullanın. Her iki adım da aynı değişmez kimliği hedefler. Başarısız bir durdurma kaldırmayı engeller. Yapılandırılmış yönetim komutu zaman aşımı hâlâ geçerlidir; ek süre (grace period) sınırsız bir komuta izin vermez. Varsayılan olarak doğrudan kaldırma yapılır; zorla kaldırma yalnızca ikinci argüman `true` olduğunda gerçekleşir.

## İptal sırasında kalıcı sahiplik {#durable-ownership-during-cancellation}

Tek seferlik Docker yürütme için kararlı bir işlem UUID'si sağlayın ve geri dönmeden önce her `onResource(resource, signal)` geri çağrısını kalıcı hale getirin. Xec oluşturmadan önce Docker arka plan programını ve işlem kimliğini, yürütmeden önce ise değişmez konteyner kimliğini kaydeder. Kurtarma, `inspectExecution` ve `terminateExecution` aracılığıyla aynı kimliği kullanır; orijinal komutu tekrarlamaz.

**Yayınlanmamış kaynak değişikliği:** Docker bir konteyner oluşturduğunda ancak yanıtı kaybolduğunda, Xec başlatılmamış konteyneri kaldırmadan önce kurtarılan kimliğin kaydını da bekler. Oluşturma sonrası kimlik yazma işlemleri ayrı bir sınırlı kurtarma sinyali kullanır; böylece komutun iptali temizliği doğrulamak için gereken kanıtı silmez. Komutun iptal edilmiş sinyalini yerine koymak yerine geri çağrının sinyaline uyun.

Kimlik yazma işlemi başarısız olursa veya son süresini aşarsa, yürütme bilinmeyen bir sonuç olarak kalır ve başlatılmamış konteyner uzlaştırma (reconciliation) için tutulur. Ne başlatılır ne de sessizce kaldırılır. Önceden kaydedilmiş bir kimliği olmayan boş bir envanter yine de gecikmiş bir oluşturma isteğinin asla tamamlanmayacağını kanıtlayamaz. Bu değişiklikler yeni kayıp-kimlik alındılarını önler; daha eski bir sürüm tarafından oluşturulan bir alındıdan eksik olan kanıtı yeniden oluşturamaz.

## İlgili Konular {#related-topics}

- [Docker Genel Bakış](./overview.md) - Docker hedef temelleri
- [Compose Entegrasyonu](./compose-integration.md) - Docker Compose desteği
- [Birim Yönetimi](./volume-management.md) - Birimleri yönetme
- [Ağ Yapılandırması](./networking.md) - Konteyner ağ yapılandırması
