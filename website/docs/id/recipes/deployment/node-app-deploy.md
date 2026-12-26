---
title: "Deployment Aplikasi Node.js"
description: "Deploy layanan Node.js dengan kontrak rilis dan penerimaan yang eksplisit"
slug: "/id/docs/recipes/deployment/node-app-deploy"
locale: "id"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment Aplikasi Node.js {#nodejs-application-deployment}

## Masalah {#problem}

Pembaruan sumber kode, instalasi dependensi, pergantian proses, dan aplikasi yang sehat merupakan state yang berbeda. Deployment harus menjaga pemisahan tersebut dan menyediakan jalur pemulihan yang diketahui.

## Solusi {#solution}

Gunakan `Deployer` bersama untuk mengoordinasikan target. Aplikasi bertanggung jawab atas instalasi rilisnya, manajer proses, kompatibilitas basis data, dan catatan rilis sebelumnya yang tahan lama (durable). Xec mengoordinasikan hook dan melaporkan hasil setiap target; ia tidak menyimpulkan protokol tersebut dari `git pull` atau nama proses.

## Contoh Cepat {#quick-example}

Target sudah berisi skrip paket `deploy:release` dan `verify:release` yang telah ditinjau. Berikan pengenal rilis yang tidak dapat diubah (immutable) alih-alih `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Kedua skrip paket tersebut harus benar-benar menginstal/mengaktifkan dan memverifikasi rilis itu. Xec tidak menyediakan perintah dengan nama khusus aplikasi tersebut.

## Resep Deployment Lengkap {#complete-deployment-recipe}

### Konfigurasi {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Siapkan kunci host dan kredensial yang diharapkan sebelum menjalankan. Titik masuk deployment aplikasi harus melakukan serialisasi terhadap pembaruan yang saling berkonflik pada instalasi yang sama.

### Skrip Deployment {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` memeriksa arsip, kompatibilitas, dan rilis pemulihan yang tersedia tanpa menukar proses. `deploy:activate` mengalihkan instalasi. `verify:release` memeriksa identitas maupun perilaku. `deploy:restore-reviewed` memulihkan state yang sebelumnya diterima secara tahan lama dan memverifikasinya; skrip ini harus aman ketika persiapan gagal sebelum aktivasi. Definisikan skrip-skrip ini di proyek target. Hasil `Deployer` di dalam memori bukanlah buku besar (ledger) rilis yang tahan lama.

### Pemeriksaan Pra-deployment {#pre-deployment-checks}

Sebelum mutasi pertama, verifikasi identitas target, ruang disk yang tersedia, digest artefak yang persis, kompatibilitas skema, dan artefak pemulihan. Jalankan pemeriksaan yang dideklarasikan proyek:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Jangan menginstal ulang dependensi produksi di direktori aktif sebagai pemeriksaan pendahuluan (preflight probe).

### Validasi Pasca-deployment {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

HTTP 200 saja tidak dapat membedakan rilis baru dari proses lama yang masih melayani lalu lintas.

## Deployment Tanpa Waktu Henti {#zero-downtime-deployment}

Ketersediaan bergantung pada kontrak kesiapan aplikasi, kapasitas cadangan, pengurasan koneksi (connection draining), dan transisi state yang kompatibel. Strategi rolling hanya mengontrol urutan target; strategi ini tidak dapat mengubah satu proses tunggal atau migrasi yang tidak kompatibel menjadi pembaruan tanpa waktu henti. Uji transisi dan pemulihan yang sebenarnya sebelum memberikan jaminan tersebut.

## Deployment Berbasis Docker {#docker-based-deployment}

Gunakan [resep deployment Docker](docker-deploy.md) untuk image yang tidak dapat diubah dan proyek Compose yang eksplisit. Hindari melakukan build di setiap host produksi atau menamai ulang image yang tidak diketahui sebagai rilis sebelumnya.

## Contoh Penggunaan {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Pengenal contoh harus diganti dengan rilis nyata yang telah disiapkan dan tersedia bagi target.

## Praktik Terbaik {#best-practices}

Pisahkan persiapan, aktivasi, dan penerimaan. Pertahankan artefak sebelumnya dan kebijakan pemulihan data. Gunakan kunci (lock) per instalasi, operasi yang dibatasi, dan pemeriksaan identitas aplikasi yang eksplisit. Jangan ulangi mutasi yang selesai sebagian sampai hasilnya diketahui.

## Pola Umum {#common-patterns}

### Konfigurasi Khusus Lingkungan {#environment-specific-configuration}

Selesaikan konfigurasi yang dideklarasikan alih-alih menafsirkan nama lingkungan sebagai nama host:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Target produksi yang tidak ada akan gagal; ia tidak pernah memilih mesin lokal secara diam-diam.

### Deployment Paralel {#parallel-deployment}

Untuk instalasi yang independen, konfigurasikan `Deployer` dengan `strategy: 'rolling'` dan batas `maxConcurrent` yang telah ditinjau. Hook harus mengarahkan `ctx.target` ke mesin milik instalasi tersebut. Hindari penggunaan `Promise.all` kedua yang tidak terbatas di sekitar deployment yang sudah dikelola.

### Deployment Berurutan dengan Validasi {#sequential-deployment-with-validation}

Gunakan `maxConcurrent: 1` dan `abortOnFirstFailure: true`. Target berikutnya hanya dimulai setelah hook dan verifikasi target sebelumnya selesai; target yang gagal dan target yang dilewati tetap terlihat dalam hasil.

## Pemecahan Masalah {#troubleshooting}

### Deployment Gagal {#deployment-fails}

Periksa hasil dan target bernama sebelum mencoba ulang:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

`deploy:status` milik aplikasi harus mengidentifikasi rilis yang dipilih dan transisi yang belum selesai.

### Prosedur Rollback {#rollback-procedure}

Gunakan rilis pemulihan yang tercatat dan artefak terverifikasinya, bukan revisi Git yang ditebak. Hook rollback memiliki cakupan pemulihan terbatasnya sendiri dan kegagalannya dilaporkan secara terpisah. Memulihkan kode tidak membalikkan perubahan basis data; migrasi data yang tidak kompatibel memerlukan rencana pemulihannya sendiri.

## Topik Terkait {#related-topics}

- [Deployment Docker](docker-deploy.md)
- [Pemeriksaan Kesehatan](../maintenance/health-checks.md)
- [Cadangan dan Pemulihan](../maintenance/backup-restore.md)
- [API Deployment](../../ops/deploy.md)
