---
sidebar_position: 3
title: "Otomatisasi Deployment"
description: "Uji coba canary Xec secara lokal, verifikasi artifak, dan uji rollback sebelum menghubungkan target deployment."
slug: "/id/docs/guides/automation/deployment"
locale: "id"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Otomatisasi Deployment {#deployment-automation}

Mulailah dengan [pemeriksaan CI](./ci-cd-pipelines.md) yang dapat direproduksi dan artifak yang
immutabel. Gunakan perintah proyek untuk memutuskan target mana yang boleh berubah, cara
memverifikasi hasilnya, dan kapan harus berhenti. Latih jalur kegagalan sebelum memberi
perintah tersebut akses ke lingkungan bersama.

## Ikhtisar {#overview}

Tugas di `.xec/config.yaml` dapat memanggil alat deployment yang sudah ada secara langsung.
Ketika proyek memerlukan opsi dan pemulihan per target, letakkan implementasinya
di `.xec/commands/` dan gunakan [`Deployer`](../../ops/deploy.md) dari
`@xec-sh/ops/deploy`. Panggil perintah tersebut secara langsung dari CI dan terminal.

`Deployer` menjadwalkan target dan menjalankan hook Anda. Target adalah string yang diteruskan
ke hook tersebut. Menyebutkan nama server tidak membuka koneksi ke sana. Hook tersebutlah yang
memilih transpor, memeriksa identitas target, dan menerapkan perubahan.

## Pola Deployment Dasar {#basic-deployment-patterns}

### Deployment Berbasis Berkas Sederhana {#simple-file-based-deployment}

Coba ini dengan `dist/index.html` yang tidak kosong dari build lokal. Contoh ini
membutuhkan `@xec-sh/cli`, `@xec-sh/ops`, dan `commander` di proyek Anda. Simpan sebagai
`.xec/commands/rehearse.ts`. Kedua target berupa berkas di dalam direktori sementara yang
baru. Perintah ini tidak pernah mengubah build Anda atau menghubungi server.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Jalankan setiap kasus dari root proyek. Pemanggilan kedua sengaja dibuat gagal.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Kasus | Target pertama | Target kedua | Proses |
| --- | --- | --- | --- |
| Build valid | Digest cocok | Digest cocok | Keluar dengan sukses |
| Salinan pertama rusak | Verifikasi gagal, `rolledBack: true` | `skipped: true` | Keluar dengan kesalahan |

Tanda terima menghitung target yang dilewati dalam `summary.failed`. Periksa `targets` untuk
membedakan pemeriksaan yang gagal dari target yang tidak pernah disentuh. Perintah proyek
mengonversi hasil yang gagal menjadi keluaran proses gagal untuk CI.

### Deployment Berbasis Git {#git-based-deployment}

Catat commit sumber bersama digest build. Untuk produksi, bandingkan
byte-nya dengan digest dari build yang disetujui sebelum penulisan apa pun. Latihan
lokal menghitung digest-nya sendiri dan hanya dapat mendeteksi kesalahan penyalinan.
Untuk rilis paket, gunakan [API rilis](../../ops/release.md).

## Deployment Tanpa Waktu Henti {#zero-downtime-deployments}

Pertahankan rilis saat ini tetap tersedia hingga kandidat lolos pemeriksaan kesiapan
yang nyata. Periksa kapasitas, kompatibilitas basis data, dan pengurasan koneksi sebelum
mengarahkan lalu lintas. Ukur kesalahan dan latensi dari luar target juga.

### Deployment Blue-Green {#blue-green-deployment}

`blue-green` dan `all-at-once` memulai target secara bersamaan. Aplikasi
tetap perlu menyiapkan lingkungan tidak aktif, memverifikasinya, dan mengalihkan
router hanya jika revisi aktif sesuai dengan yang diharapkan. Pertahankan rute
sebelumnya beserta asetnya hingga jendela rollback ditutup.

### Deployment Rolling {#rolling-deployment}

Gunakan `rolling` dengan `maxConcurrent: 1` dan `abortOnFirstFailure: true` ketika
hanya satu replika yang boleh tidak tersedia. Batas yang lebih tinggi memungkinkan pekerjaan yang
sedang berjalan selesai setelah target lain gagal.

## Deployment Kontainer {#container-deployments}

Gunakan digest gambar dalam catatan deployment. Biarkan platform mengelola penjadwalan
di dalam sebuah layanan dan gunakan Xec untuk mengurutkan lingkungan yang independen.

### Deployment Docker {#docker-deployment}

Periksa identitas gambar dan kesehatan kontainer yang berjalan. Verifikasi mount
persisten sebelum mengganti kontainer apa pun yang memiliki status.

### Deployment Docker Compose {#docker-compose-deployment}

Tinjau proyek yang diselesaikan dan layanan yang terdampak. Jauhkan volume basis data dan
jaringan bersama dari rollback aplikasi rutin.

### Deployment Kubernetes {#kubernetes-deployment}

Tunggu generasi beban kerja yang dituju menjadi siap. Pod yang sehat dari
revisi lama tidak dapat membuktikan bahwa kandidat melayani permintaan.

## Deployment Platform Cloud {#cloud-platform-deployments}

Teruskan ID revisi penyedia dari operasi deployment ke verifikasi.
Jika respons hilang, cari operasi tersebut sebelum mencoba penulisan lain.

### Deployment AWS ECS {#aws-ecs-deployment}

Identifikasi definisi tugas kandidat dan verifikasi tugasnya yang melayani secara sehat
secara terpisah dari deployment sebelumnya.

### Deployment Google Cloud Run {#google-cloud-run-deployment}

Periksa revisi kandidat dan catat alokasi lalu lintas sebelum mengubahnya.
Pulihkan alokasi yang tercatat jika rute baru gagal.

### Deployment Azure App Service {#azure-app-service-deployment}

Verifikasi slot staging dan pengaturan khusus slotnya sebelum pertukaran. Uji
titik akhir publik setelahnya dan konfirmasikan build mana yang dilayaninya.

## Strategi Deployment {#deployment-strategies}

### Deployment Canary {#canary-deployment}

`canary` menjalankan entri pertama dari `targets` sendirian. Hanya hasil yang sukses
yang memulai deployment rolling untuk sisanya. Pilih entri pertama dengan cermat.
Jika Anda memerlukan persentase lalu lintas atau jendela observasi, terapkan kebijakan
tersebut dalam hook perutean dan verifikasi Anda.

### Deployment Feature Flag {#feature-flag-deployment}

Lacak rilis dan status flag secara terpisah. Uji apakah memulihkan nilai
flag sebelumnya aman bagi data yang sudah ditulis oleh kode baru.

## Strategi Rollback {#rollback-strategies}

### Rollback Otomatis {#automated-rollback}

Jika hook suatu target gagal, Xec memanggil `rollback` yang dikonfigurasi lalu
`onError` dengan cakupan pemulihan terpisah. Rollback dapat berjalan setelah kegagalan
di `beforeDeploy`, jadi periksa apakah ada sesuatu yang berubah. Jangan pernah membatalkan deployment
yang lebih baru oleh operator lain. Target yang gagal tidak secara otomatis
membalikkan keberhasilan sebelumnya pada target lain.

`deployer.rollback()` men-deploy ulang versi baik yang diketahui melalui instans yang sama
dan memerlukan hook rollback. Riwayat versinya tersimpan di memori.
Untuk job CI berikutnya, simpan versi sebelumnya, identitas target, dan hasil
deployment di penyimpanan dengan kontrol akses. Latih pemulihan dengan pemeriksaan kompatibilitas
data nyata sebelum mengaktifkan rollback otomatis.

## Konfigurasi Deployment {#deployment-configuration}

### Konfigurasi Berbasis Lingkungan {#environment-based-config}

Selesaikan nama lingkungan yang telah ditinjau menjadi daftar target yang diizinkan. Simpan rahasia
di lingkungan deployment. Atur `timeout` per target dalam milidetik
dan teruskan `signal` milik hook ke operasi yang mendukung pembatalan.

## Praktik Terbaik {#best-practices}

### 1. Pemeriksaan Pra-Deployment {#1-pre-deployment-checks}

Periksa identitas yang dituju, digest artifak, revisi saat ini, kapasitas,
dan jalur pemulihan sebelum perubahan pertama. Gagalkan jika target tidak dikenal.

### 2. Notifikasi Deployment {#2-deployment-notifications}

Beri tahu pemilik menggunakan hasil yang tercatat. Laporkan kegagalan deployment,
kegagalan rollback, dan kegagalan notifikasi secara terpisah.

### 3. Pencatatan Log Deployment {#3-deployment-logging}

Simpan versi, target, durasi, dan hasilnya. Latihan ini mencetak seluruh
hasil lokal. Untuk produksi, redaksi kesalahan dan kredensial sebelum
menerbitkan laporan apa pun.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

| Observasi | Pemeriksaan |
| --- | --- |
| Setiap target langsung lolos | Tanpa `verify` atau `healthCheck`, pemeriksaan kesehatan bawaan berhasil. |
| Probe yang dikonfigurasi tidak pernah berjalan | `verify` kustom menggantikan pemeriksaan bawaan. Panggil `await ctx.healthCheck()` di hook tersebut untuk menyertakannya. |
| Rollout terdistribusi gagal sebagian | Periksa setiap target, termasuk `skipped`, `rollbackError`, dan `handlerError`. Rekonsiliasi status aktif sebelum mencoba ulang. |
| Permintaan yang kehabisan waktu mungkin telah mengubah target | Baca revisi aktif dan status operasi. Hindari percobaan ulang secara membabi buta. |

## Langkah Selanjutnya {#next-steps}

Lihat [perintah kustom](../../commands/custom/creating-commands.md) untuk pendaftaran
perintah dan [otomatisasi pengujian](./testing.md) untuk menguji jalur kegagalan.

## Ringkasan {#summary}

Gunakan perintah yang sama untuk melatih keberhasilan maupun kegagalan. Sebelum produksi,
ganti operasi berkas sementara dengan mekanisme deployment yang terverifikasi
dan buktikan bahwa kandidat yang gagal tetap menyisakan rilis yang berfungsi.
