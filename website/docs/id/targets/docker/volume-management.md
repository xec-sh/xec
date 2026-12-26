---
sidebar_position: 4
title: "Manajemen Volume Docker"
description: "Mengelola volume Docker dan operasi berkas dengan Xec"
slug: "/id/docs/targets/docker/volume-management"
locale: "id"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Manajemen Volume Docker {#docker-volume-management}

Administrasi volume bernama (`create`/`remove`/`inspect`) adalah sebuah handle dari `$.docker()`. Melakukan bind-mount volume ke dalam kontainer adalah keputusan pada waktu `docker run` — hal itu menjadi milik builder efemeral atau konfigurasi target, bukan sesuatu yang dapat dipasang ke kontainer yang sudah berjalan. Transfer berkas ke dan dari kontainer yang sedang berjalan menggunakan `docker cp`, tidak terkait dengan volume.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Volume Bernama {#named-volumes}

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

Adaptor tingkat rendah memiliki operasi yang sama, ditambah daftar volume:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Bind Mount {#bind-mounts}

Mount diatur saat kontainer dibuat, bukan sesudahnya — Docker sendiri tidak memiliki operasi "pasang mount ke kontainer yang sedang berjalan", jadi xec juga tidak memilikinya. Untuk kontainer efemeral:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Atau, melalui bentuk ringkas objek biasa (hanya `volumes`/`workdir`/`user` yang mencapai `docker run` melalui bentuk ini — lihat [Ikhtisar](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Atau di konfigurasi target:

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

`volumes` tidak berpengaruh pada `runMode: 'exec'` (default ketika hanya `container` yang diatur, tanpa `image`) — tidak ada kontainer untuk memasang mount baru pada waktu exec.

## Menyalin Berkas {#copying-files}

Tidak ada API berkas berbasis volume; penyalinan dilakukan melalui `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

atau metode adaptor yang setara, yang menerima tiga argumen yang sama dalam urutan yang sama:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Kedua bentuk tidak menerima opsi kepemilikan, mode, atau kompresi — `docker cp` juga tidak memilikinya. Rangkaikan perintah exec lanjutan jika Anda perlu mengubah kepemilikan setelah menyalin:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Melakukan Streaming ke Kontainer {#streaming-into-a-container}

Untuk data yang belum berupa berkas di disk, salurkan stream ke `stdin` melalui `.with()` (tidak ada metode rantai `.stdin()` khusus, jadi ini dilakukan melalui penimpaan opsi perintah umum):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Pemangkasan {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Topik Terkait {#related-topics}

- [Ikhtisar Docker](./overview.md) - Dasar-dasar Docker
- [Siklus Hidup Kontainer](./container-lifecycle.md) - Manajemen kontainer
- [Integrasi Compose](./compose-integration.md) - Aplikasi multi-kontainer
- [Jaringan](./networking.md) - Konfigurasi jaringan
