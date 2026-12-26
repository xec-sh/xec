---
title: "API ProcessPromise"
description: "Antarmuka promise yang dapat dirangkai untuk eksekusi perintah"
slug: "/id/docs/api/process-promise"
locale: "id"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Referensi Implementasi {#implementation-reference}

**File Sumber:**
- `packages/core/src/core/process-context.ts` - Membangun dan melampirkan setiap metode ProcessPromise
- `packages/core/src/core/result.ts` - `ExecutionResult` yang dihasilkan ketika ProcessPromise selesai
- `packages/core/src/types/process.ts` - Tipe `ProcessPromise` dan `ProcessHandle`

## Kelas: ProcessPromise {#class-processpromise}

Promise yang dapat dirangkai (*chainable*) dan bersifat *lazy* untuk merepresentasikan sebuah perintah. Tidak ada yang dijalankan sampai promise di-`await`, diiterasi dengan `for await`, atau salah satu dari `.start()` / `.spawned` / `.child` / `.pid` diakses. Kelas ini mengimplementasikan antarmuka `Promise<ExecutionResult>`. Buat perintah dengan `` $`cmd` `` atau `$.exec()` lalu `await` hasilnya.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Properti {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` dan `stderr` **bukan** properti stream pada `ProcessPromise` —
nama-nama tersebut digunakan oleh metode konfigurator di bawah ini. Untuk membaca output saat tiba, gunakan `.child.stdout` / `.child.stderr` (tersedia setelah `.spawned` selesai), atau iterasi promise itu sendiri dengan `for await`.

## Metode Perangkaian {#chaining-methods}

### pipe() {#pipe}

Mengalirkan (*pipe*) output perintah ke tempat lain.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parameter:**
- `target` - String perintah, `ProcessPromise` lain, objek `Command`, stream `Transform`/`Writable`, fungsi pemroses baris `(line: string) => void`, fungsi kondisional `(result: ExecutionResult) => Command | string | null`, atau *template literal* (memanggil `.pipe` itu sendiri sebagai *tag*)

**Nilai Kembali:** `ProcessPromise` baru untuk perintah yang dialirkan

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Nilai yang diinterpolasi di-*escape* untuk shell target, sama persis seperti pada *tag* utama: `pattern` di atas diterima `grep` sebagai satu argumen apa pun isinya. Gunakan string biasa apabila Anda bermaksud memberikan sintaks shell untuk ditafsirkan.

:::caution Diubah pada 0.11.0
Sebelum 0.11.0 bentuk bertag (*tagged form*) **tidak** meng-*escape* interpolasinya — ia hanya menggabungkannya — sehingga nilai yang mengandung `;` atau `|` dibaca sebagai sintaks shell. Jika Anda bergantung pada perilaku tersebut untuk membangun pipeline, teruskan perintah sebagai string biasa.
:::

### nothrow() {#nothrow}

Mencegah pelemparan error pada kode keluar (*exit code*) non-nol.

`nothrow(): ProcessPromise`

**Nilai Kembali:** `ProcessPromise` yang tidak akan melempar pengecualian saat terjadi error

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Menekan output stdout/stderr ke terminal (output tetap ditangkap pada objek hasil).

`quiet(): ProcessPromise`

**Nilai Kembali:** `ProcessPromise` dengan output yang ditekan

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Tidak ada metode rantai `.verbose()`. Padanannya adalah `$.verbose = true`
— sebuah *setter* pada `$` tingkat atas (mencetak setiap perintah, dengan rahasia disamarkan, ke stderr sebelum dijalankan) — atau `.config.set({ verbose: true })` pada instans engine mana pun.

### timeout() {#timeout}

Menggagalkan perintah setelah durasi tertentu.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parameter:**
- `duration` - Milidetik, atau string durasi seperti `'30s'`, `'5m'`
- `timeoutSignal` - Sinyal yang dikirim saat batas waktu habis (bawaan: `'SIGTERM'`)

**Nilai Kembali:** `ProcessPromise` dengan batas waktu (*timeout*)

Batas waktu yang terlampaui akan menolak (*reject*) perintah. Lakukan percabangan pada `ExecutionError.kind` untuk menangani penyebab terklasifikasinya di seluruh adapter. Adapter lokal Node mempertahankan `TimeoutError`. Kegagalan untuk mengonfirmasi penghentian proses memiliki error-nya sendiri.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Metode Lingkungan {#environment-methods}

### cwd() {#cwd}

Mengatur direktori kerja.

`cwd(path: string): ProcessPromise`

**Parameter:**
- `path` - Path direktori kerja

**Nilai Kembali:** `ProcessPromise` dengan direktori kerja

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Mengatur variabel lingkungan.

`env(variables: Record<string, string>): ProcessPromise`

**Parameter:**
- `variables` - Objek variabel lingkungan

**Nilai Kembali:** `ProcessPromise` dengan variabel lingkungan

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Mengatur shell untuk eksekusi.

`shell(shell: string | boolean): ProcessPromise`

**Parameter:**
- `shell` - Path shell, atau `false` untuk mengeksekusi tanpa shell

**Nilai Kembali:** `ProcessPromise` dengan konfigurasi shell

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Metode Input/Output {#inputoutput-methods}

### stdin {#stdin}

Bukan metode — melainkan properti *writable stream* yang langsung tersedia. Penulisan di-buffer dan diteruskan setelah proses benar-benar dibuat (*spawn*), jadi tidak perlu memanggil `.start()` terlebih dahulu.

`readonly stdin: NodeJS.WritableStream`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Untuk memberikan seluruh input di awal, teruskan sebagai bagian dari `Command` melalui `.exec()` / `execute()`, atau tulis lalu akhiri (*write-then-end*) seperti di atas; tidak ada metode rantai `.stdin(input)` yang menerima nilai sebagai argumen.

### kill() {#kill}

Menghentikan proses — beserta semua yang dibuat olehnya. Untuk lokal, Docker, dan Kubernetes, ini mengirimkan sinyal ke seluruh pohon proses (*process tree*), bukan hanya proses anak langsung, sehingga `sh -c 'node server.js'` tidak meninggalkan server menjadi yatim (*orphan*).

`kill(signal?: NodeJS.Signals): void`

**Parameter:**
- `signal` - Sinyal yang dikirim (bawaan: `'SIGTERM'`)

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Perintah bersifat *lazy* — tidak ada yang berjalan sampai promise di-`await`, diiterasi, atau salah satu dari ini disentuh.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` memulai eksekusi tanpa menunggu hasilnya. `.spawned` selesai setelah perintah benar-benar berjalan (pembuatan proses bersifat asinkron — "proses" SSH memerlukan koneksi terlebih dahulu). `.child` dan `.pid` adalah pembacaan sinkron yang secara implisit memanggil `.start()` — sehingga menyentuh salah satunya akan memulai eksekusi sebagai efek samping.

`ProcessHandle` (tipe dari `.child`, dan hasil yang diselesaikan oleh `.spawned`) seragam di semua lingkungan:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Metode Output {#output-methods}

### lines() {#lines}

Mendapatkan output sebagai array baris, setelah perintah selesai. Ini adalah promise biasa, bukan *async iterable* — `for await` tidak bekerja langsung pada nilai kembaliannya.

`lines(): Promise<string[]>`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Sebuah baris diakhiri dengan `\n` atau `\r\n`, dan pemisah tersebut tidak pernah menjadi bagian dari baris: perintah yang dijalankan di Windows, atau alat Windows yang dipanggil dari mana saja, menghasilkan array yang sama dengan padanan POSIX-nya. Karakter `\r` tunggal dibiarkan apa adanya — itulah yang ditulis bilah progres (*progress bar*) untuk kembali ke awal baris, bukan akhir baris.

Untuk memproses baris saat tiba alih-alih setelah perintah selesai, iterasi `ProcessPromise` itu sendiri — lihat [Iterasi Asinkron](#async-iteration) di bawah.

### json() {#json}

Mengurai output yang telah dipangkas (*trimmed*) sebagai JSON.

`json<T = any>(): Promise<T>`

**Parameter Tipe:**
- `T` - Tipe JSON yang diharapkan

**Nilai Kembali:** Promise yang menghasilkan JSON terurai

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Mendapatkan output yang telah dipangkas (*trimmed*) sebagai string.

`text(): Promise<string>`

**Nilai Kembali:** Promise yang menghasilkan teks output

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Mendapatkan output sebagai `Buffer`. Jika dipanggil dengan cara ini — langsung pada `ProcessPromise`, sebelum di-`await` — metode ini mengenkode ulang string `stdout` yang sudah didekode, sehingga **tidak** aman untuk data biner.

`buffer(): Promise<Buffer>`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Menyimpan hasil dari satu perintah ini ke cache. Kunci dibuat berdasarkan perintah + direktori kerja + lingkungan + target (host/container/pod), sehingga perintah identik terhadap mesin berbeda tidak pernah bertabrakan.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parameter:**
- `options.key` - Menimpa kunci cache yang dihitung
- `options.ttl` - Masa hidup (*time to live*) dalam milidetik (bawaan: 60000)
- `options.invalidateOn` - Pola bergaya glob yang dicocokkan dengan kunci cache lain, dihapus saat eksekusi berhasil

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Metode Lanjutan {#advanced-methods}

### retry {#retry}

Tidak ada metode `.retry()` pada `ProcessPromise`. Sebagai gantinya terdapat dua alternatif nyata, keduanya menerima `RetryOptions` yang sama:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

Ekspor mandiri `retry()` membungkus satu panggilan dan mencobanya kembali selama ia melempar `CommandError` (lemparan non-`CommandError` diperlakukan sebagai bug dan langsung diteruskan). Kelelahan percobaan (*exhaustion*) melempar `RetryError`, yang membawa hasil setiap percobaan:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` adalah metode perangkaian **engine** — ia mengembalikan engine baru yang menerapkan percobaan ulang pada setiap perintah yang dijalankan melaluinya, bukan metode `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Menyediakan *abort signal*.

`signal(signal: AbortSignal): ProcessPromise`

**Parameter:**
- `signal` - `AbortSignal` untuk pembatalan

**Contoh:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Iterasi asinkron {#async-iteration}

`ProcessPromise` itu sendiri merupakan *async-iterable*, mengalirkan baris saat tiba alih-alih menunggu perintah selesai — inilah yang membuatnya bekerja untuk perintah bergaya *follow*:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` mengarahkan output ke *writable stream* tersebut. Gunakan callback saat mengonsumsi potongan teks, atau `.pipe(writable)` saat menghubungkan proses ke tujuan yang dapat ditulis. Atur perilaku stream sebelum memulai perintah. Hasil perintah mencerminkan kebijakan penangkapan (*capture policy*) dari tujuan tersebut.

## Properti Hasil {#result-properties}

### ExecutionResult {#executionresult}

Objek yang dihasilkan ketika `ProcessPromise` di-`await`:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` adalah kontrak publik untuk output yang telah selesai. Metode `.buffer()` miliknya mengekspos byte asli yang ditangkap, sedangkan `.text()`, `.json()`, dan `.lines()` menyediakan tampilan yang telah didekode.

## Penanganan Error {#error-handling}

### CommandError {#commanderror}

Dilempar ketika sebuah perintah keluar dengan kode non-nol (kecuali menggunakan `nothrow()`). Tidak ada kelas `ProcessError` — nama aslinya adalah `CommandError`, dan ia mewarisi kelas dasar `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Contoh:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Karakteristik Performa {#performance-characteristics}

Konstruksi *lazy* memungkinkan perintah dikonfigurasi sebelum dieksekusi.
Ukur *throughput* dan memori menggunakan adapter serta kebijakan penangkapan yang dipakai oleh beban kerja Anda. Batas bawaan `maxBuffer` tidak disetel di level `Command` (tidak ada pemotongan) kecuali dikonfigurasi; ketika disetel, melebihinya akan melempar `MaxBufferExceededError` alih-alih memotong secara diam-diam.

## Pola Penggunaan {#usage-patterns}

### Eksekusi Sekuensial {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Eksekusi Paralel {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Pemulihan Error {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Pemrosesan Stream {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Dokumentasi Terkait {#related-documentation}

- [Execution Engine](./execution-engine.md) - Engine yang membuat ProcessPromise
- [Tipe](./types.md) - Definisi tipe TypeScript
- [Penanganan Error](../guides/advanced/error-handling.md) - Pola penanganan error
- [Pemrosesan Stream](../scripting/patterns/streaming.md) - Pola stream
