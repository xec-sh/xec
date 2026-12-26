---
title: "Resep Integrasi GitLab CI"
description: "Menggunakan kembali tugas verifikasi Xec yang terkunci dan menjaga akses produksi di job GitLab terpisah."
slug: "/id/docs/recipes/integration/gitlab-ci"
locale: "id"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Resep Integrasi GitLab CI {#gitlab-ci-integration-recipe}

## Referensi Implementasi {#implementation-reference}

[Perintah run](../../commands/built-in/run.md) mengeksekusi tugas proyek.
Untuk dependensi eksplisit antaroperasi dalam satu job, gunakan
[Pipeline API](../../ops/pipeline.md).

## Ikhtisar {#overview}

Deklarasikan [tugas ci bersama](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
di `.xec/config.yaml`. Contoh ini menggunakan npm. Commit
[pengaturan registri proyek](../../introduction/installation.md#project-installation),
`package.json` dengan dependensi CLI yang eksak, serta `package-lock.json`. GitLab
menyediakan runner, artefak job, variabel terproteksi, dan penjadwalan.

## Konfigurasi Dasar GitLab CI {#basic-gitlab-ci-configuration}

### Pipeline Sederhana dengan Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Sematkan digest image runner yang dipilih untuk masukan CI yang tidak berubah (immutable). Validasi perubahan alur kerja dengan [alat konfigurasi CI milik GitLab](https://docs.gitlab.com/ci/yaml/).

## Konfigurasi Pipeline Lanjutan {#advanced-pipeline-configuration}

### Deployment Multi-Lingkungan {#multi-environment-deployment}

Contoh di bawah mengasumsikan adanya perintah proyek terproteksi bernama `activate`.
Daftarkan perintah ini hanya ketika penghasil artefak dapat memasok rilis yang
disetujui beserta digest-nya. Tugas verifikasi di atas hanya menjalankan pengujian
dan tidak membuat rilis.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

Perintah tersebut harus menolak bukti rilis yang hilang dan memverifikasi artefak
sebelum aktivasi. Konfigurasikan kredensial terproteksi dan lingkungan deployment
sebelum mengaktifkan job. Resource group menserialisasikan job di dalam proyek ini.

## Konfigurasi GitLab Runner {#gitlab-runner-configuration}

### Pengaturan Docker Executor {#docker-executor-setup}

Pilih image runner Node 24 yang terawat dengan alat yang dibutuhkan oleh job. Image Node tidak otomatis menyertakan Docker, kubectl, Helm, atau CLI cloud. Sediakan alat-alat tersebut melalui image runner yang telah ditinjau alih-alih memasang alat yang dapat berubah-ubah di dalam setiap skrip.

### Kubernetes Executor {#kubernetes-executor}

Runner memiliki identitas pod dan batas sumber dayanya sendiri. Berikan job hanya akses namespace yang diperlukan oleh deployment-nya. Jangan memasang soket Docker host tanpa batas atau kubeconfig cluster-admin hanya untuk menjalankan Xec.

## Manajemen Rahasia {#secret-management}

### Menggunakan Variabel GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Gunakan variabel terproteksi, tersamarkan (masked), atau berkas untuk kredensial sesuai kebutuhan; jangan mencetak nilainya atau membuang seluruh isi lingkungan proses.

### Integrasi Vault {#vault-integration}

Gunakan integrasi rahasia eksternal yang dikonfigurasi pada runner untuk mewujudkan kredensial terbatas. Xec mengonsumsi berkas atau variabel lingkungan yang dihasilkan. Pertukaran token, audiens, dan kebijakan kepercayaan menjadi bagian dari integrasi tersebut; skrip tidak boleh membuat jalur pembacaan Vault tanpa autentikasi.

## Pemantauan dan Notifikasi {#monitoring-and-notifications}

### Notifikasi Status Pipeline {#pipeline-status-notifications}

Utamakan integrasi notifikasi bawaan penyedia. Webhook kustom harus memeriksa responsnya dan menjaga agar URL tidak masuk ke log:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Jalankan ini pada fase finalisasi penyedia; jangan biarkan notifikasi yang berhasil menggantikan kegagalan job asli.

## Strategi Caching {#caching-strategies}

### Konfigurasi Caching yang Efisien {#efficient-caching-configuration}

Cache unduhan manajer paket menggunakan kunci lockfile, seperti di atas. Jauhkan kredensial dan status deployment yang dapat berubah dari cache. Cache yang dipulihkan tidak menggantikan instalasi lockfile maupun verifikasi artefak.

## Optimasi Performa {#performance-optimization}

### Eksekusi Job Paralel {#parallel-job-execution}

Gunakan job GitLab untuk OS/runtime atau shard pengujian yang independen, dan `Pipeline` Xec bersama untuk langkah-langkah di dalam satu job. Hindari mengalikan kedua tingkat konkurensi hingga melampaui kapasitas runner.

## Fitur Khusus GitLab {#gitlab-specific-features}

### Merge Request Pipeline {#merge-request-pipelines}

Jalankan verifikasi pada merge request tanpa mengekspos kredensial produksi. Pipeline merge request bukanlah otorisasi untuk men-deploy sumbernya ke lingkungan terproteksi.

### Child Pipeline Dinamis {#dynamic-child-pipelines}

Hasilkan konfigurasi anak hanya dari data repositori yang telah ditinjau dan validasi menggunakan parser GitLab. Pertahankan eksekusi tugas Xec di titik masuk skrip eksplisit milik job anak; jangan mengevaluasi konfigurasi sembarang sebagai JavaScript.

## Konfigurasi Xec untuk GitLab {#xec-configuration-for-gitlab}

Setelah memasang dengan `npm ci`, pratinjau tugas yang sama dari root proyek.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Simpan daftar pemeriksaan di dalam tugas. Job GitLab menentukan kapan tugas tersebut berjalan dan siapa yang boleh mengonsumsi hasilnya.

## Karakteristik Performa {#performance-characteristics}

### Performa Pipeline {#pipeline-performance}

Ukur durasi instalasi, build, pengujian, dan pengiriman secara terpisah. Gunakan ulang artefak yang sudah diterima setelah verifikasi alih-alih mengulang build selama publikasi.

### Eksekusi Job {#job-execution}

Tetapkan tenggat job penyedia dan timeout operasi berdasarkan pekerjaan yang terukur. Pembatalan harus menunggu pembersihan proses milik sendiri sebelum job lain menggunakan ulang instalasi yang sama.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

CLI yang hilang menandakan instalasi lockfile tidak lengkap. Kegagalan resolusi target menandakan konfigurasi proyek tidak ada. Kegagalan otorisasi cloud berasal dari kontrak kredensial job. Diagnosis lapisan yang gagal alih-alih mengulang seluruh deployment.

## Resep Terkait {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Deployment Node.js](../deployment/node-app-deploy.md)

## Lihat Juga {#see-also}

- [Pipeline API](../../ops/pipeline.md)
- [Konfigurasi](../../configuration/overview.md)
