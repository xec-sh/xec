---
title: "Pola Chaining"
description: "Susun pengaturan eksekusi, pipeline, dan transformasi hasil dengan API publik Xec"
slug: "/id/docs/scripting/patterns/chaining"
locale: "id"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Pola Method Chaining {#method-chaining-patterns}

Konfigurasikan perintah sebelum memulainya, tunggu hasilnya, lalu transformasikan hasilnya. Engine bersama membawa nilai bawaan di seluruh perintah. Pipeline dan Workflow mendeskripsikan dependensi di seluruh langkah.

## Method Chaining Dasar {#basic-method-chaining}

### Metode Chain ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Setiap perintah dieksekusi sekali. Menunggu (`await`) `ProcessPromise` yang sama berulang kali akan mengamati eksekusi yang sama. Terapkan pengubah (modifier) sebelum melakukan `await`, membaca `.spawned`, atau meneruskan hasilnya melalui pipe.

### Chaining Kondisional {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Chain Pola Builder {#builder-pattern-chains}

### Builder Perintah {#command-builder}

Engine yang dikonfigurasi dengan `.cd()`, `.env()`, dan `.timeout()` menyediakan nilai bawaan yang dapat digunakan kembali. Pengubah per perintah dapat menimpanya.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Builder Pipeline {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline memvalidasi dependensi sebelum eksekusi. Hasilnya mencakup langkah yang gagal, dilewati, dan dibatalkan. Pemanggil harus memeriksa `success` saat memutuskan apakah akan melanjutkan.

## Chaining Fungsional {#functional-chaining}

### Komposisi Fungsi Pipe {#pipe-function-composition}

Transformasikan keluaran yang telah selesai dengan fungsi bertipe biasa.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Pembungkus yang Dapat Dirangkai {#chainable-wrapper}

Gunakan engine publik untuk mengikat direktori aplikasi sekali saja. Fungsi domain kecil dapat mengembalikan `ProcessPromise`-nya, sehingga tetap mempertahankan `.timeout()`, `.signal()`, dan `.nothrow()` bagi pemanggil.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Pola Chain Kompleks {#complex-chain-patterns}

### Chain Bercabang {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Router Chain {#chain-router}

Validasikan pilihan eksternal terhadap perintah yang diizinkan aplikasi Anda. Pertahankan teks skrip sebagai milik aplikasi.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Pola Chain Asinkron {#async-chain-patterns}

### Chain Berurutan {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Perilaku perintah bawaan akan melempar kesalahan saat keluar gagal. Oleh karena itu, pemasangan yang gagal mencegah pernyataan berikutnya berjalan.

### Chain Paralel {#parallel-chain}

Kirimkan deskripsi perintah ke penjadwal sehingga penjadwal mengontrol kapan setiap perintah dimulai.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Promise yang sudah dimulai mengonsumsi sumber daya sebelum penjadwal menerimanya. Teruskan string atau objek `Command` ketika batas konkurensi harus mengontrol pengiriman (dispatch).

## Chain Transformasi {#transformation-chains}

### Chain Transformator Hasil {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` mentransformasikan keluaran perintah yang di-buffer setelah selesai. Keluaran langsung (live output) menggunakan `.stdout()`, `.stderr()`, atau iterator baris asinkron. Lihat [pemrosesan stream](./streaming.md).

## Contoh Chaining Lengkap {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
