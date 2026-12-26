---
title: "Ottimizzazione delle prestazioni"
description: "Caching, utilizzo delle risorse e prestazioni di esecuzione"
slug: "/it/docs/core/execution-engine/performance/optimization"
locale: "it"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Ottimizzazione delle prestazioni {#performance-optimization}

Ottimizzazione delle prestazioni di esecuzione di Xec tramite caching, utilizzo efficiente delle risorse e pattern strategici di esecuzione dei comandi.

## Panoramica {#overview}

Misura la durata dei comandi e l'utilizzo delle risorse prima di ottimizzare. Xec offre esecuzione lazy, batch paralleli limitati, pooling delle connessioni ai target, caching dei risultati per singolo comando e pianificazione delle dipendenze a livello di task. Usa questi meccanismi per mantenere i flussi di lavoro compatti e osservabili.

## Caching dei comandi {#command-caching}

### Caching dei risultati {#result-caching}

Non esiste un metodo di cache a livello di motore o di `$`. Il caching è per singolo comando, concatenato su `ProcessPromise` prima di attenderne l'esecuzione:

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

La chiave di cache copre normalmente il testo del comando, `cwd`, `env` e il target (host, container, pod, ecc.) in modo che due host diversi non condividano mai un risultato in cache; `key` la sovrascrive completamente. `invalidateOn: string[]` specifica pattern in stile glob confrontati con altre chiavi di cache per invalidarle in caso di esecuzione riuscita.

### Caching condizionale {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Pooling delle risorse {#resource-pooling}

### Pooling dei processi {#process-pooling}

Limita il numero di processi indipendenti con `parallel`. Un processo di shell ha uno stato e confini di completamento dei comandi, quindi mantieni esplicito il ciclo di vita di ciascun comando.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Pooling delle connessioni {#connection-pooling}

Le connessioni SSH vengono messe in pool automaticamente — non c'è alcun oggetto pool da creare o svuotare. Il riutilizzo avviene chiamando ripetutamente `$.ssh(...)` con lo stesso target; la dimensione del pool e il timeout di inattività sono impostazioni valide per l'intero adapter. Vedi [Riutilizzo delle connessioni](/it/docs/core/execution-engine/performance/connection-reuse) per la configurazione completa:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Operazioni batch {#batch-operations}

### Batching dei comandi {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Batching delle operazioni sui file {#file-operation-batching}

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

## Valutazione lazy {#lazy-evaluation}

### Esecuzione differita {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Valutazione condizionale {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Gestione della memoria {#memory-management}

### Streaming di dati di grandi dimensioni {#streaming-large-data}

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

### Pulizia delle risorse {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Profilazione e monitoraggio {#profiling-and-monitoring}

### Profilazione delle prestazioni {#performance-profiling}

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

### Monitoraggio delle risorse {#resource-monitoring}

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

## Strategie di ottimizzazione {#optimization-strategies}

### Parallelo vs Sequenziale {#parallel-vs-sequential}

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

## Best practice {#best-practices}

### Cosa fare ✅ {#dos-}

Misura tramite gli eventi dei comandi, limita la concorrenza con `parallel`, riutilizza i contesti di target e invia in streaming gli output voluminosi verso destinazioni di proprietà. Usa chiavi di cache dei task di Xec che includano tutti gli input dichiarati. Limita il caching dei risultati alle query immutabili.

### Cosa evitare ❌ {#donts-}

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

## Dettagli di implementazione {#implementation-details}

`ProcessPromise.cache()` è implementato in:
- `packages/core/src/utils/cache.ts` - la cache dei risultati e la generazione delle chiavi
- `packages/core/src/core/process-context.ts` - dove `.cache()` è collegato a `ProcessPromise`

Non esiste un modulo dedicato per il pooling delle risorse o la profilazione — il pooling delle connessioni risiede nell'adapter SSH (vedi [Riutilizzo delle connessioni](/it/docs/core/execution-engine/performance/connection-reuse)), mentre la profilazione è lasciata all'applicazione host, come mostrato sopra.

## Vedi anche {#see-also}

- [Riutilizzo delle connessioni](/it/docs/core/execution-engine/performance/connection-reuse)
- [Esecuzione parallela](/it/docs/core/execution-engine/performance/parallel-execution)
- [Pooling delle connessioni](/it/docs/core/execution-engine/features/connection-pooling)
- [Streaming](/it/docs/core/execution-engine/features/streaming)
