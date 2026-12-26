---
sidebar_position: 1
title: "Ringkasan Target Docker"
description: "Eksekusi perintah kontainer, manajemen siklus hidup, dan operasi Docker"
slug: "/id/docs/targets/docker/overview"
locale: "id"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Ringkasan Target Docker {#docker-target-overview}

Target Docker menjalankan perintah di dalam kontainer. Xec memanggil CLI `docker` lokal Anda (`packages/core/src/adapters/docker/`) — tidak ada klien Docker Engine API bawaan — dan melapisinya dengan fluent API (`$.docker()`) di atasnya untuk siklus hidup kontainer, Compose, jaringan, volume, dan image.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Konfigurasi Target {#target-configuration}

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

## Eksekusi Kontainer {#container-execution}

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

Target berbentuk objek meneruskan opsi pembuatan yang dideklarasikan ke `docker run`, termasuk lingkungan, port, jaringan, platform, penarikan image, entrypoint, dan label. `workingDir` dan `workdir` memilih direktori kontainer. Opsi khusus pembuatan yang diteruskan ke kontainer yang sudah ada akan ditolak dengan penjelasan.

## Fluent API {#the-fluent-api}

Memanggil `$.docker()` tanpa argumen mengembalikan fluent API Docker — seluruh permukaan builder, bukan sekadar pintasan exec:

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

Lihat [Siklus Hidup Kontainer](./container-lifecycle.md) untuk permukaan builder lengkap (`.ports()`, `.healthcheck()`, `.memory()`, hook siklus hidup, dan apa yang aktif pada kontainer persisten dibandingkan kontainer efemeral — keduanya tidak berbagi opsi efektif yang sama).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Referensi lengkap: [Integrasi Compose](./compose-integration.md).

## Volume dan Jaringan {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Transfer berkas masuk dan keluar kontainer dilakukan melalui `docker cp`, bukan API volume:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Detail: [Manajemen Volume](./volume-management.md), [Jaringan](./networking.md).

## Manajemen Image {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Konfigurasi Adaptor {#adapter-configuration}

Default adaptor Docker ditetapkan sekali, secara global, melalui `configure()` — bukan dengan membuat `new DockerAdapter()` sendiri (instans tersebut tidak akan terhubung ke `$`):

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

`defaultExecOptions.Env` adalah fallback: `.env(...)` berantai (atau bidang `env` mentah pada perintah) selalu menimpanya untuk kunci yang sama. `autoCreate` secara transparan membuat dan memulai kontainer sekali pakai saat pertama kali Anda menargetkan nama kontainer yang belum ada, dan menghapusnya pada `dispose()` jika `autoRemove` disetel.

Adaptor selalu memanggil biner `docker` lokal — adaptor ini tidak membaca `socketPath`, `host`, `port`, atau `version` dari konfigurasi ini, sehingga bidang-bidang tersebut tidak berpengaruh. Untuk menjangkau daemon jarak jauh, konfigurasikan dengan cara yang sama seperti pemanggilan `docker` lainnya (`DOCKER_HOST`, `docker context use`), bukan melalui xec.

### Event {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Ketersediaan {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Penanganan Kesalahan {#error-handling}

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

## Praktik Terbaik {#best-practices}

1. **Gunakan tag image spesifik** alih-alih `latest`
2. **Jalankan kontainer sebagai pengguna non-root**
3. **Tetapkan batas sumber daya** untuk mencegah kehabisan sumber daya (`memory()`/`cpus()` pada builder efemeral)
4. **Gunakan health check** untuk kontainer produksi (`healthcheck()` pada builder)
5. **Pertahankan kontainer tetap berjalan** dan gunakan exec untuk perintah berulang — mengeksekusi di dalam kontainer yang sudah ada melewati startup kontainer sepenuhnya, sedangkan kontainer efemeral menanggungnya pada setiap pemanggilan

## Dokumentasi Terkait {#related-documentation}

- [Siklus Hidup Kontainer](./container-lifecycle.md) - Manajemen siklus hidup terperinci
- [Integrasi Compose](./compose-integration.md) - Penggunaan Docker Compose
- [Manajemen Volume](./volume-management.md) - Operasi volume
- [Jaringan](./networking.md) - Jaringan Docker
- [API Adaptor Docker](../../core/execution-engine/adapters/docker-adapter.md) - Referensi API
