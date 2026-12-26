---
title: "Manejo de errores"
description: "Tipos de errores, explicación de códigos de salida y clasificación de fallos"
slug: "/es/docs/core/execution-engine/features/error-handling"
locale: "es"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Manejo de errores {#error-handling}

Utilice los resultados de comandos completados para tomar decisiones según el código de salida y los errores clasificados para
fallos que impidieron obtener un resultado fiable. Reintentar una operación es una decisión
independiente: una respuesta perdida no demuestra que su efecto remoto haya fallado.

## Resumen {#overview}

El manejo de errores (`packages/core/src/core/error.ts`) proporciona:

- **Patrón Result** para un manejo explícito de errores
- **Una clasificación estable de fallos** (`kind`) para ramificación programática, independiente de la redacción del mensaje
- **Lógica de reintentos automática** con retroceso exponencial
- **Preservación del contexto del error** entre adaptadores
- **Estrategias de degradación elegante**
- **Registro y recuperación basados en eventos**

## Patrón Result {#result-pattern}

### Uso básico {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Definición del tipo Result {#result-type-definition}

Importe `ExecutionResult` desde `@xec-sh/core`. Sus propiedades `ok`, `exitCode`, `signal` y `cause` describen la finalización. `stdout`, `stderr`, `stdall` y `buffer()` exponen la salida capturada. Los metadatos incluyen `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` y `container`. `throwIfFailed()` convierte un resultado completado sin éxito en un `CommandError`.

En Xec 0.13.0, `.nothrow()` modifica únicamente el manejo de
un resultado completado sin éxito. Los errores de resolución de entradas, autenticación, generación de procesos (spawn),
cancelación y resultado desconocido siguen siendo rechazos, incluso a través de `.text()` y
`.cache()`. Los intentos rechazados o inciertos no se almacenan en caché como resultados completados;
los resultados completados distintos de cero pueden almacenarse en caché cuando `.nothrow()` es explícito. Un adaptador
puede informar la terminación confirmada tras una cancelación como un resultado con su señal
o evidencia `aborted`. Debe establecer ese estado terminal en lugar de deducirlo
de un error capturado.

La versión publicada 0.12.0 tiene un defecto que puede convertir esos fallos en un código de salida
sintético 1 bajo `.nothrow()`. No trate ese valor sintético como prueba de
finalización remota ni como autorización para reintentar; use la ruta que lanza excepciones hasta
consumir la versión corregida.

## Clases de error {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` y `MaxBufferExceededError` extienden `ExecutionError`. Su propiedad `code` identifica el tipo de error, `kind` clasifica el fallo y `details` contiene contexto específico del adaptador.

`RetryError` extiende `Error` y registra los resultados intentados. Utilice las clases públicas para comprobaciones con `instanceof`.

### Manejo de errores específicos {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Por qué ocurrió un fallo {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Las clasificaciones son `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` y `unknown`. `recoverable` identifica fallos de conexión en los que un transporte nuevo podría tener éxito. Las aplicaciones deben determinar por separado si es seguro repetir una operación.

## Lógica de reintentos {#retry-logic}

### Reintentos automáticos {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Agotar todos los intentos lanza `RetryError`, que incluye `attempts`, el
`lastResult` y todos los `results` intermedios:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Las mismas opciones están disponibles como cadena, aplicadas a cada comando ejecutado
a través del motor derivado — útil cuando no desea envolver cada llamada en
`retry(() => ...)` de forma individual:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Reintentos condicionales {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Este ejemplo reintenta una sonda de estado de solo lectura para determinados fallos de conexión de `curl`. Un error de transporte fuera de `CommandError` se propaga de inmediato.

### Espera entre reintentos (Backoff) {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` produce un retardo constante. `maxRetries` excluye el intento inicial. Las mismas opciones principales están disponibles a través de `$.retry(options)`.

## Contexto del error {#error-context}

### Lectura del contexto desde un resultado o error {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Todo lo que un `ExecutionError` sabe sobre el fallo está en `.details` —
su estructura depende de la clase. `CommandError.details` contiene `exitCode`,
`signal`, `stdout`, `stderr`, `duration` y `callSite`;
`ConnectionError.details` contiene `host` y `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Adición de contexto personalizado {#adding-custom-context}

No existe una forma integrada de adjuntar contexto personalizado arbitrario (un nombre de
despliegue, una versión de servicio) a un error lanzado. Use la cadena estándar `cause`
en su lugar:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Recuperación ante errores {#error-recovery}

### Cadenas de respaldo {#fallback-chains}

Defina destinos alternativos únicamente para lecturas cuya coherencia de datos permita la sustitución. Un despliegue o migración fallido requiere inspeccionar el destino original. Conserve el error original al informar la operación no disponible. Xec expone la clasificación del fallo para que la aplicación pueda tomar esta decisión.

### Patrón Circuit Breaker {#circuit-breaker-pattern}

Un circuit breaker pertenece a la política de servicio del invocador. Defina explícitamente el umbral de fallos, el tiempo de enfriamiento, la sonda de recuperación de solo lectura y el estado compartido cuando un flujo de trabajo lo requiera. Xec expone fallos clasificados y eventos de ejecución para esa política. Su pool de conexiones SSH gestiona la reutilización del transporte de forma independiente.

## Manejo de tiempos de espera {#timeout-handling}

### Tiempos de espera de comandos {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` recibe una duración y una señal opcional — no existe una opción independiente
de periodo de gracia para forzar la terminación después de que esa señal no logre detener el
proceso.

Un tiempo de espera local confirmado puede producir `TimeoutError`. Tras un envío remoto,
un límite de tiempo puede producir en cambio `ExecutionOutcomeUnknownError` porque no se
confirmó ninguna finalización. Maneje tanto `timeout` como `outcome-unknown`
según su evidencia; inspeccionar solo `timeout` pasa por alto operaciones remotas
inciertas. Un tiempo de espera agotado o el cierre del canal por sí solos no demuestran la terminación remota.

### Tiempos de espera en cascada {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Validación y aserciones {#validation-and-assertions}

### Validación de entradas {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Valide la operación y sus argumentos antes de la ejecución. La interpolación de plantillas escapa los valores de los argumentos. Comprobar una cadena de comando en busca de unas pocas subcadenas prohibidas no garantiza que todo el programa de shell sea seguro.

### Aserciones de salida {#output-assertions}

No existe un `.assert()` integrado en `ProcessPromise` — compruebe el resultado directamente:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Agregación de errores {#error-aggregation}

### Manejo de errores en paralelo {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Resúmenes de errores {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Registro y depuración {#logging-and-debugging}

### Registro de errores {#error-logging}

`command:complete` informa los resultados devueltos por el adaptador. Por lo tanto, una salida completada
distinta de cero con `.nothrow()` llega a ese evento. Con la política predeterminada que lanza excepciones,
la misma salida se convierte en un `CommandError` y llega a `command:error`,
junto con los errores de transporte y de ejecución. Mantenga los observadores de resultados y de rechazos
coherentes con la política utilizada por el comando:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Telemetría de errores {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Buenas prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

Clasifique el fallo real, conserve la causa, acote los reintentos y los plazos límite, y compruebe el estado tras un resultado remoto desconocido. Mantenga diferenciados en los diagnósticos los errores de autenticación, los fallos de autorización y las salidas completadas distintas de cero.

### Qué evitar ❌ {#donts-}

Evite reintentar efectos secundarios únicamente porque una conexión sea recuperable, silenciar resultados fallidos o cambiar de destino tras una mutación incierta. Informe la operación y el destino junto con el error original.

## Detalles de implementación {#implementation-details}

El manejo de errores está implementado en:
- `packages/core/src/types/result.ts` - Definición del tipo `ExecutionResult`
- `packages/core/src/core/result.ts` - Implementación de `ExecutionResult`
- `packages/core/src/core/error.ts` - Clases de error y `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - Clasificación `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` - Implementación de la lógica de reintentos

## Véase también {#see-also}

- [API de ejecución](/es/docs/core/execution-engine/api/execution-api)
- [Agrupación de conexiones](/es/docs/core/execution-engine/features/connection-pooling)
- [Optimización de rendimiento](/es/docs/core/execution-engine/performance/optimization)
- [Guía de depuración](/es/docs/guides/development/debugging)
