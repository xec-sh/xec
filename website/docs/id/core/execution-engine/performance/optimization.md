---
title: "Optimasi Performa"
description: "Caching, penggunaan sumber daya, dan performa eksekusi"
slug: "/id/docs/core/execution-engine/performance/optimization"
locale: "id"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Optimasi Performa {#performance-optimization}

Mengoptimalkan performa eksekusi Xec melalui caching, penggunaan sumber daya yang efisien, dan pola eksekusi perintah yang strategis.

## Ringkasan {#overview}

Ukur durasi perintah dan penggunaan sumber daya sebelum melakukan penyetelan. Xec menyediakan eksekusi lazy, batch paralel terbatas, pooling koneksi target, caching hasil per perintah, dan penjadwalan dependensi tingkat tugas. Gunakan mekanisme tersebut agar alur kerja tetap ringkas dan teramati.

## Caching Perintah {#command-caching}

### Caching Hasil {#result-caching}

Tidak ada metode cache di tingkat engine maupun di tingkat `$`. Caching dilakukan per perintah, dirangkai pada `ProcessPromise` sebelum menunggunya dengan `await`:

```typescript
import { $ } from '@xec-sh/core';

// First call executes and caches; the default TTL is 60000ms
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// A second call with the same command, cwd, env and target returns the
// cached result instead of running again
await $`git rev-parse HEAD`.cache({ ttl: 60000 });

// Cache with an explicit key, so unrelated commands can share an entry
await $`cat package.json | jq .version`.cache({
  key: 'app-version',
  ttl: 300000,  // 5 minutes
});
```

Kunci cache biasanya mencakup teks perintah, cwd, env, dan target (host, kontainer, pod, dll.) sehingga dua host yang berbeda tidak pernah berbagi hasil cache yang sama; `key` menimpanya secara langsung. `invalidateOn: string[]` menyebutkan pola bergaya glob yang dicocokkan dengan kunci cache lain untuk dikeluarkan saat eksekusi berhasil.

### Caching Kondisional {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Pooling Sumber Daya {#resource-pooling}

### Pooling Proses {#process-pooling}

Batasi jumlah proses independen dengan `parallel`. Proses shell memiliki state dan batas penyelesaian perintah, jadi jaga siklus hidup setiap perintah tetap eksplisit.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Pooling Koneksi {#connection-pooling}

Koneksi SSH di-pool secara otomatis — tidak ada objek pool yang perlu dibuat atau dikosongkan. Penggunaan ulang berasal dari pemanggilan `$.ssh(...)` dengan target yang sama secara berulang; ukuran pool dan batas waktu diam adalah pengaturan di tingkat adapter. Lihat [Penggunaan Ulang Koneksi](/id/docs/core/execution-engine/performance/connection-reuse) untuk bentuk konfigurasi selengkapnya:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Operasi Batch {#batch-operations}

### Batching Perintah {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Batching Operasi File {#file-operation-batching}

```typescript
// Batch file operations
async function batchFileOps(operations: Array<{
  action: 'copy' | 'move' | 'delete';
  source: string;
  dest?: string;
}>) {
  const script = operations.map(op => {
    switch (op.action) {
      case 'copy': return `cp ${op.source} ${op.dest}`;
      case 'move': return `mv ${op.source} ${op.dest}`;
      case 'delete': return `rm ${op.source}`;
    }
  }).join('\n');

  const proc = $`bash`;
  proc.stdin.write(script);
  proc.stdin.end();
  return await proc;
}

// Batch remote operations
const remote = $.ssh('server');
await remote`
  cp file1.txt backup/
  mv file2.txt archive/
  rm temp.txt
  chmod 755 script.sh
`;  // Single SSH session
```

## Evaluasi Lazy {#lazy-evaluation}

### Eksekusi Tertunda {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Evaluasi Kondisional {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Manajemen Memori {#memory-management}

### Streaming Data Besar {#streaming-large-data}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('report.json');
try {
  await $`generate-report`.stdout(output);
} finally {
  output.end();
  await finished(output);
}
```

### Pembersihan Sumber Daya {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Profiling dan Pemantauan {#profiling-and-monitoring}

### Profiling Performa {#performance-profiling}

```typescript
import { $ } from '@xec-sh/core';

const durations: number[] = [];
const record = ({ duration }: { duration: number }) => { durations.push(duration); };
$.on('command:complete', record);
try {
  await $`pnpm build`;
  console.log({ commands: durations.length, totalMs: durations.reduce((a, b) => a + b, 0) });
} finally {
  $.off('command:complete', record);
}
```

### Pemantauan Sumber Daya {#resource-monitoring}

```typescript
import { $ } from '@xec-sh/core';

const start = process.cpuUsage();
let peakHeap = process.memoryUsage().heapUsed;
const timer = setInterval(() => {
  peakHeap = Math.max(peakHeap, process.memoryUsage().heapUsed);
}, 100);
try {
  await $`pnpm build`;
} finally {
  clearInterval(timer);
  console.log({ peakHeap, parentCpu: process.cpuUsage(start) });
}
```

## Strategi Optimasi {#optimization-strategies}

### Paralel vs Sekuensial {#parallel-vs-sequential}

```typescript
// Analyze dependencies for optimal execution
class DependencyOptimizer {
  private tasks = new Map<string, {
    command: any;
    dependencies: string[];
  }>();
  
  addTask(name: string, command: any, dependencies: string[] = []) {
    this.tasks.set(name, { command, dependencies });
  }
  
  async execute() {
    const completed = new Set<string>();
    const executing = new Map<string, Promise<any>>();
    
    const canExecute = (name: string) => {
      const task = this.tasks.get(name)!;
      return task.dependencies.every(dep => completed.has(dep));
    };
    
    while (completed.size < this.tasks.size) {
      // Find tasks that can execute
      const ready = Array.from(this.tasks.keys())
        .filter(name => !completed.has(name) && !executing.has(name) && canExecute(name));
      
      // Execute in parallel
      for (const name of ready) {
        const task = this.tasks.get(name)!;
        const promise = task.command.then((result: any) => {
          completed.add(name);
          executing.delete(name);
          return result;
        });
        executing.set(name, promise);
      }
      
      // Wait for at least one to complete
      if (executing.size > 0) {
        await Promise.race(executing.values());
      }
    }
  }
}

// Optimize execution order
const optimizer = new DependencyOptimizer();
optimizer.addTask('fetch', $`git fetch`);
optimizer.addTask('install', $`npm install`, ['fetch']);
optimizer.addTask('build', $`npm run build`, ['install']);
optimizer.addTask('test', $`npm test`, ['build']);
optimizer.addTask('lint', $`npm run lint`, ['install']);  // Can run parallel with build

await optimizer.execute();
```

## Praktik Terbaik {#best-practices}

### Yang Sebaiknya Dilakukan ✅ {#dos-}

Ukur melalui event perintah, batasi konkurensi dengan `parallel`, gunakan ulang konteks target, dan alirkan output besar ke tujuan yang dimiliki. Gunakan kunci cache tugas Xec yang mencakup semua input yang dideklarasikan. Batasi caching hasil hanya untuk kueri yang imutabel.

### Yang Sebaiknya Dihindari ❌ {#donts-}

```typescript
// ❌ Don't create unnecessary processes
for (let i = 0; i < 1000; i++) {
  await $`echo ${i}`;  // 1000 processes!
}

// ❌ Don't buffer large outputs
const huge = await $`cat 10gb-file.txt`;  // OOM risk

// ❌ Don't ignore connection limits
const connections = [];
for (let i = 0; i < 100; i++) {
  connections.push($.ssh('server'));  // Too many connections
}

// ❌ Don't skip cleanup
const temp = await $`mktemp`;
// Missing cleanup
```

## Detail Implementasi {#implementation-details}

`ProcessPromise.cache()` diimplementasikan di:
- `packages/core/src/utils/cache.ts` - cache hasil dan pembuatan kunci
- `packages/core/src/core/process-context.ts` - tempat `.cache()` dihubungkan ke `ProcessPromise`

Tidak ada modul pooling sumber daya atau profiling khusus — pooling koneksi berada di adapter SSH (lihat [Penggunaan Ulang Koneksi](/id/docs/core/execution-engine/performance/connection-reuse)), dan profiling diserahkan kepada aplikasi host, seperti yang ditunjukkan di atas.

## Lihat Juga {#see-also}

- [Penggunaan Ulang Koneksi](/id/docs/core/execution-engine/performance/connection-reuse)
- [Eksekusi Paralel](/id/docs/core/execution-engine/performance/parallel-execution)
- [Pooling Koneksi](/id/docs/core/execution-engine/features/connection-pooling)
- [Streaming](/id/docs/core/execution-engine/features/streaming)
