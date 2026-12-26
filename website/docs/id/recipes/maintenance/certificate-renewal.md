---
title: "Manajemen Sertifikat SSL"
description: "Otomatiskan pembaruan dan deployment sertifikat SSL di berbagai lingkungan"
slug: "/id/docs/recipes/maintenance/certificate-renewal"
locale: "id"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Manajemen Sertifikat SSL {#ssl-certificate-management}

## Masalah {#problem}

Mengelola sertifikat SSL/TLS di berbagai server dan lingkungan mengharuskan pelacakan tanggal kedaluwarsa, koordinasi pembaruan, deployment sertifikat terbaru, dan pemuatan ulang layanan tanpa waktu henti.

## Solusi {#solution}

Xec mengotomatiskan seluruh siklus hidup sertifikat menggunakan Let's Encrypt untuk pembaruan otomatis, dengan dukungan sertifikat wildcard, konfigurasi multi-domain, serta berbagai server web.

## Contoh Cepat {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Sistem Manajemen Sertifikat Lengkap {#complete-certificate-management-system}

### 1. Pengaturan Let's Encrypt Otomatis {#1-automated-lets-encrypt-setup}

```typescript
const domain = process.env.CERT_DOMAIN;
const email = process.env.ACME_EMAIL;
const webroot = process.env.ACME_WEBROOT;
if (!domain || !/^[a-zA-Z0-9.-]+$/.test(domain) || !email || !webroot) {
  throw new Error('CERT_DOMAIN, ACME_EMAIL and ACME_WEBROOT are required');
}
// Provision the HTTP challenge route and review the ACME terms before running.
// Xec does not rewrite nginx configuration or accept credentials implicitly.
await $`certbot certonly --webroot --webroot-path ${webroot} --domain ${domain} --email ${email} --agree-tos --non-interactive`.timeout(600_000);
await $`nginx -t`;
await $`systemctl reload nginx`;
```

### 2. Alur Kerja Pembaruan Otomatis {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Manajemen Sertifikat Multi-Domain {#3-multi-domain-certificate-management}

```typescript
import { X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const domains = ['example.com', 'api.example.com'];
const now = Date.now();
for (const domain of domains) {
  const cert = new X509Certificate(await readFile(`/etc/letsencrypt/live/${domain}/fullchain.pem`));
  const expires = Date.parse(cert.validTo);
  if (!Number.isFinite(expires)) throw new Error(`Invalid expiry for ${domain}`);
  console.log({ domain, expires: cert.validTo, daysRemaining: Math.floor((expires - now) / 86_400_000) });
  if (expires - now < 30 * 86_400_000) process.exitCode = 1;
}
```

### 4. Dasbor Pemantauan Sertifikat {#4-certificate-monitoring-dashboard}

```typescript
// Produce a bounded observation for an existing dashboard/monitoring collector.
// Hosting a web UI and controlling access belong to that application.
import { X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const certificate = new X509Certificate(await readFile('/etc/letsencrypt/live/example.com/fullchain.pem'));
const report = { domain: 'example.com', validTo: certificate.validTo, observedAt: new Date().toISOString() };
console.log(JSON.stringify(report));
if (Date.parse(certificate.validTo) <= Date.now()) process.exitCode = 1;
```

### 5. Berkas Konfigurasi {#5-configuration-file}

Certbot mengelola konfigurasi pembaruan sertifikat di bawah direktori yang dikonfigurasikan. Simpan kredensial tantangan (*challenge*) di dalam berkas kredensial terproteksi milik penyedia dan gunakan penjadwal Certbot yang terpasang. Contoh pengaturan Xec berikut membaca nilai non-rahasia yang disediakan secara eksplisit:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Sediakan rute tantangan HTTP sebelum melakukan pengaturan. Sertifikat wildcard membutuhkan plugin tantangan DNS yang dikonfigurasi secara terpisah; mengubah kolom YAML tidak memasang atau mengotorisasi plugin tersebut.

### 6. Konfigurasi Tugas Xec {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  ssl:renew:
    description: Renew certificates through Certbot's existing policy
    command: xec run scripts/renew-certificates.ts
  ssl:check:
    description: Emit certificate expiry observations
    command: xec run scripts/check-certificates.ts
```

## Praktik Terbaik {#best-practices}

### 1. Keamanan {#1-security}
- **Perlindungan kunci privat**: Pertahankan kunci privat dengan izin 600
- **Transfer aman**: Gunakan SSH/SCP untuk distribusi sertifikat
- **Validasi DNS**: Gunakan untuk sertifikat wildcard
- **Header HSTS**: Aktifkan HTTP Strict Transport Security

### 2. Otomasi {#2-automation}
- **Pemeriksaan rutin**: Jadwalkan pemeriksaan sertifikat harian
- **Pembaruan awal**: Perbarui 30 hari sebelum kedaluwarsa
- **Deployment otomatis**: Sinkronkan sertifikat ke seluruh server
- **Muat ulang layanan**: Muat ulang layanan secara anggun (*graceful*) setelah pembaruan

### 3. Pemantauan {#3-monitoring}
- **Pelacakan kedaluwarsa**: Pantau jumlah hari hingga kedaluwarsa
- **Peringatan multi-saluran**: Email + Slack + PagerDuty
- **Visibilitas dasbor**: Dasbor pemantauan terpusat
- **Pencatatan audit**: Lacak seluruh operasi sertifikat

## Pola Umum {#common-patterns}

### Hook Pra/Pasca Pembaruan {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Pembaruan Sertifikat Load Balancer {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

1. **Kegagalan pembaruan**: Periksa aturan firewall untuk port 80/443
2. **Kesalahan validasi DNS**: Pastikan propagasi DNS telah selesai
3. **Izin ditolak**: Pastikan certbot berjalan sebagai root
4. **Batas laju (*rate limit*)**: Let's Encrypt memiliki batas laju, gunakan lingkungan staging untuk pengujian

## Topik Terkait {#related-topics}

- [Pemeriksaan Kesehatan](./health-checks.md) - Pantau titik akhir SSL
- [Pencadangan & Pemulihan](./backup-restore.md) - Cadangkan sertifikat
- [GitHub Actions](../integration/github-actions.md) - Deployment sertifikat CI/CD
- [Deployment Docker](../deployment/docker-deploy.md) - SSL dalam kontainer
