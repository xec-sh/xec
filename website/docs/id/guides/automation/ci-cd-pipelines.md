---
sidebar_position: 2
title: "Membangun Pipeline CI/CD"
description: "Jalankan satu tugas Xec secara lokal dan di CI, uji jalur kegagalannya, dan teruskan artefak terverifikasi ke deployment."
slug: "/id/docs/guides/automation/ci-cd-pipelines"
locale: "id"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Membangun Pipeline CI/CD {#building-cicd-pipelines}

Berikan kontributor dan runner CI perintah yang sama, `pnpm exec xec run ci`.
Mulailah dengan tugas berurutan. Tambahkan perintah proyek ketika Anda memerlukan
antarmuka bertipe, graf dependensi, atau laporan yang dapat dibaca mesin.

## Mengapa Xec untuk CI/CD? {#why-xec-for-cicd}

Peninjau harus dapat mereproduksi job yang gagal dari commit dan lockfile yang sama.
Repositori menentukan apa yang harus diperiksa. Penyedia CI menyediakan runner,
event, izin, dan penyimpanan artefak. Sistem build paket seperti Turbo tetap
dapat menangani pengurutan dan caching workspace.

## Struktur Pipeline Dasar {#basic-pipeline-structure}

### Pipeline Build Sederhana {#simple-build-pipeline}

Gunakan proyek Node dengan `src/index.mjs` dan `test/unit.test.mjs`. Jika Anda
baru saja menyelesaikan [pemeriksaan katalog](./first-automation.md), Anda dapat
mempertahankan tugas `check`-nya dan menggunakan `task: check` sebagai pengganti
langkah pengujian unit di bawah ini. Untuk contoh seperti yang tertulis, kedua file
diperlukan. Ikuti [instalasi proyek](../../introduction/installation.md#project-installation)
untuk menyematkan versi CLI yang dipublikasikan dan men-commit lockfile. Gabungkan
tugas-tugas berikut ke dalam `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Jalankan dari root repositori. Pada checkout baru, instal dependensi yang terkunci terlebih dahulu.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Pratinjau mendeskripsikan langkah-langkah terkonfigurasi tanpa menjalankan pengujian.
Untuk memeriksa penanganan kegagalan dalam salinan sementara, buat kesalahan sintaks
di `src/index.mjs`. Perintah harus gagal sebelum test runner dimulai. Perbaiki
kesalahan tersebut dan jalankan ulang. Untuk mengisolasi suite yang gagal, gunakan
`pnpm exec xec run ci:unit`.

### Pipeline dengan Tahapan {#pipeline-with-stages}

Langkah-langkah berjalan berurutan dan berhenti pada kegagalan yang tidak tertangani
secara default. Berikan batas waktu pada setiap tugas anak jika executable-nya
memerlukan tenggat waktu tertentu. Tetapkan anggaran terpisah untuk keseluruhan job CI.
Jika proyek Anda sudah memiliki perintah build, panggil sekali dalam tugas setelah
pemeriksaan. Untuk workspace dengan graf build, biarkan alat build-nya menyelesaikan prasyarat.

Gunakan [tugas multi-langkah](../../configuration/tasks/multi-step-tasks.md) untuk
pemeriksaan berurutan atau grup independen. Untuk dependensi antar langkah tertentu,
gunakan `Pipeline` dari `@xec-sh/ops/pipeline` di dalam perintah proyek.
[Contoh pengujian](./testing.md#test-suite-manager) menunjukkan cara menguji
kegagalan dependensi tanpa runner CI.

## Integrasi GitHub Actions {#github-actions-integration}

### GitHub Action Berbasis Xec {#xec-powered-github-action}

[Resep GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
melakukan checkout sumber, menyiapkan toolchain, menginstal dari lockfile beku,
dan menjalankan `ci`. Perubahan pada suite termasuk ke dalam tugas.

### Skrip Pipeline CI {#ci-pipeline-script}

Untuk contoh dengan opsi, repositori Xec mendaftarkan `verify` di
`.xec/commands/verify.ts`. Pada checkout Xec yang dependensinya telah terinstal,
periksa kedua rencana tersebut.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Rencana lokal memeriksa tipe proyek dan menguji perintah verifikasi serta
contoh pengantar. Rencana CI menambahkan build paket dan fixture rilis.
Jalankan salah satu rencana dengan menghapus `--dry-run`. Kedua perintah berhenti
jika gagal. `pnpm exec xec verify --audit` adalah pemeriksaan online terpisah terhadap
OSV. Pratinjau dengan `--audit --dry-run` sebelum menggunakannya di job yang dibatasi.
Opsi-opsi ini milik perintah repositori ini. Definisikan perintah Anda sendiri di bawah
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Deployment Multi-Lingkungan {#multi-environment-deployments}

### Pipeline Deployment Progresif {#progressive-deployment-pipeline}

1. Build kandidat satu kali. Catat commit sumber, toolchain, dan digest artefak.
2. Uji artefak yang sebenarnya. Simpan hasilnya bersama digest-nya.
3. Wajibkan persetujuan untuk target yang dituju dan revisi sebelumnya. Verifikasi
   digest setelah transfer dan sebelum aktivasi.
4. Periksa revisi yang melayani dan kesehatannya pada target pertama sebelum
   mengizinkan sisanya. [Latih canary yang gagal secara lokal](./deployment.md#simple-file-based-deployment).

## CI/CD Berbasis Docker {#docker-based-cicd}

### Membangun dan Menguji dalam Kontainer {#building-and-testing-in-containers}

Gunakan image build yang telah ditinjau dan workspace yang terisolasi per job.
Jalankan tugas yang sama di dalam image. Pisahkan dependensi native di seluruh OS,
arsitektur, dan versi runtime. Uji asap (smoke test) pada image akhir harus
memulai titik masuk aslinya dan memverifikasi kesiapan sebelum job mencatat digest image.

### Pipeline Deployment Kubernetes {#kubernetes-deployment-pipeline}

Berikan digest image yang diterima serta cluster, namespace, dan workload yang tepat
ke job deployment yang dilindungi. Biarkan controller cluster melakukan rollout.
Amati generasi yang diminta dan replika yang siap sebelum menandai job berhasil.
Jauhkan kredensial deployment dari job pull-request.

## Fitur Pipeline Lanjutan {#advanced-pipeline-features}

### Eksekusi Kondisional {#conditional-execution}

Di `Pipeline`, `condition` bernilai salah menghasilkan langkah yang dilewati namun
berhasil. Langkah hilir tetap dapat berjalan. Prasyarat yang gagal biasanya melewatkan
dependennya dengan `success: false`. Bila persetujuan bersifat wajib, syaratkan bukti
positif sebelum tindakan deployment. Pemeriksaan yang dilewati tidak dapat memberikannya.

### Pengujian Matriks {#matrix-testing}

Gunakan matriks penyedia untuk menyediakan versi Node atau sistem operasi yang berbeda.
Gunakan `matrix` Pipeline untuk kombinasi input yang dapat berbagi satu runner.
Varian berjalan secara berurutan di dalam grup langkahnya. Opsi `concurrency`
membatasi grup yang berjalan bersamaan.

### Pemantauan Pipeline {#pipeline-monitoring}

`Pipeline.run` menerima observer `onEvent` untuk `step-start`, `step-output`,
dan `step-complete`. Jauhkan keluaran sensitif dari log. Observer yang gagal
dapat me-reject eksekusi. Untuk hasil yang dikembalikan, periksa `success`, `status`,
dan masing-masing langkah sebelum menerima artefak.

## Integrasi dengan Platform CI/CD {#integration-with-cicd-platforms}

### Integrasi GitLab CI {#gitlab-ci-integration}

Pada job dengan Node dan pnpm yang telah disematkan versinya, gunakan instalasi
beku dan `pnpm exec xec run ci` sebagai dua perintah job. Simpan laporan sementara
di direktori artefak job dan batasi variabel yang dilindungi hanya untuk deployment.

### Jenkins Pipeline {#jenkins-pipeline}

Gunakan perintah yang sama di workspace agen yang bersih. Biarkan langkah shell
meneruskan status keluar. Jika job menangkap status numerik, gagalkan stage secara
eksplisit pada nilai bukan nol. Kumpulkan laporan pada fase finalisasi job.

## Praktik Terbaik {#best-practices}

### 1. Pipeline sebagai Kode {#1-pipeline-as-code}

Tinjau tugas, perintah proyek, dan lockfile secara bersamaan. Jadikan perintah
reproduksi terpendek sebagai bagian dari keluaran job yang gagal.

### 2. Konfigurasi Lingkungan {#2-environment-configuration}

Deklarasikan versi runtime dan persyaratan layanan. Cadangkan port, direktori
sementara, dan nama basis data terpisah untuk eksekusi bersamaan.

### 3. Manajemen Rahasia {#3-secrets-management}

Gunakan pembacaan anonim untuk dependensi publik. Berikan identitas penerbit hanya
pada operasi unggah yang dilindungi. Perlakukan kode dari pull request sebagai tidak tepercaya.

### 4. Manajemen Artefak {#4-artifact-management}

Pertahankan byte yang diterima dan catatan verifikasinya di seluruh percobaan ulang.
Untuk rilis paket, gunakan [API rilis Ops](../../ops/release.md) untuk menyiapkan,
memublikasikan, dan merekonsiliasi batch yang sama. Hit cache saja tidak dapat
menetapkan penerimaan.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

| Gejala | Pemeriksaan pertama |
| --- | --- |
| Tugas tidak ditemukan | Pastikan root checkout dan nama tugas di `.xec/config.yaml`. |
| Pratinjau lolos tetapi eksekusi gagal | Periksa perintah aktual pertama, alat yang terinstal, dan fixture pengujian. |
| Pemeriksaan wajib dilewati | Periksa hasil dependensi, kondisi, dan status pembatalan. |
| Aktivasi habis waktu | Baca operasi asli dan revisi yang sedang melayani sebelum mempertimbangkan percobaan ulang. |

## Langkah Selanjutnya {#next-steps}

- [Merancang alur kerja proyek](./workflow-design.md)
- [Otomasi pengujian](./testing.md)
- [API Pipeline](../../ops/pipeline.md)

## Ringkasan {#summary}

Perintah repositori yang sama harus dapat mereproduksi kegagalan CI secara lokal.
Deployment mengambil keluaran terverifikasi dari perintah tersebut dan mencatat apa
yang mencapai setiap target.
