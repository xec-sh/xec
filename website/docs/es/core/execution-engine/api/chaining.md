---
title: "Encadenamiento"
description: "Encadenamiento fluido de métodos en el motor de ejecución"
slug: "/es/docs/core/execution-engine/api/chaining"
locale: "es"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Encadenamiento {#chaining}

El encadenamiento de métodos permite componer comandos de forma fluida y legible al enlazar múltiples operaciones en una sola expresión.

## Resumen {#overview}

El soporte de encadenamiento (`packages/core/src/core/process-context.ts`) ofrece:

- **Interfaz fluida** para lograr código legible
- **Operaciones inmutables** que evitan efectos secundarios
- **Encadenamiento con seguridad de tipos** y soporte de IntelliSense
- **Encadenamiento condicional** basado en valores en tiempo de ejecución
- **Composición de pipelines** para flujos complejos
- **Propagación de errores** a través de la cadena

## Encadenamiento básico {#basic-chaining}

### Encadenamiento de métodos {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

No existe un método `.retry()` en `ProcessPromise` — los reintentos configuran el motor,
no un comando ya creado, porque debe envolver `execute()` para reintentar
toda la ejecución. Aplíquelo antes de la etiqueta de plantilla: `` $.retry({ maxRetries: 3 })`command` ``.

### Encadenamiento de configuración {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## Encadenamiento con tuberías {#pipe-chaining}

### Tuberías de comandos {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### Tuberías entre entornos {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## Encadenamiento de flujos {#stream-chaining}

### Cadenas de flujos de salida {#output-stream-chains}

`.stdout(stream)` acepta un único `Writable` — llamarlo más de una vez
no construye un pipeline, simplemente reemplaza el destino anterior, y los
flujos previos nunca reciben datos. Para dirigir la salida a través de varias
transformaciones, conecte primero los flujos de Node entre sí mediante `.pipe()` y luego pase el
inicio de esa cadena a una sola llamada a `.stdout()`:

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### Manejo de ambos flujos {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Estas funciones de callback reciben fragmentos (chunks). Use `.pipe((line: string) => ...)` para líneas de `stdout` o el manejador del proceso cuando se requiera un consumidor de flujos de Node.

## Encadenamiento condicional {#conditional-chaining}

### Condiciones en tiempo de ejecución {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### Encadenamiento dinámico {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Manejo de errores en cadenas {#error-chain-handling}

### Cadenas de recuperación ante errores {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Patrón Try-Chain {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## Cadenas de transformación {#transformation-chains}

### Transformaciones de salida {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### Cadenas de procesamiento de datos {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Patrones de composición {#composition-patterns}

### Patrón Builder {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Constructor de pipelines {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Operaciones asíncronas en cadena {#async-chain-operations}

### Cadenas de promesas {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Ejecución secuencial {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Encadenamiento avanzado {#advanced-chaining}

### Patrón Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Patrón Decorator {#decorator-pattern}

No existe un método `.on()` en `ProcessPromise` — un comando no tiene hooks de eventos
por instancia. En su lugar, decore el acto de ejecutarlo envolviendo un thunk
en lugar de la propia instancia de `ProcessPromise`:

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## Buenas prácticas {#best-practices}

### Qué hacer ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Qué evitar ❌ {#donts-}

Conserve cada valor de cadena devuelto cuando aplique configuración de forma condicional. Espere con `await` al comando final o al método de salida, y configure reintentos únicamente para operaciones cuyos efectos puedan repetirse de forma segura.

## Detalles de implementación {#implementation-details}

El encadenamiento está implementado en:
- `packages/core/src/core/process-context.ts` - Construcción de `ProcessPromise` y sus métodos encadenables
- `packages/core/src/core/execution-engine.ts` - Métodos de encadenamiento a nivel de motor (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()`

## Véase también {#see-also}

- [API de ejecución](/es/docs/core/execution-engine/api/execution-api)
- [Composición](/es/docs/core/execution-engine/api/composition)
- [Streaming](/es/docs/core/execution-engine/features/streaming)
- [Manejo de errores](/es/docs/core/execution-engine/features/error-handling)
