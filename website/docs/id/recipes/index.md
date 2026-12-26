---
title: "Buku Resep Xec"
description: "Resep praktis dan contoh dunia nyata untuk kasus penggunaan umum Xec"
slug: "/id/docs/recipes"
locale: "id"
canonicalId: "recipes/index"
canonicalSha256: "e3304012b7dd5207"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/pipeline/index.ts
---

# Buku Resep Xec {#xec-recipes-cookbook}

Selamat datang di Buku Resep Xec - kumpulan resep yang dapat disesuaikan untuk tugas otomatisasi umum menggunakan sistem eksekusi perintah universal Xec.

## 📚 Kategori Resep {#-recipe-categories}

### 🚀 [Deployment](deployment/node-app-deploy.md) {#-deployment}
Strategi deployment dan pemeriksaan penerimaan eksplisit

- **[Deployment Aplikasi Node.js](deployment/node-app-deploy.md)** - Deploy aplikasi Node.js dengan transisi yang ditinjau
- **[Deployment Situs Statis](deployment/static-site-deploy.md)** - Deploy ke CDN, S3, Nginx, dan lainnya
- **[Deployment Kontainer Docker](deployment/docker-deploy.md)** - Orkestrasi dan manajemen kontainer
- **[Deployment Kubernetes](deployment/k8s-deploy.md)** - Deploy ke klaster Kubernetes dengan Helm

### 🔧 [Pemeliharaan](maintenance/backup-restore.md) {#-maintenance}
Pemeliharaan sistem dan keunggulan operasional

- **[Agregasi Log](maintenance/log-aggregation.md)** - Inspeksi sumber dan verifikasi pengiriman terpusat
- **[Pencadangan dan Pemulihan](maintenance/backup-restore.md)** - Strategi pencadangan komprehensif
- **[Pemeriksaan Kesehatan](maintenance/health-checks.md)** - Pemantauan layanan dan peringatan
- **[Pembaruan Sertifikat](maintenance/certificate-renewal.md)** - Manajemen sertifikat SSL/TLS

### 💻 [Pengembangan](development/database-setup.md) {#-development}
Alur kerja pengembangan dan penyiapan lingkungan

- **[Penyiapan Database](development/database-setup.md)** - Konfigurasi database lokal
- **[Mocking API](development/api-mocking.md)** - Server mock untuk pengembangan
- **[Pembuatan Data Uji](development/test-data.md)** - Hasilkan fixture pengujian deterministik
- **[Alur Kerja Hot Reload](development/hot-reload.md)** - Pengembangan langsung dengan hot reload

### 🔌 [Integrasi](integration/github-actions.md) {#-integration}
Integrasi layanan dan alat pihak ketiga

- **[GitHub Actions](integration/github-actions.md)** - CI/CD dengan GitHub Actions
- **[GitLab CI](integration/gitlab-ci.md)** - Pipeline CI/CD GitLab
- **[Jenkins](integration/jenkins.md)** - Otomatisasi Jenkins
- **[Layanan AWS](integration/aws-integration.md)** - Integrasi layanan AWS

## 🎯 Cara Menggunakan Buku Resep Ini {#-how-to-use-this-cookbook}

### Struktur Resep {#recipe-structure}

Setiap resep mengikuti struktur yang konsisten:

1. **Masalah** - Tantangan yang dihadapi
2. **Solusi** - Bagaimana Xec menyelesaikannya
3. **Contoh Cepat** - Contoh kerja minimal
4. **Resep Lengkap** - Implementasi lengkap dengan seluruh detail
5. **Contoh Penggunaan** - Pola penggunaan umum
6. **Praktik Terbaik** - Pendekatan yang direkomendasikan
7. **Pemecahan Masalah** - Masalah umum dan solusinya
8. **Topik Terkait** - Tautan ke resep terkait

### Verifikasi Kode {#code-verification}

Contoh JavaScript dan TypeScript diperiksa terhadap tipe publik Xec. Perintah yang menggunakan layanan jarak jauh, database, atau penyedia cloud juga memerlukan alat, kredensial, dan skrip milik aplikasi yang disebutkan. Pemeriksaan tipe tidak memberikan jaminan deployment atau pemulihan produksi: jalankan pemeriksaan penerimaan masing-masing resep di lingkungan yang dituju.

### Memulai {#getting-started}

1. **Pilih resep** yang sesuai dengan kasus penggunaan Anda
2. **Salin konfigurasi** ke `.xec/config.yaml` Anda
3. **Sesuaikan skrip** dengan kebutuhan spesifik Anda
4. **Jalankan perintah** seperti yang ditunjukkan dalam contoh penggunaan

## 🔍 Menemukan Resep yang Tepat {#-finding-the-right-recipe}

### Berdasarkan Kasus Penggunaan {#by-use-case}

**Men-deploy Aplikasi:**
- Aplikasi web → [Deployment Node.js](deployment/node-app-deploy.md)
- Situs web statis → [Deployment Situs Statis](deployment/static-site-deploy.md)
- Aplikasi terkontainerisasi → [Deployment Docker](deployment/docker-deploy.md)
- Layanan mikro → [Deployment Kubernetes](deployment/k8s-deploy.md)

**Mengelola Infrastruktur:**
- Manajemen log → [Agregasi Log](maintenance/log-aggregation.md)
- Perlindungan data → [Pencadangan dan Pemulihan](maintenance/backup-restore.md)
- Pemantauan → [Pemeriksaan Kesehatan](maintenance/health-checks.md)
- Sertifikat SSL → [Pembaruan Sertifikat](maintenance/certificate-renewal.md)

**Alur Kerja Pengembangan:**
- Pengembangan lokal → [Hot Reload](development/hot-reload.md)
- Penyiapan database → [Penyiapan Database](development/database-setup.md)
- Pengembangan API → [Mocking API](development/api-mocking.md)
- Pengujian → [Pembuatan Data Uji](development/test-data.md)

**Otomatisasi CI/CD:**
- GitHub → [GitHub Actions](integration/github-actions.md)
- GitLab → [GitLab CI](integration/gitlab-ci.md)
- Jenkins → [Integrasi Jenkins](integration/jenkins.md)
- AWS → [Integrasi AWS](integration/aws-integration.md)

### Berdasarkan Teknologi {#by-technology}

**Teknologi Kontainer:**
- Docker → [Deployment Docker](deployment/docker-deploy.md)
- Kubernetes → [Deployment Kubernetes](deployment/k8s-deploy.md)
- Docker Compose → Lihat resep Deployment Docker

**Platform Cloud:**
- AWS → [Integrasi AWS](integration/aws-integration.md), [Deployment Situs Statis](deployment/static-site-deploy.md)
- Google Cloud → Lihat resep Kubernetes dan Docker
- Azure → Dapat diadaptasi dari pola AWS

**Database:**
- PostgreSQL → [Pencadangan dan Pemulihan](maintenance/backup-restore.md)
- MySQL → [Penyiapan Database](development/database-setup.md)
- MongoDB → [Penyiapan Database](development/database-setup.md)
- Redis → [Penyiapan Database](development/database-setup.md)

## 💡 Pola Umum {#-common-patterns}

### Eksekusi Paralel {#parallel-execution}
```typescript
const hosts = ['web-1.example.com', 'web-2.example.com'];
const results = await $.parallel.map(hosts,
  host => $.ssh({ host, username: 'observer' })`hostname`,
  { maxConcurrency: 2 });
for (const result of results.results) {
  if (result instanceof Error) throw result;
  console.log(result.stdout.trim());
}
```

### Penanganan Kesalahan {#error-handling}
```typescript
const result = await $`node --version`.nothrow();
if (!result.ok) throw new Error(`Runtime probe failed: ${result.cause}`);
console.log(result.stdout.trim());
```

### Pelacakan Progres {#progress-tracking}
```typescript
import { Pipeline } from '@xec-sh/ops';
const result = await Pipeline.create('validate')
  .step('runtime', { run: 'node --version' })
  .step('package-manager', { run: 'npm --version', dependsOn: ['runtime'] })
  .run({}, { onEvent: event => { console.log(event); } });
if (result.status !== 'success') throw new Error(`Validation ${result.status}`);
```

### Penggunaan Ulang Koneksi {#connection-reuse}
```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'observer' });
await server`hostname`;
await server`uptime`;
```

## 📝 Berkontribusi Resep {#-contributing-recipes}

Kami menyambut kontribusi! Untuk menambahkan resep baru:

1. **Ikuti strukturnya** - Gunakan resep yang ada sebagai templat
2. **Uji kode Anda** - Pastikan semua contoh berfungsi
3. **Dokumentasikan secara menyeluruh** - Sertakan semua detail yang diperlukan
4. **Rujuk implementasi** - Tautkan ke file sumber Xec yang sebenarnya
5. **Kirimkan PR** - Sertakan deskripsi kasus penggunaannya

## 🔗 Tautan Cepat {#-quick-links}

- [Dokumentasi Inti Xec](../core/execution-engine/overview.md)
- [Referensi Perintah](../commands/overview.md)
- [Panduan Konfigurasi](../configuration/overview.md)
- [Konsep Inti](../introduction/core-concepts.md)

## 📊 Statistik Resep {#-recipe-statistics}

Buku resep ini mengelompokkan resep ke dalam deployment, pemeliharaan, pengembangan, dan integrasi. Contoh-contohnya menggunakan API eksekusi, konfigurasi, dan siklus hidup Xec bersama; skema spesifik aplikasi dan kebijakan layanan tetap menjadi input eksplisit.

## 🚦 Kematangan Resep {#-recipe-maturity}

Pilih kriteria penerimaan untuk target yang sebenarnya: exit proses yang berhasil, kontainer yang sehat, endpoint HTTP yang dapat dijangkau, dan data aplikasi yang tervalidasi adalah jaminan yang terpisah. Adaptasi dan uji resep yang dipilih sebelum mengaktifkan perubahan produksi otomatis. Pertahankan jalur pemulihan yang sesuai dengan data dan layanan yang sedang diubah.

## 🎓 Jalur Pembelajaran {#-learning-path}

### Pemula {#beginner}
1. Mulai dengan [Hot Reload](development/hot-reload.md) untuk pengembangan lokal
2. Pelajari [Deployment Situs Statis](deployment/static-site-deploy.md)
3. Jelajahi integrasi [GitHub Actions](integration/github-actions.md)

### Menengah {#intermediate}
1. Kuasai [Deployment Node.js](deployment/node-app-deploy.md)
2. Implementasikan [Agregasi Log](maintenance/log-aggregation.md)
3. Siapkan [Pencadangan dan Pemulihan](maintenance/backup-restore.md)

### Lanjutan {#advanced}
1. Deploy dengan [Docker](deployment/docker-deploy.md)
2. Orkestrasi dengan [Kubernetes](deployment/k8s-deploy.md)
3. Bangun pipeline CI/CD lengkap

## 🆘 Mendapatkan Bantuan {#-getting-help}

- **Dokumentasi**: Periksa dokumentasi detail untuk setiap resep
- **Contoh**: Lihat contoh lengkap di setiap resep
- **Pemecahan Masalah**: Setiap resep menyertakan bagian pemecahan masalah
- **Dukungan**: Buka issue untuk masalah khusus resep

---

*Buku resep ini terus diperbarui dengan resep baru dan perbaikan. Semua resep diuji terhadap implementasi Xec saat ini dan mengikuti persyaratan presisi tinggi untuk akurasi dokumentasi.*
