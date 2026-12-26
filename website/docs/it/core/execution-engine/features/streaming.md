---
title: "Streaming"
description: "Streaming dell'output dei comandi man mano che arriva"
slug: "/it/docs/core/execution-engine/features/streaming"
locale: "it"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Streaming {#streaming}

Il motore di esecuzione di Xec esegue lo streaming dell'output dei comandi man mano che arriva anziché accumularlo nel buffer fino al completamento, e può indirizzare tale output tramite pipe verso un altro comando, una funzione di elaborazione per riga o uno stream Node.js.

## Panoramica {#overview}

Il supporto per lo streaming (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) fornisce:

- **Iterazione per riga in tempo reale** con `for await`
- **Operazioni di pipe** verso un altro comando, una funzione per riga, un `Transform` o un `Writable`
- **Output combinato** (`stdall`) che preserva l'ordine di arrivo di stdout e stderr
- **Accesso al processo attivo** (`.spawned`/`.child`) per costruire una pipeline di stream personalizzata

## Streaming di base {#basic-streaming}

### Iterazione riga per riga {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Questo itera solo su stdout.

### Callback per riga {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` e `.stderr((line) => ...)` **non** funzionano in questo modo —
`.stdout()` e `.stderr()` accettano uno stream di destinazione, una modalità di stream o una callback per chunk. `.pipe(fn)` raggruppa stdout in righe.

### Streaming su file {#stream-to-file}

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

## Operazioni di pipe {#pipe-operations}

### Piping tra comandi {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

La destinazione di una pipeline può essere una `ProcessPromise` lazy, una stringa di comando, un oggetto comando o un template taggato. Configura ogni comando prima di eseguire la pipeline. I risultati completati contengono l'output e i metadati.

### Piping tra ambienti diversi {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Il target mantiene il proprio adapter e le proprie opzioni. Usa l'API di trasferimento per file di grandi dimensioni o binari. Le pipeline di comandi possono accumulare l'output nel buffer in base all'implementazione dell'adapter e della pipeline.

## Stream di trasformazione {#transform-streams}

### Trasformazione dei dati {#data-transformation}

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

`pipeUtils`, anch'esso esportato da `@xec-sh/core`, offre alcuni transform pronti all'uso per questo scopo: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` e `pipeUtils.tee(...destinations)`
(scrive ciascun chunk in ogni destinazione e poi lo inoltra).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Elaborazione per riga {#line-processing}

Per l'elaborazione orientata alle righe, `.pipe(fn)` (mostrato sopra) è più semplice di un `Transform` scritto manualmente ed è già gestito correttamente con buffering per riga — la callback `transform()` di un `Transform` grezzo riceve chunk arbitrari, quindi dividere su `\n` al suo interno può spezzare una singola riga su due chiamate. `.pipe(fn)` non presenta questo problema:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Gestione multi-stream {#multi-stream-management}

### Gestione separata degli stream {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Per reagire in modo diverso a stdout e stderr man mano che arrivano, leggili direttamente dall'handle del processo attivo:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Output combinato {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Streaming dei log {#log-streaming}

### Log in tempo reale {#real-time-logs}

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

### Aggregazione dei log da più sorgenti {#multi-source-log-aggregation}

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

## Costruzione di una pipeline personalizzata {#building-a-custom-pipeline}

`.spawned` si risolve nel `ProcessHandle` attivo una volta che il comando è in esecuzione,
con veri stream Node.js `stdout`/`stderr`/`stdin` — il modo per accedere
alle API degli stream di Node (`pause()`/`resume()`, `pipeline()`, `highWaterMark` personalizzato e così via) per tutto ciò che `.pipe()`/`.stdout()` non coprono direttamente:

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

## Gestione degli errori negli stream {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Best practice {#best-practices}

### Cosa fare ✅ {#dos-}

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

### Cosa evitare ❌ {#donts-}

Scegli una destinazione prima di attendere l'esecuzione. Traccia il completamento e gli errori della destinazione, rilascia gli stream di proprietà nel blocco `finally` e mantieni limiti di output adeguati al comportamento di buffering dell'adapter. Un `ExecutionResult` restituito rappresenta un comando completato.

## Dettagli di implementazione {#implementation-details}

Lo streaming è implementato in:
- `packages/core/src/core/process-context.ts` - iterazione per riga (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` e `pipeUtils`
- `packages/core/src/types/process-handle.ts` - l'handle uniforme del processo attivo

## Vedi anche {#see-also}

- [API di esecuzione](/it/docs/core/execution-engine/api/execution-api)
- [Operazioni di pipe](/it/docs/core/execution-engine/api/chaining)
- [Operazioni sui file](/it/docs/core/execution-engine/features/file-operations)
- [Ottimizzazione delle prestazioni](/it/docs/core/execution-engine/performance/optimization)
