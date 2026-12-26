---
title: "Streaming"
description: "Mengalirkan output perintah secara langsung saat data tiba"
slug: "/id/docs/core/execution-engine/features/streaming"
locale: "id"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Streaming {#streaming}

Mesin eksekusi Xec mengalirkan (streaming) output perintah saat data tiba alih-alih
menampungnya di buffer hingga selesai, dan dapat menyalurkan output tersebut melalui pipe ke perintah lain, fungsi pemrosesan per baris, atau stream Node.js.

## Ringkasan {#overview}

Dukungan streaming (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) menyediakan:

- **Iterasi baris secara real-time** dengan `for await`
- **Operasi pipe** ke perintah lain, fungsi baris, `Transform`, atau `Writable`
- **Output gabungan** (`stdall`) yang mempertahankan urutan kedatangan stdout dan stderr
- **Akses proses langsung** (`.spawned`/`.child`) untuk membangun pipeline stream kustom

## Streaming Dasar {#basic-streaming}

### Iterasi Baris demi Baris {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Ini hanya mengiterasi stdout.

### Callback Baris {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` dan `.stderr((line) => ...)` **tidak** melakukan ini —
`.stdout()` dan `.stderr()` menerima stream tujuan, mode stream, atau callback potongan data (chunk). `.pipe(fn)` mengelompokkan stdout menjadi baris-baris.

### Streaming ke File {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Operasi Pipe {#pipe-operations}

### Piping Perintah {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Target pipeline dapat berupa `ProcessPromise` lazy, string perintah, objek perintah, atau tagged template. Konfigurasikan setiap perintah sebelum menjalankan pipeline. Hasil yang selesai berisi output dan metadata.

### Piping Lintas Lingkungan {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Target mempertahankan adapter dan opsinya. Gunakan API transfer untuk file besar atau biner. Pipeline perintah dapat mem-buffer output sesuai dengan implementasi adapter dan pipeline.

## Transform Stream {#transform-streams}

### Transformasi Data {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`pipeUtils`, yang juga diekspor dari `@xec-sh/core`, memiliki beberapa transform
siap pakai untuk hal ini: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)`, dan `pipeUtils.tee(...destinations)`
(menulis setiap chunk ke semua tujuan, lalu meneruskannya).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Pemrosesan Baris {#line-processing}

Untuk pemrosesan berorientasi baris, `.pipe(fn)` (ditunjukkan di atas) lebih sederhana daripada
membuat `Transform` secara manual dan sudah di-buffer per baris dengan benar — callback `transform()` pada `Transform` mentah menerima chunk sembarang, sehingga memisahkan
berdasarkan `\n` di dalamnya dapat memecah satu baris ke dalam dua pemanggilan. `.pipe(fn)`
tidak memiliki masalah tersebut:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Manajemen Multi-Stream {#multi-stream-management}

### Penanganan Stream Terpisah {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Untuk bereaksi secara berbeda terhadap stdout dan stderr saat keduanya tiba, baca langsung dari
handle proses aktif:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Output Gabungan {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Streaming Log {#log-streaming}

### Log Real-Time {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Agregasi Log Multi-Sumber {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Membangun Pipeline Kustom {#building-a-custom-pipeline}

`.spawned` akan me-resolve ke `ProcessHandle` aktif setelah perintah berjalan,
dengan stream Node.js `stdout`/`stderr`/`stdin` yang sebenarnya — cara untuk menjangkau
API stream bawaan Node (`pause()`/`resume()`, `pipeline()`, `highWaterMark` kustom,
dan sebagainya) untuk apa pun yang tidak ditangani secara langsung oleh `.pipe()`/`.stdout()`:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Penanganan Error pada Stream {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Praktik Terbaik {#best-practices}

### Yang Harus Dilakukan ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### Yang Harus Dihindari ❌ {#donts-}

Pilih tujuan sebelum melakukan `await` pada eksekusi. Lacak penyelesaian dan error tujuan, lepaskan stream yang dimiliki di blok `finally`, dan jaga agar batas output sesuai dengan perilaku buffering adapter. `ExecutionResult` yang dikembalikan merepresentasikan perintah yang telah selesai.

## Detail Implementasi {#implementation-details}

Streaming diimplementasikan di:
- `packages/core/src/core/process-context.ts` - iterasi baris (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` dan `pipeUtils`
- `packages/core/src/types/process-handle.ts` - handle proses aktif yang seragam

## Lihat Juga {#see-also}

- [API Eksekusi](/id/docs/core/execution-engine/api/execution-api)
- [Operasi Pipe](/id/docs/core/execution-engine/api/chaining)
- [Operasi File](/id/docs/core/execution-engine/features/file-operations)
- [Optimasi Performa](/id/docs/core/execution-engine/performance/optimization)
