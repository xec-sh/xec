---
title: "Integrasi GitHub Actions"
description: "Menyiapkan proyek Xec terkunci pada runner GitHub dan memanggil tugas verifikasi yang sama dengan yang digunakan secara lokal."
slug: "/id/docs/recipes/integration/github-actions"
locale: "id"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Integrasi GitHub Actions {#github-actions-integration}

## Masalah {#problem}

Pengujian yang ditambahkan ke perintah lokal pengembang dapat hilang dari CI jika alur
kerja memelihara daftar pemeriksaan kedua. Berikan job satu titik masuk proyek tunggal
dan simpan penyiapan runner di GitHub Actions.

## Solusi {#solution}

Gunakan `.xec/config.yaml` yang di-commit untuk pemeriksaan dan dependensi pengembangan
yang terkunci pada `@xec-sh/cli`. Pull request kemudian dapat menjalankan kode yang sama
dengan akses repositori hanya-baca dan tanpa kredensial publikasi.

## Contoh Cepat {#quick-example}

Mulai dengan [tugas `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).
Setelah checkout dan instalasi terbekukan (frozen install), panggil tugas tersebut dalam satu langkah.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` adalah nama tugas proyek. Di repositori dengan perintah verifikasi
bertipe, gunakan antarmuka yang dideklarasikannya sebagai gantinya. Sebagai contoh, repositori Xec
menggunakan `pnpm exec xec verify --ci` untuk pemeriksaan otomatisasinya.

## Resep GitHub Actions Lengkap {#complete-github-actions-recipes}

### Penyiapan Aksi Xec {#xec-action-setup}

[Aksi setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm)
berjalan dengan modul bawaan Node sebelum Xec diinstal. Aksi ini membaca versi tepat
`packageManager` dari `package.json` proyek yang di-checkout dan
memerlukan entri yang cocok pada dokumen pertama `pnpm-lock.yaml`. Platform dan arsitektur
runner memilih arsip `@pnpm/exe.*`. Aksi ini
mengunduhnya secara anonim dari `https://registry.omnitron.dev/`,
memverifikasi SHA-512 sebelum ekstraksi, dan memeriksa versi executable-nya.

Jalankan `actions/setup-node` terlebih dahulu. Hilangkan kredensial registri dan jalankan instalasi
terbekukan pada langkah **berikutnya** sehingga melihat `PATH` baru dan konfigurasi npm yang
terisolasi. Untuk dependensi native di Linux, atur `node-gyp: 'true'`
di bawah `with` untuk menggunakan shim dan header yang dikirimkan bersama runtime Node
terpilih. Platform lain mengabaikan opsi ini.

Contoh ini menggunakan aksi dari commit Xec yang telah ditinjau. Anda dapat menggunakannya kembali
tanpa menyalin skrip apa pun ke repositori Anda. Di Xec sendiri, alur kerjanya
menggunakan `./.github/actions/setup-pnpm` untuk menguji revisi yang di-checkout.
Konfigurasikan [akses registri](../../introduction/installation.md#project-installation)
dan commit lockfile sebelum mengaktifkan alur kerja.

### Alur Kerja CI/CD Lengkap {#complete-cicd-workflow}

Simpan sebagai `.github/workflows/ci.yml` di proyek yang berisi tugas `ci`.
Job ini mencakup validasi. Simpan deployment dalam job terlindungi yang mengonsumsi
artefak terterima dari commit yang telah ditinjau.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

Contoh ini mengunci revisi aksi. Tinjau penguncian tersebut dan matriks Node
bersamaan dengan perubahan pada runtime yang didukung proyek.

### Skrip Xec untuk CI/CD {#xec-scripts-for-cicd}

Ketika tugas memerlukan opsi bertipe atau keluaran terstruktur, daftarkan perintah di
`.xec/commands/`. Biarkan perintah tersebut menangani validasi argumen, urutan langkah, batas waktu,
dan propagasi kegagalan. Periksa bantuan yang dihasilkannya sebelum menggunakannya di dalam job.
Perintah otomatisasi dapat melaporkan rencana tanpa menjalankannya jika proyek
mengimplementasikan opsi tersebut.

### Pengujian Matriks {#matrix-testing}

Setiap job matriks menginstal grafik dependensi terkunci pada runtime-nya sendiri. Dengan
`fail-fast: false`, kegagalan pada Node yang lebih lama tetap membiarkan job Node yang lebih baru selesai.
Sertakan runtime dan platform dalam nama artefak. Pertahankan satu produsen yang ditunjuk
untuk batch rilis sehingga proses yang terpisah tidak dapat mempublikasikan byte yang bersaing.

### Alur Kerja yang Dapat Digunakan Ulang {#reusable-workflows}

Bagikan penyiapan runner melalui `workflow_call` ketika beberapa proyek menggunakan
kontrak yang sama. Pertahankan perintah tetap dan teruskan input terbatas seperti
versi runtime yang didukung. Hindari menerima teks shell sembarang atau
meneruskan setiap rahasia dari pemanggil.

## Contoh Penggunaan {#usage-examples}

Dengan pnpm terkunci sudah tersedia, reproduksi job matriks yang gagal
dari checkout bersih pada versi Node yang sama.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Pratinjau membantu memeriksa urutan. Hanya pemanggilan terakhir yang menjalankan
pemeriksaan. Untuk contoh ini, `pnpm exec xec run ci:unit` mengisolasi pengujian.

## Praktik Terbaik {#best-practices}

Pisahkan publikasi berhak istimewa dari pull request. Jika publikasi
memerlukan `push` yang berhasil pada `main`, verifikasi alur kerja, event, branch,
commit, dan kesimpulannya sebelum unggahan pertama. [API rilis](../../ops/release.md) Ops
menyediakan jalur publikasi bersama untuk perintah proyek. Pengujian yang berhasil pada ref merge PR
mencakup identitas sumber yang berbeda.

## Pemecahan Masalah {#troubleshooting}

### Debugging Alur Kerja {#workflow-debugging}

| Gejala | Periksa |
| --- | --- |
| Ketidakcocokan kunci manajer paket | `packageManager` yang tepat dan dokumen YAML pertama di dalam lockfile. |
| `pnpm` hilang | Langkah bootstrap, status keluarnya, dan apakah instalasi dimulai pada langkah berikutnya. |
| `Task 'ci' not found` | Direktori checkout, `.xec/config.yaml`, dan nama tugasnya. |
| Job melaporkan berhasil setelah pengujian gagal | Penanganan kesalahan langkah, kondisi yang dilewati, dan apakah perintah meneruskan hasil gagalnya. |

### Masalah Izin {#permission-issues}

Kegagalan baca selama instalasi dependensi memerlukan pemeriksaan URL registri,
konfigurasi cakupan, dan versi yang diminta. Paket publik Xec
tersedia tanpa token penerbit. Untuk kesalahan izin artefak atau deployment,
periksa job yang terpengaruh dan lingkungan terlindungi secara terpisah.

## Topik Terkait {#related-topics}

- [Pipeline CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Perintah proyek](../../commands/custom/creating-commands.md)
- [Otomatisasi deployment](../../guides/automation/deployment.md)
