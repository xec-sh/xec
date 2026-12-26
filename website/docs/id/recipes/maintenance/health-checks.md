---
title: "Pemantauan Kesehatan Layanan"
description: "Pantau kesehatan dan ketersediaan layanan di berbagai lingkungan"
slug: "/id/docs/recipes/maintenance/health-checks"
locale: "id"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Pemantauan Kesehatan Layanan {#service-health-monitoring}

## Masalah {#problem}

Memantau kesehatan dan ketersediaan layanan di berbagai lingkungan (lokal, kontainer, Kubernetes, server jarak jauh) membutuhkan alat dan pendekatan yang berbeda-beda. Tim memerlukan pemeriksaan kesehatan yang konsisten, peringatan otomatis, serta pelacakan historis.

## Solusi {#solution}

Xec menyediakan pendekatan terpadu untuk pemantauan kesehatan dengan mengeksekusi pemeriksaan kesehatan di semua jenis target menggunakan API yang sama, sehingga memungkinkan pemantauan yang konsisten terlepas dari lingkungan deployment.

## Contoh Cepat {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Sistem Pemantauan Kesehatan Lengkap {#complete-health-monitoring-system}

### 1. Pemeriksaan Kesehatan Multi-Lingkungan {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Pemantauan Kesehatan Kontainer Docker {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Pemantauan Kesehatan Pod Kubernetes {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. Pemantauan Kesehatan Berkelanjutan {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. Berkas Konfigurasi {#5-configuration-file}

Gunakan konfigurasi Xec biasa untuk menamai target; skrip `HealthChecker` bertipe menentukan probe yang sebenarnya. Tidak ada loader YAML kesehatan implisit yang terpisah.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

Probe SSH kustom di atas bersifat eksplisit mengenai host-nya. Untuk menggunakan nama yang dikonfigurasi sebagai gantinya, resolve melalui `ConfigurationManager` dan `TargetResolver` seperti yang ditunjukkan pada [panduan konfigurasi](../../configuration/overview.md).

### 6. Konfigurasi Tugas Xec {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

Simpan contoh yang sesuai di bawah path tersebut. Supervisor eksternal dapat mengelola tugas berkelanjutan tersebut; `daemon: true` bukanlah opsi tugas Xec.

## Praktik Terbaik {#best-practices}

### 1. Desain Pemeriksaan Kesehatan {#1-health-check-design}
- **Pemeriksaan cepat**: Jaga pemeriksaan kesehatan di bawah 5 detik
- **Pemeriksaan dependensi**: Verifikasi dependensi kritis (DB, cache, dll.)
- **Degradasi anggun**: Bedakan antara kegagalan kritis dan non-kritis
- **Respons terperinci**: Sertakan versi, uptime, dan status dependensi

### 2. Strategi Pemantauan {#2-monitoring-strategy}
- **Pemeriksaan multi-level**: Kesehatan aplikasi, sistem, dan infrastruktur
- **Interval yang tepat**: Seimbangkan antara keterbaruan data dan beban sistem
- **Pelacakan historis**: Simpan metrik untuk analisis tren
- **Pemulihan otomatis**: Terapkan pemulihan mandiri (self-healing) bila memungkinkan

### 3. Manajemen Peringatan {#3-alert-management}
- **Peringatan cerdas**: Hindari kelelahan peringatan dengan ambang batas yang tepat
- **Jalur eskalasi**: Tetapkan prosedur eskalasi yang jelas
- **Integrasi runbook**: Tautkan peringatan ke panduan remediasi
- **Korelasi**: Kelompokkan peringatan terkait untuk mengidentifikasi akar penyebab

## Pola Umum {#common-patterns}

### Implementasi Titik Akhir Kesehatan {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Integrasi Load Balancer {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

1. **Positif palsu**: Pemeriksaan kesehatan lulus tetapi layanan terdegradasi
   - Tambahkan pemeriksaan yang lebih menyeluruh
   - Verifikasi fungsionalitas aktual, bukan sekadar keberadaan proses

2. **Layanan berfluktuasi (flapping)**: Layanan berulang kali gagal dan pulih
   - Tingkatkan interval pemeriksaan
   - Tambahkan histeresis untuk mencegah perubahan status yang terlalu cepat

3. **Kegagalan berantai**: Satu kegagalan memicu banyak peringatan
   - Terapkan pemetaan dependensi
   - Gunakan pemutus sirkuit (circuit breaker)

## Topik Terkait {#related-topics}

- [Agregasi Log](./log-aggregation.md) - Pencatatan log terpusat
- [Pencadangan & Pemulihan](./backup-restore.md) - Perlindungan data
- [Pembaruan Sertifikat](./certificate-renewal.md) - Manajemen SSL
- [Integrasi GitHub Actions](../integration/github-actions.md) - Pemeriksaan kesehatan CI/CD
