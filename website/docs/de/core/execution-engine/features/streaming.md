---
title: "Streaming"
description: "Befehlsausgaben direkt beim Eintreffen streamen"
slug: "/de/docs/core/execution-engine/features/streaming"
locale: "de"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Streaming {#streaming}

Die Xec-Execution-Engine streamt Befehlsausgaben direkt beim Eintreffen, statt sie bis zum Abschluss zu puffern, und kann diese Ausgabe in einen anderen Befehl, eine zeilenverarbeitende Funktion oder einen Node.js-Stream weiterleiten.

## Überblick {#overview}

Die Streaming-Unterstützung (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) bietet:

- **Zeilenweise Iteration in Echtzeit** mit `for await`
- **Pipe-Operationen** in einen anderen Befehl, eine Zeilenfunktion, einen `Transform` oder einen `Writable`
- **Kombinierte Ausgabe** (`stdall`), die die Eintreffreihenfolge von stdout und stderr beibehält
- **Direkten Zugriff auf den laufenden Prozess** (`.spawned`/`.child`) zum Aufbau einer benutzerdefinierten Stream-Pipeline

## Grundlegendes Streaming {#basic-streaming}

### Zeilenweise Iteration {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Dies iteriert ausschließlich über stdout.

### Zeilen-Callbacks {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` und `.stderr((line) => ...)` tun dies **nicht** — `.stdout()` und `.stderr()` akzeptieren einen Ziel-Stream, einen Stream-Modus oder einen Chunk-Callback. `.pipe(fn)` gruppiert stdout hingegen zeilenweise.

### In eine Datei streamen {#stream-to-file}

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

## Pipe-Operationen {#pipe-operations}

### Befehle verketten (Piping) {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Ein Pipeline-Ziel kann ein verzögert ausgewertetes `ProcessPromise`, ein Befehlsstring, ein Befehlsobjekt oder ein Tagged Template sein. Konfigurieren Sie jeden Befehl, bevor die Pipeline ausgeführt wird. Abgeschlossene Ergebnisse enthalten Ausgabe und Metadaten.

### Umgebungsübergreifendes Piping {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Das Ziel behält seinen Adapter und seine Optionen bei. Verwenden Sie die Transfer-API für große oder binäre Dateien. Befehlspipelines können Ausgaben je nach Adapter- und Pipeline-Implementierung puffern.

## Transform-Streams {#transform-streams}

### Datentransformation {#data-transformation}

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

`pipeUtils`, das ebenfalls aus `@xec-sh/core` exportiert wird, bietet dafür einige fertige Transformationen: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`, `pipeUtils.replace(search, replacement)` und `pipeUtils.tee(...destinations)` (schreibt jeden Chunk in jedes Ziel und reicht ihn anschließend weiter).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Zeilenverarbeitung {#line-processing}

Für eine zeilenorientierte Verarbeitung ist `.pipe(fn)` (wie oben gezeigt) einfacher als ein selbst geschriebener `Transform` und puffert Zeilen bereits korrekt — der `transform()`-Callback eines rohen `Transform` erhält beliebige Chunks, sodass ein Auftrennen an `\n` innerhalb des Callbacks eine einzelne Zeile auf zwei Aufrufe aufspalten kann. `.pipe(fn)` hat dieses Problem nicht:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Verwaltung mehrerer Streams {#multi-stream-management}

### Getrennte Stream-Behandlung {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Um beim Eintreffen unterschiedlich auf stdout und stderr zu reagieren, lesen Sie diese direkt vom Handle des laufenden Prozesses:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Kombinierte Ausgabe {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Log-Streaming {#log-streaming}

### Echtzeit-Logs {#real-time-logs}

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

### Log-Aggregation aus mehreren Quellen {#multi-source-log-aggregation}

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

## Eigene Pipeline aufbauen {#building-a-custom-pipeline}

`.spawned` löst sich zum aktiven `ProcessHandle` auf, sobald der Befehl läuft, mit echten Node.js-Streams für `stdout`/`stderr`/`stdin` — der Weg, um die nativen Node.js-Stream-APIs (`pause()`/`resume()`, `pipeline()`, benutzerdefiniertes `highWaterMark` usw.) für alles zu nutzen, was `.pipe()`/`.stdout()` nicht direkt abdecken:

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

## Fehlerbehandlung in Streams {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Bewährte Praktiken {#best-practices}

### Empfehlungen ✅ {#dos-}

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

### Zu vermeiden ❌ {#donts-}

Wählen Sie ein Ziel, bevor Sie auf die Ausführung warten (`await`). Überwachen Sie Abschluss und Zielfehler, geben Sie eigene Streams in `finally` frei und halten Sie Ausgabegrenzen passend zum Pufferungsverhalten des Adapters. Ein zurückgegebenes `ExecutionResult` steht für einen abgeschlossenen Befehl.

## Implementierungsdetails {#implementation-details}

Streaming ist implementiert in:
- `packages/core/src/core/process-context.ts` – Zeileniteration (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` – `.pipe()` und `pipeUtils`
- `packages/core/src/types/process-handle.ts` – das einheitliche Handle für laufende Prozesse

## Siehe auch {#see-also}

- [Execution API](/de/docs/core/execution-engine/api/execution-api)
- [Pipe-Operationen](/de/docs/core/execution-engine/api/chaining)
- [Dateioperationen](/de/docs/core/execution-engine/features/file-operations)
- [Leistungsoptimierung](/de/docs/core/execution-engine/performance/optimization)
