---
title: "Transmisión en flujo (Streaming)"
description: "Transmisión de la salida de comandos a medida que llega"
slug: "/es/docs/core/execution-engine/features/streaming"
locale: "es"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Transmisión en flujo (Streaming) {#streaming}

El motor de ejecución de Xec transmite la salida de los comandos a medida que llega en lugar de almacenarla en búfer hasta finalizar, y puede redirigir esa salida mediante tuberías hacia otro comando, una función de procesamiento por líneas o un flujo de Node.js.

## Descripción general {#overview}

El soporte de transmisión en flujo (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) proporciona:

- **Iteración de líneas en tiempo real** con `for await`
- **Operaciones de tubería (pipe)** hacia otro comando, una función de línea, un `Transform` o un `Writable`
- **Salida combinada** (`stdall`) que conserva el orden de llegada de stdout y stderr
- **Acceso al proceso activo** (`.spawned`/`.child`) para construir una canalización de flujos personalizada

## Transmisión básica {#basic-streaming}

### Iteración línea por línea {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Esto itera únicamente sobre stdout.

### Devoluciones de llamada por línea {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` y `.stderr((line) => ...)` **no** hacen esto:
`.stdout()` y `.stderr()` aceptan un flujo de destino, un modo de flujo o una devolución de llamada por fragmento (chunk). `.pipe(fn)` agrupa stdout en líneas.

### Transmitir a un archivo {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Operaciones de tubería {#pipe-operations}

### Encadenamiento de comandos mediante tuberías {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

El destino de una tubería puede ser un `ProcessPromise` diferido, una cadena de comando, un objeto de comando o una plantilla etiquetada. Configure cada comando antes de ejecutar la canalización. Los resultados completados contienen la salida y los metadatos.

### Tuberías entre entornos {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

El destino conserva su adaptador y sus opciones. Utilice la API de transferencia para archivos grandes o binarios. Las canalizaciones de comandos pueden almacenar salida en búfer según el adaptador y la implementación de la tubería.

## Flujos de transformación {#transform-streams}

### Transformación de datos {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`pipeUtils`, también exportado desde `@xec-sh/core`, incluye algunas transformaciones listas para usar con este fin: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` y `pipeUtils.tee(...destinations)`
(escribe cada fragmento en todos los destinos y luego lo deja pasar).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Procesamiento por líneas {#line-processing}

Para el procesamiento orientado a líneas, `.pipe(fn)` (mostrado arriba) es más sencillo que un `Transform` escrito manualmente y ya realiza correctamente el almacenamiento en búfer por líneas; la devolución de llamada `transform()` de un `Transform` sin procesar recibe fragmentos arbitrarios, por lo que dividir por `\n` dentro de ella puede partir una misma línea entre dos llamadas. `.pipe(fn)` no tiene ese problema:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Gestión de múltiples flujos {#multi-stream-management}

### Manejo separado de flujos {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Para reaccionar de forma diferente a stdout y stderr a medida que llegan, léalos directamente desde el identificador del proceso activo:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Salida combinada {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Transmisión de registros {#log-streaming}

### Registros en tiempo real {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Agregación de registros de múltiples fuentes {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Construcción de una canalización personalizada {#building-a-custom-pipeline}

`.spawned` se resuelve en el `ProcessHandle` activo una vez que el comando está en ejecución, con flujos reales `stdout`/`stderr`/`stdin` de Node.js; es la forma de acceder a las API de flujos propias de Node (`pause()`/`resume()`, `pipeline()`, `highWaterMark` personalizado, etc.) para cualquier caso que `.pipe()`/`.stdout()` no cubran directamente:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Manejo de errores en flujos {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Buenas prácticas {#best-practices}

### Lo que conviene hacer ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### Lo que conviene evitar ❌ {#donts-}

Elija un destino antes de esperar la ejecución. Supervise la finalización y los errores de destino, libere los flujos propios en `finally` y mantenga límites de salida adecuados para el comportamiento de almacenamiento en búfer del adaptador. Un `ExecutionResult` devuelto representa un comando completado.

## Detalles de implementación {#implementation-details}

La transmisión en flujo se implementa en:
- `packages/core/src/core/process-context.ts`: iteración de líneas (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts`: `.pipe()` y `pipeUtils`
- `packages/core/src/types/process-handle.ts`: el identificador uniforme de proceso activo

## Véase también {#see-also}

- [API de ejecución](/es/docs/core/execution-engine/api/execution-api)
- [Operaciones de tubería](/es/docs/core/execution-engine/api/chaining)
- [Operaciones con archivos](/es/docs/core/execution-engine/features/file-operations)
- [Optimización del rendimiento](/es/docs/core/execution-engine/performance/optimization)
