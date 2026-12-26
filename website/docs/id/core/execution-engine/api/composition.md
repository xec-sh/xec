---
title: "Komposisi"
description: "Membangun alur kerja dengan mengomposisikan primitif eksekusi"
slug: "/id/docs/core/execution-engine/api/composition"
locale: "id"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Komposisi {#composition}

Komposisi memungkinkan Anda membangun alur kerja eksekusi yang kompleks dengan menggabungkan komponen sederhana yang dapat digunakan kembali menjadi pola otomatisasi yang canggih.

## Ringkasan {#overview}

Komposisikan konteks target bertipe, perintah lazy, pipe, dan batch paralel terbatas. Gunakan kembali tugas Xec untuk alur kerja yang memiliki dependensi. Setiap contoh di bawah ini mendefinisikan input yang diperlukannya sendiri.

## Komposisi Fungsi {#function-composition}

### Komposisi Dasar {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Factory Perintah {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## Komposisi Pipeline {#pipeline-composition}

### Pipeline Linear {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Pipeline Bercabang {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Komposisi Paralel {#parallel-composition}

### Eksekusi Konkuren {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Fan-out/Fan-in {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## Komposisi Sekuensial {#sequential-composition}

### Operasi Berurutan {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Operasi Bergantung {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Komposisi Kondisional {#conditional-composition}

### Percabangan Runtime {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Pola Strategi {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Komposisi Tingkat Tinggi {#higher-order-compositions}

### Dekorator Perintah {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Komposisi Monadik {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Metode output mengembalikan promise yang dapat dikomposisikan dengan `then`, `catch`, dan `finally`. Tipe JSON generik mendeskripsikan bentuk data yang diharapkan. Validasi data dari sumber yang tidak tepercaya sebelum menggunakannya.

## Komposisi Alur Kerja {#workflow-composition}

### Alur Kerja Kompleks {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## Praktik Terbaik {#best-practices}

### Yang Sebaiknya Dilakukan ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Yang Sebaiknya Dihindari ❌ {#donts-}

Pertahankan pengurutan dependensi di dalam tugas Xec dan transformasi data di dalam fungsi bertipe kecil. Pertahankan kegagalan perintah dan identifikasi operasi yang gagal. Mengulangi deployment setelah hasil transport yang tidak diketahui mengharuskan pemeriksaan kondisi aktualnya terlebih dahulu.

## Detail Implementasi {#implementation-details}

Konfigurasi perintah, eksekusi pipeline, dan penanganan hasil diimplementasikan oleh engine inti. Penjadwalan dependensi menjadi tanggung jawab tugas Xec. Jalankan graf tugas di atas dengan `xec run check`.

## Lihat Juga {#see-also}

- [API Eksekusi](/id/docs/core/execution-engine/api/execution-api)
- [Chaining](/id/docs/core/execution-engine/api/chaining)
- [Eksekusi Paralel](/id/docs/core/execution-engine/performance/parallel-execution)
- [Penanganan Kesalahan](/id/docs/core/execution-engine/features/error-handling)
