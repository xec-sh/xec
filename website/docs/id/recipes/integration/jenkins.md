---
title: "Resep Integrasi Jenkins"
description: "Gunakan tugas verifikasi Xec yang sama dalam pipeline Jenkins deklaratif dan skrip."
slug: "/id/docs/recipes/integration/jenkins"
locale: "id"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Resep Integrasi Jenkins {#jenkins-integration-recipe}

## Referensi Implementasi {#implementation-reference}

`apps/xec/src/commands/run.ts` mengimplementasikan titik masuk skrip; `packages/ops/src/pipeline/index.ts` menyediakan langkah bersama dan hasilnya.

## Ikhtisar {#overview}

Jenkins memilih agen, kredensial, dan batasan job. Gunakan
[tugas ci bersama](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
untuk memberi pengembang dan Jenkins satu daftar pemeriksaan yang sama. Pilih salah satu
gaya pipeline di bawah ini.

## Pipeline Deklaratif {#declarative-pipeline}

### Pipeline Jenkins Dasar {#basic-jenkins-pipeline}

Sediakan agen berlabel `node24` dengan Node 24 dan alat yang diperlukan.
Contoh ini menggunakan npm. Commit [pengaturan registri proyek](../../introduction/installation.md#project-installation),
dependensi `@xec-sh/cli` yang dipasangkan versinya, dan berkas kunci npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Contoh ini menggunakan langkah agen Unix. Gunakan langkah `bat` atau `powershell` milik Jenkins pada agen Windows. Lihat [sintaks pipeline Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) untuk direktif dan plugin yang terinstal.

## Pipeline Lanjutan dengan Docker {#advanced-pipeline-with-docker}

### Pipeline Docker Multi-Tahap {#multi-stage-docker-pipeline}

Gunakan agen berkemampuan Docker yang telah ditinjau ketika aplikasi benar-benar membangun atau men-deploy gambar. Simpan digest gambar dan penerimaan artifak dalam skrip deployment Xec aplikasi. Menjalankan Xec di dalam kontainer tidak secara otomatis memberikan akses aman ke daemon Docker host.

## Pipeline Skrip {#scripted-pipeline}

### Pembuatan Pipeline Dinamis {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Batasi tahap yang dipilih secara dinamis hanya pada data proyek yang telah ditinjau. Jangan menyusun kode sumber shell dari teks pull request.

## Pustaka Bersama Jenkins {#jenkins-shared-library}

### Pustaka Pipeline Xec {#xec-pipeline-library}

Simpan pemilihan agen dan pengikatan kredensial di dalam pustaka bersama. Panggil
`npx --no-install xec run ci` dari proyek yang di-checkout. Dengan begitu, mengubah
pemeriksaan cukup memerlukan satu peninjauan di repositori proyek.

## Pipeline Blue Ocean {#blue-ocean-pipeline}

### Konfigurasi Pipeline Visual {#visual-pipeline-configuration}

Beri nama tahap Jenkins berdasarkan batasan yang bermakna seperti instalasi, verifikasi, dan aktivasi. Peristiwa pipeline terstruktur Xec menjelaskan langkah-langkah di dalam suatu tahap. Penampil hanya mengubah tampilan, bukan kontrak eksekusi.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC dengan Job Xec {#jcasc-with-xec-jobs}

Kelola label agen, kredensial, dan konfigurasi job melalui Jenkins Configuration as Code serta plugin job yang terinstal. Xec tidak menyediakan skema JCasC terpisah. Validasi konfigurasi terhadap versi plugin persis pada controller tersebut.

## Manajemen Kredensial {#credentials-management}

### Menggunakan Kredensial Jenkins {#using-jenkins-credentials}

Dalam job terpisah yang terlindungi, ikat kredensial hanya saat menjalankan
[perintah proyek](../../commands/custom/creating-commands.md) yang disetujui.
Contoh ini mengasumsikan perintah `activate` yang didefinisikan proyek untuk memverifikasi
rilis staging yang telah ditinjau. Jangan pernah menjalankan job ini pada checkout tidak tepercaya.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Perintah tersebut membaca `process.env.DEPLOY_TOKEN` dan harus menjaganya agar tidak masuk ke log. Izin deployment tetap menjadi milik penyedia yang dikonfigurasi.

## Pemantauan Performa {#performance-monitoring}

### Pengumpulan Metrik Pipeline {#pipeline-metrics-collection}

Catat durasi dan status keluar tahap verifikasi. Ketika job
sudah menggunakan [pipeline Ops](../../ops/pipeline.md), hasil eksekusinya juga
menyertakan `duration`, `status`, dan rincian per langkah. Kumpulkan data ini dari
pemanggilan asli. Pertahankan hasil yang gagal meskipun pengunggahan metrik berhasil.

## Agen Jenkins dengan Xec {#jenkins-agents-with-xec}

### Konfigurasi Agen Docker {#docker-agent-configuration}

Bangun gambar agen dari base Node 24 yang telah ditinjau dan pasangkan digest-nya di Jenkins. Instal dependensi proyek dengan berkas kunci di dalam job. Jaga agar kredensial SSH, registri, dan cloud tetap berada di luar gambar.

### Agen Kubernetes {#kubernetes-agent}

Plugin Kubernetes Jenkins memiliki pod agen tersebut. Akun layanannya harus cocok dengan akses yang diperlukan job, dan batas sumber dayanya harus mencerminkan konkurensi yang dideklarasikan. Agen Kubernetes tidak secara otomatis menjadi target deployment.

## Konfigurasi Xec untuk Jenkins {#xec-configuration-for-jenkins}

Sebelum mengubah konfigurasi agen, reproduksi job dari root
repositori pada versi Node yang sama.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Jika `ci` tidak ada, periksa deklarasi tugas dan direktori kerja.

## Karakteristik Performa {#performance-characteristics}

### Performa Pipeline {#pipeline-performance}

Ukur instalasi paket, kompilasi, pengujian, dan transfer secara terpisah. Gunakan ulang artifak terverifikasi dan cache unduhan paket tanpa menyimpan kredensial atau status instalasi yang dapat berubah ke dalam cache.

### Tips Optimalisasi {#optimization-tips}

Paralelkan job verifikasi independen dalam batas kapasitas agen. Serialisasikan mutasi ke satu instalasi. Jangan menjalankan matriks Jenkins dan pool pekerja internal tanpa batas secara bersamaan di mesin yang sama.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

Verifikasi versi Node agen, instalasi berkas kunci, root proyek, dan cakupan kredensial penyedia. Jika suatu job terhenti, tunggu pembersihan yang dimiliki selesai dan periksa status tercatat target sebelum memulai ulang deployment.

## Resep Terkait {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Deployment Docker](../deployment/docker-deploy.md)

## Lihat Juga {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Perintah Run CLI](../../commands/built-in/run.md)
