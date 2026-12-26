---
title: "Performans Optimizasyonu"
description: "Önbellekleme, kaynak kullanımı ve yürütme performansı"
slug: "/tr/docs/core/execution-engine/performance/optimization"
locale: "tr"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Performans Optimizasyonu {#performance-optimization}

Önbellekleme, verimli kaynak kullanımı ve stratejik komut yürütme kalıplarıyla Xec yürütme performansını optimize etme.

## Genel Bakış {#overview}

İyileştirme yapmadan önce komut süresini ve kaynak kullanımını ölçün. Xec; tembel yürütme, sınırlı paralel gruplar, hedef bağlantı havuzlama, komut bazlı sonuç önbellekleme ve görev düzeyinde bağımlılık zamanlaması sunar. İş akışlarını küçük ve gözlemlenebilir tutmak için bu mekanizmaları kullanın.

## Komut Önbellekleme {#command-caching}

### Sonuç Önbellekleme {#result-caching}

Motor düzeyinde veya `$` düzeyinde bir önbellek yöntemi yoktur. Önbellekleme komut bazındadır
ve beklenmeden (await) önce `ProcessPromise` üzerine zincirlenir:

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

Önbellek anahtarı normalde komut metnini, cwd'yi, env'yi ve hedefi (ana bilgisayar,
konteyner, pod vb.) kapsar; böylece iki farklı ana bilgisayar asla önbelleğe alınmış bir sonucu paylaşmaz;
`key` bunu doğrudan geçersiz kılar. `invalidateOn: string[]` ise başarılı bir çalıştırmada
diğer önbellek anahtarlarıyla eşleştirilerek geçersiz kılınacak glob tarzı kalıpları belirtir.

### Koşullu Önbellekleme {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Kaynak Havuzlama {#resource-pooling}

### Süreç Havuzlama {#process-pooling}

`parallel` ile bağımsız süreç sayısını sınırlayın. Bir kabuk sürecinin durumu ve komut tamamlanma sınırları vardır; bu nedenle her komutun yaşam döngüsünü açık tutun.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Bağlantı Havuzlama {#connection-pooling}

SSH bağlantıları otomatik olarak havuzlanır — oluşturulacak veya boşaltılacak
ayrı bir havuz nesnesi yoktur. Yeniden kullanım, aynı hedefle tekrar tekrar `$.ssh(...)`
çağrılmasıyla sağlanır; havuz boyutu ve boşta kalma zaman aşımı bağdaştırıcı genelindeki ayarlardır. Tam yapılandırma biçimi için
[Bağlantı Yeniden Kullanımı](/tr/docs/core/execution-engine/performance/connection-reuse) belgesine
bakın:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Toplu İşlemler {#batch-operations}

### Komut Gruplama {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Dosya İşlemi Gruplama {#file-operation-batching}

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

## Tembel Değerlendirme {#lazy-evaluation}

### Ertelenmiş Yürütme {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Koşullu Değerlendirme {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Bellek Yönetimi {#memory-management}

### Büyük Verilerin Akışla İşlenmesi {#streaming-large-data}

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

### Kaynak Temizliği {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Profilleme ve İzleme {#profiling-and-monitoring}

### Performans Profilleme {#performance-profiling}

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

### Kaynak İzleme {#resource-monitoring}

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

## Optimizasyon Stratejileri {#optimization-strategies}

### Paralel ve Sıralı Yürütme Karşılaştırması {#parallel-vs-sequential}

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

## En İyi Uygulamalar {#best-practices}

### Yapılması Gerekenler ✅ {#dos-}

Komut olayları üzerinden ölçüm yapın, `parallel` ile eşzamanlılığı sınırlayın, hedef bağlamlarını yeniden kullanın ve büyük çıktıları sahip olunan hedeflere akışla yönlendirin. Bildirilen tüm girdileri içeren Xec görev önbellek anahtarları kullanın. Sonuç önbelleklemeyi değişmez sorgularla sınırlayın.

### Kaçınılması Gerekenler ❌ {#donts-}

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

## Uygulama Ayrıntıları {#implementation-details}

`ProcessPromise.cache()` şuralarda uygulanmıştır:
- `packages/core/src/utils/cache.ts` - sonuç önbelleği ve anahtar üretimi
- `packages/core/src/core/process-context.ts` - `.cache()` yönteminin `ProcessPromise` içine bağlandığı yer

Özel bir kaynak havuzlama veya profilleme modülü yoktur — bağlantı
havuzlama SSH bağdaştırıcısında yer alır (bkz.
[Bağlantı Yeniden Kullanımı](/tr/docs/core/execution-engine/performance/connection-reuse))
ve profilleme yukarıda gösterildiği gibi konak uygulamaya bırakılır.

## Ayrıca Bakınız {#see-also}

- [Bağlantı Yeniden Kullanımı](/tr/docs/core/execution-engine/performance/connection-reuse)
- [Paralel Yürütme](/tr/docs/core/execution-engine/performance/parallel-execution)
- [Bağlantı Havuzlama](/tr/docs/core/execution-engine/features/connection-pooling)
- [Akış İşleme (Streaming)](/tr/docs/core/execution-engine/features/streaming)
