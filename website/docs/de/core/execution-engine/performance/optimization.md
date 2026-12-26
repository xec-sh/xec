---
title: "Leistungsoptimierung"
description: "Caching, Ressourcennutzung und Ausführungsleistung"
slug: "/de/docs/core/execution-engine/performance/optimization"
locale: "de"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Leistungsoptimierung {#performance-optimization}

Optimierung der Ausführungsleistung von Xec durch Caching, effiziente Ressourcennutzung und strategische Muster für die Befehlsausführung.

## Überblick {#overview}

Messen Sie Befehlsdauer und Ressourcenverbrauch vor jeder Optimierung. Xec bietet verzögerte Ausführung (Lazy Execution), begrenzte parallele Batches, Verbindungs-Pooling für Ziele, ergebnisbasiertes Caching pro Befehl und Abhängigkeitsplanung auf Task-Ebene. Nutzen Sie diese Mechanismen, um Workflows schlank und nachvollziehbar zu halten.

## Befehls-Caching {#command-caching}

### Ergebnis-Caching {#result-caching}

Auf Engine- oder `$`-Ebene gibt es keine Cache-Methode. Das Caching erfolgt pro Befehl
und wird vor dem Awaiten an das `ProcessPromise` angehängt:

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

Der Cache-Schlüssel umfasst normalerweise den Befehlstext, cwd, env und das Ziel (Host,
Container, Pod usw.), sodass zwei unterschiedliche Hosts niemals ein zwischengespeichertes Ergebnis teilen;
`key` überschreibt dies vollständig. `invalidateOn: string[]` benennt Glob-ähnliche
Muster, die mit anderen Cache-Schlüsseln abgeglichen werden, um sie bei einem erfolgreichen Durchlauf zu verwerfen.

### Bedingtes Caching {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Ressourcen-Pooling {#resource-pooling}

### Prozess-Pooling {#process-pooling}

Begrenzen Sie die Anzahl unabhängiger Prozesse mit `parallel`. Ein Shell-Prozess besitzt einen Zustand und Grenzen für den Befehlsabschluss, halten Sie daher den Lebenszyklus jedes Befehls explizit.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Verbindungs-Pooling {#connection-pooling}

SSH-Verbindungen werden automatisch gepoolt — es gibt kein Pool-Objekt, das
erstellt oder geleert werden muss. Die Wiederverwendung entsteht durch wiederholtes Aufrufen von `$.ssh(...)` mit demselben Ziel;
Pool-Größe und Leerlauf-Timeout sind adapterweite Einstellungen. Siehe
[Verbindungswiederverwendung](/de/docs/core/execution-engine/performance/connection-reuse) für
die vollständige Konfigurationsstruktur:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Batch-Operationen {#batch-operations}

### Befehls-Batching {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Batching von Dateioperationen {#file-operation-batching}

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

## Verzögerte Auswertung (Lazy Evaluation) {#lazy-evaluation}

### Aufgeschobene Ausführung {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Bedingte Auswertung {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Speicherverwaltung {#memory-management}

### Streaming großer Datenmengen {#streaming-large-data}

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

### Ressourcenbereinigung {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Profiling und Überwachung {#profiling-and-monitoring}

### Leistungs-Profiling {#performance-profiling}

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

### Ressourcenüberwachung {#resource-monitoring}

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

## Optimierungsstrategien {#optimization-strategies}

### Parallel vs. Sequenziell {#parallel-vs-sequential}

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

## Best Practices {#best-practices}

### Empfehlungen ✅ {#dos-}

Messen Sie über Befehlsereignisse, begrenzen Sie die Nebenläufigkeit mit `parallel`, verwenden Sie Zielkontexte wieder und streamen Sie große Ausgaben an eigene Ziele. Verwenden Sie Xec-Task-Cache-Schlüssel, die alle deklarierten Eingaben enthalten. Beschränken Sie das Ergebnis-Caching auf unveränderliche Abfragen.

### Vermeiden ❌ {#donts-}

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

## Implementierungsdetails {#implementation-details}

`ProcessPromise.cache()` ist implementiert in:
- `packages/core/src/utils/cache.ts` – der Ergebnis-Cache und die Schlüsselgenerierung
- `packages/core/src/core/process-context.ts` – die Einbindung von `.cache()` in `ProcessPromise`

Es gibt kein dediziertes Modul für Ressourcen-Pooling oder Profiling — das Verbindungs-Pooling
liegt im SSH-Adapter (siehe
[Verbindungswiederverwendung](/de/docs/core/execution-engine/performance/connection-reuse)),
und das Profiling bleibt der Host-Anwendung überlassen, wie oben gezeigt.

## Siehe auch {#see-also}

- [Verbindungswiederverwendung](/de/docs/core/execution-engine/performance/connection-reuse)
- [Parallele Ausführung](/de/docs/core/execution-engine/performance/parallel-execution)
- [Verbindungs-Pooling](/de/docs/core/execution-engine/features/connection-pooling)
- [Streaming](/de/docs/core/execution-engine/features/streaming)
