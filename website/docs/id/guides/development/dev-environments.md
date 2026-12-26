---
sidebar_position: 2
title: "Lingkungan Pengembangan Lokal"
description: "Menyiapkan dan mengelola lingkungan pengembangan lokal dengan Xec"
slug: "/id/docs/guides/development/dev-environments"
locale: "id"
canonicalId: "guides/development/dev-environments"
canonicalSha256: "90db1e9e3f825d20"
---

# Lingkungan Pengembangan Lokal {#local-development-environments}

## Masalah {#problem}

Tim pengembang memerlukan lingkungan lokal yang konsisten, dapat direproduksi, dan sesuai dengan produksi. Penyiapan manual menyebabkan masalah "berjalan di mesin saya", penyimpangan konfigurasi, dan pemborosan waktu saat onboarding pengembang baru.

## Prasyarat {#prerequisites}

- CLI Xec terpasang (`npm install -g --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10`)
- Docker terpasang (untuk lingkungan berbasis kontainer)
- Pemahaman dasar mengenai konfigurasi Xec

## Solusi {#solution}

### Langkah 1: Inisialisasi Lingkungan Pengembangan Anda {#step-1-initialize-your-development-environment}

Buat berkas `.xec/config.yaml` untuk mendefinisikan lingkungan pengembangan Anda:

```yaml
name: my-app-dev
description: Local development environment

targets:
  local:
    type: local
    env:
      NODE_ENV: development
      DEBUG: "app:*"
  
  containers:
    database:
      type: docker
      image: postgres:15
      ports:
        - "5432:5432"
      env:
        POSTGRES_USER: dev
        POSTGRES_PASSWORD: dev
        POSTGRES_DB: myapp
      volumes:
        - ./data/postgres:/var/lib/postgresql/data
    
    redis:
      type: docker
      image: redis:7-alpine
      ports:
        - "6379:6379"

tasks:
  setup:
    description: Setup development environment
    steps:
      - name: Install dependencies
        command: npm install
      
      - name: Start services
        task: start-services
      
      - name: Run migrations
        command: npm run migrate
      
      - name: Seed database
        command: npm run seed
  
  start-services:
    description: Start all development services
    steps:
      - name: Start database
        command: docker start myapp-postgres || docker run -d --name myapp-postgres -p 5432:5432 -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=myapp postgres:15
      
      - name: Start Redis
        command: docker start myapp-redis || docker run -d --name myapp-redis -p 6379:6379 redis:7-alpine
      
      - name: Wait for services
        command: |
          echo "Waiting for services to be ready..."
          while ! nc -z localhost 5432; do sleep 1; done
          while ! nc -z localhost 6379; do sleep 1; done
          echo "All services ready!"
  
  dev:
    description: Start development server
    steps:
      - name: Ensure services running
        task: start-services
      
      - name: Start dev server
        command: npm run dev
        interactive: true
```

### Langkah 2: Buat Skrip Khusus Lingkungan {#step-2-create-environment-specific-scripts}

Buat skrip pengembangan di `.xec/scripts/dev-setup.js`:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';
import { existsSync } from 'node:fs';

// Check required tools
async function checkRequirements() {
  const checks = [
    { cmd: 'node --version', name: 'Node.js', min: '18.0.0' },
    { cmd: 'npm --version', name: 'npm', min: '8.0.0' },
    { cmd: 'docker --version', name: 'Docker' }
  ];

  for (const check of checks) {
    try {
      const version = await $.exec(check.cmd).text();
      console.log(`✓ ${check.name}: ${version}`);
    } catch (error) {
      console.error(`✗ ${check.name} not found`);
      process.exit(1);
    }
  }
}

// Setup environment variables
async function setupEnv() {
  const envFile = '.env.local';
  
  if (!existsSync(envFile)) {
    console.log('Creating .env.local from template...');
    await $`cp .env.example ${envFile}`;
    
    // Generate secrets
    const secret = await $`openssl rand -hex 32`.text();
    await $`sed -i '' 's/JWT_SECRET=.*/JWT_SECRET=${secret}/' ${envFile}`;
  }
}

// Main setup
async function main() {
  console.log('🚀 Setting up development environment...\n');
  
  await checkRequirements();
  await setupEnv();
  
  // Run setup task
  await $`xec run setup`;
  
  console.log('\n✅ Development environment ready!');
  console.log('Run "xec run dev" to start the development server');
}

main().catch(console.error);
```

### Langkah 3: Kelola Beberapa Lingkungan {#step-3-manage-multiple-environments}

Buat profil untuk skenario pengembangan yang berbeda:

```yaml
# .xec/config.yaml
profiles:
  default:
    env:
      NODE_ENV: development
      API_URL: http://localhost:3000
  
  testing:
    env:
      NODE_ENV: test
      DATABASE_URL: postgres://test:test@localhost:5432/test
  
  staging:
    env:
      NODE_ENV: staging
      API_URL: https://staging.example.com

commands:
  env:
    switch:
      description: Switch environment profile
      options:
        - name: profile
          type: string
          required: true
          choices: [default, testing, staging]
      action: |
        echo "Switching to ${profile} environment..."
        xec config set profile ${profile}
        xec run setup
```

### Langkah 4: Pengembangan Berbasis Kontainer {#step-4-container-based-development}

Untuk pengembangan yang sepenuhnya terkontainerisasi:

```yaml
# docker-compose.xec.yaml
version: '3.8'

services:
  app:
    build: .
    volumes:
      - .:/app
      - /app/node_modules
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
    command: npm run dev
    depends_on:
      - postgres
      - redis
  
  postgres:
    image: postgres:15
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: dev
      POSTGRES_DB: myapp
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine

volumes:
  postgres_data:
```

Gunakan dengan Xec:

```javascript
#!/usr/bin/env xec
// .xec/scripts/docker-dev.js

import { $ } from '@xec-sh/core';

const compose = $.docker().compose('docker-compose.xec.yaml').withProject('myapp-dev');

// Start development environment
await compose.up();

// Follow logs
await compose.logs('app', true);
```

### Langkah 5: Hot Reload dan Pemantauan Berkas {#step-5-hot-reload-and-file-watching}

Gunakan pemantau (watcher) milik CLI untuk menjalankan perintah, tugas, atau skrip saat sumber berubah.
Pemantau lokal mendukung debouncing dan mode polling eksplisit.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --debounce 1000 --initial
```

Pada sistem berkas tempat notifikasi perubahan bawaan tidak dapat diandalkan, pilih polling.

```bash
xec watch local src tests --pattern '*.ts' --command 'npm run check' --poll --interval 1000
```

Jaga agar perintah check bertanggung jawab atas dependensi build dan pengujiannya sendiri. Untuk
tugas bernama, gunakan `--task check` dengan deklarasi tugas Xec milik proyek.

## Praktik Terbaik {#best-practices}

1. **Kontrol Versi Lingkungan Anda**
   - Selalu komit `.xec/config.yaml`
   - Gunakan templat `.env.example`
   - Dokumentasikan persyaratan khusus lingkungan

2. **Isolasi Dependensi**
   - Gunakan kontainer untuk layanan
   - Hindari pemasangan global
   - Pin versi secara eksplisit

3. **Otomatiskan Segalanya**
   - Penyiapan satu perintah
   - Pemeriksaan kesehatan otomatis
   - Skrip yang mendokumentasikan dirinya sendiri

4. **Kesetaraan Lingkungan**
   - Samakan versi produksi
   - Gunakan struktur konfigurasi yang sama
   - Uji dengan data mirip produksi

5. **Siklus Umpan Balik Cepat**
   - Hot reload untuk perubahan kode
   - Pengujian otomatis berjalan
   - Notifikasi kesalahan instan

## Jebakan Umum {#common-pitfalls}

1. **Jalur yang Di-hardcode**
   - ❌ `/Users/john/projects/myapp`
   - ✅ Gunakan jalur relatif atau `${XEC_PROJECT_ROOT}`

2. **Pemeriksaan Kesehatan yang Hilang**
   - ❌ Menganggap layanan langsung siap seketika
   - ✅ Selalu tunggu hingga layanan sehat

3. **Berkas Lingkungan yang Belum Dikomit**
   - ❌ Lupa memperbarui `.env.example`
   - ✅ Gunakan git hook untuk memeriksa pembaruan

4. **Konflik Sumber Daya**
   - ❌ Port tetap tanpa memeriksa ketersediaan
   - ✅ Gunakan port dinamis atau periksa sebelum melakukan binding

## Pemecahan Masalah {#troubleshooting}

### Masalah: Port Sudah Digunakan {#issue-port-already-in-use}
```bash
# Find process using port
lsof -i :3000

# Kill process or use different port
xec config set ports.app 3001
```

### Masalah: Izin Kontainer {#issue-container-permissions}
```yaml
# Fix volume permissions
services:
  app:
    user: "${UID}:${GID}"
    volumes:
      - .:/app:delegated
```

### Masalah: Sinkronisasi Berkas Lambat {#issue-slow-file-syncing}
```yaml
# Optimize Docker volume performance
volumes:
  - .:/app:cached  # For read-heavy workloads
  - ./src:/app/src:delegated  # For write-heavy workloads
```

### Masalah: Variabel Lingkungan Tidak Dimuat {#issue-environment-variables-not-loading}
```javascript
// Check environment loading
await $`xec run env:check`;

// Debug specific variable
console.log(process.env.MY_VAR);
```

## Panduan Terkait {#related-guides}

- [Debugging](./debugging.md) - Men-debug skrip Xec
- [Orkestrasi Kontainer](../infrastructure/container-orchestration.md) - Alur kerja Docker lanjutan
