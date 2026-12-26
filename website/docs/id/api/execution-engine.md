---
title: "API Execution Engine"
description: "Referensi API execution engine inti"
slug: "/id/docs/api/execution-engine"
locale: "id"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API Execution Engine {#execution-engine-api}

## Referensi Implementasi {#implementation-reference}

**Berkas Sumber:**
- `packages/core/src/core/execution-engine.ts` - Implementasi engine utama
- `packages/core/src/core/process-context.ts` - Konstruksi dan state ProcessPromise
- `packages/core/src/adapters/base-adapter.ts` - Antarmuka adapter dasar (internal — tidak diekspor)

## Kelas: ExecutionEngine {#class-executionengine}

Execution engine menjalankan perintah melalui adapter lokal, SSH, Docker, dan Kubernetes. `$` adalah engine yang dapat dipanggil langsung. `new ExecutionEngine(config)` menyediakan `.run` sebagai template tag dan `.execute()` untuk objek perintah. `createCallableEngine()` mengekspos instance yang sama sebagai tag yang dapat dipanggil.

### Konstruktor {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

Argumen konstruktor kedua memungkinkan engine turunan menggunakan kembali peta
adapter yang sudah ada (beserta pool koneksi aktifnya) alih-alih membuat yang
baru — inilah cara `.with()`, `.cd()`, `.env()`, dan sejenisnya tetap ringan
serta menjaga koneksi SSH tetap aktif di sepanjang rantai pemanggilan.

### Pembaruan Konfigurasi {#configuration-updates}

Konstruktor dan `engine.config.set()` menerima alias yang sama: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell`, dan `timeout` / `defaultTimeout`. Durasi dinormalisasi ke milidetik. Jika kedua penulisan diberikan, nilai `default*` diprioritaskan; peta lingkungan digabungkan dengan `defaultEnv` memenangkan kunci yang duplikat.

`config.set()` memvalidasi seluruh pembaruan sebelum mengubah state, menggabungkan kunci lingkungan, dan membiarkan objek milik pemanggil tetap tidak berubah. `config.get()` mengembalikan snapshot data konfigurasi biasa. Perintah berikutnya menerima default masing-masing yang telah diselesaikan, termasuk `encoding`, `maxBuffer`, dan kebijakan nonzero-exit. Perintah yang sedang berjalan mempertahankan snapshot aslinya, dan engine turunan mempertahankan default masing-masing sambil berbagi koneksi.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

Konfigurasi adapter bersifat tetap saat engine dikonstruksi. `config.set({ adapters: ... })` menolak sebelum menerapkan bagian mana pun dari pembaruan. Buat engine baru dengan pengaturan adapter yang diperlukan untuk mengubah pool koneksi, identitas klaster, atau kebijakan transport; `config.set()` tidak mengonfigurasi ulang koneksi bersama secara diam-diam. Pengaturan per perintah tetap tersedia melalui `.with()` dan `execute()`.

### Payload API Persis {#exact-api-payloads}

Output yang ditangkap disensor (redacted) secara default. Untuk data API terstruktur, gunakan snapshot `redactOutput: false` per perintah. Ini mempertahankan `stdout`, `stderr`, `stdall`, dan JSON hasil dekode secara persis. Objek error, event diagnostik, dan pesan progres tetap mempertahankan penyamaran kredensial. Engine induk mempertahankan default yang ada. Stream proses native dan tujuan writable yang disediakan pemanggil membawa byte aslinya.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

Penyensoran adalah transformasi diagnostik, bukan validator skema. Misalnya,
field JSON bernama `token` bisa berupa kredensial atau data aplikasi; Xec tidak
dapat menyimpulkan maknanya. Gunakan mode payload persis untuk pengambilan
keputusan mesin, validasi nilai hasil dekode di batas API Anda, dan catat log
hanya untuk field yang diperlukan untuk diagnosis. Jangan mencetak inspeksi
Docker lengkap tanpa sensor: output tersebut dapat menyertakan kredensial
lingkungan.

### Metode {#methods}

#### execute() {#execute}

Menjalankan objek `Command` yang ditentukan secara lengkap secara langsung —
titik masuk tingkat terendah, yang pada akhirnya dipanggil oleh setiap metode
eksekusi lainnya.

`execute(command: Command): Promise<ExecutionResult>`

**Parameter:**
- `command` - Objek `Command` (lihat [Tipe Data](./types.md)). Minimal memerlukan `command: string`.

**Mengembalikan:** `Promise<ExecutionResult>` — promise biasa, bukan `ProcessPromise`. Tidak ada rantai `.nothrow()`/`.pipe()`/`.timeout()` di sini; rantai tersebut milik bentuk tagged-template dan `.exec()` di bawah.

**Contoh:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Memberikan string biasa alih-alih objek `Command` tidak akan berfungsi —
adapter membaca `command.command`, yang bernilai `undefined` untuk string,
sehingga pemanggilan gagal. Untuk perintah yang sudah berbentuk string, gunakan
`$.exec(command, options)` sebagai gantinya, yang mengembalikan `ProcessPromise`
lengkap:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Menargetkan host SSH. Mengembalikan `SSHExecutionContext`, bukan sekadar
`ExecutionEngine` biasa — selain seluruh permukaan engine di bawah, konteks ini
membawa anggota khusus SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`,
`.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parameter:**
- `target` - Format singkat `[user@]host[:port]`, atau objek opsi (perhatikan nama field-nya adalah `username`, bukan `user`)

**Mengembalikan:** `SSHExecutionContext`

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Menargetkan kontainer Docker, atau membangunnya dengan fluent API.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parameter:**
- `container` - Nama/ID kontainer, atau objek opsi. Kosongkan sepenuhnya untuk menggunakan fluent API (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Mengembalikan:** `ExecutionEngine` saat kontainer ditentukan; `DockerFluentAPI` saat dipanggil tanpa argumen.

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Menargetkan pod Kubernetes, atau membangunnya dengan `.pod(name)`. Tidak ada
alias `kubernetes()` — `k8s()` adalah satu-satunya penulisan.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parameter:**
- `target` - Format singkat `[namespace/]pod[:container]`, objek opsi, atau dikosongkan untuk membangun target secara fluent melalui `.pod(name)`

**Mengembalikan:** `K8sExecutionContext`

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Membuat konteks eksekusi lokal.

`local(): ExecutionEngine`

**Mengembalikan:** `ExecutionEngine` - Engine baru dengan konteks lokal

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Menurunkan engine baru dengan direktori kerja yang baru. Menyelesaikan `~` dan
jalur relatif terhadap direktori kerja saat ini; tidak memutasi `engine`.

`cd(path: string): ExecutionEngine`

**Parameter:**
- `path` - Jalur direktori, baik absolut, relatif, maupun berawalan `~`

**Mengembalikan:** `ExecutionEngine` - Engine baru dengan direktori kerja yang telah diselesaikan

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Mengatur variabel lingkungan.

`env(variables: Record<string, string>): ExecutionEngine`

**Parameter:**
- `variables` - Objek variabel lingkungan

**Mengembalikan:** `ExecutionEngine` - Engine dengan variabel lingkungan

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Mengatur batas waktu eksekusi.

`timeout(duration: number | string): ExecutionEngine`

**Parameter:**
- `duration` - Milidetik, atau string durasi seperti `'30s'`, `'5m'`

**Mengembalikan:** `ExecutionEngine` - Engine dengan batas waktu

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Menjalankan beberapa perintah dengan batas konkurensi. Ini adalah **properti**,
bukan metode yang dapat dipanggil — `engine.parallel(...)` akan melempar error;
panggil salah satu metodenya sebagai gantinya.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Metode | Hasil |
| --- | --- |
| `all(commands, options?)` | Hasil yang berhasil, menolak jika ada perintah yang gagal |
| `settled(commands, options?)` | Hasil dikelompokkan ke dalam `succeeded` dan `failed` |
| `race(commands)` | Perintah pertama yang selesai (settled) |
| `map(items, fn, options?)` | Hasil terkelompok dari perintah yang dipetakan |
| `filter(items, fn, options?)` | Item yang perintahnya berhasil |
| `some(commands, options?)` | Apakah setidaknya satu perintah berhasil |
| `every(commands, options?)` | Apakah setiap perintah berhasil |

`ParallelOptions.maxConcurrent` membatasi berapa banyak perintah yang berjalan
bersamaan (jika tidak diatur berarti tidak terbatas). `ParallelResult` memilah
perintah ke dalam `succeeded` dan `failed` berdasarkan kode keluar — perintah
dengan `.nothrow()` yang keluar dengan nilai bukan nol masuk ke `failed` sambil
menyimpan `ExecutionResult`, bukan dilempar sebagai error.

**Contoh:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Untuk kasus umum menjalankan sekumpulan perintah terhadap engine `$` default,
ekspor `parallel()` yang berdiri sendiri lebih singkat:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Pencarian Eksekutabel {#executable-lookup}

`await $.which(name)` mengembalikan jalur eksekutabel pertama pada target yang
dipilih, atau `null` jika pencariannya mengonfirmasi ketidakhadiran.
`await $.isCommandAvailable(name)` menggunakan observasi yang sama dan
mengembalikan boolean. Keduanya meneruskan pembatalan, timeout, kegagalan
autentikasi, dan transport yang tidak tersedia; target yang tidak tersedia
bukanlah bukti bahwa perintahnya tidak ada. Windows lokal menggunakan
`where.exe`; target POSIX memeriksa hasil `which` melalui shell masing-masing.
Nama diteruskan sebagai argumen literal pada kedua kasus; transport jarak jauh
yang gagal tidak dapat berubah menjadi eksekutabel yang dianggap tidak ada.

## API ProcessPromise {#processpromise-api}

Promise malas (lazy) yang dapat dirangkai, dikembalikan oleh `` $`cmd` `` dan
`.exec()`. Tidak ada yang berjalan sampai ia di-await, diiterasi, atau salah satu
dari `.start()`/`.spawned`/`.child`/`.pid` dibaca.

### Properti {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` **bukan** properti di sini — keduanya adalah metode pengatur
(`.stdout(stream)`, lihat di bawah) yang menetapkan tujuan output. Untuk membaca
stream langsung dari perintah yang sedang berjalan, gunakan `.child.stdout` /
`.child.stderr`, atau await `.spawned` terlebih dahulu.

### Payload API Persis {#exact-api-payloads-1}

Gunakan [kebijakan payload per perintah](#exact-api-payloads) yang sama saat
melakukan await pada `ProcessPromise`. Hasil yang diselesaikan memiliki byte yang
ditangkap; promise malas mengonfigurasi eksekusi dan tujuan stream.

### Metode {#methods-1}

#### pipe() {#pipe}

Menyalurkan (pipe) output perintah ke tempat lain — perintah lain, stream, atau
fungsi.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` menerima template literal, string perintah, objek `Command`,
`ProcessPromise` lain, stream `Transform` atau `Writable`, fungsi pemroses baris
`(line: string) => void`, atau fungsi kondisional
`(result: ExecutionResult) => Command | string | null`.

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Tidak melempar error pada kode keluar bukan nol.

`nothrow(): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Menekan (menyembunyikan) output.

`quiet(): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Menggagalkan perintah setelah durasi tertentu.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Melampirkan `AbortSignal`. Pembatalan akan mematikan proses; pemanggilan yang
di-await menolak dengan `CommandError` (keluar karena sinyal), bukan
`AbortError` generik.

`signal(signal: AbortSignal): ProcessPromise`

**Contoh:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Mengatur direktori kerja untuk eksekusi ini.

`cwd(path: string): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Mengatur variabel lingkungan untuk eksekusi ini.

`env(variables: Record<string, string>): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Memulai eksekusi tanpa menunggu dengan await. Berguna saat Anda membutuhkan
`.child`/`.spawned`/`.pid` sebelum perintah selesai.

`start(): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Menyimpan hasil perintah tunggal ini di cache. Dikunci berdasarkan
`command + cwd + env + target`, sehingga perintah yang sama pada host atau
kontainer berbeda tidak pernah bertabrakan.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Menghentikan proses beserta semua yang dibuatnya (seluruh pohon proses, bukan
hanya child langsung).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Bukan metode — melainkan properti stream writable. Penulisan akan di-buffer dan
diteruskan setelah proses berjalan (spawn), sehingga tidak perlu memanggil
`.start()` terlebih dahulu.

`readonly stdin: NodeJS.WritableStream`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Mengambil output sebagai array baris.

`lines(): Promise<string[]>`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Mengurai output yang telah di-trim sebagai JSON.

`json<T = any>(): Promise<T>`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Mengambil output yang telah di-trim sebagai string.

`text(): Promise<string>`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Mengambil output sebagai `Buffer`. Jika dipanggil dengan cara ini — langsung pada
`ProcessPromise` yang belum di-await — metode ini mengodekan ulang string
`stdout` yang sudah didekode, sehingga **tidak** aman untuk output biner. Untuk
byte persis yang ditulis perintah, panggil `.buffer()` pada `ExecutionResult`
yang sudah di-await sebagai gantinya:

`buffer(): Promise<Buffer>`

**Contoh:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Iterasi Asinkron {#async-iteration}

Iterasi menerapkan backpressure selama konsumen memproses sebuah baris. Output
perintah yang ditangkap tetap tunduk pada `maxBuffer`. Keluar dengan nilai
bukan nol yang normal dilaporkan setelah seluruh baris output selesai dikirimkan,
kecuali `.nothrow()` diminta. Menghentikan loop dengan `break` menghentikan
perintah tersebut dan menunggu penyelesaiannya; kegagalan mengonfirmasi
pembersihan tetap menolak (reject) alih-alih melaporkan penghentian yang
berhasil. Pembatalan lokal dicatat sebagai `aborted: true` pada hasil dan
`CommandError` setelah proses keluar dan pembersihan output dikonfirmasi. Hal
ini tetap berbeda dari kegagalan biasa di Windows, di mana penghentian pohon
proses dapat menghasilkan kode keluar 1 tanpa sinyal POSIX. Kode keluar dan
sinyal native tetap tidak berubah; `ok` bernilai false untuk perintah yang
dibatalkan, meskipun handler shutdown-nya keluar dengan nilai nol.

`ProcessPromise` mendukung iterasi asinkron, mengalirkan baris saat tiba
alih-alih menunggu perintah selesai — alat yang tepat untuk perintah bergaya
follow:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Hasil Eksekusi {#execution-result}

Objek hasil yang diselesaikan oleh `ProcessPromise` (atau `execute()`) yang
di-await.

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Penanganan Kesalahan {#error-handling}

### ExecutionError dan CommandError {#executionerror-and-commanderror}

`ExecutionError` adalah kelas dasar untuk kegagalan eksekusi dan adapter. Kelas
ini membawa `kind: FailureKind` yang stabil serta getter `recoverable`, untuk
percabangan berdasarkan *mengapa* sesuatu gagal, bukan berdasarkan teks pesan.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` adalah error yang benar-benar dilempar saat perintah keluar
dengan nilai bukan nol — kelas ini mewarisi `ExecutionError` dan menambahkan
field yang paling sering dibutuhkan pemanggil:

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
    console.log('Stderr:', error.stderr);
  }
}
```

Lihat [Tipe Data](./types.md) untuk daftar lengkap `FailureKind` dan kelas error
lainnya (`TimeoutError`, `MaxBufferExceededError`, `RetryError`,
`AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Fitur Lanjutan {#advanced-features}

### Connection Pooling {#connection-pooling}

Koneksi SSH di-pool per adapter dan digunakan kembali secara otomatis. Untuk
menyetel pool, konfigurasikan adapter SSH secara langsung:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Pemrosesan Stream {#stream-processing}

Proses output saat tiba melalui iterator asinkron — bukan `.lines()`, yang
menunggu perintah selesai dan mengembalikan array:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Untuk akses tingkat lebih rendah ke stream langsung, gunakan `.child` setelah
perintah dimulai:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Sinyal Pembatalan {#abort-signal}

Membatalkan operasi yang berjalan lama. Perintah berhenti akibat sinyal yang
dihasilkan, sehingga penolakannya berupa `CommandError`, bukan `AbortError` biasa:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Karakteristik Performa {#performance-characteristics}

Konstruksi perintah bersifat malas (lazy). Engine turunan berbagi instance
adapter dan pool koneksi SSH. `maxBuffer` membatasi output yang ditangkap, dan
`parallel` menyediakan batas konkurensi. Ukur overhead eksekusi dengan paket
yang sudah di-build, shell target, dan transport yang digunakan aplikasi Anda.
Latensi koneksi dan memori child-process bergantung pada lingkungan tersebut.

## Dokumentasi Terkait {#related-documentation}

- [Process Promise](./process-promise.md) - API ProcessPromise terperinci
- [Tipe Data](./types.md) - Definisi tipe TypeScript
- [Konfigurasi](../configuration/overview.md) - Sistem konfigurasi
- [Perintah](../commands/overview.md) - Referensi perintah
- [Contoh](../scripting/basics/command-execution.md) - Contoh penggunaan
