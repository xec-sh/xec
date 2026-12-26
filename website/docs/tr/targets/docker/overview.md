---
sidebar_position: 1
title: "Docker Hedefi Genel Bakış"
description: "Konteyner komut çalıştırma, yaşam döngüsü yönetimi ve Docker işlemleri"
slug: "/tr/docs/targets/docker/overview"
locale: "tr"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Docker Hedefi Genel Bakış {#docker-target-overview}

Docker hedefleri komutları konteynerlerin içinde çalıştırır. Xec yerel `docker` CLI'ınızı çağırır (`packages/core/src/adapters/docker/`) — paketlenmiş bir Docker Engine API istemcisi yoktur — ve konteyner yaşam döngüsü, Compose, ağlar, birimler (volumes) ve imajlar için üzerine akıcı bir API (`$.docker()`) katmanı ekler.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Hedef Yapılandırması {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## Konteyner Çalıştırma {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

Nesne biçimindeki hedefler; ortam değişkenleri, portlar, ağ, platform, imaj çekme, entrypoint ve etiketler dahil olmak üzere bildirilen oluşturma seçeneklerini `docker run` komutuna iletir. `workingDir` ve `workdir` konteyner dizinini seçer. Mevcut bir konteynere iletilen yalnızca oluşturmaya özgü seçenekler bir açıklamayla reddedilir.

## Akıcı API {#the-fluent-api}

`$.docker()` işlevini argümansız çağırmak yalnızca exec kısayollarını değil, tam oluşturucu yüzeyini sunan akıcı Docker API'sini döndürür:

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

Tam oluşturucu yüzeyi (`.ports()`, `.healthcheck()`, `.memory()`, yaşam döngüsü kancaları ve kalıcı ile geçici konteynerlerde nelerin etkin olduğu — aynı etkin seçenekleri paylaşmazlar) için [Konteyner Yaşam Döngüsü](./container-lifecycle.md) sayfasına bakın.

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Tam referans: [Compose Entegrasyonu](./compose-integration.md).

## Birimler ve Ağlar {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Konteynerlerin içine ve dışına dosya aktarımı bir birim API'si üzerinden değil, `docker cp` üzerinden gerçekleşir:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Ayrıntılar: [Birim Yönetimi](./volume-management.md), [Ağ Oluşturma](./networking.md).

## İmaj Yönetimi {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Adaptör Yapılandırması {#adapter-configuration}

Docker adaptörü varsayılanları, kendi başınıza `new DockerAdapter()` oluşturarak değil (bu örnek `$` içine bağlanmaz), `configure()` aracılığıyla küresel olarak bir kez ayarlanır:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` bir yedektir: zincirlenmiş bir `.env(...)` (veya komut üzerindeki ham bir `env` alanı) aynı anahtar için her zaman onu geçersiz kılar. `autoCreate`, henüz mevcut olmayan bir konteyner adını ilk kez hedeflediğinizde şeffaf bir şekilde tek kullanımlık bir konteyner oluşturup başlatır ve `autoRemove` ayarlanmışsa `dispose()` sırasında onu kaldırır.

Adaptör her zaman yerel bir `docker` ikili dosyasını çağırır — bu yapılandırmadan `socketPath`, `host`, `port` veya `version` değerlerini okumaz, dolayısıyla bu alanların hiçbir etkisi yoktur. Uzak bir daemon'a erişmek için bunu xec üzerinden değil, başka herhangi bir `docker` çağrısında yapacağınız şekilde (`DOCKER_HOST`, `docker context use`) yapılandırın.

### Olaylar {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Kullanılabilirlik {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Hata Yönetimi {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## En İyi Uygulamalar {#best-practices}

1. `latest` yerine **belirli imaj etiketleri kullanın**
2. **Konteynerleri root olmayan** kullanıcılar olarak çalıştırın
3. Kaynak tükenmesini önlemek için **kaynak sınırları ayarlayın** (geçici oluşturucu üzerinde `memory()`/`cpus()`)
4. Üretim konteynerleri için **sağlık kontrolleri kullanın** (oluşturucu üzerinde `healthcheck()`)
5. **Konteynerleri çalışır durumda tutun** ve tekrarlanan komutlar için exec kullanın — mevcut bir konteynerde çalıştırmak konteyner başlatmayı tamamen atlarken, geçici bir konteyner her çağrıda bu maliyeti öder

## İlgili Dokümantasyon {#related-documentation}

- [Konteyner Yaşam Döngüsü](./container-lifecycle.md) - Ayrıntılı yaşam döngüsü yönetimi
- [Compose Entegrasyonu](./compose-integration.md) - Docker Compose kullanımı
- [Birim Yönetimi](./volume-management.md) - Birim işlemleri
- [Ağ Oluşturma](./networking.md) - Docker ağ oluşturma
- [Docker Adaptör API'si](../../core/execution-engine/adapters/docker-adapter.md) - API referansı
