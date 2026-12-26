---
sidebar_position: 1
sidebar_label: "Ringkasan"
title: "@xec-sh/ops — Pustaka Operasi DevOps"
description: "Deploy, pipeline, alur kerja, pemeriksaan kesehatan, penemuan — semuanya sebagai pustaka"
slug: "/id/docs/ops"
locale: "id"
canonicalId: "ops/index"
canonicalSha256: "2e91a933f5aad7e8"
---

# @xec-sh/ops {#xec-shops}

Gunakan Ops secara langsung di program Node.js atau impor fungsi yang sama di dalam [perintah proyek Xec](../guides/automation/workflow-design.md). Letakkan input proyek di sisi pemanggil dan bagikan implementasinya di seluruh repositori.

## Instalasi {#installation}

Atur [registri proyek](../introduction/installation.md#project-installation) untuk pnpm 12.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

## Modul {#modules}

| Modul | Tujuan | Titik masuk |
|--------|---------|-----------|
| [Deploy](./deploy) | Deployment dengan strategi & rollback | `Deployer` |
| [Pipeline](./pipeline) | Pipeline CI/CD dengan build matriks | `Pipeline` |
| [Workflow](./workflow) | Orkestrasi tugas berbasis DAG | `Workflow` |
| [Health](./health) | Pemeriksaan kesehatan HTTP/TCP/perintah | `HealthChecker` |
| [Discovery](./discovery) | Penemuan infrastruktur Docker/K8s/SSH | `Discovery` |
| [Release](./release) | Menyiapkan paket immutable dan merekonsiliasi publikasi | `@xec-sh/ops/release` |
| [Site](../guides/automation/workflow-design.md) | Memeriksa situs hasil build terhadap kontrak rute | `@xec-sh/ops/site` |
| [Audit dependensi](#design-principles) | Memeriksa setiap dokumen lockfile pnpm terhadap OSV | `@xec-sh/ops/audit` |
| [Retry](./retry) | Kebijakan percobaan ulang dengan backoff | `RetryPolicy` |
| [Config](./config) | Manajemen konfigurasi | `ConfigurationManager` |
| [Secrets](./secrets) | Penyimpanan rahasia terenkripsi | `SecretManager` |

## Contoh Cepat {#quick-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

// Read-only checks on the current machine; each step owns its executable.
const result = await Pipeline.create('toolchain')
  .step('node', { run: 'node --version' })
  .step('git', { run: 'git --version' })
  .run();

if (!result.success) throw new Error('Toolchain check failed');
console.log(result.summary);
```

Untuk operasi jarak jauh, ikat eksekutor SSH, Docker, atau Kubernetes secara eksplisit. Nama target deployment adalah label; nama tersebut tidak mengubah eksekutor lokal menjadi koneksi jarak jauh. Lihat [pengikatan target deployment](./deploy.md).

## Menggunakan ulang operasi proyek {#design-principles}

Gunakan [tugas](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline) untuk urutan tetap. Ketika beberapa repositori membutuhkan validasi yang sama, panggil API publiknya dari sebuah perintah proyek. Sebagai contoh, pemeriksaan online ini membaca lockfile pnpm yang telah di-commit dari direktori kerja.

```typescript
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';

const lock = await readFile('pnpm-lock.yaml', 'utf8');
const count = await auditPnpmLock(lock);
console.log('Checked ' + count + ' locked package versions');
```

Audit ini mencakup manajer paket dan paket platform, meskipun mesin saat ini tidak memasangnya. Audit mengirimkan nama paket dan versi ke OSV. Pastikan hal ini diizinkan untuk nama paket privat. Temuan, respons yang tidak lengkap, atau kesalahan jaringan akan menolak operasi tersebut. Di checkout Xec, `pnpm exec xec verify --audit` menjalankan pemeriksaan ini.

[Contoh situs](../guides/automation/workflow-design.md) memeriksa HTML yang dihasilkan secara luring. Untuk rilis workspace pnpm, deklarasikan alur kerja dan kebijakan arsip satu kali dengan [`workspaceRelease`](./release.md#use-the-library-in-another-workspace) dari `@xec-sh/cli/release`. Implementasinya menggunakan API rilis Ops yang sama.

## Cache build lokal bersama {#shared-local-build-caches}

`withKernelFileLock` menserialisasikan proses yang menggunakan berkas kunci lokal yang sama. Ini mendukung macOS dengan `lockf` dan Linux dengan `flock`. Platform lain menerima kesalahan eksplisit.

```typescript
import { mkdir } from 'node:fs/promises';
import { $ } from '@xec-sh/core';
import { withKernelFileLock } from '@xec-sh/ops/utils/file-lock';

await mkdir('.build-cache', { recursive: true, mode: 0o700 });
await withKernelFileLock('.build-cache/runtime.lock', async () => {
  await $`pnpm run build`;
}, 30);
```

Direktori induk harus menjadi milik pengguna saat ini dan memiliki izin privat. Symlink, berkas kunci hard-link, dan berkas yang dapat ditulis oleh pengguna lain akan ditolak. Batas waktu perolehan kunci diberikan dalam detik. Nol meminta percobaan langsung.

Deskriptor berkas yang terbuka menahan kunci hingga callback selesai. Terminasi proses melepaskannya di dalam kernel. Biarkan berkas kunci tetap berada di tempatnya di antara operasi sehingga setiap peserta memperoleh inode yang sama. Hasil dan kegagalan callback diteruskan ke pemanggil.


## Utilitas skrip {#script-utilities}

Skrip Xec menerima utilitas yang sama yang diekspos oleh `@xec-sh/ops`.

```typescript
import { which, ps, parseArgs } from '@xec-sh/ops';

const executable = await which('node');
const processes = await ps();
const args = parseArgs(['--format=json', '--verbose', '--', '-literal']);
console.log({ executable, count: processes.length, args });
```

Mulai 0.12.0, `which` bersifat asinkron. Ia menggunakan mesin eksekusi bersama dan mengembalikan `null` hanya untuk ketidakhadiran yang terkonfirmasi. Kegagalan eksekusi dan transport diteruskan. `ps` juga melaporkan kegagalan perintah dan penguraian ke pemanggilnya.

`parseArgs` mempertahankan argumen posisional di `_`, nilai yang berisi `=`, nilai numerik negatif, dan argumen setelah `--`. Kamusnya tidak memiliki prototipe objek. Nama opsi `_` dicadangkan untuk argumen posisional. Untuk skema opsi terdeklarasi dan grup opsi pendek, gunakan `util.parseArgs` milik Node.
