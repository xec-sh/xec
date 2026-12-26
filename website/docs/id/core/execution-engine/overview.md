---
sidebar_label: "Ikhtisar"
title: "Mesin Eksekusi Universal"
description: "Arsitektur dan prinsip mesin eksekusi perintah universal milik Xec"
slug: "/id/docs/core/execution-engine/overview"
locale: "id"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Mesin Eksekusi Universal {#universal-execution-engine}

Mesin Eksekusi (`ExecutionEngine`) adalah inti dari sistem Xec, yang menyediakan eksekusi perintah terpadu di berbagai lingkungan. Mesin ini menawarkan API universal untuk bekerja dengan proses lokal, koneksi SSH, kontainer Docker, dan pod Kubernetes.

## Konsep Inti {#core-concepts}

### Eksekusi Universal {#universal-execution}

Mesin ini mengabstraksikan detail khusus lingkungan, memungkinkan kode yang sama bekerja di berbagai sistem target:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Arsitektur Mesin {#engine-architecture}

Mesin mem-parsing template literal, membangun dan melakukan escape pada perintah, lalu merutekannya ke adaptor untuk lingkungan target:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Siklus Hidup Perintah {#command-lifecycle}

### 1. Pembentukan Perintah {#1-command-building}

Perintah dibangun melalui template literal dengan escape otomatis:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Konfigurasi Konteks {#2-context-configuration}

Perintah diperkaya dengan konteks eksekusi:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Pemilihan Adaptor {#3-adapter-selection}

Mesin secara otomatis memilih adaptor yang sesuai:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Eksekusi dan Pemrosesan Hasil {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## API ProcessPromise {#processpromise-api}

`ProcessPromise` adalah Promise yang diperluas dengan metode tambahan untuk kontrol eksekusi:

### Manajemen Stream {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Penanganan Kesalahan {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Kontrol Eksekusi {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Transformasi Hasil {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Piping {#piping}

Mesin ini mendukung pipe bergaya Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Eksekusi Paralel {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Event dan Pemantauan {#events-and-monitoring}

Mesin menyediakan sistem event untuk pemantauan:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Caching Hasil {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Eksekusi Kontekstual {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Templat Perintah {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Utilitas dan Pembantu {#utilities-and-helpers}

### Berkas Sementara {#temporary-files}

`$.withTempDir` membuat direktori privat baru (mode `0700` pada POSIX) dan membersihkannya saat callback selesai, termasuk saat callback melempar kesalahan. Gunakan opsi `dir` untuk memilih direktori induknya dan `prefix` untuk menamai direktori tersebut.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Fungsi Pembantu {#helper-functions}

Pembantu mandiri yang diekspor dari paket:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Transfer Berkas {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Prompt Interaktif {#interactive-prompts}

Prompt interaktif bukan bagian dari `@xec-sh/core` — semuanya berada di `@xec-sh/kit`, paket komponen TUI/CLI yang terpisah:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Penanganan Kesalahan {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Dukungan Runtime {#runtime-support}

`@xec-sh/core` berjalan di Node.js 20+, Bun, dan Deno dengan API yang sama. Adaptor lokal menggunakan API `node:child_process` bersama milik runtime tersebut, dengan satu implementasi untuk pembatalan, streaming, dan pembersihan. Mengimpor paket ini hanya menarik modul bawaan Node saja — adaptor SSH, Docker, dan Kubernetes dimuat secara malas (lazy) pada penggunaan pertama.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Performa dan Optimasi {#performance-and-optimizations}

### Connection Pooling {#connection-pooling}

SSH dan adaptor lainnya secara otomatis mengelola pool koneksi:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Inisialisasi Malas {#lazy-initialization}

Adaptor dibuat hanya pada penggunaan pertama:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Pemrosesan Stream {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Keamanan {#security}

### Escape Otomatis {#automatic-escaping}

Semua nilai template literal di-escape secara otomatis — setiap nilai yang diinterpolasi menjadi tepat satu argumen shell:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Jangan membungkus interpolasi dengan tanda kutip Anda sendiri di dalam templat (`` $`mysql -e "... ${userInput} ..."` ``). Xec melakukan escape pada setiap nilai untuk posisi tanpa tanda kutip di sekitarnya; menyisipkan nilai yang telah di-escape ke dalam tanda kutip yang Anda tulis sendiri tidak lagi berada pada posisi yang dimaksudkan saat escape dilakukan, dan nilai yang berisi `"` dapat menutup tanda kutip Anda lebih awal lalu mencapai shell — bangun keseluruhan argumen sebagai satu nilai interpolasi seperti di atas.

### Penyamaran Data Sensitif {#sensitive-data-masking}

Penyamaran (masking) diaktifkan secara default di setiap adaptor: kata sandi, token, dan kunci yang cocok dengan pola bawaan diganti dengan `[REDACTED]` di event dan pesan kesalahan. Fitur ini dikonfigurasi per adaptor:

Setiap aturan bawaan mendeklarasikan apa yang harus disisakan oleh redaksi, sehingga struktur di sekitar kredensial tetap terjaga — `PGPASSWORD=[REDACTED]` dan `postgres://user:[REDACTED]@host/db`, bukan sekadar `[REDACTED]` polos atau, seperti sebelumnya, `postgres://user[REDACTED]host` dengan `:` dan `@` ikut terhapus. Pola yang Anda berikan di sini tidak memiliki bentuk yang dideklarasikan, sehingga bagian yang dipertahankan disimpulkan dari kecocokannya.

Apakah suatu nama dianggap sebagai rahasia ditentukan oleh kapitalisasinya. Pengenal **huruf besar** yang mengandung `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD`, atau `APIKEY` di bagian mana pun akan disamarkan — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`, `GOOGLE_API_KEY` — karena pengenal huruf besar adalah variabel lingkungan. Nama **huruf kecil** harus bersifat gabungan: `db_password` dan `stripe_api_key` disamarkan, sedangkan `monkey=banana` dan `whiskey=irish` tidak, karena kata huruf kecil yang mengandung "key" biasanya merupakan kata biasa.

Konsekuensi dari bagian huruf besar adalah `MONKEY=`, yang tidak pernah ditulis orang. Konsekuensi jika salah memilih aturan di kedua sisi sangat nyata: terlalu luas akan menulis ulang output biasa di setiap perintah yang mencetaknya, terlalu sempit akan meloloskan nama yang paling umum digunakan untuk rahasia.

Konfigurasi dibaca pada setiap penggunaan, sehingga mengubah `sensitiveDataMasking` melalui `updateConfig` langsung berlaku mulai dari string tersamar berikutnya.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Nilai yang Sudah Anda Ketahui {#values-you-already-know}

Sebuah pola mengenali kredensial dari bentuknya. Itu adalah tebakan terbaik yang tersedia saat tidak ada yang diketahui tentang teks tersebut, dan seperti tebakan lainnya, pola bisa meleset: kata sandi yang berdiri sendiri di barisnya, tanpa kunci di sampingnya, terlihat persis seperti output biasa.

Saat Anda sudah memiliki nilainya — dibaca dari penyimpanan rahasia, diminta lewat prompt, didekripsi — `registerSecret` mencatatnya, dan setiap penyamar dalam proses tersebut akan meredaksinya berdasarkan identitas mulai saat itu:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

Registri ini berlaku di seluruh proses dan hanya bisa ditambahkan (append-only). Jaminannya adalah string tersebut tidak muncul di apa pun yang dikeluarkan proses ini — termasuk pesan yang dilemparkan jauh di dalam adaptor yang tidak pernah tahu tentang penyimpanan rahasia — dan tidak ada yang dihapus, karena jeda waktu saat sebuah nilai berhenti disamarkan adalah celah bagi nilai tersebut untuk bocor.

Nilai di bawah empat karakter ditolak, dan `registerSecret` mengembalikan `false` agar Anda mengetahuinya: redaksi adalah penggantian literal, dan mendaftarkan `"ok"` akan menulis ulang setiap `ok` di setiap stream. Jika tidak ada rahasia yang terdaftar, pemeriksaan ini hanya memakan biaya satu pembacaan properti.

## Integrasi dengan async/await {#integration-with-asyncawait}

Mesin ini sepenuhnya kompatibel dengan async/await dan API Promise:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Ekstensibilitas {#extensibility}

### Mendaftarkan Adaptor {#registering-adapters}

`$.registerAdapter(name, adapter)` memang ada, tetapi menulis adaptornya sendiri saat ini belum didukung: setiap adaptor mewarisi kelas abstrak `BaseAdapter`, yang tidak diekspor dari `@xec-sh/core` dan bergantung pada beberapa kelas internal lainnya (`StreamHandler`, `ProgressReporter`, filter stream penyamaran). Tidak ada cara yang didukung untuk mengimplementasikan adaptor kustom di luar paket saat ini — `registerAdapter` ada agar keempat adaptor bawaan dapat mendaftarkan dirinya sendiri, bukan sebagai titik ekstensi publik.

### Pendengar Event {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Contoh Penggunaan {#usage-examples}

### Pipeline CI/CD {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Pemrosesan Data {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Pemantauan Sistem {#system-monitoring}

`$.parallel.map()` membangun satu perintah per item dan menjalankannya dengan batas konkurensi — callback-nya harus mengembalikan `string`, `Command`, atau `ProcessPromise`, bukan nilai komputasi sembarang, dan metode itu sendiri menghasilkan `ParallelResult`, bukan array nilai kembalian callback Anda. Mengumpulkan beberapa metrik berbeda per server dan menggabungkannya menjadi satu objek per server adalah masalah concurrent-map biasa sebagai gantinya:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Kesimpulan {#conclusion}

ExecutionEngine menyediakan API yang kuat dan fleksibel untuk eksekusi perintah di berbagai lingkungan. Keunggulan utamanya:

- **Universalitas**: Satu API untuk semua lingkungan
- **Keamanan**: Escape otomatis dan penyamaran data
- **Performa**: Connection pooling dan caching
- **Kemudahan**: API intuitif dengan dukungan JavaScript modern
- **Ekstensibilitas**: Sistem adaptor dan event

Mesin ini berfungsi sebagai fondasi untuk membangun sistem otomasi yang kompleks, pipeline CI/CD, dan alat manajemen infrastruktur.
