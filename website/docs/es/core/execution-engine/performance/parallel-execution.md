---
title: "Ejecución en paralelo"
description: "Ejecución concurrente de comandos entre entornos"
slug: "/es/docs/core/execution-engine/performance/parallel-execution"
locale: "es"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Ejecución en paralelo {#parallel-execution}

Ejecute comandos de forma concurrente entre múltiples entornos, maximizando el rendimiento y reduciendo el tiempo total de ejecución.

## Resumen {#overview}

La ejecución en paralelo (`packages/core/src/utils/parallel.ts`) proporciona:

- **Ejecución concurrente de comandos** entre entornos
- **Limitación de concurrencia** para evitar el agotamiento de recursos
- **Agregación de resultados** con manejo de errores
- **Seguimiento del progreso** para operaciones de larga duración

## La API real {#the-real-api}

`parallel(commands, options)` ejecuta comandos diferidos con un límite de concurrencia y devuelve `results`, `succeeded`, `failed` ordenados y el tiempo transcurrido `duration`. Un resultado terminado por señal o distinto de cero entra en `failed`, incluso cuando `.nothrow()` está habilitado. Un comando rechazado entra en `failed` como error.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` ofrece `all`, `settled`, `race`, `map`, `filter`, `some` y `every`. Las funciones de retorno de map y filter devuelven un comando. `$.batch` acepta `concurrency` y `onProgress`.

## Ejecución básica en paralelo {#basic-parallel-execution}

### Patrón Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` es un thenable diferido aceptado por combinadores nativos de promesas. `Promise.all` se rechaza cuando una entrada falla mientras los demás comandos pueden continuar ejecutándose.

### Promise.allSettled para resiliencia {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` y `$.parallel.settled()` mostrados arriba le ofrecen esta misma
división entre éxitos y fallos sin el paso de desempaquetado de `Promise.allSettled`.

## Control de concurrencia {#concurrency-control}

### Limitación del paralelismo {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` debe ser un entero seguro positivo o `Infinity`; un límite inválido provoca un rechazo antes de la ejecución. `maxConcurrency` es un alias. El mismo planificador y límite se aplican a `filter` y `some`; ambos esperan a que termine el trabajo iniciado antes de regresar.

`timeout` es un plazo por comando en milisegundos (`0` lo desactiva). Se combina con la señal de cancelación existente del comando y el ámbito circundante `within()`. Mantenga las entradas `ProcessPromise` diferidas para que el planificador pueda aplicar su límite y plazo antes de la ejecución. Un comando iniciado explícitamente en otro lugar ya posee su propio ciclo de vida de ejecución.

## Patrón Map-Reduce {#map-reduce-pattern}

### Map en paralelo {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce con paralelismo {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Seguimiento del progreso {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Manejo de errores en paralelo {#error-handling-in-parallel}

### Manejo de fallos parciales {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Fallo rápido frente a tolerante a fallos {#fast-fail-vs-fail-safe}

Con concurrencia finita, `stopOnError: true` detiene la programación de nuevo trabajo tras observar un fallo. Los comandos ya iniciados finalizan. `stopOnError: false` es el valor por defecto y recopila todos los resultados. La concurrencia ilimitada envía todos los comandos antes de observar resultados, por lo que debe usar un límite finito cuando importe detener trabajo adicional.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Mejores prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

Mantenga los comandos diferidos hasta que el limitador los programe. Seleccione un límite apropiado para los recursos de destino, conserve la identidad entre entrada y resultado e informe todos los fallos observados. Use dependencias de tareas para operaciones que requieran orden.

### Qué no hacer ❌ {#donts-}

Evite iniciar cada comando antes de pasarlo al limitador. Una promesa fallida no cancela las operaciones hermanas. Inspeccione el estado de las mutaciones iniciadas antes de reintentar un lote.

## Detalles de implementación {#implementation-details}

La ejecución en paralelo está implementada en:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - la exportación independiente `parallel()` vinculada al `$` predeterminado
- `packages/core/src/utils/retry-adapter.ts` - la exportación independiente `retry()` y `RetryError`

## Véase también {#see-also}

- [Optimización de rendimiento](/es/docs/core/execution-engine/performance/optimization)
- [Reutilización de conexiones](/es/docs/core/execution-engine/performance/connection-reuse)
- [Manejo de errores](/es/docs/core/execution-engine/features/error-handling)
- [Composición](/es/docs/core/execution-engine/api/composition)
