---
title: "Patrones comunes y mejores prácticas"
description: "Patrones de diseño y mejores prácticas para la automatización con Xec"
slug: "/es/docs/patterns"
locale: "es"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Patrones comunes y mejores prácticas {#common-patterns--best-practices}

## Descripción general {#overview}

Esta sección cubre patrones comunes, mejores prácticas y enfoques de diseño para construir automatizaciones sólidas con Xec.

## Categorías de patrones {#pattern-categories}

### Patrones de ejecución {#execution-patterns}
- [Manejo de errores](../guides/advanced/error-handling.md) - Gestión robusta de errores
- [Ejecución en paralelo](../core/execution-engine/performance/parallel-execution.md) - Ejecución concurrente de comandos
- [Patrones asíncronos](../scripting/patterns/async-patterns.md) - Uso de async/await

### Patrones de destino {#target-patterns}
- [Ejecución multidestino](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Ejecución de un paso en múltiples hosts
- [Manejo de fallos de destino](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Lectura honesta de los fallos y detención temprana de un despliegue
- [Pipelines multietapa](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Etapas que dependen unas de otras

### Patrones de datos {#data-patterns}
- [Procesamiento de flujos](../scripting/patterns/streaming.md) - Manejo de datos en tiempo real
- [Operaciones de archivos](../core/execution-engine/features/file-operations.md) - Gestión de archivos entre entornos
- [Gestión de secretos](../commands/built-in/secrets.md) - Manejo seguro de credenciales

### Patrones de flujo de trabajo {#workflow-patterns}
- [Encadenamiento de comandos](../scripting/patterns/chaining.md) - Patrones de encadenamiento de métodos
- [Manejo de errores](../scripting/patterns/error-handling.md) - Patrones try/catch
- [Automatización de tareas](../guides/automation/first-automation.md) - Construcción de flujos de automatización

### Patrones de integración {#integration-patterns}
- [Integración CI/CD](../guides/automation/ci-cd-pipelines.md) - Automatización de pipelines
- [Operaciones de base de datos](../recipes/development/database-setup.md) - Automatización de bases de datos
- [Orquestación de contenedores](../guides/infrastructure/container-orchestration.md) - Patrones de Docker/K8s
- [Automatización de despliegues](../guides/automation/deployment.md) - Patrones de despliegue

## Ejemplos rápidos {#quick-examples}

### Patrón de manejo de errores {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### Patrón de ejecución en paralelo {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### Patrón de pipeline {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### Patrón de gestión de estado {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### Patrón de procesamiento de flujos {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## Mejores prácticas {#best-practices}

### 1. Manejo de errores {#1-error-handling}

Gestione los fallos esperados y preserve los inesperados:

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. Gestión de recursos {#2-resource-management}

Limpie siempre los recursos:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. Configuración de tiempos de espera {#3-timeout-configuration}

Establezca tiempos de espera adecuados:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Registro y monitorización {#4-logging-and-monitoring}

Añada un registro exhaustivo:

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. Gestión de la configuración {#5-configuration-management}

Externalice la configuración:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Antipatrones a evitar {#anti-patterns-to-avoid}

### 1. Ignorar códigos de salida {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Sin tiempo de espera en operaciones largas {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Mezclar responsabilidades {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Patrones de rendimiento {#performance-patterns}

### Reutilización de conexiones {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Operaciones por lotes {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Patrones de seguridad {#security-patterns}

### Gestión de secretos {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Validación de entradas {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Patrones de pruebas {#testing-patterns}

### Pruebas unitarias de comandos {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Pruebas de integración {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## Documentación relacionada {#related-documentation}

- [Manejo de errores](../guides/advanced/error-handling.md) - Patrones detallados de manejo de errores
- [Ejecución en paralelo](../core/execution-engine/performance/parallel-execution.md) - Estrategias de ejecución concurrente
- [Procesamiento de flujos](../scripting/patterns/streaming.md) - Procesamiento de datos en tiempo real
- [Referencia de la API](../api/index.md) - Documentación de la API principal
- [Ejemplos](../recipes/index.md) - Ejemplos prácticos
