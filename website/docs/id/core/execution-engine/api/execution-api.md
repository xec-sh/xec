---
title: "API Eksekusi"
description: "Antarmuka inti untuk mengeksekusi perintah"
slug: "/id/docs/core/execution-engine/api/execution-api"
locale: "id"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API Eksekusi {#execution-api}

API eksekusi inti menyediakan antarmuka dasar untuk menjalankan perintah di seluruh lingkungan dengan sintaks yang konsisten dan tangguh.

## Ringkasan {#overview}

API Eksekusi (`packages/core/src/core/execution-engine.ts`) menyediakan:

- **Sintaks template literal** untuk eksekusi perintah secara alami
- **Pemanggilan berantai (method chaining)** untuk operasi yang dapat dikomposisikan
- **Pergantian lingkungan** antar-adapter
- **Penggabungan konfigurasi** dengan nilai bawaan
- **Pemancaran event** untuk pemantauan
- **Penanganan hasil** yang aman secara tipe

## API Inti {#core-api}

### Eksekusi Template Literal {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Kelas ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

`shell` di sini menentukan dua hal sekaligus: shell mana yang menjalankan perintah, dan dialek mana yang digunakan untuk meng-quote nilai interpolasi. Menyebut `cmd.exe` dari Linux, atau `bash` dari Windows, akan menggunakan aturan escaping yang cocok dengan shell yang akan mengurainya — keduanya tidak pernah dibiarkan bertentangan.

:::caution Berubah di 0.11.0
`shell` yang diteruskan ke konstruktor sebelumnya tidak mengonfigurasi apa pun: hanya `$.defaults({ shell })` dan `.shell(...)` per perintah yang berlaku. Jika Anda mengaturnya saat konstruksi dan membuat workaround di tempat lain, hapus workaround tersebut.
:::

### Pemilihan Adapter {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Penyusunan Perintah {#command-building}

### Interpolasi String {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Tidak ada konversi objek-ke-flag — menginterpolasi sebuah objek akan mengubahnya menjadi string JSON, yang jarang sekali Anda inginkan. Susun sendiri daftar flag-nya:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Opsi Perintah {#command-options}

Tidak ada satu pemanggilan `.options()` tunggal — setiap opsi adalah metodenya sendiri yang dapat dirangkai pada `ProcessPromise`, atau, untuk opsi yang tidak diekspos sebagai metode (seperti `maxBuffer`), sebuah field yang diteruskan ke `.with()` pada engine sebelum template tag dijalankan:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Konfigurasi Lingkungan {#environment-configuration}

### Direktori Kerja {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` adalah fungsi mandiri, bukan metode engine — tidak ada `$.within`. Fungsi ini juga menerima objek konfigurasi penuh alih-alih string `cwd` biasa (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), serta memiliki padanan sinkron, `withinSync`, untuk callback non-asinkron.

### Variabel Lingkungan {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` hanya menggabungkan ke lingkungan yang diwariskan — metode ini menerima satu argumen `Record<string, string>`, tanpa argumen opsi kedua dan tanpa cara untuk mengganti atau menghapus seluruhnya.

### Konfigurasi Shell {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` hanya menerima string (jalur atau nama shell) atau boolean — tidak ada bentuk objek untuk meneruskan flag shell tambahan. Letakkan saja langsung di dalam perintahnya: `` await $`set -eo pipefail; complex-script` ``.

## Kontrol Proses {#process-control}

### Sinyal dan Penghentian {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Abort Controller {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Kontrol Input/Output {#inputoutput-control}

### Input Standar {#standard-input}

`stdin` adalah sebuah properti — stream aktif yang dapat ditulisi — bukan metode. Ada dua cara untuk memberi input ke perintah, bergantung pada apakah datanya sudah tersedia atau ingin di-stream.

Teruskan sebagai bagian dari konfigurasi perintah, sebelum template tag dijalankan, apabila datanya sudah tersedia:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Atau tulis ke `.stdin` secara langsung — penulisan akan di-buffer dan diteruskan begitu perintah dimulai, sehingga tidak diperlukan langkah start terpisah:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Output Standar {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Error Standar {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` menerima `'pipe' | 'ignore' | 'inherit'` atau sebuah `Writable` — bukan fungsi callback per baris. Untuk menangani stdout dan stderr secara terpisah saat baris tiba, baca stream aktif langsung dari handle proses yang sedang berjalan:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Untuk stdout saja, opsi yang lebih sederhana adalah iterator asinkron: `for await (const line of $\`test-command\`)` — iterator ini men-stream baris saat tiba, meskipun hanya mencakup stdout.

## Penanganan Hasil {#result-handling}

### Objek Hasil {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Tidak ada field `killed` — proses yang dihentikan oleh sinyal dapat dibedakan melalui `signal` dan `ok` (`ok` bernilai `false` setiap kali sinyal terpicu, meskipun `exitCode` kebetulan terbaca `0`).

### Penanganan Kesalahan {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Sistem Event {#event-system}

### Event Perintah {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Tidak ada event `command:output`, dan `command:start` tidak membawa `id` — hanya `command`, `args`, `cwd`, `shell`, `envKeys` (*nama* variabel lingkungan saja, tidak pernah nilainya) bersama `timestamp`/`adapter` yang dibawa setiap event.

### Event Kustom {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Metode Utilitas {#utility-methods}

### Pemrosesan Teks {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Pemeriksaan Boolean {#boolean-checks}

Tidak ada `.succeeds()`/`.fails()` — gunakan `.nothrow()` lalu periksa `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Opsi Kinerja {#performance-options}

### Manajemen Timeout {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` menerima durasi (milidetik atau string seperti `'30s'`) dan sinyal opsional — tidak ada bentuk objek. String durasi yang sama berfungsi sebagai opsi `timeout` biasa di mana pun konfigurasi `Command` diterima, tidak hanya melalui `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Batas Buffer {#buffer-limits}

`maxBuffer` adalah field konfigurasi `Command`, bukan metode `ProcessPromise` — atur melalui `.with()` sebelum template tag dijalankan. Melebihi batas ini akan melempar `MaxBufferExceededError` alih-alih memotong output secara diam-diam.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Eksekusi Paralel {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Praktik Terbaik {#best-practices}

### Yang Harus Dilakukan ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Yang Harus Dihindari ❌ {#donts-}

Selalu interpolasikan nilai melalui template tag, simpan promise perintah hingga selesai, dan batasi output yang di-buffer dengan `maxBuffer`. Tutup sumber daya di dalam `finally` dan pertahankan penyebab kesalahan (cause) saat melaporkan operasi yang gagal.

## Detail Implementasi {#implementation-details}

API Eksekusi diimplementasikan pada:
- `packages/core/src/core/execution-engine.ts` - Engine utama, pemilihan adapter, metode berantai
- `packages/core/src/core/process-context.ts` - Konstruksi `ProcessPromise` dan metode berantainya
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Interpolasi dan escaping template literal

## Lihat Juga {#see-also}

- [Template Literal](/id/docs/core/execution-engine/template-literals)
- [Chaining](/id/docs/core/execution-engine/api/chaining)
- [Komposisi](/id/docs/core/execution-engine/api/composition)
- [Penanganan Kesalahan](/id/docs/core/execution-engine/features/error-handling)
