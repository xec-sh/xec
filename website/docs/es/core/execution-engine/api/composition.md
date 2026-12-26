---
title: "Composición"
description: "Construcción de flujos de trabajo mediante la composición de primitivas de ejecución"
slug: "/es/docs/core/execution-engine/api/composition"
locale: "es"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Composición {#composition}

La composición permite construir flujos de trabajo de ejecución complejos combinando componentes simples y reutilizables en patrones de automatización sofisticados.

## Descripción general {#overview}

Compón contextos de destino tipados, comandos perezosos, canalizaciones y lotes paralelos acotados. Reutiliza tareas de Xec para flujos de trabajo con dependencias. Cada ejemplo a continuación define sus propias entradas requeridas.

## Composición de funciones {#function-composition}

### Composición básica {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Fábricas de comandos {#command-factories}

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

## Composición de canalizaciones {#pipeline-composition}

### Canalizaciones lineales {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Canalizaciones ramificadas {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Composición paralela {#parallel-composition}

### Ejecución concurrente {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Distribución y agregación (Fan-out/Fan-in) {#fan-outfan-in}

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

## Composición secuencial {#sequential-composition}

### Operaciones ordenadas {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Operaciones dependientes {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Composición condicional {#conditional-composition}

### Ramificación en tiempo de ejecución {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Patrón Strategy {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Composiciones de orden superior {#higher-order-compositions}

### Decoradores de comandos {#command-decorators}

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

### Composición monádica {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

El método de salida devuelve una promesa que se compone con `then`, `catch` y `finally`. Un tipo JSON genérico describe la estructura esperada. Valida los datos procedentes de fuentes no confiables antes de usarlos.

## Composición de flujos de trabajo {#workflow-composition}

### Flujos de trabajo complejos {#complex-workflows}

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

## Mejores prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Qué evitar ❌ {#donts-}

Mantén el orden de dependencias en tareas de Xec y las transformaciones de datos en funciones pequeñas y tipadas. Conserva los fallos de los comandos e identifica la operación fallida. Repetir un despliegue tras un resultado de transporte desconocido requiere comprobar su estado real.

## Detalles de implementación {#implementation-details}

La configuración de comandos, la ejecución de canalizaciones y el manejo de resultados los implementa el motor central. La programación de dependencias corresponde a las tareas de Xec. Ejecuta el grafo de tareas anterior con `xec run check`.

## Véase también {#see-also}

- [API de ejecución](/es/docs/core/execution-engine/api/execution-api)
- [Encadenamiento](/es/docs/core/execution-engine/api/chaining)
- [Ejecución paralela](/es/docs/core/execution-engine/performance/parallel-execution)
- [Manejo de errores](/es/docs/core/execution-engine/features/error-handling)
