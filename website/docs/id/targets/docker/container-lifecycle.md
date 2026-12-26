---
sidebar_position: 2
title: "Siklus Hidup Kontainer Docker"
description: "Mengelola siklus hidup kontainer Docker dengan Xec"
slug: "/id/docs/targets/docker/container-lifecycle"
locale: "id"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Siklus Hidup Kontainer Docker {#docker-container-lifecycle}

Dua fluent builder mencakup siklus hidup kontainer: `$.docker().container(name)` untuk kontainer yang sudah ada (atau akan ada), dan `$.docker().ephemeral(image)` untuk kontainer yang dibuat baru dari sebuah image. Keduanya berasal dari `$.docker()` tanpa argumen, dan keduanya mengimplementasikan permukaan `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` yang sama — tetapi opsi yang benar-benar dipatuhi oleh masing-masing berbeda, sebagaimana dijelaskan di bawah ini.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Kontainer Persisten {#persistent-containers}

`.container(name)` menargetkan kontainer berdasarkan nama. Setter yang benar-benar memengaruhi pemanggilan `exec`/`run` adalah `.workdir()`, `.user()`, `.env()`/`.addEnv()`, dan `.lifecycle()`:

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

`.labels()`, `.addLabel()`, `.command()`, dan `.entrypoint()` juga ada pada builder ini (diwarisi dari kelas dasar yang dibagi dengan builder ephemeral) tetapi tidak berpengaruh pada kontainer persisten — tidak ada yang membacanya di `.exec()`/`.start()`/`.stop()`. Semuanya hanya berlaku untuk `.ephemeral()`.

## Kontainer Ephemeral {#ephemeral-containers}

`.ephemeral(image)` membangun pemanggilan `docker run`. Setiap setter di bawah ini mencapai perintah yang sebenarnya:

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

`.name()` memengaruhi cara kerja `.exec()`. Jika sudah diberi nama **dan** dijalankan, `.exec()`/`.run` mengeksekusi ke dalam kontainer yang sedang berjalan tersebut, sama seperti builder persisten:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Sebelum `.start()` menetapkan nama, `.exec()` milik builder tanpa nama menjalankan `docker run --rm ... sh -c '<command>'` baru sekali pakai — satu kontainer baru per pemanggilan:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Untuk perintah berulang, panggil `.start()` satu kali. Layanan tanpa nama menerima nama yang dihasilkan secara otomatis dan tersedia melalui `.build().name`. Eksekusi dan pembersihan berikutnya mengacu pada layanan tersebut. Memanggil `.start()` pada layanan yang ada namun berhenti akan memulai identitas Docker-nya yang tercatat. Builder bernama mengharuskan targetnya sudah ada sebelum `.exec()` dapat berjalan.

`status()` melaporkan state Docker yang teramati. Builder ephemeral menurunkan `running`, `healthy`, dan `endpoints` yang dipublikasikan dari inspeksi yang sama, termasuk pemeriksaan kesehatan yang didefinisikan image dan port yang dialokasikan secara dinamis. Callback `lifecycle({ healthCheck })` opsional menyediakan kesiapan aplikasi. Pembacaan inventori yang gagal dan balasan yang formatnya rusak akan ditolak. Ketidakhadiran yang terkonfirmasi menghasilkan `info() === null` dan `isRunning() === false`.

## Menjalankan Perintah {#executing-commands}

Kedua builder mengekspos dua konvensi pemanggilan yang sama:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Menunggu Kesiapan {#waiting-for-readiness}

`.waitForReady(timeout?)` secara default bernilai 30000ms. Builder ephemeral mengamati state running dan pemeriksaan kesehatan kontainer, termasuk pemeriksaan yang diwarisi dari image-nya. Callback `healthCheck` lifecycle yang disediakan memberikan kesiapan aplikasi. Kontainer tanpa pemeriksaan kesehatan dianggap siap setelah berjalan. Builder persisten menunggu state running.

`DockerAdapter.waitForHealthy(container, timeout?)` di level yang lebih rendah bersifat lebih ketat — ia melakukan polling langsung ke `State.Health.Status` milik `docker inspect` dan hanya me-resolve pada `"healthy"`. Jika kontainer tidak memiliki `HEALTHCHECK` (yang diatur di image atau diteruskan ke `runContainer`), status kesehatan tidak pernah dilaporkan dan pemanggilan ini hanya menghabiskan waktu lalu melempar error.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Adapter di Baliknya {#the-adapter-underneath}

Pemanggilan `.exec()` bernama menggunakan `DockerAdapter`, yang dapat diakses langsung melalui `$.getAdapter('docker')`. Perintah siklus hidup menggunakan mesin eksekusi host yang dikonfigurasi dan parser identitas kontainer yang sama dengan adapter. Ini berada di level yang lebih rendah — menggunakan nama kontainer biasa dan objek opsi, tanpa chaining — tetapi memiliki beberapa hal yang tidak dimiliki builder: `getStats()`, dan pembuatan/pemulaian dua langkah alih-alih hanya `run` gabungan.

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

`getStats(container)` mengembalikan JSON hasil parsing dari `docker stats --no-stream --format json <container>` — baris datar per kontainer milik CLI (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, plus `Container`/`ID`/`Name`), yang sudah diformat sebagai string yang mudah dibaca manusia. Ini bukan bentuk bersarang `cpu_stats`/`memory_stats`/`precpu_stats` dari Docker Engine HTTP API — tidak ada perhitungan level byte yang perlu dilakukan pada hasilnya, cukup baca field-nya.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Pembuatan Otomatis dan Pembersihan {#auto-creation-and-cleanup}

Dikonfigurasi sekali melalui `configure({ adapters: { docker: { autoCreate: {...} } } })` (lihat [Konfigurasi Adapter](./overview.md#adapter-configuration)): exec pertama terhadap nama kontainer yang belum ada akan secara transparan membuat dan menjalankan satu kontainer dari `autoCreate.image`, dan `dispose()` akan menghapus setiap kontainer yang dibuat dengan cara ini jika `autoCreate.autoRemove` diatur.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Penanganan Error {#error-handling}

Penghentian atau penghapusan yang ditolak akan me-reject dan tetap menyediakan kegagalannya bagi pemanggil. `afterStop` hanya berjalan setelah penghentian yang diakui atau ketidakhadiran yang terkonfirmasi. Penghapusan menyelesaikan ID kontainer yang tidak dapat diubah sebelum mutasi dan memverifikasi ketidakhadirannya setelah itu. Penggantian dengan nama yang sama dilaporkan secara eksplisit.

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

Dalam mode exec tanpa `autoCreate`, kontainer yang tidak ada akan menolak sebelum eksekusi
perintah. `.nothrow()` hanya mengubah penanganan perintah yang selesai dengan status bukan nol;
ia tidak mengubah kegagalan resolusi target atau transport menjadi hasil sintetis.

## Penghapusan terkonfirmasi {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` menyelesaikan referensi terhadap inventori
Docker yang berhasil, menghapus ID yang tidak dapat diubah tersebut, dan mengonfirmasi ketidakhadiran sebelum
me-resolve. Kontainer yang sudah tidak ada merupakan keberhasilan yang idempoten. Daemon yang tidak tersedia
atau error izin tidak dapat ditafsirkan sebagai ketidakhadiran. Jika kontainer lain
menggantikan nama asli selama penghapusan, operasi menolak dan
membiarkan penggantinya tidak tersentuh. Pemanggil harus menyegarkan inventori mereka sebelum
mencoba ulang operasi yang berkonflik.

Pada `main`, pemeriksaan identitas hanya membaca nama kontainer dan ID lengkap. Docker dapat
menyelesaikan target sementara lapisan yang dapat ditulis (writable layer) milik kontainer lain sedang dihapus.

Untuk pematian yang teratur sebelum penghapusan, gunakan
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Kedua langkah menargetkan ID yang tidak dapat diubah yang sama. Penghentian yang gagal mencegah penghapusan.
Timeout perintah manajemen yang dikonfigurasi tetap berlaku; masa tenggang (grace period) tidak
mengizinkan perintah tanpa batas. Default-nya tetap penghapusan langsung, dengan penghapusan paksa
hanya jika argumen kedua bernilai `true`.

## Kepemilikan tahan lama selama pembatalan {#durable-ownership-during-cancellation}

Untuk eksekusi Docker sekali pakai, berikan UUID operasi yang stabil dan simpan setiap
callback `onResource(resource, signal)` sebelum kembali. Xec mendaftarkan daemon Docker
dan identitas operasi sebelum pembuatan, lalu ID kontainer yang tidak dapat diubah
sebelum eksekusi. Pemulihan menggunakan identitas yang sama melalui `inspectExecution`
dan `terminateExecution`; ia tidak mengulangi perintah asli.

**Perubahan sumber yang belum dirilis:** ketika Docker membuat kontainer tetapi balasannya
hilang, Xec juga menunggu pendaftaran ID yang dipulihkan sebelum menghapus kontainer yang
belum dijalankan. Penulisan identitas setelah pembuatan menggunakan sinyal pemulihan terbatas
terpisah, sehingga pembatalan perintah tidak menghapus bukti yang
diperlukan untuk memverifikasi pembersihan. Patuhi sinyal callback tersebut alih-alih menggantinya
dengan sinyal perintah yang dibatalkan.

Jika penulisan identitas gagal atau melebihi tenggat waktunya, eksekusi tetap menjadi
hasil yang tidak diketahui dan kontainer yang belum dijalankan dipertahankan untuk rekonsiliasi.
Kontainer tersebut tidak dijalankan maupun dihapus secara diam-diam. Inventori kosong tanpa ID
yang tercatat sebelumnya tetap tidak dapat membuktikan bahwa permintaan pembuatan yang tertunda tidak akan
pernah selesai. Perubahan ini mencegah hilangnya tanda terima identitas baru; perubahan ini tidak dapat
merekonstruksi bukti yang hilang dari tanda terima yang dibuat oleh rilis yang lebih lama.

## Topik Terkait {#related-topics}

- [Ringkasan Docker](./overview.md) - Dasar-dasar target Docker
- [Integrasi Compose](./compose-integration.md) - Dukungan Docker Compose
- [Manajemen Volume](./volume-management.md) - Mengelola volume
- [Jaringan](./networking.md) - Jaringan kontainer
