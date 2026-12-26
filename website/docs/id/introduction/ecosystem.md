---
sidebar_position: 5
sidebar_label: "Ekosistem"
title: "Ekosistem Xec"
description: "Ringkasan ekosistem Xec — paket, arsitektur, dan integrasi"
slug: "/id/docs/introduction/ecosystem"
locale: "id"
canonicalId: "introduction/ecosystem"
canonicalSha256: "cea0581970973e74"
---

# Ekosistem Xec {#the-xec-ecosystem}

Xec memisahkan eksekusi perintah, koneksi SSH, operasi, pemuatan skrip,
antarmuka terminal, dan infrastruktur pengujian ke dalam paket-paket dengan pemilik yang eksplisit.
CLI menyusun kapabilitas tersebut untuk otomasi proyek. Contoh-contoh ini menggunakan
Xec 0.13.10. Paket SSH pertama kali dirilis pada 0.13.0.

## Arsitektur {#architecture}

Paket-paket tersebut membentuk lapisan: CLI tipis di atas pustaka operasi, yang dibangun di atas mesin eksekusi dan paket fondasi lainnya. Panah menunjuk dari setiap paket ke dependensinya; `@xec-sh/testing` berdiri sendiri — hanya digunakan oleh rangkaian pengujian.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Paket {#packages}

Konfigurasikan [registri proyek untuk pnpm 12](./installation.md#project-installation)
sebelum menggunakan contoh-contoh ini. URL yang sama melayani Xec dan dependensi publik.

### @xec-sh/core {#xec-shcore}
Mesin eksekusi shell. Gunakan untuk menjalankan perintah secara lokal, melalui SSH, dalam kontainer Docker, atau pada pod Kubernetes.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

Klien SSH yang dimiliki sendiri: kepercayaan host, kriptografi, sewa koneksi, saluran,
SFTP, dan penerusan (forwarding). Core mendelegasikan mekanisme ini kepadanya. Aplikasi seperti
terminal dan pengelola berkas dapat menggunakannya secara independen dari eksekusi perintah.
Lihat [panduan pustaka SSH](../ssh/overview.md) dan
[perbandingan dengan ssh2](../ssh/comparison.md) untuk API SSH.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

Paket opsional ini menerbitkan berkas reguler yang disinkronkan di Linux x64 dan arm64. `renameNoReplace` menerima handle direktori terbuka dan dua nama di direktori tersebut. Tujuan yang sudah ada mengembalikan `EEXIST`. Sinkronisasi direktori yang gagal melaporkan bahwa publikasi telah terjadi. Pemanggil dapat menggunakan pembedaan tersebut untuk merekonsiliasi catatan setelah interupsi.

`describeLinuxTree` mencatat pohon sumber tepercaya sebelum pengiriman. `linuxTreeVerifierPath` menemukan pemverifikasi statis independen untuk x64 atau arm64. Administrator penerima dapat memverifikasi pohon Linux bertahap yang lengkap sebelum menjalankan pemasang (installer). Pemverifikasi memeriksa kepemilikan, izin, konten, dan tautan simbolik internal. Simpan pemverifikasi di luar transfer dan autentikasikan secara terpisah.

### @xec-sh/ops {#xec-shops}
Pustaka operasi DevOps. Gunakan secara mandiri di proyek mana pun — tanpa memerlukan CLI.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
Komponen TUI untuk membangun antarmuka CLI — prompt, spinner, tabel, warna.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Pemuatan skrip, resolusi modul, REPL, transformasi TypeScript.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Helper Vitest untuk lingkungan pengujian Docker/SSH/Kubernetes. Vitest 5.1 adalah
peer yang diperlukan; jalankan kode berikut di dalam berkas `*.test.ts` dengan `pnpm exec vitest run`.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
Alat baris perintah xec — pembungkus tipis di atas `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## Kapan Menggunakan Paket yang Mana {#when-to-use-which-package}

| Kasus Penggunaan | Paket |
|------------------|-------|
| Saluran SSH, transfer berkas, dan kepemilikan koneksi | `@xec-sh/ssh` |
| Pembuatan skrip shell di TypeScript | `@xec-sh/core` |
| Pustaka otomasi DevOps | `@xec-sh/ops` |
| Membangun alat CLI | `@xec-sh/kit` |
| Pemuatan skrip/modul | `@xec-sh/loader` |
| Infrastruktur pengujian | `@xec-sh/testing` |
| CLI siap pakai | `@xec-sh/cli` |

## Prinsip Desain Utama {#key-design-principles}

1. **Utamakan pustaka** — Semua fungsionalitas berada di dalam pustaka (`core`, `ops`), CLI hanyalah pembungkus tipis
2. **Tanpa ketergantungan vendor** — Gunakan paket mana pun secara independen
3. **Aman secara tipe (Type-safe)** — TypeScript penuh dengan mode strict, tanpa `any` di API publik
4. **Lintas runtime** — Berjalan di Node.js, Bun, Deno
5. **Dapat disusun (Composable)** — Padu padankan paket sesuai kebutuhan
6. **Siap produksi** — Pengumpulan koneksi, kebijakan percobaan ulang, pemeriksaan kesehatan, manajemen rahasia
