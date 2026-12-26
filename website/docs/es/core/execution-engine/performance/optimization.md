---
title: "Optimización del rendimiento"
description: "Almacenamiento en caché, uso de recursos y rendimiento de ejecución"
slug: "/es/docs/core/execution-engine/performance/optimization"
locale: "es"
canonicalId: "core/execution-engine/performance/optimization"
canonicalSha256: "54ce636373ddb949"
---

# Optimización del rendimiento {#performance-optimization}

Optimización del rendimiento de ejecución de Xec mediante almacenamiento en caché, uso eficiente de recursos y patrones estratégicos de ejecución de comandos.

## Descripción general {#overview}

Mide la duración de los comandos y el uso de recursos antes de ajustar parámetros. Xec ofrece ejecución perezosa, lotes paralelos acotados, agrupación de conexiones de destino, almacenamiento en caché de resultados por comando y programación de dependencias a nivel de tarea. Usa estos mecanismos para mantener los flujos de trabajo pequeños y observables.

## Almacenamiento en caché de comandos {#command-caching}

### Almacenamiento en caché de resultados {#result-caching}

No existe un método de caché a nivel de motor ni a nivel de `$`. El almacenamiento en caché es por comando, encadenado en `ProcessPromise` antes de esperarlo con `await`:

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

La clave de caché normalmente abarca el texto del comando, `cwd`, `env` y el destino (host, contenedor, pod, etc.), de modo que dos hosts diferentes nunca comparten un resultado en caché; `key` la sobrescribe por completo. `invalidateOn: string[]` especifica patrones de tipo glob que se comparan con otras claves de caché para invalidarlas cuando una ejecución tiene éxito.

### Almacenamiento en caché condicional {#conditional-caching}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let query: ProcessPromise = $`git show HEAD:package.json`;
if (process.env.CACHE_IMMUTABLE_INPUTS === '1') {
  const revision = (await $`git rev-parse HEAD`.text()).trim();
  query = $`git show ${`${revision}:package.json`}`.cache({ ttl: 60_000 });
}
console.log(await query.json());
```

## Agrupación de recursos {#resource-pooling}

### Agrupación de procesos {#process-pooling}

Acota la cantidad de procesos independientes con `parallel`. Un proceso de shell tiene estado y límites de finalización de comandos, así que mantén explícito el ciclo de vida de cada comando.

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
if (results.failed.length) throw new AggregateError(results.failed, 'Tool checks failed');
```

### Agrupación de conexiones {#connection-pooling}

Las conexiones SSH se agrupan automáticamente; no hay un objeto de pool que crear o drenar. La reutilización se produce al llamar a `$.ssh(...)` repetidamente con el mismo destino; el tamaño del pool y el tiempo de espera por inactividad son ajustes globales del adaptador. Consulta [Reutilización de conexiones](/es/docs/core/execution-engine/performance/connection-reuse) para ver la estructura completa de configuración:

```typescript
const server1 = $.ssh({ host: 'server1', username: 'deploy' });
const server2 = $.ssh({ host: 'server2', username: 'deploy' });

await server1`command`;
await server2`command`;
```

## Operaciones por lotes {#batch-operations}

### Procesamiento de comandos por lotes {#command-batching}

```typescript
import { $ } from '@xec-sh/core';

const script = 'set -eu\npnpm install --frozen-lockfile\npnpm build\npnpm test\n';
const remote = $.ssh({ host: 'build.example.com', username: 'build' }).cd('/srv/project');
await remote.with({ stdin: script })`sh -s`;
```

### Operaciones de archivos por lotes {#file-operation-batching}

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

## Evaluación perezosa {#lazy-evaluation}

### Ejecución diferida {#deferred-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const checks = [$`node --version`, $`git --version`];
// Constructing a command leaves it pending until it is awaited or started.
const outcomes = await parallel(checks, { maxConcurrent: 2 });
console.log(outcomes.duration);
```

### Evaluación condicional {#conditional-evaluation}

```typescript
import { $ } from '@xec-sh/core';

if (process.env.RUN_TESTS === 'true') await $`pnpm test`;
await $`pnpm build`;
```

## Gestión de memoria {#memory-management}

### Transmisión de grandes volúmenes de datos {#streaming-large-data}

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

### Limpieza de recursos {#resource-cleanup}

```typescript
import { $ } from '@xec-sh/core';

await $.withTempDir(async directory => {
  await $.writeFile(`${directory}/input.txt`, 'temporary input');
  await $`wc -c ${`${directory}/input.txt`}`;
});
```

## Perfilado y monitoreo {#profiling-and-monitoring}

### Perfilado de rendimiento {#performance-profiling}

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

### Monitoreo de recursos {#resource-monitoring}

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

## Estrategias de optimización {#optimization-strategies}

### Paralelo frente a secuencial {#parallel-vs-sequential}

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

## Mejores prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

Mide mediante eventos de comandos, acota la concurrencia con `parallel`, reutiliza contextos de destino y transmite salidas grandes hacia destinos propios. Usa claves de caché de tareas de Xec que incluyan todas las entradas declaradas. Limita el almacenamiento en caché de resultados a consultas inmutables.

### Qué evitar ❌ {#donts-}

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

## Detalles de implementación {#implementation-details}

`ProcessPromise.cache()` está implementado en:
- `packages/core/src/utils/cache.ts` - la caché de resultados y la generación de claves
- `packages/core/src/core/process-context.ts` - donde `.cache()` se conecta a `ProcessPromise`

No existe un módulo dedicado para agrupación de recursos ni para perfilado: la agrupación de conexiones reside en el adaptador SSH (consulta [Reutilización de conexiones](/es/docs/core/execution-engine/performance/connection-reuse)), y el perfilado queda a cargo de la aplicación anfitriona, como se muestra arriba.

## Véase también {#see-also}

- [Reutilización de conexiones](/es/docs/core/execution-engine/performance/connection-reuse)
- [Ejecución paralela](/es/docs/core/execution-engine/performance/parallel-execution)
- [Agrupación de conexiones](/es/docs/core/execution-engine/features/connection-pooling)
- [Transmisión en flujo (Streaming)](/es/docs/core/execution-engine/features/streaming)
