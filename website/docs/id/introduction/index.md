---
sidebar_position: 1
title: "Pengantar"
description: "Pilih Xec CLI, API eksekusi TypeScript, tugas, atau orkestrasi untuk alur kerja Anda"
slug: "/id/docs/introduction"
locale: "id"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec mengubah perintah operasional menjadi alur kerja TypeScript yang dapat digunakan kembali. Jalankan pemeriksaan lokal, periksa beberapa host SSH, eksekusi di dalam kontainer, atau berikan proyek CLI-nya sendiri. API eksekusi yang sama membawa output, status keluar, dan kesalahan di semua target tersebut; shell, izin, dan alat yang terpasang pada target tetap berpengaruh.

## Pilih titik masuk {#choose-an-entry-point}

| Tugas Anda | Gunakan | Mengapa |
| --- | --- | --- |
| Menjalankan perintah di host, kontainer, atau pod | [Perintah CLI bawaan](../commands/overview.md) | Memilih target tanpa menulis program. |
| Menggabungkan perintah dengan penguraian, kondisi, atau pembersihan | [Skrip TypeScript](./quick-start.md) | Menggunakan alur kontrol normal dan hasil eksekusi bertipe. |
| Mengeksekusi perintah di dalam aplikasi yang ada | [`@xec-sh/core`](../core/execution-engine/overview.md) | Mengimpor pustaka tanpa mengadopsi CLI. |
| Memberi repositori aksi bernama yang dapat diulang | [Tugas YAML](../configuration/tasks/overview.md) | Menyimpan perintah dan parameternya di dalam konfigurasi proyek. |
| Menyediakan opsi, bantuan, dan antarmuka operator yang terarah | [Perintah proyek dinamis](../commands/custom/creating-commands.md) | Mendaftarkan perintah di `.xec/commands/`. |
| Mengoordinasikan graf dependensi, matriks, atau rilis | [Ops](./ecosystem.md) | Menyusun mesin eksekusi melalui API orkestrasi pemiliknya. |
| Membangun aplikasi terminal | [Kit](../kit/index.md) | Menggunakan kembali prompt, progres, pemformatan, dan interaksi keyboard. |

Ini adalah lapisan yang dapat disusun bersama. Perintah proyek dapat memanggil pipeline Ops, yang langkah-langkahnya menggunakan Core. Sebuah tugas dapat memanggil alat build paket yang sudah ada. Anda tidak memerlukan implementasi terpisah untuk terminal, CI, dan agen AI.

## Mulai dengan operasi yang dapat diamati {#your-first-script}

Dalam proyek dengan `@xec-sh/core` terpasang, skrip ESM ini melaporkan revisi Git saat ini dan perubahan yang belum di-commit:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Jalankan berkas TypeScript melalui `xec run inspect.ts`, atau impor Core di dalam aplikasi TypeScript yang sudah ada. [Panduan mulai cepat](./quick-start.md) menyediakan urutan pemasangan, berkas, dan perintah secara lengkap.

## Pilih tempat perintah dijalankan {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Eksekusi Docker berjalan di dalam kontainer; eksekusi Kubernetes berjalan di dalam pod. Perintah seperti `kubectl rollout` biasanya berjalan di mesin operator dengan kredensial klusternya, bukan di dalam pod aplikasi. Lihat [target](../configuration/targets/overview.md) untuk batasan-batasan tersebut.

## Apa yang dimiliki Xec {#-architecture}

Xec memiliki kendali atas konstruksi perintah, adaptor target, dan mekanisme alur kerja yang Anda pilih untuk digunakan. Xec tidak menyimpulkan kebijakan deployment aplikasi dari perintah shell. Perintah yang berhasil dengan sendirinya tidak membuktikan layanan sudah siap, cadangan dapat dipulihkan, atau rollout dapat dibatalkan.

Pertahankan tanggung jawab pada komponen yang tepat:

- Turbo atau alat build lain dapat menangani graf dependensi paket dan cache build.
- Omnitron atau manajer layanan dapat menangani siklus hidup aplikasi yang berjalan lama.
- Sistem provisi dapat menangani status infrastruktur yang diinginkan.
- Xec dapat mengorkestrasi alat-alat ini dan membuat hasilnya terlihat melalui satu antarmuka proyek.

Untuk perubahan kritis, tentukan target, status awal yang diharapkan, pemeriksaan penerimaan, dan perilaku pemulihannya di dalam alur kerja. Rekonsiliasi hasil jarak jauh yang tidak pasti sebelum mengulangi efeknya. Tipe TypeScript dan argumen yang di-escape memang membantu; keduanya tidak menggantikan otorisasi atau verifikasi status.

## Baca dokumentasi berdasarkan tujuan {#-next-steps}

- [Pemasangan](./installation.md) dan [mulai cepat](./quick-start.md): menjalankan proyek pertama.
- [Konsep inti](./core-concepts.md): memahami eksekusi, target, dan hasil.
- [Kapan menggunakan Xec](./when-to-use.md): memilih lapisan dan batasan yang tepat.
- [Merancang alur kerja proyek](../guides/automation/workflow-design.md): berkembang dari skrip menjadi antarmuka proyek.
- [Ekosistem paket](./ecosystem.md): memilih API yang dibutuhkan aplikasi Anda.
