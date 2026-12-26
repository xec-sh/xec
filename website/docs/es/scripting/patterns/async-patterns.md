---
title: "Patrones asíncronos"
description: "Concurrencia, cancelación y programación de dependencias mediante Xec"
slug: "/es/docs/scripting/patterns/async-patterns"
locale: "es"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Patrones asíncronos para la ejecución de comandos {#async-patterns-for-command-execution}

Los comandos de Xec son awaitables. Usa el motor de ejecución para la propiedad de los procesos y las API estándar de promesas para coordinar sus resultados.

## Ejecución secuencial frente a paralela {#sequential-vs-parallel-execution}

### Ejecución secuencial {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Ejecución paralela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Ejecución mixta secuencial y paralela {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Patrones de control de promesas {#promise-control-patterns}

### Promise.allSettled para ejecución resiliente {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Esto espera a cada operación enviada. Con `.nothrow()`, inspecciona también `result.ok`, ya que una promesa cumplida puede contener una salida fallida.

### Promise.race para tiempos de espera {#promiserace-for-timeouts}

Asigna al comando su fecha límite mediante `.timeout()`. Un temporizador en carrera contra un comando solo resuelve la promesa externa y deja el comando en ejecución.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any para servidores de respaldo {#promiseany-for-fallback-servers}

Una lectura puede consultar endpoints redundantes. Cancela y espera los intentos pendientes después del primer resultado exitoso. Usa este patrón únicamente cuando las solicitudes puedan ejecutarse de forma concurrente con seguridad.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Control de concurrencia {#concurrency-control}

### Paralelismo limitado {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Procesamiento por lotes {#batch-processing}

Usa `maxConcurrent` para una cola de trabajo continua. Una barrera por lotes resulta útil cuando el siguiente grupo depende del resultado completo del grupo actual. Espera e inspecciona ese resultado antes de enviar otro grupo.

## Iteradores y generadores asíncronos {#async-iterators-and-generators}

### Generador asíncrono para resultados en flujo {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Iterador asíncrono para actualizaciones de progreso {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

El iterador emite líneas de salida completas. Las excepciones del comando siguen propagándose al consumidor.

## Patrones asíncronos dirigidos por eventos {#event-driven-async-patterns}

### Emisor de eventos para operaciones largas {#event-emitter-for-long-operations}

Pipeline suministra eventos tipados de inicio, salida y finalización. Usa su observador para el progreso de las tareas. Si un observador falla, Pipeline cancela la ejecución y la rechaza.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Gestión de colas {#queue-management}

### Cola de prioridad {#priority-queue}

Para una lista finita de trabajos, ordena las descripciones de comandos por prioridad antes de enviarlas a `$.parallel`. El planificador conserva el orden de despacho dentro del límite de concurrencia. Repriorizar trabajo que ya está en ejecución requiere una planificación específica de la aplicación.

## Patrones de coordinación asíncrona {#async-coordination-patterns}

### Semáforo para limitación de recursos {#semaphore-for-resource-limiting}

Comparte un planificador para trabajo que compite por un mismo recurso. Llamadas separadas a `$.parallel` tienen límites independientes. Una sección crítica entre procesos puede usar la utilidad respaldada por el kernel `withFileLock` en [Ops](../../ops/index.md).

### Sincronización por barrera {#barrier-synchronization}

Un paso de Pipeline con múltiples entradas `dependsOn` pasa a ser elegible después de que esas dependencias se completen con éxito. El fallo omite el trabajo dependiente y permanece visible en el resultado final.

## Pipelines asíncronos {#async-pipelines}

### Constructor de Pipeline {#pipeline-builder}

Usa [Pipeline](../../ops/pipeline.md) para grafos de comandos y [Workflow](../../ops/workflow.md) para tareas que pasan datos tipados de la aplicación. Ambos validan las dependencias antes de la ejecución. Los callbacks de función deben observar su señal de cancelación.

## Procesamiento asíncrono de flujos {#async-stream-processing}

### Flujo de transformación para salida de comandos {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

El adaptador local respeta la contrapresión escribible y la finalización. Consulta [streaming](./streaming.md) para transformaciones de línea y cancelación.

## Ejemplo completo de flujo de trabajo asíncrono {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
