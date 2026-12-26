---
title: "Optymalizacja wydajności"
description: "Buforowanie, zużycie zasobów i wydajność wykonywania poleceń"
slug: "/pl/docs/core/execution-engine/performance/optimization"
locale: "pl"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Optymalizacja wydajności {#performance-optimization}

Optymalizacja wydajności wykonywania w Xec poprzez buforowanie, efektywne wykorzystanie zasobów oraz przemyślane wzorce uruchamiania poleceń.

## Przegląd {#overview}

Przed przystąpieniem do optymalizacji zmierz czas trwania poleceń i zużycie zasobów. Xec zapewnia leniwe wykonywanie, ograniczone partie równoległe, pulowanie połączeń z celami, buforowanie wyników na poziomie pojedynczego polecenia oraz planowanie zależności na poziomie zadań. Wykorzystuj te mechanizmy, aby przepływy pracy były zwięzłe i obserwowalne.

## Buforowanie poleceń {#command-caching}

### Buforowanie wyników {#result-caching}

Nie ma metody buforowania na poziomie silnika ani `$`. Buforowanie działa dla pojedynczego polecenia — wywołuje się je w łańcuchu na `ProcessPromise` przed oczekiwaniem na wynik (await):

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

Klucz bufora zazwyczaj obejmuje treść polecenia, katalog roboczy (cwd), zmienne środowiskowe (env) oraz cel (host, kontener, pod itp.), dzięki czemu dwa różne hosty nigdy nie współdzielą buforowanego wyniku; opcja `key` całkowicie go nadpisuje. `invalidateOn: string[]` określa wzorce w stylu glob dopasowywane do innych kluczy bufora w celu ich usunięcia po udanym uruchomieniu.

### Buforowanie warunkowe {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Pulowanie zasobów {#resource-pooling}

### Pulowanie procesów {#process-pooling}

Ogranicz liczbę niezależnych procesów za pomocą `parallel`. Proces powłoki ma własny stan i granice zakończenia poleceń, dlatego utrzymuj jawny cykl życia każdego polecenia.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Pulowanie połączeń {#connection-pooling}

Połączenia SSH są pulowane automatycznie — nie ma obiektu puli do tworzenia ani opróżniania. Ponowne użycie następuje poprzez wielokrotne wywoływanie `$.ssh(...)` z tym samym celem; rozmiar puli i limit czasu bezczynności są ustawieniami całego adaptera. Pełny kształt konfiguracji opisano w dokumencie [Ponowne użycie połączeń](/pl/docs/core/execution-engine/performance/connection-reuse):

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Operacje wsadowe {#batch-operations}

### Grupowanie poleceń {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Grupowanie operacji na plikach {#file-operation-batching}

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

## Leniwe obliczanie {#lazy-evaluation}

### Odroczone wykonanie {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Obliczanie warunkowe {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Zarządzanie pamięcią {#memory-management}

### Strumieniowanie dużych danych {#streaming-large-data}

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

### Zwalnianie zasobów {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Profilowanie i monitorowanie {#profiling-and-monitoring}

### Profilowanie wydajności {#performance-profiling}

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

### Monitorowanie zasobów {#resource-monitoring}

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

## Strategie optymalizacji {#optimization-strategies}

### Wykonywanie równoległe a sekwencyjne {#parallel-vs-sequential}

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

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

Mierz wydajność poprzez zdarzenia poleceń, ograniczaj współbieżność za pomocą `parallel`, ponownie wykorzystuj konteksty celów i strumieniuj duże wyjścia do własnych miejsc docelowych. W zadaniach Xec używaj kluczy bufora zawierających wszystkie zadeklarowane dane wejściowe. Ograniczaj buforowanie wyników do niezmiennych zapytań.

### Czego unikać ❌ {#donts-}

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

## Szczegóły implementacji {#implementation-details}

`ProcessPromise.cache()` jest zaimplementowane w:
- `packages/core/src/utils/cache.ts` — pamięć podręczna wyników i generowanie kluczy
- `packages/core/src/core/process-context.ts` — miejsce podpięcia `.cache()` do `ProcessPromise`

Nie ma dedykowanego modułu pulowania zasobów ani profilowania — pulowanie połączeń znajduje się w adapterze SSH (zobacz [Ponowne użycie połączeń](/pl/docs/core/execution-engine/performance/connection-reuse)), a profilowanie pozostawiono aplikacji hosta, jak pokazano powyżej.

## Zobacz też {#see-also}

- [Ponowne użycie połączeń](/pl/docs/core/execution-engine/performance/connection-reuse)
- [Wykonywanie równoległe](/pl/docs/core/execution-engine/performance/parallel-execution)
- [Pulowanie połączeń](/pl/docs/core/execution-engine/features/connection-pooling)
- [Strumieniowanie](/pl/docs/core/execution-engine/features/streaming)
