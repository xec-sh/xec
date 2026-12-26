---
sidebar_position: 5
title: "Docker Compose Entegrasyonu"
description: "Xec içinde Docker Compose ile çalışma"
slug: "/tr/docs/targets/docker/compose-integration"
locale: "tr"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Docker Compose Entegrasyonu {#docker-compose-integration}

## Genel Bakış {#overview}

Xec, akıcı Docker API'si üzerinden Docker Compose ile entegre olur: `$.docker().compose(file?)` isteğe bağlı bir compose dosyasına bağlı bir compose tutamacı döndürür (dosya verilmediğinde `docker compose` CLI'ının kendi keşif mekanizması geçerlidir). Tüm işlemler `docker compose` komutunu çağırır; bu nedenle CLI'ın desteklediği her şey kullanılabilir.

## Compose Tutamacı Alma {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` her Compose komutuna ortam değişkenleri uygular. Farklı değerlere sahip tutamaçlar eşzamanlı çalışabilir ve çağıran sürecin ortamı korunur.

Oluşturucu tek bir compose dosyası alır. `-f file1 -f file2` katmanları için doğrudan bir dizi kabul eden bağdaştırıcıya geçin:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Servisleri Başlatma ve Durdurma {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## Servislerde Komut Yürütme {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Etkileşimli oturumlar veya daha fazla kontrol (kullanıcı, çalışma dizini, akış) için Docker bağdaştırıcısı ile doğrudan temel konteyneri hedefleyin:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Günlükler ve Durum {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

Canlı günlük takibi için komut çıktısı üzerinde yineleme yapın:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Ölçeklendirme {#scaling}

Özel bir ölçeklendirme yöntemi yoktur — CLI biçimini kullanın:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Xec Hedefleri Üzerinden Yapılandırma {#configuration-via-xec-targets}

Compose tarafından yönetilen konteynerler sıradan Docker konteynerleridir; bu nedenle çalıştıktan sonra Xec hedefleri olarak adreslenebilirler:

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## CI/CD Örneği {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## İlgili Dokümantasyon {#related-documentation}

- [Docker Hedefine Genel Bakış](./overview.md) - Docker yürütme temelleri
- [Konteyner Yaşam Döngüsü](./container-lifecycle.md) - Konteyner yönetimi
- [Birim Yönetimi](./volume-management.md) - Birim işlemleri
- [Ağ Yapılandırması](./networking.md) - Docker ağları
