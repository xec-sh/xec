---
title: "Deployment Kontainer Docker"
description: "Men-deploy citra kontainer yang immutabel dengan kesiapan dan pemulihan yang eksplisit"
slug: "/id/docs/recipes/deployment/docker-deploy"
locale: "id"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment Kontainer Docker {#docker-container-deployment}

## Masalah {#problem}

Men-deploy citra kontainer yang presisi sambil menjaga data persisten dan mempertahankan citra pemulihan yang dapat digunakan.

## Solusi {#solution}

Biarkan Docker Compose mengelola deklarasi layanan dan Xec mengelola eksekusi perintah serta penerimaan (acceptance). Gunakan digest citra yang tercatat, proyek Compose bernama, dan pemeriksaan kesehatan (healthcheck) aplikasi yang nyata. Kontainer yang berjalan tidak otomatis berarti sehat.

## Contoh Cepat {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Proyek menyediakan `verify:container-release`, yang memeriksa identitas dan perilaku aplikasi yang melayani permintaan. [Opsi wait milik Compose](https://docs.docker.com/reference/cli/docker/compose/up/) menggunakan kontrak kesehatan yang dideklarasikan layanan.

## Resep Deployment Docker Lengkap {#complete-docker-deployment-recipes}

### Konfigurasi {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Tambahkan volume yang sudah ditinjau, batasan sumber daya, dan rahasia aplikasi ke deklarasi proyek. Jangan mencantumkan kata sandi basis data atau tag citra `latest` yang dapat berubah di dalam contoh yang dapat digunakan kembali.

### Build dan Deploy Docker Multi-Tahap {#multi-stage-docker-build-and-deploy}

Bangun sekali dengan Dockerfile multi-tahap milik aplikasi, lalu publikasikan artefak tersebut. Commit sumber digunakan sebagai tag untuk penemuan; selesaikan dan catat digest registri sebelum deployment.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Dockerfile dan lockfile mengelola instalasi dependensi dan input build. Xec tidak membuat proses build aplikasi kedua.

### Deployment Blue-Green {#blue-green-deployment}

Blue-green memerlukan dua slot layanan independen, pengalihan lalu lintas yang telah ditinjau, dan pengurasan koneksi (draining). Pertahankan definisi tersebut di orkestrator aplikasi. Hook Deployer berikut mengoordinasikan protokol slot yang ada; nama strategi Xec saja tidak menciptakan load balancer.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Skrip paket yang disebutkan harus mengimplementasikan identitas slot yang persisten, kesiapan, perutean, pengurasan, dan pemulihan. Pertahankan slot sebelumnya sampai penerimaan aplikasi berhasil.

### Manajemen Registri Docker {#docker-registry-management}

Lakukan autentikasi menggunakan mekanisme kredensial runner CI, lalu gunakan referensi repositori yang dipin. Jangan melakukan echo pada kata sandi atau menyematkannya dalam perintah shell. Penghentian citra (image retirement) adalah kebijakan retensi terpisah; jangan memangkas semua citra host atau menghapus digest yang diterima sebelumnya sebagai bagian dari deployment.

### Pemantauan dan Pencatatan Log Kontainer {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Gunakan [resep pemeriksaan kesehatan](../maintenance/health-checks.md) untuk kesiapan eksplisit dan [resep pencatatan log](../maintenance/log-aggregation.md) untuk atribusi sumber.

## Contoh Penggunaan {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Simpan contoh cepat di path tersebut dan ganti digest ilustratif dengan digest registri yang telah diterima.

## Praktik Terbaik {#best-practices}

Pertahankan identitas citra, nama proyek Compose, dan kepemilikan volume secara eksplisit. Periksa kompatibilitas skema sebelum mengganti aplikasi. Pertahankan digest sebelumnya. `up` dapat mengganti kontainer; secara bawaan ia bukan operasi tanpa jeda.

## Pemecahan Masalah {#troubleshooting}

### Kontainer Tidak Mau Berjalan {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Periksa digest citra yang tepat, perintah, lingkungan, dan pemeriksaan kesehatan yang dideklarasikan sebelum mengubah kebijakan restart.

### Penggunaan Memori Tinggi {#high-memory-usage}

Periksa metrik kontainer target dan batasan yang dikonfigurasi. Jangan menghentikan kontainer milik proyek lain demi membuat pengujian lulus.

### Masalah Jaringan {#network-issues}

Periksa jaringan yang dideklarasikan, publikasi loopback, dan listener target. Koneksi jaringan Docker dan respons kesehatan HTTP membuktikan kondisi yang berbeda.

## Topik Terkait {#related-topics}

- [Deployment Node.js](node-app-deploy.md)
- [Deployment Kubernetes](k8s-deploy.md)
- [Pencadangan dan Pemulihan](../maintenance/backup-restore.md)
