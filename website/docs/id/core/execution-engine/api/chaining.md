---
title: "Chaining Metode"
description: "Perangkaian metode yang fasih pada execution engine"
slug: "/id/docs/core/execution-engine/api/chaining"
locale: "id"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Chaining Metode {#chaining}

Chaining metode memungkinkan penyusunan perintah yang fasih dan mudah dibaca dengan menghubungkan beberapa operasi dalam satu ekspresi.

## Ringkasan {#overview}

Dukungan chaining (`packages/core/src/core/process-context.ts`) menyediakan:

- **Antarmuka fasih** untuk kode yang mudah dibaca
- **Operasi imutabel** yang mencegah efek samping
- **Chaining aman-tipe** dengan IntelliSense
- **Chaining kondisional** berdasarkan nilai saat runtime
- **Komposisi pipeline** untuk alur yang kompleks
- **Propagasi error** di sepanjang rantai

## Chaining Dasar {#basic-chaining}

### Chaining Metode {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

Tidak ada `.retry()` pada `ProcessPromise` — retry mengonfigurasi engine,
bukan perintah yang sudah dibuat, karena metode tersebut harus membungkus `execute()` untuk mencoba ulang
seluruh proses eksekusi. Terapkan sebelum tag template: `` $.retry({ maxRetries: 3 })`command` ``.

### Chaining Konfigurasi {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## Chaining Pipe {#pipe-chaining}

### Pipe Perintah {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### Pipe Lintas Lingkungan {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## Chaining Stream {#stream-chaining}

### Rantai Stream Output {#output-stream-chains}

`.stdout(stream)` menerima satu `Writable` — memanggilnya lebih dari sekali
tidak membangun pipeline, melainkan hanya menggantikan target sebelumnya, dan
stream sebelumnya tidak pernah menerima apa pun. Untuk mengarahkan output melalui beberapa
transformasi, hubungkan stream Node bersama terlebih dahulu secara manual, lalu teruskan
ujung awal rantai tersebut ke satu pemanggilan `.stdout()`:

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### Menangani Kedua Stream {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Callback ini menerima potongan data (chunk). Gunakan `.pipe((line: string) => ...)` untuk baris stdout atau handle proses saat konsumen stream Node diperlukan.

## Chaining Kondisional {#conditional-chaining}

### Kondisi Runtime {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### Chaining Dinamis {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Penanganan Error pada Rantai {#error-chain-handling}

### Rantai Pemulihan Error {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Pola Try-Chain {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## Rantai Transformasi {#transformation-chains}

### Transformasi Output {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### Rantai Pemrosesan Data {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Pola Komposisi {#composition-patterns}

### Pola Builder {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Pembuat Pipeline {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Operasi Rantai Asinkron {#async-chain-operations}

### Rantai Promise {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Eksekusi Berurutan {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Chaining Lanjutan {#advanced-chaining}

### Pola Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Pola Decorator {#decorator-pattern}

Tidak ada `.on()` pada `ProcessPromise` — sebuah perintah tidak memiliki hook event
per instans. Sebagai gantinya, dekorasi tindakan menjalankannya dengan membungkus thunk
daripada `ProcessPromise` itu sendiri:

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## Praktik Terbaik {#best-practices}

### Yang Sebaiknya Dilakukan ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Yang Sebaiknya Dihindari ❌ {#donts-}

Simpan setiap nilai rantai yang dikembalikan saat menerapkan konfigurasi secara kondisional. Tunggu (`await`) perintah akhir atau metode output, dan konfigurasikan percobaan ulang hanya untuk operasi yang efeknya aman untuk diulang.

## Detail Implementasi {#implementation-details}

Chaining diimplementasikan di:
- `packages/core/src/core/process-context.ts` - Konstruksi `ProcessPromise` dan metode-metodenya yang dapat dirangkai
- `packages/core/src/core/execution-engine.ts` - Metode chaining tingkat engine (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## Lihat Juga {#see-also}

- [API Eksekusi](/id/docs/core/execution-engine/api/execution-api)
- [Komposisi](/id/docs/core/execution-engine/api/composition)
- [Streaming](/id/docs/core/execution-engine/features/streaming)
- [Penanganan Error](/id/docs/core/execution-engine/features/error-handling)
