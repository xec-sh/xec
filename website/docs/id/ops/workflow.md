---
sidebar_position: 4
sidebar_label: "Alur Kerja"
title: "Mesin Alur Kerja DAG"
description: "Tugas asinkron dengan dependensi tervalidasi, pengiriman data, dan pembatalan"
slug: "/id/docs/ops/workflow"
locale: "id"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Mesin Alur Kerja {#workflow-engine}

`Workflow` menjalankan tugas asinkron, meneruskan nilai kembaliannya ke tugas dependen, dan melaporkan hasil setiap tugas. Mesin ini memvalidasi nama duplikat, dependensi yang tidak dikenal, siklus, timeout, dan kebijakan coba ulang sebelum memanggil tugas apa pun.

## Alur Kerja Dasar {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` menggunakan mesin eksekusi inti. Templat meng-escape nilai yang disubstitusikan; string merupakan sumber shell tepercaya. Keduanya bersifat asinkron. Kode keluar bukan nol menggagalkan tugas. Pada 0.12.0, ganti pembacaan sinkron seperti `ctx.exec(command).stdout` dengan `(await ctx.exec(command)).stdout`.

Untuk memeriksa kode keluar bukan nol yang sudah diperkirakan, teruskan `Command` inti biasa dengan `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Semua perintah yang dimulai dengan `ctx.exec` menjadi milik percobaan tugas tersebut. Penyelesaian menunggu semuanya, termasuk perintah yang promise-nya secara tidak sengaja tidak di-await. Kegagalan perintah yang tidak terduga membatalkan validitas percobaan tersebut; gunakan perintah nonthrowing eksplisit ketika kegagalan adalah hasil yang diharapkan.

## Pengiriman Data {#data-passing}

`ctx.taskOutput(name)` mengembalikan nilai tugas yang berhasil sebagai `unknown`. Persempit tipenya ke kontrak yang disepakati bersama oleh tugas-tugas tersebut. `ctx.vars` adalah status aplikasi bersama milik eksekusi ini; `ctx.env` mengekspos lingkungan dan penimpaan yang dideklarasikan. Keduanya tidak menggantikan deklarasi dependensi.

Tugas yang gagal memblokir turunannya. Cabang yang independen tetap dapat diselesaikan. Kondisi `when` yang bernilai salah menghasilkan tugas yang dilewati tanpa memperlakukannya sebagai kegagalan.

## Eksekusi Paralel {#parallel-execution}

Tugas yang siap dijalankan dengan `parallel: true` dieksekusi secara bersamaan; tugas lain yang siap dijalankan dieksekusi secara berurutan. Mendeklarasikan dependensi mencegah tugas dimulai sebelum masukannya selesai.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Eksekusi Kondisional {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Penanganan Galat {#error-handling}

### Penangan Kegagalan Global {#global-failure-handler}

Penangan `onFailure` yang dikonfigurasi berjalan satu kali setelah seluruh tugas selesai diproses. Penangan ini memiliki cakupan pembersihan terbatas yang baru, sehingga pembatalan eksekusi asli tidak menghalangi pembersihan yang diminta. Kegagalan pada penangan ini dicatat sebagai `failureHandlerError`; kegagalan ini tidak menggantikan galat tugas asli.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Lanjutkan saat Galat {#continue-on-error}

`continueOnError: true` memungkinkan tugas dependen tetap berjalan setelah tugas sebelumnya gagal. Hasilnya tetap `status: 'failed'` dengan `continued: true`; ringkasan tetap menghitung kegagalan tersebut. Sebuah eksekusi dapat berhasil dengan kegagalan yang ditoleransi secara eksplisit ini. Pembatalan tidak pernah diperlakukan sebagai kegagalan yang ditoleransi.

### Coba Ulang {#retry}

`retry` adalah jumlah percobaan maksimum, termasuk percobaan pertama. Pengulangan hanya dimulai setelah callback sebelumnya dan perintah-perintahnya selesai. Tetapkan opsi ini hanya untuk operasi yang aman diulang.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Pembatalan {#cancellation}

Teruskan `signal` ke `run`. Perintah inti mewarisi sinyal tersebut dan tenggat waktu percobaan. Tugas fungsi harus meneruskan `ctx.signal` ke pekerjaan asinkronnya sendiri dan menyelesaikan pembersihannya sebelum kembali. Timeout tidak membuat JavaScript yang belum selesai menghilang: runner tetap menunggu callback, dan tidak memulai percobaan ulang selama callback masih berjalan.
