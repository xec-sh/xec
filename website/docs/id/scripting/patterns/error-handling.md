---
title: "Pola Penanganan Error"
description: "Pola penanganan error untuk skrip produksi"
slug: "/id/docs/scripting/patterns/error-handling"
locale: "id"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Pola Penanganan Error {#error-handling-patterns}

Penanganan error yang tangguh sangat krusial untuk skrip produksi. Panduan ini membahas pola penanganan error yang komprehensif untuk skrip Xec, mulai dari `try-catch` dasar hingga strategi pemulihan tingkat lanjut.

## Penanganan Error Dasar {#basic-error-handling}

### Pola Try-Catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Perintah Tanpa Melempar Error {#non-throwing-commands}

Gunakan `.nothrow()` untuk mencegah pengecualian dan menangani error secara manual:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` bernilai `true` hanya ketika perintah keluar dengan nol dan tidak dihentikan oleh sinyal; ketika bernilai `false`, `result.cause` memberikan alasan singkatnya (`exitCode: 1` atau `signal: SIGTERM`).

## Pola Pemulihan Error {#error-recovery-patterns}

### Coba Ulang dengan Backoff Eksponensial {#retry-with-exponential-backoff}

Buat perintah baru di dalam setiap percobaan. Coba ulang operasi yang efeknya aman untuk diulang.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Kegagalan transport setelah mutasi dapat meninggalkan hasil yang tidak diketahui (*unknown outcome*). Verifikasi status hasilnya sebelum mengulang mutasi tersebut.

### Pola Circuit Breaker {#circuit-breaker-pattern}

Pemanggil berumur panjang dapat berhenti menerima pekerjaan setelah kegagalan berulang dan menguji pemulihan setelah masa jeda (*cooldown*). Simpan status tersebut di layanan pemilik dan catat target yang terdampak. Xec menyediakan eksekusi dan pembatalan untuk perintah yang diterima. Skrip berumur pendek dapat berhenti pada prasyarat pertama yang gagal.

### Strategi Fallback {#fallback-strategy}

Endpoint alternatif harus memenuhi kontrak pembacaan yang sama. Pertahankan kedua penyebab jika tidak ada sumber yang berhasil.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Tipe Error Terstruktur {#structured-error-types}

### Kelas Error Kustom {#custom-error-classes}

Tambahkan konteks domain sambil mempertahankan penyebab aslinya.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Konteks Error dan Logging {#error-context-and-logging}

### Pembungkusan Error Kontekstual {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Logging Terstruktur {#structured-logging}

Gunakan sanitizer bersama saat menulis error ke diagnostik.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Degradasi Anggun {#graceful-degradation}

### Feature Flags {#feature-flags}

Periksa prasyarat opsional sebelum pengiriman (*dispatch*). Catat kemampuan yang sengaja dilewati dalam hasilnya. Prasyarat yang wajib harus menggagalkan operasi.

### Penanganan Keberhasilan Parsial {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Pembersihan dan Manajemen Sumber Daya {#cleanup-and-resource-management}

### Blok Finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Pool Sumber Daya dengan Pemulihan Error {#resource-pool-with-error-recovery}

Adapter SSH mengelola pool koneksinya sendiri. Gunakan ulang satu engine dan opsi target yang stabil, lalu `await` pembuangannya (*disposal*) saat aplikasi pemilik berakhir. Hasil perintah adalah data eksekusi dan tidak memiliki metode pelepas sumber daya.

## Agregasi Error {#error-aggregation}

### Mengumpulkan Beberapa Error {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Contoh Penanganan Error Lengkap {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
