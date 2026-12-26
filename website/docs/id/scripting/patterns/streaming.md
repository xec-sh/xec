---
title: "Pola Streaming"
description: "Output langsung, backpressure, pembatalan, dan pemrosesan terbatas melalui Xec"
slug: "/id/docs/scripting/patterns/streaming"
locale: "id"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Pola Pemrosesan Stream {#stream-processing-patterns}

Xec memiliki kendali atas eksekusi perintah dan pembatalan. Outputnya terhubung ke stream Node dan async iterator untuk pemrosesan inkremental.

## Cara Kerja `.pipe()` yang Sebenarnya {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` menunggu perintah yang telah selesai dan meneruskan output yang terkumpul. Konfigurasikan perintah sebelum memanggilnya.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Untuk output langsung, konfigurasikan `.stdout()` dan `.stderr()`, konsumsi async iterator perintah, atau akses stream yang dapat dibaca melalui `await command.spawned`. Gunakan batas waktu atau `AbortSignal` untuk perintah yang mengikuti log tanpa batas waktu.

## Streaming Output Dasar {#basic-output-streaming}

### Streaming ke Konsol {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Perintah terselesaikan setelah proses selesai dan output dikirimkan. Nilai keluar non-nol akan menolaknya. Stream output global tetap terbuka.

### Streaming ke Berkas {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Adapter lokal mengakhiri tujuan berkas yang diberikan dan menunggu penyelesaiannya. Berikan tujuan terpisah untuk perintah yang berjalan bersamaan atau gunakan satu pemilik eksplisit untuk menserialisasi penulisannya.

## Pemrosesan Log Waktu Nyata {#real-time-log-processing}

### Penguraian dan Pemfilteran Log {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

Iterator mempertahankan karakter UTF-8 dan batas baris utuh di seluruh potongan data. Kesalahan penguraian JSON akan diteruskan. Meninggalkan loop akan membatalkan perintah dan menunggu penyelesaiannya.

### Agregasi Log Multi-Sumber {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Setiap sumber mempertahankan urutannya sendiri. Catat stempel waktu sumber bersama stempel waktu penerimaan saat merekonstruksi event lintas mesin.

## Transformasi Stream {#stream-transformation}

### Pipeline Transformasi Data {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Pipeline Node meneruskan kesalahan tujuan dan menutup inputnya. Iterator Xec menjaga masa hidup proses terkait tetap terikat pada pipeline tersebut.

### Pemrosesan Stream JSON {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Validasikan setiap rekaman yang didekode terhadap skema aplikasi sebelum menggunakan field-nya. Laporkan input yang cacat beserta sumber dan posisinya.

## Pemantauan Progres {#progress-monitoring}

### Stream Progres {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

Gunakan persentase hanya ketika produsen menyediakan total yang bermakna. Hitungan byte output mendeskripsikan aktivitas yang teramati.

## Pemrosesan Stream Paralel {#parallel-stream-processing}

### Pemroses Multi-Stream {#multi-stream-processor}

Untuk perintah independen, `$.parallel.settled()` menyediakan batas konkurensi, pembatalan, dan hasil untuk setiap perintah yang diterima. Untuk transformasi satu stream, tunggu (`await`) setiap grup terbatas sebelum mengonsumsi grup berikutnya. Pertahankan pengurutan secara eksplisit ketika penyelesaian transformasi dapat berbeda dari urutan input.

## Buffering dan Batching {#buffering-and-batching}

### Pemroses Stream Batch {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

Konsumen menyimpan paling banyak 100 baris. Untuk produsen tak terbatas, batasi juga panjang baris dan retensi output. `maxBuffer` milik engine eksekusi membatasi output perintah yang dikumpulkan dan melaporkan luapan (overflow). Tujuan writable langsung cocok untuk stream byte yang melebihi anggaran penangkapan tersebut.

## Penanganan Kesalahan dalam Stream {#error-handling-in-streams}

### Pipeline Stream Tangguh {#resilient-stream-pipeline}

Pertahankan baik hasil proses maupun kesalahan transformasi apa pun. Ulangi pembacaan dengan perintah dan tujuan yang baru. Terbitkan berkas yang telah selesai dengan penggantian nama atomik hanya setelah produsen dan penulis sama-sama berhasil. Berkas output parsial harus tetap mempertahankan status ketidaklengkapannya.

## Contoh Streaming Lengkap {#complete-streaming-example}

Ekspor terbatas ini memvalidasi setiap rekaman log dan menerbitkan outputnya hanya setelah keseluruhan stream berhasil.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
