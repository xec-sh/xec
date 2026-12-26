---
title: "Bermigrasi dari Skrip npm"
description: "Pindahkan pemeriksaan npm ke Xec sambil mempertahankan urutan perintah, kegagalan, dan pemanggil yang ada."
slug: "/id/docs/migration/from-npm-scripts"
locale: "id"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Bermigrasi dari Skrip npm ke Xec {#migrating-from-npm-scripts-to-xec}

## Ringkasan {#overview}

Sebuah toko memeriksa harga katalog sebelum menguji checkout. Harga yang buruk
harus menghentikan eksekusi. Pindahkan keputusan ini ke dalam satu tugas Xec
dan pertahankan kedua aturan bisnis tersebut dalam pengujian yang sudah ada.

## Mengapa bermigrasi? {#why-migrate-to-xec}

### Di mana skrip npm menjadi sulit dipelihara {#limitations-of-npm-scripts}

Misalkan `package.json` berisi skrip ini dan kedua file tersedia.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

Rantai tersebut bekerja. Masalah muncul ketika CI mengulanginya dengan flag
yang berbeda atau pengembang lain menambahkan perintah pembersihan yang
menyembunyikan status keluar.

### Apa yang ditambahkan Xec {#xec-advantages}

Sebuah tugas memberi setiap langkah nama, urutan, dan kebijakan kegagalan.
CI dan pengembang dapat memeriksa dan menjalankan tugas tersebut dari root
proyek yang sama.

## Pilih strategi migrasi {#migration-strategies}

### Pertahankan pemanggil yang ada {#strategy-1-gradual-migration}

[Instal CLI secara lokal](../introduction/installation.md#project-installation)
dan commit lockfile-nya. Bandingkan perintah lama dan baru pada masukan yang
lolos maupun yang gagal. Kemudian ganti implementasi lama dengan
[alias kompatibilitas](#compatibility-bridge).

### Ubah semua pemanggil sekaligus {#strategy-2-full-migration}

Jika proyek memiliki seluruh pemanggil, perbarui CI, petunjuk pengembang, dan
tugas editor secara bersamaan. Hapus skrip lama dalam perubahan yang sama.

## Memindahkan pola umum {#common-patterns-migration}

### Satu perintah {#1-simple-commands}

Satu executable cocok dimasukkan ke field `command` milik tugas.
[Otomasi pertama Anda](../guides/automation/first-automation.md) menyertakan
pengujian katalog lengkap yang dapat Anda jalankan dari proyek kosong.

### Perintah berurutan {#2-sequential-commands}

Untuk toko tersebut, simpan kedua langkah di `.xec/config.yaml`. Defaultnya
adalah eksekusi berurutan dengan kegagalan menghentikan langkah biasa lainnya.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Gunakan CLI yang terinstal secara lokal. Pratinjau urutan langkah, lalu jalankan pengujian.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Buat satu harga katalog menjadi tidak valid. Perintah kedua harus gagal sebelum
checkout dimulai. Pulihkan harga dan pastikan kedua pengujian lolos.

### Perintah independen {#3-parallel-commands}

Untuk langkah-langkah independen, atur `parallel: true` dan `maxConcurrent` pada
tugas. Biarkan pemeriksaan toko tetap berurutan karena checkout bergantung pada
harga yang valid.

### Variabel lingkungan {#4-environment-variables}

Pindahkan pengaturan bersama ke `env` tugas. Gunakan `env` langkah untuk satu
perintah, misalnya `env: { NODE_ENV: test }`. Berikan rahasia melalui runner.

### Hook siklus hidup {#5-prepost-hooks}

Periksa `precheck` dan `postcheck` sebelum mengalihkan pemanggil. Pemanggilan Xec
secara langsung melewati hook siklus hidup npm. Pindahkan penyiapan yang diperlukan
ke langkah sebelumnya. Gunakan `alwaysRun: true` untuk pembersihan yang juga harus
berjalan setelah kegagalan. Pembersihan tersebut harus menoleransi penyiapan yang tidak lengkap.

### Perintah lintas platform {#6-cross-platform-commands}

Gunakan executable dan argumen yang sama di setiap runner yang didukung. Periksa
perintah khusus shell seperti `cp` atau `export` secara terpisah.

## Alur kerja kompleks {#complex-workflows}

### Build dan deploy {#build-and-deploy-pipeline}

Gunakan [pipeline](../ops/pipeline.md) ketika beberapa pemeriksaan bergantung pada
satu build. Verifikasi artefak yang dihasilkan sebelum deployment. Untuk paket,
ikuti [alur kerja rilis](../ops/release.md) untuk melanjutkan publikasi arsip
persis yang telah lolos verifikasi.

## Bekerja dengan monorepo {#working-with-monorepos}

Jalankan tugas dari root workspace. Jika Turbo sudah menentukan paket mana yang
harus di-build terlebih dahulu, panggil grafnya satu kali. Pertahankan urutan
dependensi tersebut di `turbo.json`.

## Daftar periksa migrasi {#migration-checklist}

### 1. Catat garis dasar {#phase-1-setup}

Catat direktori kerja, alat, masukan, keluaran, dan kode keluar.

### 2. Periksa satu perintah {#phase-2-migrate-simple-scripts}

Bandingkan kegagalan dan keberhasilan yang diketahui dengan skrip npm asli.

### 3. Periksa pengurutan {#phase-3-migrate-complex-workflows}

Gagalkan langkah awal. Pastikan pekerjaan dependen berhenti dan pembersihan berjalan.

### 4. Periksa setiap lingkungan {#phase-4-migrate-environment-specific-scripts}

Uji dari checkout bersih dengan `npm ci` dan versi Node yang sama dengan CI.

### 5. Alihkan pemanggil {#phase-5-complete-migration}

Cari pemanggilan `npm run check` yang tersisa. Pertahankan alias hanya selama
pemanggil masih membutuhkannya.

## Jembatan kompatibilitas {#compatibility-bridge}

Jika proyek lain memanggil `npm run check`, ganti skrip asli dengan alias ini
setelah memigrasikan hook apa pun.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Pertahankan perintah pengujian di dalam Xec. Memanggil `npm run check` di dalam
tugas Xec akan menyebabkan rekursi.

## Langkah selanjutnya {#advanced-features-after-migration}

### Beberapa target {#1-multi-target-deployment}

Definisikan [target](../configuration/overview.md) bernama. Verifikasi tempat
file masukan berada sebelum memindahkan perintah ke host lain.

### Eksekusi kondisional {#2-conditional-execution}

Gunakan `when` milik langkah untuk pekerjaan opsional. Biarkan pemeriksaan wajib
tanpa kondisi.

### Prompt interaktif {#3-interactive-prompts}

Gunakan [Kit](../kit/index.md) untuk mengumpulkan pilihan lokal. Terima masukan
eksplisit di CI, di mana tidak ada yang dapat menjawab prompt.

### Pelacakan progres {#4-progress-tracking}

Namai setiap langkah sesuai hasil yang dapat diamati. Pemeriksaan yang gagal
harus memberi tahu operator pengujian mana yang harus dijalankan secara langsung.

## Pemecahan masalah {#common-gotchas}

### Path {#1-path-differences}

Jika sebuah file hilang, bandingkan direktori paket asli dengan direktori tempat
Anda memanggil Xec.

### Shell {#2-shell-differences}

Jika pengutipan (quoting) mengubah argumen, gunakan
[API argumen langsung](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Lingkungan {#3-environment-variables}

Jika perintah bergantung pada `npm_package_*` atau `npm_lifecycle_event`,
berikan nilai yang diperlukan secara eksplisit. Periksa nama variabel tanpa
mencatat isinya ke log.

## Mendapatkan bantuan {#getting-help}

Gunakan `npm exec -- xec inspect tasks` untuk memeriksa penemuan dan
[referensi run](../commands/built-in/run.md) untuk memeriksa opsi.

## Ringkasan {#summary}

Migrasi selesai ketika eksekusi lokal dan CI sepakat mengenai masukan, hasil, dan
langkah-langkah yang dilewati setelah kegagalan. Keduanya menggunakan tugas yang sama.
