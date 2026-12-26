---
sidebar_position: 4
title: "Otomatisasi Pengujian"
description: "Jalankan pengujian terfokus melalui tugas Xec dan verifikasi bahwa prasyarat yang gagal memblokir tindakan berikutnya."
slug: "/id/docs/guides/automation/testing"
locale: "id"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Otomatisasi Pengujian {#test-automation}

Perintah pengujian yang berguna memungkinkan Anda mereproduksi kegagalan secara lokal dan memberi tahu CI kapan harus berhenti. Uji juga otomatisasi itu sendiri. Secara khusus, pemeriksaan yang gagal harus mencegah tindakan yang bergantung padanya berjalan.

## Ringkasan {#overview}

Pilih antarmuka terkecil yang sesuai dengan suite pengujian.

| Kebutuhan | Pemilik |
| --- | --- |
| Asersi, fixture, snapshot, dan laporan pengujian | Test runner yang ada |
| Perintah bernama atau pemeriksaan berurutan | Tugas di `.xec/config.yaml` |
| Opsi, rencana yang dapat dibaca mesin, atau graf dependensi | Perintah proyek di `.xec/commands/` menggunakan Ops |
| Versi runtime, kontainer layanan, dan retensi laporan | Penyedia CI |

## Otomatisasi Pengujian Unit {#unit-testing-automation}

### Runner Pengujian Dasar {#basic-test-runner}

[Contoh CI](./ci-cd-pipelines.md#simple-build-pipeline) mendefinisikan `ci:unit` dan tugas `ci` yang memuatnya. Pada proyek yang sudah menginstal CLI terpublikasi, jalankan suite terkecil yang gagal terlebih dahulu, lalu uji jalur lengkapnya.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Jika sebuah paket sudah mendefinisikan perintah pengujian unitnya sendiri, arahkan tugas ke perintah tersebut. Simpan konfigurasi test runner dan pemilihan file di satu tempat.

### Manajer Suite Pengujian {#test-suite-manager}

Untuk graf dependensi, uji hasil kegagalan yang dapat diamati. Dengan `@xec-sh/ops` di dependensi pengembangan proyek, simpan kode berikut sebagai `.xec/tests/gate.test.mjs`. Skrip ini meluncurkan proses Node nyata yang keluar dengan kode 7 dan memeriksa bahwa fungsi dependen tidak pernah berjalan.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Tambahkan tugas ke pemetaan `tasks` yang ada di `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

Pengujian lulus ketika pipeline bagian dalam gagal dengan cara yang diharapkan. Hapus `dependsOn` pada salinan sementara dan pastikan pengujian mendeteksi kesalahan tersebut. Pulihkan kembali sebelum menambahkan `- task: test:automation` ke langkah-langkah `ci`. Untuk pemeriksaan produksi, teruskan hasil pipeline yang gagal ke pemanggil. [API Pipeline](../../ops/pipeline.md) juga mendokumentasikan pembatalan dan observer.

## Pengujian Integrasi {#integration-testing}

### Pengujian API {#api-testing}

Jalankan instans sementara pada port yang unik. Tunggu identitas dan kesiapan layanan yang diharapkan dengan batas waktu. Uji permintaan publik, verifikasi responsnya, dan periksa efek yang tersimpan melalui permintaan kedua. Port yang menerima koneksi hanya membuktikan bahwa ada sesuatu yang sedang mendengarkan.

### Pengujian Database {#database-testing}

Berikan setiap worker database atau skema yang dimilikinya sendiri. Jalankan migrasi nyata dan uji transaksi melalui driver yang sama dengan yang digunakan oleh aplikasi. Untuk penulisan yang diulang, pastikan jumlah baris dan nilai akhirnya sesuai. Catat database yang hilang sebagai persyaratan yang belum terpenuhi saat job menjanjikan cakupan integrasi.

## Pengujian End-to-End {#end-to-end-testing}

### Pengujian Browser dengan Playwright {#browser-testing-with-playwright}

Bangun sekali, periksa rute yang dihasilkan, dan sajikan output yang sama tersebut ke browser. Uji URL langsung, muat ulang halaman, navigasi klien, dan fokus keyboard. Sertakan pemeriksaan sebelum hidrasi jika produk menjanjikan konten yang dirender server.

Tugas `docs:build` repositori Xec menjalankan Lumen dan pemeriksaan rute. Alur kerja situs webnya kemudian menjalankan contoh CLI yang terdokumentasi dan suite browser. Job browser menyediakan Chromium secara eksplisit. Simpan trace untuk kegagalan dan hapus kredensial serta data pribadi sebelum membagikannya.

### Pengujian Mobile {#mobile-testing}

Uji viewport kecil dengan input sentuh dan navigasi keyboard. Sertakan menu terbuka, perubahan rute, dan kembali ke halaman sebelumnya. Lacak cakupan perangkat fisik secara terpisah dari emulasi browser.

## Pengujian Performa {#performance-testing}

### Pengujian Beban {#load-testing}

Pertahankan artefak, mesin, set data, dan campuran permintaan tetap sama. Ukur baseline, panaskan layanan, lalu jalankan beban kerja yang sama pada kandidat. Pisahkan sampel dingin dan hangat. Laporkan jumlah sampel, tingkat kesalahan, throughput, dan persentil latensi secara bersamaan.

### Pengujian Stres {#stress-testing}

Gunakan lingkungan terisolasi dan tentukan kondisi berhenti sebelum meningkatkan konkurensi. Periksa bagaimana layanan pulih ketika lalu lintas kembali normal. Catat penggunaan sumber daya dan permintaan yang tidak selesai agar throughput yang lebih rendah tidak terlihat seperti peningkatan latensi.

## Pengujian Keamanan {#security-testing}

### Pemindaian Kerentanan {#vulnerability-scanning}

Jalankan audit dependensi proyek terhadap graf yang terkunci. Pastikan laporan audit tetap terikat pada digest lockfile-nya. Catat data penasihat keamanan yang tidak tersedia sebagai pemeriksaan yang tidak lengkap. Pengujian untuk akses yang ditolak harus memverifikasi bahwa catatan yang dilindungi tetap tidak berubah selain memeriksa responsnya.

## Manajemen Data Pengujian {#test-data-management}

### Generator Data Pengujian {#test-data-generator}

Simpan data sintetis dalam fixture runner. Catat seed dan pengenal worker pada setiap kegagalan. Jika pengujian perlu memajukan waktu, injeksikan clock atau gunakan kontrol waktu milik runner. Pertahankan clock nyata untuk pengujian batas waktu dan pembatalan.

## Pengujian Berkelanjutan {#continuous-testing}

### Pengujian Mode Watch {#watch-mode-testing}

Ekspos tugas lokal terpisah untuk perintah watch milik test runner. CI memerlukan pemanggilan yang terbatas dengan batas waktu. Proses watch yang sudah mencetak hasil lulus tetap memegang sumber daya sampai proses tersebut keluar.

### Analisis Dampak Pengujian {#test-impact-analysis}

Gunakan graf dependensi alat ruang kerja untuk paket yang terdampak. Sertakan dependen dari antarmuka publik yang berubah. Perubahan lockfile, konfigurasi bersama, atau otomatisasi dapat memengaruhi beberapa paket, jadi jalankan suite yang lebih luas jika himpunan yang terdampak tidak pasti.

## Pelaporan Pengujian {#test-reporting}

### Pelapor Pengujian Komprehensif {#comprehensive-test-reporter}

Simpan laporan test runner untuk detail asersi dan gunakan hasil pipeline untuk menjelaskan tahap mana saja yang berjalan.

| Bidang | Interpretasi |
| --- | --- |
| `status` | Keseluruhan `success`, `failed`, atau `cancelled`. |
| `steps[].skipped` | Periksa kondisi atau prasyarat yang gagal. Langkah yang dilewati tidak memberikan bukti kelulusan pengujian. |
| `steps[].continued` | Langkah yang gagal diizinkan untuk berlanjut. Tinjau sebelum menerima hasilnya. |
| `steps[].outputTruncated` | Output yang disimpan bersifat parsial. Simpan laporan runner yang sesuai. |

## Praktik Terbaik {#best-practices}

### 1. Isolasi Pengujian {#1-test-isolation}

Buat sumber daya per eksekusi dan daftarkan pembersihan segera setelah kepemilikan diketahui. Tutup klien sebelum menghentikan layanannya. Tampilkan kegagalan pembersihan bersama kegagalan pengujian awal.

### 2. Manajemen Pengujian Flaky {#2-flaky-test-management}

Simpan kegagalan pertama, seed-nya, dan input persisnya. Ulangi pemeriksaan kesiapan baca-saja dalam batas waktunya. Untuk penulisan dengan respons yang hilang, rekonsiliasikan operasi awal sebelum mengirimkan permintaan lain.

### 3. Paralelisasi Pengujian {#3-test-parallelization}

Anggarkan worker di seluruh lapisan. Dua job CI yang menjalankan tiga suite dengan masing-masing empat worker dapat menggunakan 24 worker. Tetapkan batas di tempat kerja dijadwalkan dan ukur koneksi database, memori, serta persaingan disk.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

| Gejala | Diagnostik |
| --- | --- |
| Tindakan dependen berjalan setelah kegagalan | Periksa nama `dependsOn` dan pengaturan `continueOnError` apa pun. |
| Tugas menggantung setelah pengujian lulus | Periksa mode watch, soket terbuka, dan hook teardown. |
| Fungsi berbatas waktu tetap berjalan | Teruskan `ctx.signal` ke operasi yang ditunggu dan tunggu pembersihannya. Langkah fungsi memerlukan kerja sama. |
| Browser lulus terhadap output lama | Periksa direktori yang disajikan dan revisi dari langkah build. |

## Langkah Selanjutnya {#next-steps}

- [Menguji perintah proyek](../../commands/custom/command-testing.md)
- [Integrasi GitHub Actions](../../recipes/integration/github-actions.md)
- [Melatih simulasi kegagalan deployment](./deployment.md#simple-file-based-deployment)

## Ringkasan {#summary}

Laporan pengujian yang berguna mengidentifikasi asersi yang gagal, pekerjaan yang dilewati, dan sumber daya yang masih memerlukan pembersihan. Uji jalur pelaporan tersebut sebelum memercayainya untuk menjadi gerbang deployment.
