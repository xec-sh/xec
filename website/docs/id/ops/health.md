---
sidebar_position: 5
sidebar_label: "Pemeriksaan Kesehatan"
title: "Kerangka Kerja Pemeriksaan Kesehatan"
description: "Pemeriksaan HTTP, TCP, perintah, dan kustom secara asinkron dengan pembatalan eksplisit"
slug: "/id/docs/ops/health"
locale: "id"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Kerangka Kerja Pemeriksaan Kesehatan {#health-check-framework}

`HealthChecker` mengevaluasi observasi yang dideklarasikan dan mengembalikan hasil untuk setiap pemeriksaan. Pemeriksaan berjalan secara bersamaan (concurrent) secara default; `run({ sequential: true })` menjalankannya sesuai urutan deklarasi.

## Penggunaan {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Jenis Pemeriksaan {#check-types}

### HTTP {#http}

`http(url, options)` membandingkan status respons dengan `status` (default 200). `contains` opsional juga memeriksa isi respons (response body). `method`, `headers`, dan `body` diteruskan ke fetch. Timeout mencakup header respons dan pembacaan body; default-nya adalah sepuluh detik.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` melaporkan apakah koneksi TCP dapat dibuat. Pemeriksaan ini tidak mengautentikasi atau memvalidasi protokol layanan. Soket ditutup sebelum pemeriksaan selesai. Timeout default-nya adalah lima detik.

### Perintah {#command}

`command(source, options)` menerima sumber shell tepercaya atau `Command` inti dengan `args` literal. Perintah menggunakan mesin eksekusi Xec asinkron yang umum. Tenggat waktu default-nya adalah sepuluh detik.

Baik `exitCode` (default nol) maupun `contains` opsional harus cocok. Status bukan nol dapat diharapkan, tetapi tidak pernah melewati predikat output. Perintah yang dibatalkan atau menerima sinyal tidak dianggap sehat. Predikat membaca output protokol persis; pesan diagnostik tetap disanitasi.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

Opsi perintah juga menerima `env`, `cwd`, dan `signal`. Utamakan vektor argumen daripada string shell yang diinterpolasi saat nilai berasal dari konfigurasi atau pengguna.

### Kustom {#custom}

Pemeriksaan kustom mengembalikan boolean, atau string yang berarti hasil sehat dengan pesan tersebut. Pemeriksaan ini menerima sinyal pembatalan opsional dari proses eksekusi. Pekerjaan asinkron kustom harus bekerja sama dengan pembatalan.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Menunggu Hingga Sehat {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

Polling menggunakan satu tenggat waktu keseluruhan, termasuk pemeriksaan aktif dan jeda percobaan ulang. Polling tidak melakukan pemeriksaan tambahan tanpa batas setelah tenggat waktu berakhir. `signal` pemanggil membatalkan polling dan perintah yang aktif. Pembatalan menolak eksekusi alih-alih menyamar sebagai observasi tidak sehat biasa.

## Struktur Laporan {#report-structure}

Laporan berisi `healthy`, `timestamp`, total `duration`, daftar `checks` yang berurutan, dan ringkasan jumlah sehat/tidak sehat. Setiap pemeriksaan memiliki `name`, `healthy`, `duration`, serta `message` atau `error` opsional. Checker yang kosong tidak memiliki observasi; deklarasikan pemeriksaan yang diwajibkan oleh kebijakan kesiapan Anda sebelum memperlakukan laporan sebagai bukti kesiapan.
