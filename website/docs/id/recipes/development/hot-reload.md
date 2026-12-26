---
title: "Alur Kerja Pengembangan Hot Reload"
description: "Menerapkan alur kerja hot reload dan pengembangan langsung menggunakan Xec"
slug: "/id/docs/recipes/development/hot-reload"
locale: "id"
canonicalId: "recipes/development/hot-reload"
canonicalSha256: "5e1217d7ccc785ae"
source_files:
  - apps/xec/src/commands/watch.ts
  - packages/loader/src/watch/file-watcher.ts
---

# Alur Kerja Pengembangan Hot Reload {#hot-reload-development-workflows}

## Masalah {#problem}

Menyiapkan alur kerja pengembangan yang efisien dengan pembangunan ulang otomatis, hot module replacement, dan pemuatan ulang browser yang tersinkronisasi di berbagai layanan dan lingkungan.

## Solusi {#solution}

Xec menyediakan kemampuan pemantauan berkas dan eksekusi perintah yang terintegrasi, sementara server pengembangan yang dipilih menangani HMR dan restart backend. Gunakan pemantau Xec bersama untuk langkah build tambahan alih-alih memperkenalkan pemantau atau protokol muat ulang kedua.

## Contoh Cepat {#quick-example}

```typescript
// The package scripts own their framework's HMR/restart behavior.
// Xec awaits both programs and propagates failure and cancellation.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`
], { maxConcurrency: 2 });
```

## Resep Hot Reload Lengkap {#complete-hot-reload-recipes}

### Konfigurasi {#configuration}

```yaml
version: '1.0'
tasks:
  dev:
    description: Start the project development servers
    command: xec run scripts/dev-server.ts
  watch-assets:
    description: Rebuild additional assets through Xec's shared watcher
    command: xec watch local "src/assets/**/*" --command "npm run build:assets"
```

### Server Pengembangan Full-Stack {#full-stack-development-server}

```typescript
// scripts/dev-server.ts
import { $ } from '@xec-sh/core';

// Vite/React/your backend runtime own HMR and process replacement. Xec does not
// create another WebSocket protocol or rewrite the application's configuration.
// Define these scripts in package.json before starting this orchestrator.
await $.parallel.all([
  $`npm run dev:frontend`,
  $`npm run dev:backend`,
  $`xec watch local "src/assets/**/*" --command "npm run build:assets"`
], { maxConcurrency: 3 });
```

### Hot Reload Pengembangan Mobile {#mobile-development-hot-reload}

```typescript
// Let the project's installed mobile toolchain own hot reload and device selection.
// Start the desired emulator separately; do not start every device implicitly.
const platform = args[0];
if (platform === 'react-native') {
  await $`npm run dev:mobile`;
} else if (platform === 'flutter') {
  await $`flutter run --hot`;
} else {
  throw new Error('Select react-native or flutter');
}
```

## Contoh Penggunaan {#usage-examples}

```bash
# Start full development environment
xec dev

# Watch specific files
xec watch local "src/**/*.ts" --command "npm run build"

# Run the full-stack script directly
xec run scripts/dev-server.ts

# Mobile development
xec run scripts/mobile-dev.ts react-native
```

## Praktik Terbaik {#best-practices}

1. **Gunakan pemantauan berkas secara efisien** dengan pola pengabaian yang tepat
2. **Lakukan debounce pada perubahan cepat** untuk menghindari pembangunan ulang yang berlebihan
3. **Terapkan penghentian yang anggun (graceful shutdown)** untuk semua proses
4. **Gunakan hot module replacement** jika memungkinkan
5. **Pisahkan proses build dan serve**
6. **Pantau penggunaan memori** selama sesi pengembangan yang panjang
7. **Lakukan cache dependensi** untuk pembangunan ulang yang lebih cepat

## Pemecahan Masalah {#troubleshooting}

### Port Sudah Digunakan {#port-already-in-use}

Periksa listener dan port server yang dikonfigurasi. Hentikan hanya proses pengembangan yang Anda miliki, atau pilih port lain melalui konfigurasi server tersebut.

```bash
lsof -i :3000
```

### Hot Reload Tidak Berfungsi {#hot-reload-not-working}

Periksa output server pengembangan terlebih dahulu. Pastikan path yang dipantau, direktori yang diabaikan, serta apakah perkakas mengharapkan restart penuh atau mendukung HMR. Gunakan pemantau Xec untuk berkas di luar grafik pemantauan framework tersebut; hindari dua perkakas membangun ulang direktori output yang sama.

## Topik Terkait {#related-topics}

- [Pengaturan Basis Data](database-setup.md)
- [Mocking API](api-mocking.md)
- [Pembuatan Data Uji](test-data.md)
- [Pengembangan Docker](../deployment/docker-deploy.md)
