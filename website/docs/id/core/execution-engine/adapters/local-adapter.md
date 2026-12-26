---
sidebar_label: "Adapter Lokal"
title: "LocalAdapter"
description: "Eksekusi perintah di sistem lokal melalui child_process"
slug: "/id/docs/core/execution-engine/adapters/local-adapter"
locale: "id"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter - Eksekusi Lokal {#localadapter---local-execution}

LocalAdapter menyediakan eksekusi perintah di sistem lokal melalui API `child_process` Node.js. Ini adalah adapter dasar yang paling berkinerja tinggi.

## Fitur Utama {#core-features}

- ✅ Eksekusi langsung melalui spawn/spawnSync
- ✅ Dukungan runtime Bun
- ✅ Eksekusi sinkron dan asinkron
- ✅ Pemrosesan output stream
- ✅ Kontrol proses penuh
- ✅ Overhead minimal

## Penggunaan {#usage}

### Eksekusi Dasar {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### Konfigurasi {#configuration}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,                // Unix user ID
      gid: 1000,                // Unix group ID
      killSignal: 'SIGTERM',    // Signal for termination
      defaultShell: '/bin/bash' // Default shell
    }
  }
});
```

## Mode Eksekusi {#execution-modes}

### Mode Shell {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### Eksekusi Sinkron {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## Manajemen Proses {#process-management}

### Sinyal dan Penghentian {#signals-and-termination}

```typescript
// Graceful shutdown with timeout
const server = $`node server.js`;

setTimeout(() => {
  server.kill('SIGTERM');  // Graceful termination
  
  setTimeout(() => {
    server.kill('SIGKILL'); // Force termination
  }, 5000);
}, 30000);

await server;
```

### AbortController {#abortcontroller}

```typescript
const controller = new AbortController();

const longTask = $`sleep 100`.signal(controller.signal);

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await longTask;
} catch (error) {
  console.log('Task aborted');
}
```

Pada adapter lokal berbasis Node, pembatalan dicakupkan pada masa hidup perintah.
Sinyal yang sudah dibatalkan mencegah pembuatan proses; penyelesaian, kegagalan, dan batas waktu akan menghapus listener pembatalan. Menggunakan ulang atau membatalkan controller setelah perintah selesai tidak akan mengirim sinyal ke proses sebelumnya. Batas waktu atau pembatalan tetap menggunakan sinyal penghentian lokal yang dikonfigurasi.

## Penanganan Stream {#stream-handling}

### Stdin {#stdin}

```typescript
import { $ } from '@xec-sh/core';
import { createReadStream } from 'node:fs';

await $.with({ stdin: 'Hello, World!' })`cat`;
await $.with({ stdin: Buffer.from('binary data') })`cat`;
const input = createReadStream('input.txt');
try {
  await $.with({ stdin: input })`sort`;
} finally {
  input.destroy();
}
```

### Stdout/Stderr {#stdoutstderr}

```typescript
// Redirect to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit - output to console
await $`npm install`.stdout('inherit').stderr('inherit');

// Ignore - ignore output
await $`noisy-command`.stdout('ignore');

// Pipe - default, collects output
const result = await $`echo test`.stdout('pipe');
console.log(result.stdout); // 'test\n'
```

## Lingkungan dan Konteks {#environment-and-context}

### Direktori Kerja {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### Variabel Lingkungan {#environment-variables}

```typescript
// Add variables
await $`node app.js`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Merge with existing
const withEnv = $.env({ API_KEY: 'secret' });
await withEnv`curl $API_URL`;

// Clear environment
await $`printenv`.env({});  // Empty environment
```

## Penanganan Error {#error-handling}

### Kode Keluar {#exit-codes}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}
const result = await $`exit 1`.nothrow();
console.log(result.ok);
```

### Batas Waktu {#timeouts}

```typescript
// Execution timeout
try {
  await $`sleep 100`.timeout(1000);  // 1 second
} catch (error) {
  console.log('Command timed out');
}

// With custom signal
await $`server`.timeout(5000, 'SIGINT');
```

## Mode Interaktif {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## Pemilihan runtime {#runtime-selection}

Jalankan skrip dengan Node, Bun, atau Deno. Adapter lokal menggunakan API `node:child_process` bersama milik ketiganya, sehingga pembatalan, pengiriman output, dan pembersihan mengikuti satu implementasi. `preferBun` dan `forceImplementation` telah dihapus di Xec 0.12; hapus keduanya dari konfigurasi adapter.

## Performa {#performance}

### Perbandingan Mode {#mode-comparison}

| Mode | Kecepatan | Keamanan | Penggunaan |
|------|-------|----------|-------|
| shell: false | Cepat | Tinggi | Perintah sederhana |
| shell: true | Sedang | Sedang | Pipeline kompleks |
| shell: '/bin/sh' | Cepat | Sedang | Kompatibilitas POSIX |
| sync | Sangat cepat | Tinggi | Skrip, CLI |

### Optimasi {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## Perintah Khusus Platform {#platform-specific-commands}

```typescript
import { platform } from 'os';

// Cross-platform commands
const isWindows = platform() === 'win32';
const listCmd = isWindows ? 'dir' : 'ls -la';
await $`${listCmd}`;

// Or through shell
if (isWindows) {
  await $`dir`.shell('cmd.exe');
} else {
  await $`ls -la`.shell('/bin/bash');
}
```

## Debugging {#debugging}

### Pencatatan Perintah {#command-logging}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`[LOCAL] Executing: ${command} in ${cwd}`);
});

$.on('command:complete', ({ exitCode, duration }) => {
  console.log(`[LOCAL] Completed: exit=${exitCode}, time=${duration}ms`);
});
```

### Output Terperinci {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## Keamanan {#security}

### Pencegahan Injeksi {#injection-prevention}

```typescript
// Dangerous - shell injection
const userInput = "'; rm -rf /";
await $.raw`echo ${userInput}`;  // DON'T DO THIS!

// Safe - automatic escaping
await $`echo ${userInput}`;  // Output: '; rm -rf /

// Even safer - without shell
await $.local().execute({
  command: 'echo',
  args: [userInput],
  shell: false
});
```

### Pembatasan Sumber Daya {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## Contoh Penggunaan {#usage-examples}

### Operasi Git {#git-operations}

```typescript
async function gitStatus() {
  const status = await $`git status --porcelain`.text();
  if (status) {
    const files = status.split('\n').filter(Boolean);
    console.log(`Changed files: ${files.length}`);
    
    for (const file of files) {
      const [status, path] = file.split(/\s+/);
      console.log(`  ${status}: ${path}`);
    }
  }
}
```

### Pemantauan Sistem {#system-monitoring}

```typescript
async function systemInfo() {
  const [cpu, memory, disk] = await Promise.all([
    $`top -bn1 | head -5`.text(),
    $`free -h`.text(),
    $`df -h`.text()
  ]);
  
  return { cpu, memory, disk };
}
```

### Pipeline Build {#build-pipeline}

```typescript
async function build() {
  // Clean
  await $`rm -rf dist`;
  
  // Install dependencies
  await $`npm ci`.stdout('inherit');
  
  // Linting
  const lintResult = await $`npm run lint`.nothrow();
  if (lintResult.exitCode !== 0) {
    console.warn('Lint warnings:', lintResult.stderr);
  }
  
  // Build
  await $`npm run build`;
  
  // Tests
  await $`npm test`;
}
```

## Pemecahan Masalah {#troubleshooting}

### Masalah PATH {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### Masalah Pengkodean Karakter {#encoding-issues}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({ encoding: 'latin1' }));
try {
  const result = await run`cat file.txt`;
  console.log(result.stdout);
} finally {
  await run.dispose();
}
```

### Proses Zombie {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## Kesimpulan {#conclusion}

LocalAdapter adalah fondasi untuk eksekusi perintah yang cepat dan aman di sistem lokal. Keunggulannya:

- **Performa**: overhead minimal
- **Fleksibilitas**: kontrol proses penuh
- **Keamanan**: peng-escape-an otomatis
- **Kompatibilitas**: berjalan di mana saja Node.js tersedia
- **Kesederhanaan**: API yang intuitif
