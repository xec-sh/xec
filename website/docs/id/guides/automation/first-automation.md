---
sidebar_position: 1
title: "Otomatisasi Xec Pertama Anda"
description: "Ubah aturan harga katalog menjadi satu pemeriksaan yang dapat diulang bagi pengembang dan CI."
slug: "/id/docs/guides/automation/first-automation"
locale: "id"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Otomatisasi Xec Pertama Anda {#your-first-xec-automation}

Sebuah toko mengimpor harga dalam satuan sen. Nilai `12.50` akan berarti dua belas setengah sen, sehingga tim ingin menangkapnya sebelum menerbitkan katalog. Berikan satu perintah kepada pengembang dan CI, yaitu `xec run check`, yang gagal ketika menemukan data yang buruk.

## Prasyarat {#prerequisites}

Mulailah di proyek dengan Node.js 22.18 atau lebih baru, pnpm, dan [CLI yang terpasang secara lokal](../../introduction/installation.md#project-installation). Jalankan contoh-contoh ini dari direktori yang berisi `package.json`. Pastikan `pnpm exec xec --version` mencetak versi yang Anda pin.

Buat dua direktori, `test` dan `.xec`. Ketiga berkas di bawah ini membentuk pemeriksaan yang lengkap. Node menjalankan asersi dan Xec memberi tim satu tugas bernama. Tidak ada build atau layanan yang perlu dijalankan.

## Menulis pengujian katalog {#your-first-script}

### 1. Buat katalog kecil {#1-create-a-simple-script}

Simpan daftar ini sebagai `catalog.json`. Item gratis dianggap valid.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Buat data tidak valid menggagalkan pemeriksaan {#2-add-error-handling}

Buat `test/catalog.test.mjs`. Letakkan aturan harga di dalam pengujian agar dapat menjelaskan produk mana yang gagal secara tepat.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Tentukan di mana interaksi seharusnya berada {#3-make-it-interactive}

Berkas yang sama harus lulus atau gagal secara identik di terminal maupun di CI. Biarkan pengujian berjalan tanpa pengawasan. Jika seorang editor membutuhkan bantuan memilih katalog, tempatkan pilihan tersebut di [prompt Kit](../../kit/index.md) terpisah sebelum memulai pemeriksaan.

## Menggunakan berkas konfigurasi {#using-configuration-files}

### Buat `.xec/config.yaml` {#create-xecconfigyaml}

Beri pemeriksaan sebuah nama dan batas waktu. Xec menjalankan pengujian tersebut secara langsung.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Jalankan tugas yang dikonfigurasi {#use-configuration-in-scripts}

Jalankan `pnpm exec xec inspect tasks` dan cari `check`. Tinjau rencana tugas tersebut, lalu jalankan.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

Perintah pertama menampilkan rencananya. Perintah kedua menjalankan pengujian dan keluar dengan sukses untuk katalog sampel. Ubah `priceCents` milik cangkir dari `1250` menjadi `12.50` lalu jalankan perintah kedua lagi. Hasilnya adalah status keluar bukan nol. Jalankan `node --test test/catalog.test.mjs` untuk melihat asersinya secara langsung. Kembalikan ke `1250` dan ulangi pemeriksaan.

## Otomatisasi multi-lingkungan {#multi-environment-automation}

### Eksekusi lokal dan jarak jauh {#local-and-remote-execution}

Untuk CI, checkout revisi yang sama lalu jalankan `pnpm install --frozen-lockfile`. Gunakan `pnpm exec xec run check` pada langkah verifikasi di [resep GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). Resep tersebut menggunakan `ci` untuk rangkaian yang lebih besar, jadi ganti dengan nama tugas proyek ini.

Jika katalog berada di host lain, tentukan salinan mana yang harus divalidasi. `readFile` lokal membaca salinan lokal meskipun skrip tersebut juga menjalankan [perintah SSH](../../targets/ssh/overview.md).

### Otomatisasi kontainer Docker {#docker-container-automation}

Untuk pengujian kontainer, sediakan Node, berkas pengujian, dan katalog dalam tata letak direktori kerja yang sama. Jalankan pemeriksaan di dalam lingkungan tersebut. Memberikan nama kontainer saja tidak menyalin berkas atau memasang alat.

## Eksekusi paralel {#parallel-execution}

Pemeriksaan katalog independen kedua dapat ditempatkan dalam rangkaian pengujian yang sama. Tempatkan publikasi setelah setiap pemeriksaan wajib berhasil. Untuk perintah terpisah dengan prasyarat yang berbeda, gunakan [pipeline](../../ops/pipeline.md).

## Praktik terbaik {#best-practices}

### 1. Pertahankan kegagalan {#1-always-handle-errors}

Asersi yang tidak tertangkap sudah menggagalkan runner. Tangkap kesalahan hanya untuk menambahkan konteks yang berguna, lalu teruskan kembali kesalahan tersebut.

### 2. Batasi lingkungan {#2-use-environment-variables-safely}

Pengujian ini membaca data fixture publik. Ia tidak memerlukan token registri atau deployment.

### 3. Berikan umpan balik progres {#3-provide-progress-feedback}

Beri nama setiap pengujian sesuai aturan yang ditegakkannya. Sertakan pengenal produk di dalam pesan kegagalan agar editor dapat memperbaiki baris yang tepat.

### 4. Buat pengulangan aman (idempoten) {#4-make-scripts-idempotent}

Pemeriksaan tidak mengubah input. Jalankan dua kali terhadap berkas yang sama sebelum menambahkannya ke CI.

## Pola umum {#common-patterns}

### Pembersihan saat keluar {#cleanup-on-exit}

Jika pengujian berikutnya membuat salinan sementara, daftarkan pembersihan dengan test runner segera setelah salinan itu ada. Hapus hanya salinan yang dimiliki oleh pengujian tersebut.

### Eksekusi kondisional {#conditional-execution}

Tentukan apakah katalog yang hilang merupakan sebuah kesalahan. Di sini katalog bersifat wajib, sehingga pembacaan yang gagal akan menghentikan pemeriksaan.

### Templat dengan variabel {#template-with-variables}

Pertahankan nama berkas tetap hingga ada katalog kedua. Saat Anda menambahkan [parameter tugas](../../commands/built-in/run.md#task-parameters), validasi katalog yang dipilih terhadap himpunan yang diizinkan.

## Pemecahan masalah {#troubleshooting}

### Perintah tidak ditemukan {#command-not-found}

Periksa `node --version` dan `pnpm exec xec --version`. Gunakan `pnpm exec xec inspect tasks` untuk memastikan bahwa Xec menemukan `check`.

### Izin ditolak {#permission-denied}

Runner memerlukan akses baca ke kedua berkas tersebut. Periksa kepemilikan dan direktori kerjanya sebelum mengubah izin.

### Men-debug skrip {#debugging-scripts}

Jalankan pengujian Node secara langsung dari root proyek. Jika lulus di sana, bandingkan pratinjau tugas dengan perintah yang baru saja Anda jalankan.

## Ringkasan {#summary}

Pengujian memiliki satu aturan bisnis. Tugas memberinya nama yang stabil dan batas waktu. CI menjalankan pemeriksaan yang sama terhadap revisi yang hendak dikirimkan.

## Langkah selanjutnya {#next-steps}

- [Tambahkan perintah proyek bertipe menggunakan pemeriksaan Ops yang ada](./workflow-design.md)
- [Jalankan beberapa pemeriksaan secara berurutan](./ci-cd-pipelines.md#simple-build-pipeline)
- [Pindahkan skrip npm yang sudah ada](../../migration/from-npm-scripts.md)
- [Verifikasi rilis paket](../../ops/release.md)
