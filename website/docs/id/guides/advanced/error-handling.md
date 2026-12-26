---
sidebar_position: 2
title: "Penanganan Kesalahan"
description: "Mengklasifikasikan kegagalan perintah, mempertahankan hasil, dan memverifikasi pemulihan"
slug: "/id/docs/guides/advanced/error-handling"
locale: "id"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Penanganan Kesalahan {#error-handling}

## Masalah {#problem}

Sebuah perintah dapat gagal sebelum dimulai, keluar dengan galat, kehabisan waktu,
atau kehilangan koneksinya setelah mengubah status jarak jauh. Catat hasil yang
diamati dan biarkan aplikasi memutuskan operasi mana yang aman untuk diulang.

Diagnostik CLI mempertahankan penjelasan `Error.cause` bersarang dan kegagalan
paralel dari `AggregateError`. Output teks menampilkannya tanpa memerlukan mode
verbose; JSON dan YAML menyertakan array `causes`. Keduanya menggunakan
penyamaran kredensial yang sama. Referensi siklik dideduplikasi; batas 32
penyebab dilaporkan secara eksplisit ketika entri selanjutnya diabaikan.

## Prasyarat {#prerequisites}

- Xec CLI dan paket publiknya
- Promise JavaScript dan `async`/`await`
- Pemeriksaan kesehatan khusus aplikasi dan prosedur pemulihan untuk deployment

## Solusi {#solution}

### Langkah 1: Penanganan Kesalahan Dasar {#step-1-basic-error-handling}

Xec menolak kode keluar non-nol secara default. `CommandError` mengekspos hasil
perintah yang gagal. `ExecutionError.kind` juga mengklasifikasikan kegagalan
transport dan siklus hidup.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Untuk kode keluar non-nol yang memang diperkirakan, periksa hasilnya secara
eksplisit. `.nothrow()` tetap membiarkan kegagalan transport untuk menolak.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Langkah 2: Konteks dan Pengayaan Kesalahan {#step-2-error-context-and-enrichment}

Lampirkan kesalahan asli sebagai `cause`. Pertahankan konteks terstruktur terbatas
pada field yang dibutuhkan operator, seperti pengidentifikasi operasi dan target.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

Penyebabnya mempertahankan tipe kesalahan Xec dan hasil yang diklasifikasikan.
Hindari melakukan serialisasi seluruh konfigurasi atau environment, yang dapat
menyertakan kredensial.

### Langkah 3: Penanganan Kesalahan Eksekusi Jarak Jauh {#step-3-remote-execution-error-handling}

Gunakan batas waktu perintah itu sendiri dan helper `parallel` bersama. Hasil
mempertahankan urutan input, termasuk kesalahan yang dikembalikan sebelum
perintah dapat diselesaikan.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Kegagalan `outcome-unknown` mengharuskan pembacaan status tahan lama aplikasi
jarak jauh sebelum mengulang mutasi. Kesalahan koneksi saja tidak dapat
memastikan apakah operasi jarak jauh telah berlaku.

### Langkah 4: Pemulihan Kesalahan Bergaya Transaksi {#step-4-transaction-style-error-recovery}

Gunakan mekanisme transaksi basis data untuk operasi yang mendukungnya. Berkas
migrasi PostgreSQL berikut harus berisi SQL yang kompatibel dengan transaksi.
`ON_ERROR_STOP` membuat kesalahan SQL menggagalkan perintah dan
`--single-transaction` menjaga kedua berkas tetap dalam satu transaksi.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Operasi lintas layanan memerlukan pemulihan eksplisit. Definisikan versi
sebelumnya, prosedur pemulihannya, dan langkah verifikasi dalam kontrak
deployment aplikasi. Pertahankan kegagalan dari baik operasi yang dicoba maupun
pemulihan. Pembungkus ini menerima prosedur tersebut dari pemanggil.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Gunakan pembungkus ini hanya ketika aplikasi dapat menentukan hasil operasi yang
gagal dan mendukung pemulihan yang dideklarasikan. Simpan catatan deployment yang
tahan lama dan cadangan apa pun yang diperlukan oleh prosedur tersebut. Untuk
strategi multi-target, gunakan API deployment bersama.
[Operasi deployment](../../ops/deploy.md)

### Langkah 5: Agregasi dan Pelaporan Kesalahan {#step-5-error-aggregation-and-reporting}

Engine sudah memancarkan event perintah terstruktur. Berlangganan sekali dan
teruskan hanya field yang dibutuhkan oleh backend logging Anda.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Praktik Terbaik {#best-practices}

- Tunggu (`await`) setiap operasi dan pembersihannya sebelum mengakhiri skrip.
- Gunakan kode keluar, sinyal, dan `FailureKind` saat memutuskan cara memulihkan.
- Ulangi perintah baca-saja atau idempoten dengan kebijakan yang terbatas.
- Verifikasi status yang dipulihkan sebelum mencatat pemulihan sebagai selesai.
- Jauhkan rahasia dari field konteks dan gunakan batas penyamaran bersama.

## Kesalahan Umum {#common-pitfalls}

String perintah yang disimpan dalam variabel termasuk ke dalam `$.exec(command)`.
Interpolasi bertanda merepresentasikan sebuah argumen. Bangun perintah dinamis
dari executable tepercaya dan pisahkan argumen sedapat mungkin.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Pemecahan Masalah {#troubleshooting}

### Masalah: Mengulang Apa yang Sudah Dikatakan Kesalahan {#issue-restating-what-the-error-already-says}

Pesan kesalahan sudah mencakup kegagalan perintah dan lokasi pemanggilan. Periksa
field individual untuk mengambil keputusan dan cetak pesannya untuk diagnostik.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Masalah: Konkurensi Manual untuk Fan-Out Sederhana {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` membatasi eksekusi serta mengumpulkan hasil sukses dan gagal.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Masalah: Kesalahan Tanpa Konteks {#issue-errors-without-context}

Tangkap kesalahan pada titik masuk yang ditunggu (`await`). Operasi tingkat atas
yang ditolak harus meninggalkan status keluar gagal setelah pembersihan yang
ditunggu.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Masalah: Detail Kesalahan Hilang {#issue-lost-error-details}

Gunakan field cause standar saat menambahkan pesan tingkat operasi.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Masalah: Penanganan Timeout {#issue-timeout-handling}

Lampirkan batas waktu pada perintah agar adapter memiliki kendali atas terminasi
dan konfirmasinya. Timeout pada promise yang tidak terkait membiarkan proses
tetap berjalan.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Masalah: Kebocoran Sumber Daya {#issue-resource-leaks}

Buang (`dispose`) engine yang dimiliki di dalam `finally`. Tutup sumber daya yang
diperoleh dari API targetnya, seperti tunnel, pada cakupan tempat sumber daya
tersebut dibuat.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Panduan Terkait {#related-guides}

- [Debugging](../development/debugging.md)
- [Pengujian](../automation/testing.md)
- [Keamanan](./security.md)
