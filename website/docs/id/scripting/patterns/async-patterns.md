---
title: "Pola Asinkron"
description: "Konkurensi, pembatalan, dan penjadwalan ketergantungan melalui Xec"
slug: "/id/docs/scripting/patterns/async-patterns"
locale: "id"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Pola Asinkron untuk Eksekusi Perintah {#async-patterns-for-command-execution}

Perintah Xec dapat di-await. Gunakan execution engine untuk kepemilikan proses dan API promise standar untuk mengoordinasikan hasilnya.

## Eksekusi Sekuensial vs Paralel {#sequential-vs-parallel-execution}

### Eksekusi Sekuensial {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Eksekusi Paralel {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Campuran Sekuensial dan Paralel {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Pola Kontrol Promise {#promise-control-patterns}

### Promise.allSettled untuk Eksekusi Tangguh {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Pola ini menunggu setiap operasi yang dikirim selesai. Dengan `.nothrow()`, periksa `result.ok` juga karena promise yang terpenuhi (fulfilled) mungkin berisi kode keluar gagal.

### Promise.race untuk Timeout {#promiserace-for-timeouts}

Berikan batas waktu perintah melalui `.timeout()`. Timer yang dilombakan terhadap sebuah perintah hanya menyelesaikan promise terluar dan membiarkan perintah tetap berjalan.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any untuk Server Cadangan {#promiseany-for-fallback-servers}

Operasi baca dapat menanyakan endpoint yang redundan. Batalkan dan tunggu percobaan yang tersisa setelah hasil sukses pertama diperoleh. Gunakan pola ini hanya jika permintaan aman dijalankan secara bersamaan.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Kontrol Konkurensi {#concurrency-control}

### Paralelisme Terbatas {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Pemrosesan Batch {#batch-processing}

Gunakan `maxConcurrent` untuk antrean kerja bergulir. Penghalang batch (batch barrier) berguna ketika kelompok berikutnya bergantung pada hasil lengkap dari kelompok saat ini. Await dan periksa hasil tersebut sebelum mengirimkan kelompok lain.

## Iterator dan Generator Asinkron {#async-iterators-and-generators}

### Generator Asinkron untuk Hasil Streaming {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Iterator Asinkron untuk Pembaruan Progres {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Iterator memancarkan baris output yang lengkap. Pengecualian (exception) dari perintah tetap merambat ke konsumen.

## Pola Asinkron Berbasis Event {#event-driven-async-patterns}

### Event Emitter untuk Operasi Panjang {#event-emitter-for-long-operations}

Pipeline menyediakan event start, output, dan penyelesaian yang bertipe aman. Gunakan observer-nya untuk memantau progres tugas. Jika sebuah observer gagal, Pipeline membatalkan eksekusi dan menolaknya (reject).

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Manajemen Antrean {#queue-management}

### Antrean Prioritas {#priority-queue}

Untuk daftar pekerjaan terbatas, urutkan deskripsi perintah berdasarkan prioritas sebelum mengirimkannya ke `$.parallel`. Penjadwal mempertahankan urutan pengiriman di dalam batas konkurensi. Mengubah prioritas pekerjaan yang sudah berjalan memerlukan penjadwalan khusus aplikasi.

## Pola Koordinasi Asinkron {#async-coordination-patterns}

### Semaphore untuk Pembatasan Sumber Daya {#semaphore-for-resource-limiting}

Bagikan satu penjadwal untuk pekerjaan yang memperebutkan satu sumber daya. Pemanggilan `$.parallel` yang terpisah memiliki batas masing-masing. Bagian kritis lintas proses dapat menggunakan utilitas `withFileLock` berbasis kernel di [Ops](../../ops/index.md).

### Sinkronisasi Barrier {#barrier-synchronization}

Sebuah langkah Pipeline dengan beberapa entri `dependsOn` menjadi layak dijalankan setelah semua ketergantungan tersebut selesai dengan sukses. Kegagalan akan melewatkan pekerjaan yang bergantung padanya dan tetap terlihat pada hasil akhir.

## Pipeline Asinkron {#async-pipelines}

### Penyusun Pipeline {#pipeline-builder}

Gunakan [Pipeline](../../ops/pipeline.md) untuk graf perintah dan [Workflow](../../ops/workflow.md) untuk tugas yang meneruskan data aplikasi bertipe. Keduanya memvalidasi ketergantungan sebelum eksekusi. Callback fungsi harus memperhatikan sinyal pembatalannya.

## Pemrosesan Stream Asinkron {#async-stream-processing}

### Transform Stream untuk Output Perintah {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Adapter lokal memperhatikan backpressure penulisan dan penyelesaiannya. Lihat [streaming](./streaming.md) untuk transformasi baris dan pembatalan.

## Contoh Alur Kerja Asinkron Lengkap {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
