---
sidebar_position: 2
title: "Manejo de errores"
description: "Clasifica los fallos de comandos, preserva los resultados y verifica la recuperación"
slug: "/es/docs/guides/advanced/error-handling"
locale: "es"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Manejo de errores {#error-handling}

## Problema {#problem}

Un comando puede fallar antes de iniciarse, terminar con un error, agotar su tiempo de espera o perder la conexión después de modificar el estado remoto. Registra el resultado observado y deja que la aplicación decida qué operaciones se pueden repetir con seguridad.

Los diagnósticos de la CLI conservan las explicaciones anidadas de `Error.cause` y los fallos en paralelo de `AggregateError`. La salida de texto los muestra sin requerir el modo detallado; JSON y YAML incluyen un arreglo `causes`. Ambos usan el mismo enmascaramiento de credenciales. Las referencias cíclicas se deduplican; cuando se omiten entradas adicionales, se informa explícitamente de un límite de 32 causas.

## Requisitos previos {#prerequisites}

- La CLI de Xec y sus paquetes públicos
- Promesas de JavaScript y `async`/`await`
- Un procedimiento de comprobación de estado y recuperación específico de la aplicación para despliegues

## Solución {#solution}

### Paso 1: Manejo básico de errores {#step-1-basic-error-handling}

Xec rechaza las salidas distintas de cero por defecto. `CommandError` expone el resultado del comando fallido. `ExecutionError.kind` también clasifica los fallos de transporte y del ciclo de vida.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Para una salida distinta de cero esperada, inspecciona el resultado explícitamente. `.nothrow()` sigue permitiendo que los fallos de transporte produzcan un rechazo.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Paso 2: Contexto y enriquecimiento de errores {#step-2-error-context-and-enrichment}

Adjunta el error original como `cause`. Mantén el contexto estructurado limitado a los campos que necesita el operador, como un identificador de operación y de destino.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

La causa conserva el tipo de error de Xec y el resultado clasificado. Evita serializar toda una configuración o un entorno completo, ya que pueden incluir credenciales.

### Paso 3: Manejo de errores en ejecución remota {#step-3-remote-execution-error-handling}

Usa el tiempo de espera propio del comando y el ayudante compartido `parallel`. Los resultados conservan el orden de entrada, incluidos los errores devueltos antes de que un comando pudiera completarse.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Un fallo `outcome-unknown` requiere leer el estado durable de la aplicación remota antes de reintentar una mutación. Un error de conexión por sí solo no puede establecer si la operación remota surtió efecto.

### Paso 4: Recuperación de errores estilo transacción {#step-4-transaction-style-error-recovery}

Usa el mecanismo de transacciones de la base de datos para las operaciones que lo admitan. Los siguientes archivos de migración de PostgreSQL deben contener SQL compatible con transacciones. `ON_ERROR_STOP` hace que un error SQL falle el comando y `--single-transaction` mantiene ambos archivos en una sola transacción.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Las operaciones entre servicios necesitan una recuperación explícita. Define la versión anterior, su procedimiento de restauración y un paso de verificación en el contrato de despliegue de la aplicación. Preserva los fallos tanto de la operación intentada como de la recuperación. Este envoltorio acepta esos procedimientos del llamador.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Usa este envoltorio solo cuando la aplicación pueda determinar el resultado de la operación fallida y admita la recuperación declarada. Mantén el registro durable del despliegue y las copias de seguridad que requiera ese procedimiento. Para estrategias multidestino, usa la API compartida de despliegue. [Operaciones de despliegue](../../ops/deploy.md)

### Paso 5: Agregación e informes de errores {#step-5-error-aggregation-and-reporting}

El motor ya emite eventos de comando estructurados. Suscríbete una sola vez y reenvía únicamente los campos requeridos por tu backend de registro.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Mejores prácticas {#best-practices}

- Espera (`await`) cada operación y su limpieza antes de terminar el script.
- Usa códigos de salida, señales y `FailureKind` al decidir cómo recuperarse.
- Reintenta comandos de solo lectura o idempotentes con una política acotada.
- Verifica el estado restaurado antes de registrar la recuperación como completada.
- Mantén los secretos fuera de los campos de contexto y usa el límite compartido de censura.

## Errores comunes {#common-pitfalls}

Una cadena de comando almacenada en una variable pertenece a `$.exec(command)`. Una interpolación etiquetada representa un argumento. Construye comandos dinámicos a partir de un ejecutable confiable y separa los argumentos siempre que sea posible.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Solución de problemas {#troubleshooting}

### Problema: Repetir lo que el error ya dice {#issue-restating-what-the-error-already-says}

El mensaje de error incluye el fallo del comando y el sitio de llamada. Inspecciona campos individuales para tomar decisiones e imprime el mensaje para diagnósticos.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Problema: Concurrencia manual para distribución simple {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` acota la ejecución y recopila resultados de éxito y fallo.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Problema: Errores sin contexto {#issue-errors-without-context}

Captura errores en el punto de entrada esperado con `await`. Una operación de nivel superior rechazada debe dejar un estado de salida fallido después de la limpieza esperada.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problema: Pérdida de detalles del error {#issue-lost-error-details}

Usa el campo estándar `cause` cuando añadas un mensaje a nivel de operación.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Problema: Manejo de tiempos de espera {#issue-timeout-handling}

Adjunta la fecha límite al comando para que el adaptador gestione la terminación y su confirmación. Un tiempo de espera en una promesa no relacionada deja el proceso en ejecución.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Problema: Fugas de recursos {#issue-resource-leaks}

Desecha el motor propietario en `finally`. Cierra los recursos obtenidos de su API de destino, como túneles, en el ámbito donde se crearon.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Guías relacionadas {#related-guides}

- [Depuración](../development/debugging.md)
- [Pruebas](../automation/testing.md)
- [Seguridad](./security.md)
