---
sidebar_position: 3
sidebar_label: "Filosofi"
title: "Filosofi & Prinsip Desain"
description: "Tentukan apa yang masuk ke dalam pengujian, task, atau perintah serta cara menangani kegagalan eksekusi."
slug: "/id/docs/introduction/philosophy"
locale: "id"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Filosofi & Prinsip Desain {#philosophy--design-principles}

Sebuah toko menerima sampel gratis tetapi menolak pecahan sen. Di mana aturan itu seharusnya berada? Letakkan di pengujian katalog. Berikan pengujian tersebut nama yang stabil dengan sebuah task Xec. Pengembang dan CI kini dapat menjalankan `xec run check` tanpa mengimplementasikan ulang aturannya.

## Filosofi inti {#core-philosophy}

### Tulis sekali, jalankan di mana saja {#write-once-execute-anywhere}

Xec memberi perintah lokal, SSH, Docker, dan Kubernetes satu API eksekusi yang sama. Target tetap menentukan program, file, dan izin apa yang tersedia. Untuk mereproduksi hasil, bawa input dan alat yang sama ke setiap tujuan.

## Prinsip desain {#design-principles}

### 1. Mulai dari yang kecil {#1-simplicity-without-sacrifice}

Sebuah task bernama dengan satu `command` sudah cukup untuk menjalankan pengujian. Perkenalkan TypeScript ketika tindakan berikutnya bergantung pada hasilnya.

### 2. Pisahkan data dari perintah {#2-safety-by-default}

Gunakan array argumen untuk nilai seperti nama file. Periksa file mana yang boleh dipilih pemanggil sebelum meneruskannya ke program.

### 3. Komposisikan alat yang ada {#3-composability}

Biarkan test runner melaporkan asersi dan alat build mengurutkan paket. Xec mengoordinasikan operasi yang melintasi batas-batas tersebut.

### 4. Jadikan eksekusi dapat direproduksi {#4-predictable-behavior}

Commit task, pengujian, dan lockfile secara bersamaan. Dokumentasikan direktori kerja dan runtime yang diperlukan.

### 5. Jadikan langkah berikutnya jelas {#5-developer-ergonomics}

Sebutkan aturan yang gagal dan item yang terdampak. “Invalid price for mug” memberi tahu editor katalog di mana harus memeriksa.

### 6. Tambahkan kemampuan sesuai kebutuhan {#6-progressive-enhancement}

Tambahkan parameter task ketika toko mendapatkan katalog kedua. Tambahkan [perintah kustom](../commands/custom/creating-commands.md) ketika pemanggil membutuhkan flag dan teks bantuan (*help*) mereka sendiri.

### 7. Hentikan pada kegagalan wajib {#7-fail-fast-fail-clearly}

Pemeriksaan katalog yang gagal harus mencegah publikasi. Laporan opsional dapat memiliki kebijakan berbeda. Buat pilihan itu terlihat jelas di titik pemanggilan.

### 8. Bersihkan sumber daya yang dimiliki {#8-resource-management}

Daftarkan pembersihan saat Anda memperoleh sumber daya. Tutup engine yang Anda miliki setelah perintah-perintahnya selesai. Serahkan engine bersama kepada pemiliknya.

### 9. Gunakan ulang antarmuka publik {#9-extensibility}

Gunakan [Kit](../kit/index.md) untuk pemilih terminal (*terminal picker*) dan [Ops](../ops/pipeline.md) untuk langkah-langkah yang saling bergantung. Simpan pilihan khusus proyek di dalam proyek.

### 10. Ukur sebelum menambahkan konkurensi {#10-performance-consciousness}

Catat waktu pemeriksaan individual. Jalankan pemeriksaan independen secara bersamaan hanya jika keduanya memiliki memori yang cukup dan jalur output yang terpisah.

## Cara Xec {#the-xec-way}

### Pilih eksekutabelnya {#think-in-commands-not-apis}

[Otomatisasi pertama](../guides/automation/first-automation.md) menggunakan sebuah task. Ketika aplikasi Node yang sudah ada perlu menjalankan pengujian yang sama, ia dapat memanggil Core secara langsung. Contoh mandiri ini berjalan dari root proyek dengan `@xec-sh/core` terpasang.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Susun satu operasi pada satu waktu {#compose-dont-complicate}

Contoh ini menggunakan eksekutabel Node saat ini dan file pengujian yang sama. Aturan bisnis memiliki satu implementasi tunggal.

### Ketahui nilai bawaannya {#trust-the-defaults}

Status keluar non-nol menolak (*reject*) perintah secara bawaan. Biarkan penolakan itu merambat ketika pemanggil mensyaratkan keberhasilan.

### Tangani keluaran yang diharapkan {#handle-errors-explicitly}

Jika suatu alat mendokumentasikan status non-nol sebagai jawaban yang diharapkan, gunakan `.nothrow()` dan periksa hasilnya. Tangani kegagalan lain secara terpisah. Lihat [penanganan error](../core/execution-engine/features/error-handling.md).

### Periksa tipe dan perilaku {#leverage-type-safety}

TypeScript dapat memeriksa opsi yang Anda teruskan ke Core. Jalankan perintah terhadap kegagalan yang diketahui untuk menguji kebijakan yang Anda bangun di sekitarnya.

## Kesalahan umum {#anti-patterns-to-avoid}

### Memberi dua alat pekerjaan yang sama {#dont-fight-the-abstraction}

Jika CI mengulang perintah yang ada di dalam task, perbaikan lokal dapat membuat CI tertinggal. Buat CI memanggil task tersebut secara langsung.

### Menghilangkan kegagalan {#dont-ignore-errors}

Blok `catch` yang hanya mencatat log dan melakukan `return` dapat membiarkan rilis berlanjut setelah pemeriksaan gagal. Pertahankan kegagalan saat menambahkan konteks.

### Memulai pembersihan terlalu cepat {#dont-assume-synchronous-behavior}

Promise yang ditolak dapat meninggalkan pekerjaan lain masih berjalan. Tunggu setiap penulis selesai sebelum menghapus ruang kerjanya.

### Mempercayai input sembarangan {#dont-bypass-security-features}

Sebuah program dapat memperlakukan nama file yang diawali `-` sebagai opsi meskipun tidak ada shell yang berjalan. Validasi input dan gunakan penanda akhir-opsi (*end-of-options marker*) jika eksekutabel mendukungnya.

## Kesimpulan {#conclusion}

Mulailah dengan [pemeriksaan yang berfungsi](../guides/automation/first-automation.md). Gunakan [panduan alur kerja](../guides/automation/workflow-design.md) untuk memutuskan kapan harus menambahkan target, grafik build, atau langkah deployment.
