---
title: "Arsitektur"
description: "Arsitektur teknis dan desain Xec"
slug: "/id/docs/introduction/architecture"
locale: "id"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Arsitektur {#architecture}

## Ringkasan Sistem {#system-overview}

Xec memiliki tiga titik masuk untuk model eksekusi yang sama: CLI untuk operasi langsung, skrip TypeScript dan pemanggilan pustaka untuk kontrol terprogram, serta tugas proyek untuk alur kerja yang dapat diulang. Core memiliki tanggung jawab atas eksekusi perintah; Ops memiliki tanggung jawab atas komposisi operasi. CLI menambahkan penguraian argumen, konfigurasi, dan interaksi tanpa membuat execution engine terpisah.

Halaman ini menjelaskan arsitektur repositori. Versi yang terpasang hanya mengekspos API yang telah dipublikasikan; perubahan sumber yang belum dirilis tidak otomatis tersedia hanya karena dokumentasinya berubah. [Kapan menggunakan Xec](./when-to-use.md) menjelaskan pilihan antara titik masuk tersebut beserta batasannya.

## Struktur Monorepo {#monorepo-structure}

Perintah Xec yang dipublikasikan mengelola alur kerja repositori; Turborepo mengelola graf pembangunan (build graph) dan cache workspace:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Aplikasi CLI (@xec-sh/cli) — pembungkus tipis (thin wrapper)
- `packages/`
  - `core/` — Mesin eksekusi shell (@xec-sh/core)
  - `ssh/` — Protokol SSH, trust, dan kepemilikan koneksi (@xec-sh/ssh)
  - `ops/` — Pustaka operasi DevOps (@xec-sh/ops)
  - `kit/` — Komponen TUI/CLI (@xec-sh/kit)
  - `loader/` — Pemuatan skrip & modul (@xec-sh/loader)
  - `testing/` — Utilitas pengujian bersama (@xec-sh/testing)
- `.xec/`
  - `commands/` — Perintah proyek bawaan dan skema argumennya
  - `lib/` — Implementasi perintah repositori bersama
  - `config.yaml` — Alur kerja proyek
- `website/` — Situs dokumentasi Lumen + Prism
- `turbo.json` — Graf tugas dan cache workspace
:::
### Ketergantungan Paket {#package-dependencies}

Panah mengarah dari setiap paket ke paket yang diimpornya saat runtime. `@xec-sh/testing` tidak ditampilkan — paket ini tidak bergantung pada paket Xec lainnya dan digunakan oleh rangkaian pengujian Vitest melalui peer runner yang diwajibkan.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Komponen Inti {#core-components}

### 1. Execution Engine {#1-execution-engine}

Execution engine (`packages/core/src/core/execution-engine.ts`) adalah komponen pusat yang:

- Mengurai template perintah
- Memilih adapter yang sesuai
- Mengelola siklus hidup eksekusi
- Menangani streaming dan buffering
- Menyediakan penanganan kesalahan

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Sistem Adapter {#2-adapter-system}

Adapter (`packages/core/src/adapters/`) menyediakan implementasi spesifik lingkungan:

#### Antarmuka Adapter Dasar {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Implementasi Adapter {#adapter-implementations}

- **LocalAdapter**: Eksekusi proses lokal bawaan
- **SSHAdapter**: Eksekusi jarak jauh melalui SSH
- **DockerAdapter**: Eksekusi kontainer melalui Docker API
- **KubernetesAdapter**: Eksekusi pod melalui kubectl

### 3. Penyusun Perintah {#3-command-builder}

Engine mengurai tagged template, meng-escape nilai yang diinterpolasikan, dan meneruskan `Command` ke adapter terpilih. Sintaks shell berupa string tetap eksplisit; nilai interpolasi bukan merupakan program shell:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Manajemen Koneksi {#4-connection-management}

#### Pool Koneksi {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Pool Koneksi SSH {#ssh-connection-pool}

Dalam arsitektur 0.13.0 yang dipublikasikan, `@xec-sh/ssh` mengelola pool ini. Core mengelola kebijakan perintah dan pemetaan hasil, tanpa registri koneksi kedua. Lihat [koneksi dan kegagalan](../ssh/connections.md).

- Mempertahankan koneksi SSH yang persisten
- Ukuran pool dan batas waktu menganggur (idle timeout) dapat dikonfigurasi
- Koneksi yang mati dibuang; hasil jarak jauh yang tidak pasti tidak dijalankan ulang secara diam-diam
- Pemeriksaan kesehatan koneksi

### 5. Lapisan CLI {#5-cli-layer}

CLI (`apps/xec/src/`) menyediakan:

- Penguraian dan perutean perintah
- Pemuatan konfigurasi
- Eksekusi skrip
- Manajemen tugas
- Fitur interaktif

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Aliran Data {#data-flow}

### Aliran Eksekusi Perintah {#command-execution-flow}

Sebuah perintah bergerak dari CLI melalui engine ke adapter terpilih, dan hasilnya mengalir kembali melalui jalur yang sama:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Pemuatan Konfigurasi {#configuration-loading}

Konfigurasi digabungkan dari tiga sumber sebelum eksekusi dimulai:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Pemrosesan Template Literal {#template-literal-processing}

### Fase Penguraian {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Fase Kompilasi {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Arsitektur Kesalahan {#error-architecture}

### Hierarki Kesalahan {#error-hierarchy}

Kegagalan eksekusi menggunakan kelas kesalahan yang diekspor di `packages/core/src/core/error.ts`. Kesalahan input dan aplikasi juga dapat berupa error JavaScript biasa. Gunakan kelas asli beserta field `code`/`kind` yang stabil:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Aliran Kesalahan {#error-flow}

Eksekusi yang gagal muncul sebagai subkelas yang sesuai dengan jenis masalahnya:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Optimasi Kinerja {#performance-optimizations}

### 1. Pooling Koneksi {#1-connection-pooling}

- **SSH**: Menggunakan ulang koneksi SSH di berbagai perintah
- **Docker**: Mempertahankan koneksi klien Docker
- **Kubernetes**: Mempertahankan konteks dan kubeconfig yang dipilih secara eksplisit untuk setiap operasi

### 2. Pemuatan Malas (Lazy Loading) {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Pemrosesan Stream {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Eksekusi Paralel {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Arsitektur Keamanan {#security-architecture}

### 1. Sanitasi Input {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Manajemen Rahasia {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Model Izin {#3-permission-model}

Xec berjalan dengan hak akses proses lokal dan identitas jarak jauh yang dikonfigurasi. Xec bukanlah sandbox sistem operasi. Gunakan identitas layanan dan kredensial target yang terbatas, serta aktifkan hanya adapter dan operasi yang dibutuhkan aplikasi Anda. Escaping perintah dan penyamaran log diagnostik tidak menggantikan otorisasi.

## Titik Ekstensi {#extension-points}

### 1. Adapter Kustom {#1-custom-adapters}

Implementasi adapter mengikuti kontrak internal `BaseAdapter` dan registri engine. Ini merupakan kontribusi pada Core, bukan API plugin publik yang terpisah. [Panduan pengembangan adapter](../core/execution-engine/adapters/concept.md) menjelaskan validasi, streaming, kesalahan, dan pembuangan sumber daya (disposal). Jangan menyalin antarmuka ringkas dari dokumentasi menjadi mekanisme eksekusi yang terpisah.

### 2. Hook Perintah {#2-command-hooks}

Gunakan hook dan jenis event yang dideklarasikan oleh engine untuk observasi. Pisahkan telemetri dari input yang dapat dieksekusi serta pertahankan propagasi kesalahan dan pembatalan. [Referensi execution-engine](../api/execution-engine.md) mendokumentasikan antarmuka publiknya.

### 3. Sistem Plugin {#3-plugin-system}

CLI menemukan perintah proyek dari `.xec/commands`; pustaka dikomposisikan melalui impor dan fungsi biasa. Tidak ada kontrak publik `Plugin.install(xec)` yang terpisah. Lihat [membuat perintah](../commands/custom/creating-commands.md).

## Arsitektur Pengujian {#testing-architecture}

### Pengujian Unit {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Pengujian Integrasi {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Utilitas Pengujian {#test-utilities}

`@xec-sh/testing` menyediakan fixture SSH/Docker bernama, pengelola klaster Kind, penemuan biner, dan validasi nama shell. Paket ini memerlukan runner Vitest yang telah dideklarasikan; fixture yang dilewati harus tetap terlihat pada hasil pengujian.

## Sistem Build {#build-system}

### Pipeline Turborepo {#turborepo-pipeline}

Repositori menggunakan Xec CLI yang telah dipublikasikan dan dikunci versinya untuk menjalankan tugas proyek dari `.xec/config.yaml`. Xec mengelola alur kerja dan kebijakan rilis; Turbo mengelola graf ketergantungan workspace, urutan build, dan cache tugas. `pnpm build` memanggil `xec run build`, yang menjalankan `turbo run build --filter=@xec-sh/cli`. Perintah ini memilih CLI beserta build prasyaratnya. `pnpm build:full` membangun seluruh workspace.

Build bergantung pada hasil build ketergantungan workspace-nya. Pemeriksaan tipe menunggu deklarasi publik yang telah dibangun tersebut, lalu menggunakan ulang cache tugas Turbo. Konfigurasi TypeScript bersama dan peluncur kompilator menjadi input cache global yang eksplisit: mengubah cara kompilasi sebuah paket akan membatalkan validitas hasil cache yang terdampak. Perintah repositori memiliki pemeriksaan tipe terpisah di `.xec/tsconfig.json` dan di-lint bersama sumber paket.

Setiap skrip paket memanggil driver yang dipublikasikan dari root repositori: misalnya `pnpm --dir ../.. run package:build packages/core`. Skrip root menggunakan Node untuk menjalankan Xec CLI yang dikunci secara langsung, termasuk di dalam snapshot rilis terisolasi dengan ketergantungan yang baru dipasang. Pipeline Ops bersama memvalidasi konfigurasi kompilator, menghasilkan output ke direktori saudara privat dari `dist`, membundel Kit dengan Bun secara opsional, dan memeriksa output sebelum mengganti `dist`. Pipeline ini mempertahankan jalur source-map dan mengecualikan berkas cache kompilator dari artefak. `xec package clean` hanya menghapus `dist` yang dihasilkan oleh paket tersebut. Kedua operasi memperoleh kunci (lock) per paket yang sama seperti persiapan rilis.

Kegagalan kompilasi membiarkan artefak sebelumnya tetap utuh. Pemasangan yang gagal akan memulihkannya ketika sistem berkas mengonfirmasi pemulihan tersebut; pemulihan yang gagal tetap menyimpan direktori lama dan baru beserta kunci kepemilikannya untuk diperiksa. Publikasi dua-rename ini bukanlah transaksi sistem berkas yang bersifat crash-atomic: proses yang mati di antara pergantian nama memerlukan rekonsiliasi atas jalur-jalur persis tersebut. Kesalahan pembersihan tetap mempertahankan kegagalan asli alih-alih menutupinya.

Cache hit Turbo adalah hasil tugas yang dapat digunakan ulang, bukan penerimaan rilis. API rilis secara terpisah memeriksa identitas sumber, byte arsip, dan kontrak konsumen sebelum publikasi. Pemeriksaan integrasi native tetap memerlukan runtime aktual dan fixture eksternal. Pemeriksaan tersebut tidak dapat digantikan oleh hasil unit yang sebelumnya di-cache.

### Konfigurasi TypeScript {#typescript-configuration}

Build dan pemeriksaan tipe menggunakan **TypeScript 7** melalui alias `@typescript/native` yang dideklarasikan. Berkas eksekusi `tsc`-nya dipilih oleh skrip paket dan peluncur kompilator bersama. Impor `typescript` secara terpisah diikat ke API Kompilator JavaScript TypeScript 6 untuk alat yang memeriksa AST sumber; hal itu tidak memilih kompilator build.

`tsconfig.json` di root menyediakan pemeriksaan ketat dan semantik modul NodeNext. Konfigurasi paket mendeklarasikan batas sumber/output masing-masing. Emisi JavaScript dan pembuatan deklarasi merupakan bagian dari build paket; `typecheck` menggunakan `--noEmit`. Versi pasti yang terpasang berasal dari lockfile yang dikunci.

Mengubah orkestrator tidak membuat kompilator menjadi lebih cepat. Evaluasi kecepatan build ujung-ke-ujung dengan sumber, kompilator, mesin, dan kondisi cache yang sama, termasuk kasus build tanpa perubahan dan perubahan satu paket. Pertahankan pemilik graf/cache secara eksplisit alih-alih menambahkan penjadwal build kedua di dalam perintah proyek.

## Arsitektur Deployment {#deployment-architecture}

### Publikasi Paket {#package-publishing}

Repositori mendaftarkan `workspaceRelease` dari `@xec-sh/cli/release`. Kebijakannya menetapkan cakupan paket, repositori GitHub, registri, CI yang diwajibkan, dan pemeriksaan arsip untuk Core, SSH, dan helper Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Percobaan ulang menggunakan byte yang disegel dan rentang catatan rilis asli. Jika hanya pemulihan GitHub yang tersisa, `--github-only` memverifikasi inventaris registri secara penuh sebelum menulis rilis. Lihat [Rilis paket terverifikasi](../ops/release.md) untuk prasyarat, autentikasi, dan pemulihan.

### Saluran Distribusi {#distribution-channels}

Registri Omnitron menyajikan paket npm publik, termasuk klien SSH. GitHub Releases mencatat tag terverifikasi, catatan rilis, dan inventaris paket. Resep workspace tidak memublikasikan biner mandiri, image Docker, ataupun formula Homebrew.

## Arsitektur dokumentasi {#future-architecture}

### Lumen dan Prism {#planned-enhancements}

Situs web dibangun dengan paket Lumen dan Prism yang dipublikasikan dan dikunci versinya di `website/package.json`. Lumen menangani kompilasi Markdown, penyorotan kode, pemeriksaan tautan korpus, pengindeksan pencarian, dan hidrasi React selektif. Prism menyediakan tema bersama, kontrol, dan primitif interaksi yang aksesibel.

Xec menjalankan build situs dan memverifikasi kontrak rute/jangkar (route/anchor) publik. Contoh pada halaman beranda berasal dari satu inventaris sumber yang digunakan bersama oleh rendering server, tab interaktif, aksi salin, dan pemeriksaan kompilator dokumentasi. Perintah bawaan `xec docs check` mengompilasi contoh terhadap ekspor publik workspace yang telah dibangun; perintah ini tidak mengeksekusinya atau menggantinya dengan stub API. Pengujian browser memverifikasi halaman yang dihasilkan. [Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) menjelaskan pemeriksaan terlingkup serta perbedaan antara driver yang dipublikasikan dan deklarasi kandidat workspace.

Ketergantungan tugas, pipeline, dan orkestrasi alur kerja adalah kemampuan [Ops](../ops/index.md) yang sudah ada; situs web tidak mengimplementasikan mesin tugas terpisah.

## Tanggung jawab arsitektural {#summary}

Pertahankan setiap jaminan pada pemiliknya masing-masing. Core menjaga identitas eksekusi, hasil, stream, dan semantik siklus hidup. Ops mengomposisikan kemampuan tersebut menjadi operasi dengan kebijakan kegagalan dan pemulihan yang eksplisit. CLI mengekspos operasi tersebut kepada manusia dan agen dengan validasi argumen bawaan. Dokumentasi dan pengujian harus menjalankan jalur publik yang sama; keberhasilan yang dilaporkan harus menggambarkan hasil yang benar-benar teramati, bukan operasi yang dilewati atau belum diimplementasikan.


## Lihat juga {#related-documentation}

- [Konsep inti](./core-concepts.md).
- [Mesin eksekusi](../core/execution-engine/overview.md).
- [Pengembangan adapter](../core/execution-engine/adapters/concept.md).
- [Kinerja dan optimasi](../core/execution-engine/performance/optimization.md).
