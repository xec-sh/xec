---
title: "Deployment Situs Statis"
description: "Mempublikasikan situs statis yang telah disiapkan dan memverifikasi origin penyajian aktualnya"
slug: "/id/docs/recipes/deployment/static-site-deploy"
locale: "id"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment Situs Statis {#static-site-deployment}

## Masalah {#problem}

Mempublikasikan artefak statis yang teridentifikasi tanpa kehilangan rilis sebelumnya atau keliru menganggap keberhasilan unggahan sama dengan penyajian konten baru.

## Solusi {#solution}

Lakukan build sekali, pertahankan keluaran dan identitas rilis, lalu gunakan jalur deployment penyedia hosting. Xec mengorkestrasi jalur tersebut dan memeriksa hasilnya. Invalidasi cache dan aktivasi origin adalah dua operasi yang terpisah.

## Contoh Cepat {#quick-example}

Contoh ini menaruh build yang telah disiapkan pada awalan S3 yang bersifat immutable. Operasi ini secara sengaja tidak menghapus situs saat ini atau mengubah origin-nya:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` adalah pemeriksaan proyek bahwa `dist/` berasal dari commit tersebut. Konfigurasikan kredensial AWS di luar skrip.

## Resep Deployment Lengkap {#complete-deployment-recipes}

### Konfigurasi {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Pisahkan build dan unggahan agar percobaan ulang tidak secara diam-diam membangun ulang artefak yang berbeda.

### Skrip Deployment Multi-Platform {#multi-platform-deployment-script}

Gunakan satu titik masuk penyedia yang telah ditinjau alih-alih membuat implementasi pergantian origin universal sendiri. Skrip proyek berikut menerapkan kontrak deployment dan pemulihan host yang ditentukan:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Untuk S3, proyek mengendalikan awalan bucket dan origin CDN. Untuk Nginx, proyek mengendalikan direktori immutable dan pemilih penyajian. `site:verify` harus mengambil dari origin publik dan membandingkan penanda rilis yang diharapkan. Pertahankan pemilih dan artefak sebelumnya; rollback kode tidak memutar balik data eksternal.

### Deployment CDN dengan Optimasi {#cdn-deployment-with-optimization}

Setelah origin berhasil beralih, invalidasi hanya jalur yang diperlukan oleh kebijakan cache yang dipilih dan tunggu invalidasi tersebut selesai:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

[AWS invalidation waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) memastikan penyelesaian invalidasi, bukan kebenaran aplikasi. Ambil dan verifikasi rilis publik setelahnya.

## Manajemen Sertifikat SSL {#ssl-certificate-management}

Gunakan siklus hidup sertifikat penyedia hosting, atau [resep pembaruan sertifikat](../maintenance/certificate-renewal.md) untuk host yang dikelola secara eksplisit. Jangan menghasilkan konfigurasi Nginx yang secara diam-diam menonaktifkan validasi sertifikat atau mengganti listener situs lain.

## Optimasi Performa {#performance-optimization}

Biarkan bundler situs menangani kompresi, hash konten, dan source map. Unggah aset immutable dengan kebijakan cache yang telah ditinjau dan jaga agar HTML/metadata rilis dapat divalidasi ulang. Jangan mengganti nama atau men-gzip file setelah menghasilkan referensi kecuali alat build juga memperbarui referensi tersebut.

## Contoh Penggunaan {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Gunakan commit yang benar-benar telah disiapkan dan implementasikan hook penyedia yang disebutkan sebelum aktivasi.

## Praktik Terbaik {#best-practices}

Periksa jalur aset relatif, pengalihan (redirect), anchor fragmen, dan URL dasar produksi. Pertahankan artefak yang telah diterima sebelumnya. Verifikasi baik HTML maupun aset representatif melalui origin publik yang sebenarnya, termasuk header cache.

## Pemecahan Masalah {#troubleshooting}

### Masalah Cache {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Periksa pemilihan origin sebelum menginvalidasi cache lagi.

### Kesalahan CORS {#cors-errors}

Konfigurasikan hanya origin, metode, dan header yang dibutuhkan aplikasi. CORS adalah kebijakan browser; ia tidak mengautentikasi akses ke bucket privat atau menggantikan pemeriksaan otorisasi file.

## Topik Terkait {#related-topics}

- [Deployment Docker](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Pembaruan Sertifikat](../maintenance/certificate-renewal.md)
