---
title: "Konsep Inti"
description: "Memahami perintah, target, hasil, dan batasan orkestrasi"
slug: "/id/docs/introduction/core-concepts"
locale: "id"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Konsep Inti {#core-concepts}

Empat konsep menghubungkan lapisan-lapisan Xec: konteks eksekusi memilih target,
perintah mendeskripsikan pekerjaan, hasil mendeskripsikan keluaran yang diamati, dan
alur kerja memutuskan apa yang harus dilakukan selanjutnya.

## Konteks eksekusi dan perintah {#execution-engine}

`$` dari `@xec-sh/core` adalah konteks eksekusi default. Memanggilnya sebagai
tagged template mengembalikan `ProcessPromise`; meng-await-nya akan menjalankannya
dan menghasilkan hasil eksekusi.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Nilai yang diinterpolasi di-escape untuk shell yang dipilih. Pertahankan agar
perintah literal tetap tepercaya. Escaping tidak dapat mengotorisasi operasi,
memvalidasi path, atau menghentikan suatu nilai menjadi opsi program target;
gunakan pembatas `--` milik program jika diperlukan.

Metode seperti `.cd()`, `.env()`, dan `.timeout()` mengonfigurasi eksekusi.
Metode-metode ini tidak menginstal alat atau menyalin file ke mesin jarak jauh.

## Target dan adapter {#targets}

Sebuah adapter mengimplementasikan eksekusi untuk satu lingkungan:

| Target | Tempat perintah berjalan | Prasyarat |
| --- | --- | --- |
| Local | Host CLI/aplikasi | Executable dan izin lokal yang sesuai |
| SSH | Host jarak jauh | Koneksi, kredensial, dan verifikasi host-key |
| Docker | Di dalam kontainer yang ada atau kontainer sementara yang diminta secara eksplisit | Daemon/CLI Docker dan kontainer atau image |
| Kubernetes | Di dalam pod | `kubectl`, konteks cluster, dan izin pod |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH menggunakan `username` di API programatik. Definisi host YAML menggunakan `user`.
Nama kontainer Docker bukanlah host Docker, dan nama pod Kubernetes bukanlah
konteks cluster. Perintah dan path sistem file milik target yang dipilih.

## Konfigurasi proyek {#configuration-system}

Konfigurasi memberi target dan tugas nama proyek yang stabil:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Jalankan `xec run runtime-version`, atau pilih profil dengan
`XEC_PROFILE=staging xec run runtime-version` di shell POSIX. Profil menggabungkan
konfigurasi; profil bukan cakupan izin yang terpisah.

Default eksekusi berada di bawah `targets.defaults`, bukan kunci `defaults` tingkat
atas. Gunakan [referensi konfigurasi](../configuration/config-file.md) untuk
urutan prioritas dan [referensi tugas](../configuration/tasks/overview.md) untuk
keterbatasan executor yang dipublikasikan.

## Hasil dan error {#error-handling}

Perintah yang berhasil menyediakan `stdout`, `stderr`, `exitCode`, dan `ok`.
Perintah biasanya me-reject saat gagal. Untuk memeriksa keluaran perintah bukan
nol yang diharapkan:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` mengembalikan stdout yang dipangkas; `.json()` mem-parse stdout sebagai
JSON. Gunakan hasil lengkap ketika spasi kosong atau stderr terpisah menjadi penting.

Batas waktu lokal atau koneksi jaringan yang tertutup tidak membuktikan apakah
efek jarak jauh telah selesai. Perlakukan ketidakpastian tersebut secara terpisah
dari kegagalan perintah yang diketahui. Mengulang observasi baca-saja dan mengulang
migrasi basis data adalah kebijakan yang berbeda.

API tugas juga melaporkan nilai keberhasilan eksplisit:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Di sini `check` harus didefinisikan oleh proyek. Menunggu `tasks.run()` saja
tidak menegaskan keberhasilan: kegagalan eksekusi dapat dikembalikan dalam hasil.

## Urutan, aliran, dan konkurensi {#parallel-execution}

Ekspresi `await` yang terpisah menetapkan urutan:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Pipe menghubungkan keluaran ke masukan perintah lain; pipe bukan tepi dependensi
untuk perintah build yang tidak terkait. Gunakan konkurensi terbatas untuk pekerjaan independen:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Untuk streaming, batas keluaran, dan backpressure, gunakan
[panduan execution-engine](../core/execution-engine/overview.md). Keluaran streaming
tidak berarti bahwa setiap batas buffering dinonaktifkan.

## Kepemilikan sumber daya {#connection-pooling}

Gunakan kembali mesin yang dikonfigurasi selama operasi yang dimilikinya. Tutup
koneksi dan sumber dayanya di dalam `finally` saat operasi berakhir. Jangan
membuang mesin bersama dari sebuah helper sementara pemanggil lain yang tidak
terkait masih menggunakannya.

Pembatalan perlu mengurai pembersihan operasi itu sendiri. Pertahankan hasil
kegagalan atau hasil tidak diketahui jika pembersihan tidak dapat dikonfirmasi;
klien yang dibatalkan bukan bukti bahwa perintah jarak jauh telah berhenti.

## Pilih lapisan alur kerja {#architecture-overview}

- **Core** menyematkan eksekusi perintah dalam aplikasi yang sudah ada.
- **Skrip** mengekspresikan aliran data, validasi, dan pembersihan dengan TypeScript.
- **Tugas YAML** menamai perintah proyek sederhana dan langkah berurutan/paralel.
- **Perintah dinamis** mengekspos CLI proyek dengan argumen, opsi, dan bantuan.
- **Pipeline/workflow/release Ops** memiliki kontrak orkestrasinya masing-masing.
- **Kit** menyediakan antarmuka terminal bersama.

Global yang disuntikkan oleh CLI adalah kemudahan untuk skrip yang dijalankan Xec.
Itu bukan global ambient dalam program yang hanya mengimpor Core. Interpolasi
tugas YAML juga berbeda dari escaping argumen tagged-template.

## Lihat juga {#see-also}

- [Arsitektur](./architecture.md): implementasi dan tanggung jawab paket.
- [Kapan menggunakan Xec](./when-to-use.md): memilih titik masuk.
- [Skrip portabel](./portable-scripts.md): batasan runtime dan shell.
- [Tugas](../configuration/tasks/overview.md): perilaku yang didukung di 0.13.0.
