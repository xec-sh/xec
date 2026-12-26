---
title: "Pattern di streaming"
description: "Output in tempo reale, backpressure, cancellazione ed elaborazione limitata tramite Xec"
slug: "/it/docs/scripting/patterns/streaming"
locale: "it"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Pattern di elaborazione degli stream {#stream-processing-patterns}

Xec gestisce l'esecuzione e la cancellazione dei comandi. Il suo output si collega agli stream Node e agli iteratori asincroni per un'elaborazione incrementale.

## Come si comporta realmente `.pipe()` {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` attende il completamento di un comando e ne inoltra l'output raccolto. Configura il comando prima di chiamarlo.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Per l'output in tempo reale, configura `.stdout()` e `.stderr()`, consuma l'iteratore asincrono del comando oppure accedi agli stream leggibili tramite `await command.spawned`. Usa una scadenza o un `AbortSignal` per i comandi che seguono un log indefinitamente.

## Streaming di base dell'output {#basic-output-streaming}

### Streaming verso la console {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Il comando si risolve dopo il completamento del processo e la consegna dell'output. Un'uscita diversa da zero genera un rifiuto. Gli stream di output globali restano aperti.

### Streaming su file {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

L'adattatore locale chiude la destinazione file fornita e ne attende il completamento. Assegna ai comandi concorrenti destinazioni separate oppure usa un unico proprietario esplicito per serializzarne le scritture.

## Elaborazione dei log in tempo reale {#real-time-log-processing}

### Parsing e filtraggio dei log {#log-parsing-and-filtering}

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

L'iteratore preserva i caratteri UTF-8 e i confini completi delle righe tra i chunk. Gli errori di parsing JSON vengono propagati. L'uscita dal ciclo cancella il comando e ne attende il completamento.

### Aggregazione di log da più sorgenti {#multi-source-log-aggregation}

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

Ciascuna sorgente mantiene il proprio ordine. Registra i timestamp di sorgente insieme ai timestamp di ricezione quando ricostruisci gli eventi tra più macchine.

## Trasformazione degli stream {#stream-transformation}

### Pipeline di trasformazione dei dati {#data-transformation-pipeline}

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

La pipeline di Node propaga gli errori di destinazione e chiude i propri input. L'iteratore di Xec mantiene la durata del processo associato legata a quella pipeline.

### Elaborazione di stream JSON {#json-stream-processing}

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

Valida ciascun record decodificato rispetto allo schema dell'applicazione prima di usarne i campi. Segnala l'input malformato insieme alla relativa sorgente e posizione.

## Monitoraggio dell'avanzamento {#progress-monitoring}

### Stream di avanzamento {#progress-stream}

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

Usa una percentuale solo quando il produttore fornisce un totale significativo. I conteggi dei byte in output descrivono l'attività osservata.

## Elaborazione parallela degli stream {#parallel-stream-processing}

### Processore multi-stream {#multi-stream-processor}

Per comandi indipendenti, `$.parallel.settled()` offre un limite di concorrenza, la cancellazione e un risultato per ogni comando ammesso. Per trasformazioni di un singolo stream, attendi ciascun gruppo limitato prima di consumare il successivo. Preserva esplicitamente l'ordinamento quando il completamento della trasformazione può differire dall'ordine di input.

## Buffering e batching {#buffering-and-batching}

### Processore di stream a batch {#batch-stream-processor}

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

Il consumatore conserva al massimo 100 righe. Per produttori illimitati, limita anche la lunghezza delle righe e la conservazione dell'output. Il parametro `maxBuffer` dell'engine di esecuzione limita l'output raccolto del comando e segnala l'overflow. Le destinazioni scrivibili dirette sono adatte agli stream di byte che superano tale budget di cattura.

## Gestione degli errori negli stream {#error-handling-in-streams}

### Pipeline di stream resiliente {#resilient-stream-pipeline}

Conserva sia l'esito del processo sia qualsiasi errore di trasformazione. Ripeti una lettura con un comando e una destinazione nuovi. Pubblica un file completato con una ridenominazione atomica solo dopo che sia il produttore sia lo scrittore hanno avuto successo. Un file di output parziale deve mantenere il proprio stato incompleto.

## Esempio completo di streaming {#complete-streaming-example}

Questa esportazione finita valida ogni record di log e ne pubblica l'output solo dopo che l'intero stream ha avuto successo.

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
