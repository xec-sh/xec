---
title: "Patrones de streaming"
description: "Salida en vivo, contrapresión, cancelación y procesamiento acotado mediante Xec"
slug: "/es/docs/scripting/patterns/streaming"
locale: "es"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Patrones de procesamiento de streams {#stream-processing-patterns}

Xec gestiona la ejecución de comandos y la cancelación. Su salida se conecta a streams de Node e iteradores asíncronos para el procesamiento incremental.

## Cómo se comporta realmente `.pipe()` {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` espera a que un comando se complete y reenvía su salida recopilada. Configura el comando antes de llamarlo.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Para salida en vivo, configura `.stdout()` y `.stderr()`, consume el iterador asíncrono del comando o accede a los streams legibles mediante `await command.spawned`. Usa una fecha límite o un `AbortSignal` para comandos que siguen un registro indefinidamente.

## Streaming básico de salida {#basic-output-streaming}

### Streaming hacia la consola {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

El comando se resuelve después de la finalización del proceso y la entrega de la salida. Una salida distinta de cero lo rechaza. Los streams de salida globales permanecen abiertos.

### Streaming hacia archivos {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

El adaptador local cierra el destino de archivo proporcionado y espera su finalización. Asigna destinos separados a comandos concurrentes o usa un único propietario explícito para serializar sus escrituras.

## Procesamiento de registros en tiempo real {#real-time-log-processing}

### Análisis y filtrado de registros {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

El iterador preserva los caracteres UTF-8 y los límites completos de línea entre fragmentos. Los errores de análisis JSON se propagan. Salir del bucle cancela el comando y espera su finalización.

### Agregación de registros multifuente {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Cada fuente conserva su propio orden. Registra las marcas de tiempo de origen junto con las marcas de tiempo de recepción al reconstruir eventos entre máquinas.

## Transformación de streams {#stream-transformation}

### Pipeline de transformación de datos {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

El pipeline de Node propaga los errores del destino y cierra sus entradas. El iterador de Xec mantiene el tiempo de vida del proceso asociado vinculado a ese pipeline.

### Procesamiento de streams JSON {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Valida cada registro decodificado frente al esquema de la aplicación antes de usar sus campos. Informa de las entradas mal formadas junto con su origen y posición.

## Supervisión del progreso {#progress-monitoring}

### Stream de progreso {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

Usa un porcentaje solo cuando el productor proporcione un total significativo. Los recuentos de bytes de salida describen la actividad observada.

## Procesamiento de streams en paralelo {#parallel-stream-processing}

### Procesador multistream {#multi-stream-processor}

Para comandos independientes, `$.parallel.settled()` proporciona un límite de concurrencia, cancelación y un resultado para cada comando admitido. Para transformaciones de un único stream, espera (`await`) cada grupo acotado antes de consumir el siguiente. Conserva el orden explícitamente cuando la finalización de la transformación pueda diferir del orden de entrada.

## Almacenamiento en búfer y por lotes {#buffering-and-batching}

### Procesador de streams por lotes {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

El consumidor retiene como máximo 100 líneas. Para productores ilimitados, acota también la longitud de línea y la retención de salida. El `maxBuffer` del motor de ejecución limita la salida recopilada del comando e informa el desbordamiento. Los destinos escribibles directos son adecuados para streams de bytes que superen ese presupuesto de captura.

## Manejo de errores en streams {#error-handling-in-streams}

### Pipeline de streams resiliente {#resilient-stream-pipeline}

Conserva tanto el resultado del proceso como cualquier error de transformación. Reintenta una lectura con un comando y destino nuevos. Publica un archivo completado mediante un renombrado atómico solo después de que tanto el productor como el escritor hayan tenido éxito. Un archivo de salida parcial debe conservar su estado incompleto.

## Ejemplo completo de streaming {#complete-streaming-example}

Esta exportación finita valida cada registro de log y publica su salida únicamente después de que todo el stream tenga éxito.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
