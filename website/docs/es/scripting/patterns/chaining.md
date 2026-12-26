---
title: "Patrones de encadenamiento"
description: "Compón configuraciones de ejecución, pipelines y transformaciones de resultados con las API públicas de Xec"
slug: "/es/docs/scripting/patterns/chaining"
locale: "es"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Patrones de encadenamiento de métodos {#method-chaining-patterns}

Configura un comando antes de iniciarlo, espera su resultado con `await` y luego transforma su salida. Los motores compartidos trasladan los valores predeterminados entre comandos. `Pipeline` y `Workflow` describen dependencias entre pasos.

## Encadenamiento básico de métodos {#basic-method-chaining}

### Métodos encadenables de ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Cada comando se ejecuta una vez. Esperar repetidamente con `await` la misma `ProcessPromise` observa la misma ejecución. Aplica los modificadores antes de esperar, leer `.spawned` o canalizar su resultado.

### Encadenamiento condicional {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Cadenas con el patrón constructor {#builder-pattern-chains}

### Constructor de comandos {#command-builder}

Un motor configurado con `.cd()`, `.env()` y `.timeout()` proporciona valores predeterminados reutilizables. Los modificadores por comando pueden sobrescribirlos.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Constructor de Pipeline {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

`Pipeline` valida las dependencias antes de la ejecución. Su resultado incluye pasos fallidos, omitidos y cancelados. El invocador debe inspeccionar `success` al decidir si continuar.

## Encadenamiento funcional {#functional-chaining}

### Composición con la función pipe {#pipe-function-composition}

Transforma la salida completada con funciones tipadas convencionales.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Envoltorio encadenable {#chainable-wrapper}

Usa el motor público para vincular un directorio de aplicación una sola vez. Una pequeña función de dominio puede devolver su `ProcessPromise`, preservando `.timeout()`, `.signal()` y `.nothrow()` para quienes la invoquen.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Patrones complejos de encadenamiento {#complex-chain-patterns}

### Cadenas ramificadas {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Enrutador de cadenas {#chain-router}

Valida una elección externa frente a los comandos que permite tu aplicación. Mantén el texto del script bajo propiedad de la aplicación.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Patrones de encadenamiento asíncrono {#async-chain-patterns}

### Cadena secuencial {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

El comportamiento predeterminado de los comandos lanza una excepción ante una salida fallida. Por lo tanto, una instalación fallida impide que se ejecute la siguiente sentencia.

### Cadena paralela {#parallel-chain}

Envía descripciones de comandos al planificador para que controle cuándo se inicia cada comando.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Una promesa que ya se ha iniciado consume recursos antes de que el planificador la reciba. Pasa cadenas de texto u objetos `Command` cuando el límite de concurrencia deba controlar el despacho.

## Cadenas de transformación {#transformation-chains}

### Cadena transformadora de resultados {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` transforma la salida almacenada en búfer del comando después de finalizar. La salida en vivo utiliza `.stdout()`, `.stderr()` o el iterador asíncrono de líneas. Consulta [procesamiento de flujos](./streaming.md).

## Ejemplo completo de encadenamiento {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
