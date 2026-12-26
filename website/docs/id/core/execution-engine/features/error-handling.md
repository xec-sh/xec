---
title: "Penanganan Error"
description: "Tipe error, penjelasan kode keluar, dan klasifikasi kegagalan"
slug: "/id/docs/core/execution-engine/features/error-handling"
locale: "id"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Penanganan Error {#error-handling}

Gunakan hasil perintah yang telah selesai untuk pengambilan keputusan kode keluar, dan gunakan error terklasifikasi untuk
kegagalan yang menghalangi hasil yang andal. Mencoba ulang suatu operasi adalah keputusan yang
terpisah: respons yang hilang tidak membuktikan bahwa efek remotenya gagal.

## Ringkasan {#overview}

Penanganan error (`packages/core/src/core/error.ts`) menyediakan:

- **Pola result** untuk penanganan error yang eksplisit
- **Klasifikasi kegagalan yang stabil** (`kind`) untuk percabangan terprogram, terlepas dari redaksi pesan
- **Logika percobaan ulang otomatis** dengan exponential backoff
- **Pelestarian konteks error** lintas adapter
- **Strategi degradasi bertahap** (graceful degradation)
- **Pencatatan berbasis event** dan pemulihan

## Pola Result {#result-pattern}

### Penggunaan Dasar {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Definisi Tipe Result {#result-type-definition}

Impor `ExecutionResult` dari `@xec-sh/core`. Properti `ok`, `exitCode`, `signal`, dan `cause` miliknya menjelaskan penyelesaian. `stdout`, `stderr`, `stdall`, dan `buffer()` mengekspos output yang tertangkap. Metadata mencakup `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host`, dan `container`. `throwIfFailed()` mengonversi hasil selesai yang gagal menjadi `CommandError`.

Pada Xec 0.13.0, `.nothrow()` hanya mengubah penanganan untuk
hasil gagal yang selesai. Error resolusi input, autentikasi, spawn,
pembatalan, dan outcome tidak diketahui tetap menjadi penolakan (rejection), termasuk melalui `.text()` dan
`.cache()`. Upaya yang ditolak atau tidak pasti tidak di-cache sebagai hasil selesai;
hasil non-nol yang selesai dapat di-cache ketika `.nothrow()` eksplisit. Suatu adapter
dapat melaporkan penghentian terkonfirmasi setelah pembatalan sebagai hasil beserta sinyal
atau bukti `aborted`. Adapter harus menetapkan status terminal tersebut alih-alih menurunkannya
dari error yang tertangkap.

Versi 0.12.0 yang dipublikasikan memiliki cacat yang dapat mengubah kegagalan tersebut menjadi kode keluar sintetis
1 di bawah `.nothrow()`. Jangan memperlakukan nilai sintetis tersebut sebagai bukti
penyelesaian remote atau sebagai izin untuk mencoba ulang; gunakan jalur yang melempar error (throwing path) hingga
menggunakan rilis yang sudah diperbaiki.

## Kelas Error {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError`, dan `MaxBufferExceededError` mewarisi `ExecutionError`. Properti `code` miliknya mengidentifikasi tipe error, `kind` mengklasifikasikan kegagalan, dan `details` berisi konteks spesifik adapter.

`RetryError` mewarisi `Error` dan mencatat hasil yang telah dicoba. Gunakan kelas publik tersebut untuk pemeriksaan `instanceof`.

### Menangani Error Spesifik {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Mengapa Suatu Kegagalan Terjadi {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Klasifikasinya adalah `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch`, dan `unknown`. `recoverable` mengidentifikasi kegagalan koneksi yang mungkin berhasil dengan transport baru. Aplikasi harus menetapkan secara terpisah apakah mengulang operasi tersebut aman.

## Logika Percobaan Ulang {#retry-logic}

### Percobaan Ulang Otomatis {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Menghabiskan seluruh upaya akan melempar `RetryError`, yang membawa `attempts`,
`lastResult`, dan semua `results` perantara:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Opsi yang sama tersedia sebagai rantai metode, yang diterapkan pada setiap perintah yang dijalankan
melalui engine turunan — berguna ketika Anda tidak ingin membungkus setiap pemanggilan dalam
`retry(() => ...)` satu per satu:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Percobaan Ulang Kondisional {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Contoh ini mencoba ulang probe kesehatan baca-saja (read-only) untuk kegagalan koneksi curl terpilih. Error transport di luar `CommandError` langsung dipropagasikan.

### Backoff {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` memberikan jeda konstan. `maxRetries` tidak termasuk upaya awal. Opsi inti yang sama tersedia melalui `$.retry(options)`.

## Konteks Error {#error-context}

### Membaca Konteks dari Result atau Error {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Semua hal yang diketahui `ExecutionError` tentang kegagalan ada di `.details` —
bentuknya bergantung pada kelasnya. `CommandError.details` menyimpan `exitCode`,
`signal`, `stdout`, `stderr`, `duration`, dan `callSite`;
`ConnectionError.details` menyimpan `host` dan `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Menambahkan Konteks Kustom {#adding-custom-context}

Tidak ada cara bawaan untuk melampirkan konteks kustom sembarang (nama deployment,
versi layanan) ke error yang dilempar. Gunakan rantai `cause` standar
sebagai gantinya:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Pemulihan Error {#error-recovery}

### Rantai Fallback {#fallback-chains}

Tentukan target alternatif hanya untuk operasi baca yang konsistensi datanya mengizinkan substitusi. Deployment atau migrasi yang gagal memerlukan pemeriksaan pada target asli. Pertahankan error asli saat melaporkan operasi yang tidak tersedia. Xec mengekspos klasifikasi kegagalan sehingga aplikasi dapat mengambil keputusan ini.

### Pola Circuit Breaker {#circuit-breaker-pattern}

Circuit breaker merupakan bagian dari kebijakan layanan pemanggil. Tentukan ambang batas kegagalan, masa jeda (cooldown), probe pemulihan baca-saja, dan state bersama secara eksplisit ketika alur kerja memerlukannya. Xec mengekspos kegagalan terklasifikasi dan event eksekusi untuk kebijakan tersebut. Pool koneksi SSH-nya mengelola penggunaan ulang transport secara independen.

## Penanganan Timeout {#timeout-handling}

### Timeout Perintah {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` menerima durasi dan sinyal opsional — tidak ada opsi
masa tenggang (grace-period) terpisah untuk menghentikan paksa setelah sinyal tersebut gagal menghentikan
proses.

Timeout lokal yang terkonfirmasi dapat menghasilkan `TimeoutError`. Setelah pengiriman ke remote,
batas waktu mungkin justru menghasilkan `ExecutionOutcomeUnknownError` karena tidak ada
penyelesaian yang diakui. Tangani `timeout` maupun `outcome-unknown`
berdasarkan buktinya; hanya memeriksa `timeout` akan melewatkan operasi remote
yang tidak pasti. Timeout atau penutupan kanal saja tidak membuktikan penghentian di sisi remote.

### Timeout Bertingkat {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Validasi dan Asersi {#validation-and-assertions}

### Validasi Input {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Validasi operasi dan argumennya sebelum eksekusi. Interpolasi template melakukan escape terhadap nilai argumen. Memeriksa string perintah untuk beberapa substring terlarang tidak dapat memastikan bahwa keseluruhan program shell tersebut aman.

### Asersi Output {#output-assertions}

Tidak ada `.assert()` bawaan pada `ProcessPromise` — periksa hasilnya secara langsung:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Agregasi Error {#error-aggregation}

### Penanganan Error Paralel {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Ringkasan Error {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Pencatatan dan Debugging {#logging-and-debugging}

### Pencatatan Error {#error-logging}

`command:complete` melaporkan hasil yang dikembalikan oleh adapter. Oleh karena itu, keluar non-nol yang selesai
dengan `.nothrow()` akan mencapai event tersebut. Dengan kebijakan melempar error default,
keluar yang sama menjadi `CommandError` dan mencapai `command:error`,
bersama error transport dan eksekusi. Jaga konsistensi observer hasil dan penolakan
dengan kebijakan yang digunakan oleh perintah:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Telemetri Error {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Praktik Terbaik {#best-practices}

### Yang Sebaiknya Dilakukan ✅ {#dos-}

Klasifikasikan kegagalan yang sebenarnya, pertahankan `cause`, batasi percobaan ulang dan tenggat waktu, serta periksa status setelah hasil remote yang tidak diketahui. Pastikan error autentikasi, kegagalan otorisasi, dan keluar non-nol yang selesai tetap dapat dibedakan dalam diagnostik.

### Yang Sebaiknya Dihindari ❌ {#donts-}

Hindari mencoba ulang efek samping semata-mata karena koneksi dapat dipulihkan, menelan hasil yang gagal, atau mengganti target setelah mutasi yang tidak pasti. Laporkan operasi dan target bersama error aslinya.

## Detail Implementasi {#implementation-details}

Penanganan error diimplementasikan di:
- `packages/core/src/types/result.ts` - Definisi tipe `ExecutionResult`
- `packages/core/src/core/result.ts` - Implementasi `ExecutionResult`
- `packages/core/src/core/error.ts` - Kelas error dan `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - Klasifikasi `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` - Implementasi logika percobaan ulang

## Lihat Juga {#see-also}

- [API Eksekusi](/id/docs/core/execution-engine/api/execution-api)
- [Pooling Koneksi](/id/docs/core/execution-engine/features/connection-pooling)
- [Optimasi Performa](/id/docs/core/execution-engine/performance/optimization)
- [Panduan Debugging](/id/docs/guides/development/debugging)
