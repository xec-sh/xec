---
sidebar_position: 4
title: "Teknik Debugging"
description: "Teknik debugging tingkat lanjut untuk skrip dan otomatisasi Xec"
slug: "/id/docs/guides/development/debugging"
locale: "id"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Teknik Debugging {#debugging-techniques}

## Masalah {#problem}

Melakukan debugging skrip terdistribusi di berbagai lingkungan (lokal, SSH, Docker, Kubernetes) cukup menantang. Debugger tradisional tidak bekerja dengan baik pada eksekusi jarak jauh, dan memahami apa yang salah membutuhkan visibilitas terhadap eksekusi perintah, status lingkungan, dan propagasi error.

## Prasyarat {#prerequisites}

- Xec CLI terpasang beserta dependensi pengembangan
- Alat debugging Node.js (`node --inspect`)
- Pemahaman tentang model eksekusi Xec
- Chrome DevTools atau VS Code untuk debugging

## Solusi {#solution}

### Langkah 1: Aktifkan Mode Debug {#step-1-enable-debug-mode}

Aktifkan diagnostik verbose CLI untuk skrip yang sedang Anda selidiki.

```bash
xec --verbose run scripts/check.ts
```

Untuk output tingkat perintah di dalam skrip, atur `$.verbose = true`. Untuk melakukan debugging proses Node yang menjalankan Xec, gunakan inspector Node pada entry point CLI yang terpasang.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Lampirkan debugger ke endpoint inspector loopback dan pasang breakpoint di dalam skrip. Gunakan tunnel SSH saat mengakses inspector jarak jauh.

### Langkah 2: Debugging Tingkat Perintah {#step-2-command-level-debugging}

Debug perintah individual dengan output verbose:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Langkah 3: Debugging Jarak Jauh {#step-3-remote-debugging}

Debug skrip yang berjalan pada target jarak jauh:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Langkah 4: Debugging Interaktif {#step-4-interactive-debugging}

Untuk proyek dengan `tsx` terpasang sebagai dependensi pengembangan, VS Code dapat meluncurkan skrip mandiri yang mengimpor paket publik Xec. Gunakan perintah inspector CLI di atas untuk skrip yang juga memerlukan variabel global CLI yang disuntikkan.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Debug skrip dengan breakpoint:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Langkah 5: Logging dan Tracing {#step-5-logging-and-tracing}

Berlangganan ke event terstruktur engine. Ini mempertahankan API yang dapat dipanggil (*callable*) dan dirangkai (*chainable*) serta menggunakan penyamaran diagnostiknya yang sudah ada.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Langkah 6: Analisis Error {#step-6-error-analysis}

Pertahankan error yang diklasifikasikan beserta konteks operasi singkat. Pemanggil tingkat atas dapat meneruskan catatan ini ke logger miliknya dan mengatur status keluar.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Praktik Terbaik {#best-practices}

1. **Gunakan Logging Terstruktur**
   - Format JSON untuk penguraian oleh mesin
   - Level log yang konsisten
   - Informasi kontekstual

2. **Debug Secara Bertahap**
   - Mulai dengan output verbose
   - Tambahkan debugging terarah
   - Gunakan debugger interaktif sebagai langkah terakhir

3. **Simpan Informasi Debug**
   - Simpan output perintah
   - Tangkap status lingkungan
   - Catat informasi waktu eksekusi

4. **Uji Skrip Debug**
   - Miliki kasus uji khusus debug
   - Verifikasi penanganan error
   - Periksa format output log

5. **Dokumentasikan Flag Debug**
   - Daftarkan semua opsi debug
   - Berikan contoh penggunaan
   - Jelaskan format output

## Jebakan Umum {#common-pitfalls}

1. **Debugging di Produksi**
   - ❌ Membiarkan mode debug tetap aktif
   - ✅ Gunakan pengaturan debug khusus lingkungan

2. **Data Sensitif dalam Log**
   - ❌ Mencatat kata sandi atau token ke log
   - ✅ Sanitasi informasi sensitif

3. **Dampak Performa**
   - ❌ Logging berlebihan di dalam perulangan
   - ✅ Gunakan logging kondisional

4. **Output Debug Hilang**
   - ❌ Tidak menangkap stderr
   - ✅ Arahkan semua stream dengan semestinya

## Pemecahan Masalah {#troubleshooting}

### Masalah: Debugger Tidak Terhubung {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Masalah: Stack Trace Hilang {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Masalah: Error Asinkron Tidak Tertangkap {#issue-async-errors-not-caught}
`await` entry point skrip agar kegagalannya mencapai satu penangan akhir.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Masalah: Perintah Macet atau Berjalan Tak Terkendali {#issue-hung-or-runaway-commands}

Atur batas waktu pada perintah dan periksa kegagalan yang terklasifikasi. Keluar dengan kode non-nol dan habis batas waktu (*timeout*) adalah hasil yang berbeda.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Masalah: Koneksi Debug Jarak Jauh Gagal {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Panduan Terkait {#related-guides}

- [Lingkungan Pengembangan](./dev-environments.md) - Menyiapkan lingkungan pengembangan
- [Penanganan Error](../advanced/error-handling.md) - Penanganan error yang tangguh
- [Pengujian](../automation/testing.md) - Menguji skrip Xec
