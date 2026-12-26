---
sidebar_position: 4
title: "Docker Birim Yönetimi"
description: "Xec ile Docker birimlerini ve dosya işlemlerini yönetme"
slug: "/tr/docs/targets/docker/volume-management"
locale: "tr"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Docker Birim Yönetimi {#docker-volume-management}

Adlandırılmış birim (volume) yönetimi (`create`/`remove`/`inspect`), `$.docker()` üzerinden alınan bir tutamactır. Bir birimi konteynere bağlama (bind-mount), `docker run` zamanlı bir karardır — geçici oluşturucuya veya bir hedefin yapılandırmasına aittir, halihazırda çalışan bir konteynere sonradan ekleyebileceğiniz bir şey değildir. Çalışan bir konteynere ve konteynerden dosya aktarımı birimlerle ilgisi olmayan `docker cp` işlemidir.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Adlandırılmış Birimler {#named-volumes}

```typescript
const vol = $.docker().volume('app-data');

await vol.create({
  driver: 'local',
  labels: { app: 'myapp', env: 'production' },
  driverOpts: { type: 'nfs', o: 'addr=10.0.0.1,rw', device: ':/data' },
});

console.log(await vol.exists());
console.log(await vol.inspect());   // raw `docker volume inspect` JSON
await vol.remove();                 // add `true` to force-remove even if in use
```

Alt düzey bağdaştırıcı aynı işlemlere ve ek olarak listelemeye sahiptir:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Bağlama Noktaları (Bind Mounts) {#bind-mounts}

Bağlamalar sonradan değil, konteyner oluşturulduğunda ayarlanır — Docker'ın kendisinde "çalışan bir konteynere bağlama ekle" işlemi yoktur, dolayısıyla xec'te de yoktur. Geçici bir konteyner için:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Veya düz nesne kısayoluyla (bu biçimde yalnızca `volumes`/`workdir`/`user` seçenekleri `docker run`'a ulaşır — bkz. [Genel Bakış](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Ya da hedef yapılandırmasında:

```yaml
targets:
  containers:
    app:
      container: my-app
      image: node:22-alpine
      runMode: run
      volumes:
        - app-data:/data
        - ./config:/app/config:ro
```

`volumes`, `runMode: 'exec'` (yalnızca `container` ayarlandığında, `image` olmadan varsayılan olan mod) için hiçbir etkiye sahip değildir — exec zamanında yeni bir bağlama eklenecek bir konteyner yoktur.

## Dosya Kopyalama {#copying-files}

Birim tabanlı bir dosya API'si yoktur; kopyalama `docker cp` üzerinden yürütülür:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

veya aynı üç argümanı aynı sırayla alan eşdeğer bağdaştırıcı metotları:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Her iki biçim de sahiplik, mod veya sıkıştırma seçenekleri almaz — `docker cp` de bunlara sahip değildir. Kopyaladıktan sonra sahipliği değiştirmeniz gerekiyorsa arkasına bir exec çağrısı zincirleyin:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Konteynere Akış Gönderme {#streaming-into-a-container}

Diskte zaten bir dosya olarak bulunmayan veriler için, `.with()` aracılığıyla `stdin` içine bir akış yönlendirin (özel bir `.stdin()` zincir metodu yoktur, bu nedenle genel komut seçenekleri geçersiz kılması üzerinden gider):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Temizleme (Pruning) {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## İlgili Konular {#related-topics}

- [Docker Genel Bakış](./overview.md) - Docker temelleri
- [Konteyner Yaşam Döngüsü](./container-lifecycle.md) - Konteyner yönetimi
- [Compose Entegrasyonu](./compose-integration.md) - Çoklu konteyner uygulamaları
- [Ağ Yapılandırması](./networking.md) - Ağ ayarları
