---
title: "Pola Umum & Praktik Terbaik"
description: "Pola desain dan praktik terbaik untuk otomasi Xec"
slug: "/id/docs/patterns"
locale: "id"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Pola Umum & Praktik Terbaik {#common-patterns--best-practices}

## Ringkasan {#overview}

Bagian ini membahas pola umum, praktik terbaik, dan pendekatan desain untuk membangun otomasi yang tangguh dengan Xec.

## Kategori Pola {#pattern-categories}

### Pola Eksekusi {#execution-patterns}
- [Penanganan Kesalahan](../guides/advanced/error-handling.md) - Manajemen kesalahan yang tangguh
- [Eksekusi Paralel](../core/execution-engine/performance/parallel-execution.md) - Eksekusi perintah konkuren
- [Pola Asinkron](../scripting/patterns/async-patterns.md) - Penggunaan async/await

### Pola Target {#target-patterns}
- [Eksekusi Multi-Target](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Menjalankan satu langkah pada banyak host
- [Menangani Kegagalan Target](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Membaca kegagalan secara jujur dan menghentikan rollout lebih awal
- [Pipeline Multi-Tahap](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Tahap-tahap yang saling bergantung satu sama lain

### Pola Data {#data-patterns}
- [Pemrosesan Aliran](../scripting/patterns/streaming.md) - Penanganan data waktu nyata
- [Operasi Berkas](../core/execution-engine/features/file-operations.md) - Manajemen berkas lintas lingkungan
- [Manajemen Rahasia](../commands/built-in/secrets.md) - Penanganan kredensial yang aman

### Pola Alur Kerja {#workflow-patterns}
- [Merangkai Perintah](../scripting/patterns/chaining.md) - Pola method chaining
- [Penanganan Kesalahan](../scripting/patterns/error-handling.md) - Pola try/catch
- [Otomasi Tugas](../guides/automation/first-automation.md) - Membangun alur kerja otomasi

### Pola Integrasi {#integration-patterns}
- [Integrasi CI/CD](../guides/automation/ci-cd-pipelines.md) - Otomasi pipeline
- [Operasi Basis Data](../recipes/development/database-setup.md) - Otomasi basis data
- [Orkestrasi Kontainer](../guides/infrastructure/container-orchestration.md) - Pola Docker/K8s
- [Otomasi Deployment](../guides/automation/deployment.md) - Pola deployment

## Contoh Cepat {#quick-examples}

### Pola Penanganan Kesalahan {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### Pola Eksekusi Paralel {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### Pola Pipeline {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### Pola Manajemen State {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### Pola Pemrosesan Aliran {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## Praktik Terbaik {#best-practices}

### 1. Penanganan Kesalahan {#1-error-handling}

Tangani kegagalan yang diperkirakan dan pertahankan kegagalan yang tidak terduga:

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. Manajemen Sumber Daya {#2-resource-management}

Selalu bersihkan sumber daya:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. Konfigurasi Batas Waktu {#3-timeout-configuration}

Tetapkan batas waktu yang sesuai:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Pencatatan Log dan Pemantauan {#4-logging-and-monitoring}

Tambahkan pencatatan log yang menyeluruh:

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. Manajemen Konfigurasi {#5-configuration-management}

Eksternalisasikan konfigurasi:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Anti-Pola yang Harus Dihindari {#anti-patterns-to-avoid}

### 1. Mengabaikan Kode Keluar {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Tanpa Batas Waktu pada Operasi Panjang {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Mencampuradukkan Tanggung Jawab {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Pola Performa {#performance-patterns}

### Penggunaan Ulang Koneksi {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Operasi Batch {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Pola Keamanan {#security-patterns}

### Manajemen Rahasia {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Validasi Masukan {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Pola Pengujian {#testing-patterns}

### Pengujian Unit Perintah {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Pengujian Integrasi {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## Dokumentasi Terkait {#related-documentation}

- [Penanganan Kesalahan](../guides/advanced/error-handling.md) - Pola penanganan kesalahan terperinci
- [Eksekusi Paralel](../core/execution-engine/performance/parallel-execution.md) - Strategi eksekusi konkuren
- [Pemrosesan Aliran](../scripting/patterns/streaming.md) - Pemrosesan data waktu nyata
- [Referensi API](../api/index.md) - Dokumentasi API inti
- [Contoh](../recipes/index.md) - Contoh-contoh praktis
