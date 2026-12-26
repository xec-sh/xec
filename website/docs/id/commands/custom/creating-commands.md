---
title: "Membuat Perintah Kustom"
description: "Menambahkan perintah khusus proyek di bawah .xec/commands"
slug: "/id/docs/commands/custom/creating-commands"
locale: "id"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Membuat Perintah Kustom {#creating-custom-commands}

Gunakan perintah proyek saat suatu operasi memerlukan argumen, validasi, dan bantuan tersendiri. Letakkan perintah tersebut di `.xec/commands/` dan jalankan sebagai `xec <name>`. Gunakan tugas untuk urutan yang terkonfigurasi, atau skrip TypeScript untuk program yang dapat digunakan kembali; perintah kustom tidak memerlukan runner CLI kedua.

## Struktur Perintah {#command-structure}

Berkas perintah mengekspor fungsi yang menerima program
[Commander](https://github.com/tj/commander.js) milik CLI dan mendaftarkan dirinya sendiri:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

Ekspor dapat diberi nama `command`, `setup`, atau berupa ekspor default — loader menerima ketiganya. Nama yang didaftarkan harus sesuai dengan nama berkas yang ditemukan (atau nama bersarangnya). TypeScript ditransformasi sesuai permintaan; mengimpor perintah hanya boleh mendaftarkan skemanya. Letakkan efek samping di dalam aksinya agar bantuan dan penemuan perintah tetap aman. Pasang `commander` sebagai dependensi pengembangan untuk tipe `Command` yang digunakan dalam contoh-contoh ini.

Loader 0.13.0 mempertahankan direktori asli untuk impor TypeScript bersarang, termasuk impor yang dilakukan kemudian oleh suatu aksi. Ini memerlukan hook modul sinkron milik Node (Node 22.15 atau yang lebih baru dengan API tersebut; CLI memerlukan Node 22.18). Sebaliknya, npm 0.12.0 memindahkan entri yang telah ditransformasi ke `.xec/.tmp/`, sehingga impor relatif dan `import.meta.url` dapat merujuk ke lokasi yang salah. Perbaikan ini tersedia di 0.13.0.

## Apa yang Dapat Digunakan Perintah {#what-a-command-can-use}

### Variabel global skrip — tanpa impor {#script-globals--no-imports}

Setiap variabel global yang tersedia untuk skrip `xec run` tersedia di dalam perintah:
`$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml`,
dan lainnya. Lihat [Konteks Eksekusi](../../scripting/basics/execution-context.md)
untuk daftar lengkapnya.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Impor bertipe — bahkan di proyek kosong {#typed-imports--even-in-a-bare-project}

Untuk IntelliSense dan dependensi eksplisit, impor paket secara statis.
Pada Node CLI yang didukung, `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit`, dan
`@xec-sh/loader` adalah dependensi bawaan yang disediakan untuk perintah Anda
ketika proyek belum memasangnya. Proyek yang *telah* memasangnya —
untuk menyematkan versi — tetap menggunakan salinannya sendiri: resolusi biasa selalu diutamakan. Pasang paket-paket tersebut di proyek saat Anda memerlukan tipe editor atau versi runtime yang disematkan. Impor pihak ketiga lainnya harus dideklarasikan dan dipasang oleh proyek.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Target {#targets}

Mesin eksekusi memiliki kendali atas eksekusi jarak jauh dan kebijakan transportasinya. Lakukan pratinjau sebelum membuat mesin atau menjalankan perintah apa pun; flag saja tidak membuat suatu aksi aman untuk dipratinjau. Contoh baca-saja ini memerlukan sidik jari host-key yang diverifikasi secara independen dan agen SSH:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Deployment juga memerlukan kontrak artefak, kepemilikan, dan pemulihan aplikasi. Mengunggah direktori dan memulai ulang proses bukanlah deployment transaksional. Gunakan kembali API deployment pemiliknya alih-alih menyematkan protokol rilis terpisah di dalam aksi CLI.

### Konfigurasi proyek {#project-configuration}

Konfigurasi yang digunakan oleh bagian CLI lainnya dapat diakses dengan satu impor:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Penemuan Perintah {#discovery}

Xec mencari berkas perintah di:

1. `.xec/commands/` dan `.xec/cli/` di direktori saat ini
2. `.xec/commands/` di direktori induk, hingga tiga tingkat ke atas
3. Direktori di `XEC_COMMANDS_PATH`, dipisahkan oleh pemisah jalur platform
   (`:` di Unix, `;` di Windows pada sumber saat ini; npm 0.12.0 memisahkan dengan `:`)

Berkas dengan ekstensi `.js`, `.mjs`, `.ts`, `.tsx` akan didaftarkan; `.test.*`,
`.spec.*`, dan berkas bertitik (dot-files) dilewati. Perintah dinamis dengan nama yang sama dengan perintah bawaan akan menggantikannya.

### Perintah bersarang {#nested-commands}

Subdirektori menjadi nama yang dipisahkan titik dua:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Deskripsi dan Alias Tanpa Eksekusi {#descriptions-and-aliases-without-execution}

`xec --help` harus mencetak satu baris per perintah tanpa mengeksekusi setiap berkas perintah — memuat semuanya akan menjalankan transformasi TypeScript dan apa pun yang diimpor tiap berkas, hanya untuk mencetak satu kalimat. Jadi proses penemuan *membaca* berkas dan mengambil:

1. Argumen literal pertama `.description('...')`, atau properti literal
   `description: '...'`
2. Jika tidak ada, baris pertama dari komentar `/** ... */` yang membuka berkas
3. Jika tidak ada, komentar baris `// Description: ...`

Alias bekerja dengan cara yang sama: string literal `.alias('...')` dan `.aliases([...])`
diproses sebelum berkas pernah dimuat, sehingga `xec dep` menemukan perintah `deploy` Anda. Deskripsi atau alias yang *dihitung* saat runtime tidak terlihat sampai perintah benar-benar dipanggil — pertahankan nilainya sebagai literal.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Perintah yang benar-benar dipanggil selalu dimuat sepenuhnya, sehingga opsi dan `--help` miliknya sendiri berfungsi nyata.

## Kesalahan dan Kode Keluar {#errors-and-exit-codes}

Melempar kesalahan dari suatu aksi akan dilaporkan dan keluar dengan kode bukan nol — di CI itulah hasil yang dapat diamati. Perintah yang gagal mungkin sudah menerapkan perubahan; pertahankan penyebabnya dan periksa tujuan sebelum mencoba lagi:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Menguji Perintah {#testing-commands}

Berkas perintah adalah modul; ujilah layaknya modul:

Impor fungsi `command` yang diekspor dari berkas perintah aktual Anda di dalam suite Vitest, lalu daftarkan pada `Command` Commander yang baru. Pastikan nama, opsi, dan deskripsi yang terdaftar, serta panggil CLI nyata untuk menguji perilaku eksekusi yang dapat diamati. [Panduan pengujian perintah](./command-testing.md#output-capture) berisi pengujian lengkap terhadap CLI yang terpasang.

Secara end-to-end, CLI itu sendiri adalah harness-nya:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Pemecahan Masalah {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

Pada loader 0.13.0, tidak ada sumber TypeScript yang dipindahkan.
`import.meta.url` mempertahankan URL berkas asli dengan kueri graf privat; gunakan
`fileURLToPath(import.meta.url)` untuk jalurnya atau `new URL('./asset', import.meta.url)`
untuk data relatif. Setiap pemuatan mendapatkan status ESM lokal yang independen; paket biasa dan
CommonJS mempertahankan cache normal Node. CLI mempertahankan graf selama aksi dan
pembersihan, lalu membatalkan pendaftaran hook-nya. Ini adalah kode lokal tepercaya, bukan sandbox.

Pemilik pustaka dapat menggunakan `ModuleGraph` dari `@xec-sh/loader` di 0.13.0.
Pertahankan tetap hidup selama callback tertunda dan buang (dispose) setelah selesai.
Pembuangan tidak membatalkan efek samping atau menghapus registri ESM Node; gunakan proses baru
untuk siklus watch/reload tanpa batas. npm 0.12.0 masih menulis entri sementara
dan mempertahankannya ketika `XEC_DEBUG` diaktifkan.

## Berbagi Perintah {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` menambahkan direktori ke penemuan perintah
- `.xec/commands/` milik direktori induk melayani setiap proyek di bawahnya —
  root monorepo adalah tempat alami untuk perintah bersama
