---
title: "Docker Bağdaştırıcısı"
description: "Docker konteynerlerinde komut yürütme"
slug: "/tr/docs/core/execution-engine/adapters/docker-adapter"
locale: "tr"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker Bağdaştırıcısı {#docker-adapter}

Docker bağdaştırıcısı, tam yaşam döngüsü yönetimi ve gelişmiş özelliklerle Docker konteynerleri içinde komut yürütmeyi sağlar.

## Genel Bakış {#overview}

Docker bağdaştırıcısı (`packages/core/src/adapters/docker/index.ts`), aşağıdakilerle konteyner komut yürütme olanağı sunar:

- **Konteyner yaşam döngüsü yönetimi** (oluşturma, başlatma, durdurma, kaldırma)
- Çoklu konteyner uygulamaları için **Docker Compose entegrasyonu**
- **Birim (volume) ve ağ yönetimi**
- **Günlük (log) alma**
- **İmaj derleme ve yönetimi**
- **Sağlık kontrolleri (health check)**

## Temel Kullanım {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)` ve `$.docker(options)` çağrılarının her ikisi de o konteyneri hedefleyen ve diğer tüm hedeflerle aynı zincirleme API'sine sahip düz bir `ExecutionEngine` döndürür. Tek seferlik bir konteyner, komut çıktıktan sonra varsayılan olarak kaldırılır; `autoRemove: false` inceleme için durdurulmuş durumunu korur. Seçenekler nesnesi ayrıca adları, portları, birimleri, ağları, etiketleri ve giriş noktalarını (entrypoint) kabul eder. Uzun ömürlü servisler ve kaynak sınırları için aşağıdaki akıcı oluşturucuyu (fluent builder) kullanın.

## Konteyner Yapılandırması {#container-configuration}

### Mevcut Konteynerlerle Çalışma {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Zaten var olan bir konteynerde çalıştırma {#running-in-a-container-that-already-exists}

`$.docker({ container })` `docker exec` çalıştırır; bu nedenle konteynerin bağlamaları (mounts), ağı ve yaşam süresi zaten neyse o şekilde kalır. Burada `volumes` sessizce yok sayılmak yerine reddedilir: bağlamalar bir konteyner oluşturulduğunda sabitlenir ve bunları sessizce kabul etmek, komutun çağıranın başka bir yerde sandığı bir dosya sistemine karşı çalışması anlamına gelirdi. Bu bağlamalarla bir konteyner oluşturmak için bir `image` (veya `runMode: 'run'`) verin.

`Privileged` ve motorun `defaultEnv` ayarı her iki modda da geçerlidir. Eskiden `exec` moduna ulaşıp `run` moduna ulaşmadıklarından, tek bir hedef yapılandırması kimsenin açıkça seçmediği bir moda bağlı olarak iki farklı anlama geliyordu.

### Yeni Konteynerler Oluşturma {#creating-new-containers}

Düz `$.docker({ image, ... })` biçimi tek bir bağlı komut çalıştırır. `image`, `container` (ad), `volumes`, `workdir`, `user`, `env`, `ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` ve `privileged` seçeneklerini iletir. Bağımsız olarak yönetilen bir servis için argümansız `$.docker()` tarafından döndürülen akıcı oluşturucuyu kullanın:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` o ana kadar yapılandırılan her şeyle `docker run -d` çalıştırır; ardından aynı oluşturucu çalışan konteynere `.exec()` ile komut yürütebilir, konteyneri `.stop()`, `.restart()` veya `.remove()` ile yönetebilir. Siz bunlardan birini çağırana kadar hiçbir şey çalışmaz — yukarıdaki çağrılar yalnızca yapılandırmayı oluşturur.

## İptal ve sahiplik {#cancellation-and-ownership}

Aşağıdaki sahiplik ve mutabakat sözleşmesi Xec 0.13.0'da kullanılabilir. Eski 0.12.0 paketi tarafından sağlanmaz.

Run modu önce konteyneri oluşturur, tam değişmez kimliğini (ID) alır, ardından stdout/stderr bağlı olarak başlatır. Normal süreç tutamacı (handle) bu kimliği `handle.resource` (`type: 'docker-container'`, `id`) olarak sunar. `handle.pid` yine de bir konteyner sürecini değil, yerel Docker CLI'ı tanımlar.

Zaman aşımı, `AbortSignal`, `handle.kill()` ve bağdaştırıcı imhası (disposal) hem yerel aktarımın hem de sahip olunan konteynerin bitmesini bekler. Xec, Docker'ın durumunu kontrol eder, hâlâ çalışmakta olan bir konteyner için sınırlı bir durdurma ister ve dönmeden önce çıkışını doğrular. Durdurma, istenen sinyali (varsayılan olarak SIGTERM) kullanır ve Docker'ın yükseltmesinden önce bir saniye tanır; SIGKILL için ek süre yoktur. Temizlik, tek bir `managementTimeout` bütçesini (varsayılan 60 saniye; normal yönetim süre sınırları devre dışı bırakıldığında da kullanılır) paylaşır. Başarısız bir durum gözlemi, durdurma veya kaldırma işlemi `nothrow` ile bile hata olarak kalır. Bir komut zaman aşımı yalnızca bu doğrulamadan sonra 124 çıkış koduna dönüşür.

`autoRemove: false` durdurulmuş bir konteyneri korur. Kabul kesintiye uğradığında başlatılmamış bir konteyner kaldırılır; böylece bekleyen bir başlatma iptalden kaçamaz. Onaylanmamış (unacknowledged) bir `create` asla bir başlatmaya yetki vermez; hatası, sahip olunan başlatılmamış kaynağın mutabakatının yapılıp kaldırıldığını veya temizliğin doğrulanamadığını bildirir. Eşzamanlı olarak değiştirilmiş bir ad asla temizleme hedefi olmaz.

Ayrılmış `sh.xec.execution` etiketine oluşturmadan önce benzersiz bir işlem UUID'si atanır ve bu etiket kullanıcı seçenekleriyle sağlanamaz. Oluşturma yanıtı kaybolursa Xec bu etiketi yönetim süresi sınırı içinde uzlaştırır, tam kimliği ve etiketi doğrular ve yalnızca hâlâ başlatılmamış sahip olunan konteyneri kaldırır. Boş envanter gözlemleri bekleyen bir isteğin asla tamamlanamayacağını kanıtlamaz. Kullanılamayan bir daemon, belirsiz kimlik, beklenmedik çalışan kaynak veya tükenen süre sınırı, daha sonra inceleme için gereken etiketle birlikte açık belirsizlik döndürür; komşu hiçbir kaynak sahiplenilmez.

Exec modu, yaşam süresi Xec'e ait olmayan mevcut bir konteyneri hedefler. Yerel aktarımını durdurmak uzak komutun durduğunu **kanıtlamaz** ve Xec bir exec iptali için asla tüm konteyneri durdurmaz. Doğrulanmış iptal gerektiren bir iş için, uzun ömürlü bir serviste kabuk sarmalayıcısı yerine gerekli ağ veya birim erişimine sahip, sahip olunan bir run modu konteyneri kullanın. SSH ve Kubernetes kendi aktarım sözleşmelerini korur; Docker'ın sahiplik garantisini devralmazlar.

### Kalıcı sahiplik {#durable-ownership}

Yürütmeden önce işlem niyetini kalıcı olarak kaydedin. `operationId` değerini bunun UUID'sine ve `retry: { maxRetries: 0 }` ayarına getirin. `onResource(resource, signal)` oluşturmadan önce daemon kimliğiyle ve başlatmadan önce tam konteyner kimliğiyle yeniden beklenir (`await`). Her iki değeri de aynı günlüğe (journal) kaydedin. Geri çağırımın reddedilmesi bir sonraki etkiyi engeller; sağlanan sinyal komut süre sınırını uygular.

`ExecutionResource` yalnızca `type`, `operationId`, `daemonId` ve isteğe bağlı `id` içerir. Kalıcı hale getirilmiş değerleri doğrulamak için `assertExecutionResource` kullanın. `inspectExecution(resource)` salt okunurdur. `terminateExecution(resource)` yalnızca doğrulanmış sahip olunan kaynağı durdurur ve kaldırır. Her ikisi de yerel daemon kimliğini doğrular; değişen bir bağlam veya ulaşılamayan bir daemon yokluğu kanıtlayamaz. Tam kimliği olmayan onaylanmamış bir `create`, envanter boş olsa bile bilinmez olarak kalır.

`ExecutionOutcomeUnknownError`, `code: 'EXECUTION_OUTCOME_UNKNOWN'`, `kind: 'outcome-unknown'` ve türlenmiş kaynak kanıtı taşır. Mutabakat yapılana kadar işlemin yaşam döngüsü çitini (fence) koruyun. Normal bir run modu dönüşü temizliği doğrular; `autoRemove: true` ile kaydedilen tam kimlik başka bir inceleme isteği olmadan yok sayılır.

Bir işlem kimliği tek bir denemeyi tanımlar. Kabul ve idempotent yeniden yürütme, bellek içi bir önbelleğe değil çağıranın kalıcı günlüğüne aittir. Açık bir işlem kimliğiyle otomatik yeniden denemeler reddedilir; başka bir deneme, yeni bir kimlik ve doğrulanmış bir önceki sonuç gerektirir. Mevcut bir konteyner içindeki exec bu sahiplik sözleşmesini sağlayamaz.

Kısıtlı bir iş için değişmez bir yerel imaj kimliği, `pull: 'never'` ve `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }` kullanın. Bu ayarlar ayrı bir Docker komutu olmadan normal run bağdaştırıcısı tarafından uygulanır.

## Birim Yönetimi {#volume-management}

### Birimleri Bağlama {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Birim İşlemleri {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Ağ Yapılandırması {#network-configuration}

### Ağ Modları {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Ağ Yönetimi {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Docker Compose Entegrasyonu {#docker-compose-integration}

### Compose Projeleriyle Çalışma {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Compose İşlemleri {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Bugün compose akıcı API'sinde `.scale(...)` veya `.service(name)` alt hedefi bulunmamaktadır — ihtiyacınız olursa ham bir komut üzerinden `--scale` geçirerek ölçekleyin (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``) ve Compose'un verdiği konteyner adını öğrendikten sonra herhangi bir konteynere ulaştığınız gibi tek bir servise `$.docker('<compose-project>_web_1')` veya `$.docker().container(name)` ile ulaşın.

## Konteyner Yaşam Döngüsü {#container-lifecycle}

### Yaşam Döngüsü Yönetimi {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

Akıcı oluşturucuda `.pause()`/`.unpause()` yoktur — gerekirse düz bir komutla konteyneri duraklatın: `` $.docker().run`pause my-app` ``.

### Zarif kapatma {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` ve `DockerContainer.stop(timeoutSeconds)` 0 ile 600 saniye arasında isteğe bağlı bir tamsayı ek süre (grace interval) kabul eder. Sıfır, Docker'dan hemen durdurmasını ister. Belirtilmemesi Docker'ın yapılandırılmış varsayılanını korur. Bağdaştırıcı, kendi istek süre sınırının istenen kapatma aralığını kesmemesi için açık bir ek süreyi `managementTimeout` değerine (milisaniye, varsayılan 60.000) ekler. Bir RPC çağıranı hem her iki aralık hem de aktarım ek yükü için yeterli süre tanımalıdır. Açıkça yapılandırılmış `managementTimeout: 0` istek süre sınırını devre dışı tutar; Docker'ın kendi ek süresini devre dışı bırakmaz.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` gözlemlenen değişmez konteyner kimliğini kaldırmadan önce aynı durdurma sözleşmesini kullanır. Bir aktarım hatası doğrulanmamış bir sonuç olarak kalır: yeniden denemeden önce durumu inceleyin. Durdurma yerel bir yaşam döngüsü işlemidir; harici bir denetleyicinin arzu edilen durumunu (desired state) değiştirmez. Omnitron gibi bir denetleyici, yığını çalışır durumda bildirildiği sürece konteyneri yeniden başlatabilir.

### Sağlık Kontrolleri {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## İmaj Yönetimi {#image-management}

### İmaj Derleme {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` derlemeyi çalıştırır ve derlenen etikete (tag) çözümlenir. Katman başına bir ilerleme geri çağırımı yoktur — `.progress()` yalnızca derleme sırasında Docker'ın kendi çıktı stillerinden hangisinin (`auto`, `plain`, `tty`) yazdırılacağını seçer.

### İmaj İşlemleri {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Günlük Kaydı {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

Akıcı oluşturucudaki `.logs({ follow: true })` hâlâ kendi başına asla bitmeyen tüm `docker logs -f` çağrısını bekler — izleme (following) için iyi bir seçim değildir. Günlükleri geldikçe akış halinde almak için komutu doğrudan çalıştırın ve Xec'in kendi akışının bunu yönetmesine izin verin:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

İstatistikler için de özel bir istatistik API'si yoktur — `docker stats` komutunu aynı şekilde çalıştırın:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Gelişmiş Konteyner Seçenekleri {#advanced-container-options}

Geçici (ephemeral) oluşturucu `docker run` komutunun sunduğu çoğu şeyi kapsar: kaynak sınırları, yeniden başlatma ilkesi ve güvenlikle ilgili bir dizi bayrak.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Konteynerleri etikete göre düz bir komutla sorgulayın — Xec tarafında bir filtre oluşturucu yoktur: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Hata Yönetimi {#error-handling}

Docker başarısızlıkları `DockerError` (bir `container`, `operation` ve `originalError` ile) veya düz `container` hedefli bir komut için `CommandError` fırlatır — her ikisi de `ExecutionError` sınıfını genişletir ve mesajı ayrıştırmak yerine üzerinde dallanabileceğiniz bir `kind` taşır:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Uygulama Ayrıntıları {#implementation-details}

Docker bağdaştırıcısı şu dosyalarda uygulanmıştır:
- `packages/core/src/adapters/docker/index.ts` — ana bağdaştırıcı uygulaması ve düşük seviyeli compose/build yardımcıları
- `packages/core/src/adapters/docker/docker-fluent-api/` — bu sayfada gösterilen akıcı API (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — dahili olarak kullanılan daha düşük seviyeli bir yaşam döngüsü sarmalayıcısı olan `DockerContainer`

## Ayrıca Bkz. {#see-also}

- [SSH Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes Bağdaştırıcısı](/tr/docs/core/execution-engine/adapters/k8s-adapter)
- [Akış](/tr/docs/core/execution-engine/features/streaming)
