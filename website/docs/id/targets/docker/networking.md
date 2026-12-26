---
sidebar_position: 3
title: "Jaringan Docker"
description: "Konfigurasi dan manajemen jaringan kontainer dengan Xec"
slug: "/id/docs/targets/docker/networking"
locale: "id"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Jaringan Docker {#docker-networking}

Penerbitan port dan keanggotaan jaringan sama-sama merupakan urusan waktu `docker run`, sehingga keduanya berada pada builder kontainer ephemeral, bukan pada shorthand exec/run `$.docker({...})` biasa. Administrasi jaringan itu sendiri (`create`/`connect`/`disconnect`/`inspect`) adalah handle tersendiri dari `$.docker()`.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().network('app-network').create({ driver: 'bridge' });

await $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .network('app-network')
  .ports(['80:80'])
  .start();
```

## Port {#ports}

Hanya builder ephemeral yang menerbitkan port:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` menambahkan string mentah langsung ke `-p`, sehingga apa pun yang diterima flag `docker run -p` dapat digunakan, termasuk rentang port (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` adalah metode bantu bertipe untuk kasus pemetaan tunggal yang umum.

Shorthand objek biasa tidak memiliki padanan — `$.docker({ image: 'nginx', ports: [...] })` menerima `ports` di tingkat tipe (`DockerEphemeralOptions`), tetapi metode engine tersebut tidak pernah meneruskannya ke `docker run`. Gunakan builder ephemeral untuk apa pun di luar `image`/`volumes`/`workdir`/`user`.

## Membuat dan Mengelola Jaringan {#creating-and-managing-networks}

```typescript
const network = $.docker().network('app-network');

await network.create({
  driver: 'bridge',        // 'bridge' | 'host' | 'overlay' | 'macvlan' | 'none'
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1',
  ipRange: '172.20.1.0/24',
  attachable: true,
  internal: false,
  labels: { app: 'myapp' },
});

await network.connect('my-app', { alias: ['app', 'web'] });  // note: `alias`, singular field, array value
await network.connect('my-app', { ip: '172.20.0.5' });
await network.disconnect('my-app');
await network.disconnect('my-app', true);  // force

console.log(await network.inspect());      // raw `docker network inspect` JSON
console.log(await network.exists());
await network.remove();
```

Adapter tingkat lebih rendah memiliki operasi create/remove/list yang sama, tanpa `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` bersifat idempoten — metode ini memeriksa `listNetworks()` terlebih dahulu dan kembali dengan tenang jika namanya sudah ada, serta menelan error "already exists" dari daemon apabila lolos melalui race condition.

## Menghubungkan Kontainer yang Ada ke Jaringan Lain {#connecting-an-existing-container-to-another-network}

Kontainer ephemeral atau persisten hanya bergabung ke jaringan yang diberikan saat `docker run` (atau tidak ada selain bridge default untuk `docker exec` pada sesuatu yang sudah berjalan). Untuk menambahkan kontainer yang sedang berjalan ke jaringan lain setelahnya, gunakan `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Memeriksa Status Jaringan Kontainer {#inspecting-a-containers-network-state}

`.info()` pada salah satu builder siklus hidup mengembalikan `ip` (alamat jaringan default) dan `networks` (nama setiap jaringan tempat kontainer berada):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Topik Terkait {#related-topics}

- [Ringkasan Docker](./overview.md) - Dasar-dasar Docker
- [Siklus Hidup Kontainer](./container-lifecycle.md) - Manajemen kontainer
- [Integrasi Compose](./compose-integration.md) - Jaringan multi-kontainer
- [Manajemen Volume](./volume-management.md) - Persistensi data
