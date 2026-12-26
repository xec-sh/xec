---
title: "Eksekusi Paralel"
description: "Menjalankan perintah secara bersamaan di berbagai lingkungan"
slug: "/id/docs/core/execution-engine/performance/parallel-execution"
locale: "id"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Eksekusi Paralel {#parallel-execution}

Jalankan perintah secara bersamaan di berbagai lingkungan, memaksimalkan throughput dan mengurangi total waktu eksekusi.

## Ikhtisar {#overview}

Eksekusi paralel (`packages/core/src/utils/parallel.ts`) menyediakan:

- **Eksekusi perintah bersamaan** di berbagai lingkungan
- **Pembatasan konkurensi** untuk mencegah kehabisan sumber daya
- **Agregasi hasil** beserta penanganan kesalahan
- **Pelacakan progres** untuk operasi yang berjalan lama

## API Sebenarnya {#the-real-api}

`parallel(commands, options)` menjalankan perintah lazy dengan batas konkurensi dan mengembalikan `results`, `succeeded`, `failed` yang berurutan, serta `duration` yang telah berlalu. Hasil yang menerima sinyal atau bernilai bukan nol masuk ke `failed`, termasuk ketika `.nothrow()` diaktifkan. Perintah yang ditolak (rejected) masuk ke `failed` sebagai error.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` menawarkan `all`, `settled`, `race`, `map`, `filter`, `some`, dan `every`. Callback `map` dan `filter` mengembalikan sebuah perintah. `$.batch` menerima `concurrency` dan `onProgress`.

## Eksekusi Paralel Dasar {#basic-parallel-execution}

### Pola Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` adalah thenable lazy yang diterima oleh kombinator promise bawaan. `Promise.all` menolak ketika salah satu input ditolak sementara perintah lainnya dapat terus berjalan.

### Promise.allSettled untuk Ketahanan {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` dan `$.parallel.settled()` di atas memberi Anda pemisahan succeeded/failed yang sama tanpa langkah pembongkaran `Promise.allSettled`.

## Kontrol Konkurensi {#concurrency-control}

### Membatasi Paralelisme {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` harus berupa bilangan bulat aman positif atau `Infinity`; batas yang tidak valid akan ditolak sebelum eksekusi. `maxConcurrency` adalah alias-nya. Penjadwal dan batas yang sama berlaku untuk `filter` dan `some`; keduanya menunggu pekerjaan yang telah dimulai sebelum mengembalikan hasil.

`timeout` adalah batas waktu per perintah dalam milidetik (`0` menonaktifkannya). Ini digabungkan dengan sinyal pembatalan perintah yang ada dan cakupan `within()` di sekitarnya. Jaga agar input `ProcessPromise` tetap lazy sehingga penjadwal dapat menerapkan batas dan tenggat waktunya sebelum eksekusi. Perintah yang sudah dimulai secara eksplisit di tempat lain telah memiliki masa aktif berjalannya sendiri.

## Pola Map-Reduce {#map-reduce-pattern}

### Parallel Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce dengan Paralelisme {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Pelacakan Progres {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Penanganan Kesalahan dalam Paralel {#error-handling-in-parallel}

### Penanganan Kegagalan Parsial {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Fast-Fail vs Fail-Safe {#fast-fail-vs-fail-safe}

Dengan konkurensi terbatas, `stopOnError: true` menghentikan penjadwalan pekerjaan baru setelah kegagalan teramati. Perintah yang sudah dimulai tetap selesai. `stopOnError: false` adalah default dan mengumpulkan setiap hasil. Konkurensi tak terbatas mengirimkan semua perintah sebelum mengamati hasil, jadi gunakan batas terhingga ketika menghentikan pekerjaan lanjutan adalah hal yang penting.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Praktik Terbaik {#best-practices}

### Yang Harus Dilakukan ✅ {#dos-}

Biarkan perintah tetap lazy hingga pembatas menjadwalkannya. Pilih batas yang sesuai untuk sumber daya target, pertahankan identitas input-ke-hasil, dan laporkan semua kegagalan yang teramati. Gunakan dependensi tugas untuk operasi yang memerlukan pengurutan.

### Yang Harus Dihindari ❌ {#donts-}

Hindari memulai setiap perintah sebelum meneruskannya ke pembatas. Promise yang gagal tidak membatalkan operasi saudaranya. Periksa status mutasi yang telah dimulai sebelum mencoba kembali suatu batch.

## Detail Implementasi {#implementation-details}

Eksekusi paralel diimplementasikan di:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - ekspor `parallel()` mandiri yang terikat ke `$` default
- `packages/core/src/utils/retry-adapter.ts` - ekspor `retry()` mandiri dan `RetryError`

## Lihat Juga {#see-also}

- [Optimasi Performa](/id/docs/core/execution-engine/performance/optimization)
- [Penggunaan Ulang Koneksi](/id/docs/core/execution-engine/performance/connection-reuse)
- [Penanganan Kesalahan](/id/docs/core/execution-engine/features/error-handling)
- [Komposisi](/id/docs/core/execution-engine/api/composition)
