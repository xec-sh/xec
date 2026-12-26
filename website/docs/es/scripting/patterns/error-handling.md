---
title: "Patrones de manejo de errores"
description: "Patrones de manejo de errores para scripts en producción"
slug: "/es/docs/scripting/patterns/error-handling"
locale: "es"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Patrones de manejo de errores {#error-handling-patterns}

Un manejo de errores sólido es fundamental para los scripts en producción. Esta guía cubre patrones completos de manejo de errores para scripts de Xec, desde `try-catch` básico hasta estrategias avanzadas de recuperación.

## Manejo básico de errores {#basic-error-handling}

### Patrón try-catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Comandos sin lanzamiento de excepciones {#non-throwing-commands}

Usa `.nothrow()` para evitar excepciones y manejar los errores manualmente:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` es `true` solo cuando el comando terminó con código cero y no fue terminado por una señal; cuando es `false`, `result.cause` indica el motivo breve (`exitCode: 1` o `signal: SIGTERM`).

## Patrones de recuperación ante errores {#error-recovery-patterns}

### Reintento con retroceso exponencial {#retry-with-exponential-backoff}

Crea un comando nuevo dentro de cada intento. Reintenta operaciones cuyos efectos puedan repetirse de forma segura.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Un fallo de transporte después de una mutación puede dejar un resultado desconocido. Verifica el estado resultante antes de repetir esa mutación.

### Patrón disyuntor (Circuit Breaker) {#circuit-breaker-pattern}

Un invocador de larga duración puede dejar de admitir trabajo tras fallos repetidos y sondear la recuperación después de un periodo de enfriamiento. Mantén ese estado en el servicio propietario y registra el destino afectado. Xec proporciona la ejecución y cancelación de los comandos admitidos. Un script de corta duración puede detenerse en su primer requisito previo fallido.

### Estrategia de respaldo {#fallback-strategy}

El punto de conexión alternativo debe satisfacer el mismo contrato de lectura. Conserva ambas causas si ninguna fuente tiene éxito.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Tipos de error estructurados {#structured-error-types}

### Clases de error personalizadas {#custom-error-classes}

Añade contexto de dominio preservando la causa original.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Contexto de errores y registro {#error-context-and-logging}

### Envoltura contextual de errores {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Registro estructurado {#structured-logging}

Usa el sanitizador compartido al escribir errores en los diagnósticos.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Degradación gradual {#graceful-degradation}

### Indicadores de funcionalidad (Feature Flags) {#feature-flags}

Comprueba los requisitos previos opcionales antes del envío. Registra en el resultado las capacidades omitidas intencionadamente. Un requisito previo obligatorio debe hacer fallar la operación.

### Manejo de éxito parcial {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Limpieza y gestión de recursos {#cleanup-and-resource-management}

### Bloques finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Grupo de recursos con recuperación ante errores {#resource-pool-with-error-recovery}

El adaptador SSH administra su grupo de conexiones. Reutiliza un motor y opciones de destino estables, y luego espera con `await` su liberación cuando finalice la aplicación propietaria. El resultado de un comando son datos de ejecución y no incluye ningún método para liberar recursos.

## Agregación de errores {#error-aggregation}

### Recopilación de múltiples errores {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Ejemplo completo de manejo de errores {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
