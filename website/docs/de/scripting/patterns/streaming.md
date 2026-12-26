---
title: "Streaming-Muster"
description: "Live-Ausgabe, Backpressure, Abbruch und begrenzte Verarbeitung über Xec"
slug: "/de/docs/scripting/patterns/streaming"
locale: "de"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Muster zur Stream-Verarbeitung {#stream-processing-patterns}

Xec besitzt die Kontrolle über Befehlsausführung und Abbruch. Seine Ausgabe
verbindet sich mit Node-Streams und asynchronen Iteratoren für die
inkrementelle Verarbeitung.

## Wie sich `.pipe()` tatsächlich verhält {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` wartet auf einen abgeschlossenen Befehl und leitet
dessen gesammelte Ausgabe weiter. Konfigurieren Sie den Befehl vor dem Aufruf.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Für eine Live-Ausgabe konfigurieren Sie `.stdout()` und `.stderr()`, konsumieren
Sie den asynchronen Iterator des Befehls oder greifen Sie über
`await command.spawned` auf die lesbaren Streams zu. Verwenden Sie ein Zeitlimit
oder ein `AbortSignal` für Befehle, die ein Protokoll unbegrenzt verfolgen.

## Grundlegendes Ausgabe-Streaming {#basic-output-streaming}

### Streaming auf die Konsole {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Der Befehl wird nach Abschluss des Prozesses und Auslieferung der Ausgabe
aufgelöst. Ein Exit-Code ungleich null lehnt ihn ab. Die globalen
Ausgabe-Streams bleiben geöffnet.

### Streaming in Dateien {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Der lokale Adapter schließt das übergebene Dateiziel ab und wartet auf dessen
Fertigstellung. Geben Sie nebenläufigen Befehlen getrennte Ziele oder nutzen Sie
einen expliziten Eigentümer, um deren Schreibvorgänge zu serialisieren.

## Protokollverarbeitung in Echtzeit {#real-time-log-processing}

### Protokoll-Parsing und -Filterung {#log-parsing-and-filtering}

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

Der Iterator bewahrt UTF-8-Zeichen sowie vollständige Zeilengrenzen über Chunks
hinweg. Fehler beim JSON-Parsing werden weitergeleitet. Das Verlassen der
Schleife bricht den Befehl ab und wartet auf dessen Beendigung.

### Protokollaggregation aus mehreren Quellen {#multi-source-log-aggregation}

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

Jede Quelle behält ihre eigene Reihenfolge bei. Zeichnen Sie bei der
Rekonstruktion von Ereignissen über mehrere Maschinen hinweg die
Quell-Zeitstempel zusammen mit den Empfangs-Zeitstempeln auf.

## Stream-Transformation {#stream-transformation}

### Daten-Transformationspipeline {#data-transformation-pipeline}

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

Die Pipeline von Node leitet Zielfehler weiter und schließt ihre Eingaben. Der
Iterator von Xec hält die Lebensdauer des zugehörigen Prozesses an diese
Pipeline gebunden.

### Verarbeitung von JSON-Streams {#json-stream-processing}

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

Validieren Sie jeden dekodierten Datensatz gegen das Schema der Anwendung,
bevor Sie seine Felder verwenden. Melden Sie fehlerhafte Eingaben zusammen mit
ihrer Quelle und Position.

## Fortschrittsüberwachung {#progress-monitoring}

### Fortschritts-Stream {#progress-stream}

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

Verwenden Sie eine Prozentangabe nur dann, wenn der Produzent einen sinnvollen
Gesamtwert liefert. Ausgegebene Byte-Zahlen beschreiben beobachtete Aktivität.

## Parallele Stream-Verarbeitung {#parallel-stream-processing}

### Multi-Stream-Prozessor {#multi-stream-processor}

Für unabhängige Befehle bietet `$.parallel.settled()` ein Nebenläufigkeitslimit,
einen Abbruchmechanismus sowie ein Ergebnis für jeden zugelassenen Befehl. Bei
Transformationen eines einzelnen Streams warten Sie jede begrenzte Gruppe ab,
bevor Sie die nächste konsumieren. Bewahren Sie die Reihenfolge explizit, wenn
der Abschluss der Transformation von der Eingabereihenfolge abweichen kann.

## Pufferung und Batch-Verarbeitung {#buffering-and-batching}

### Batch-Stream-Prozessor {#batch-stream-processor}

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

Der Konsument behält höchstens 100 Zeilen im Speicher. Begrenzen Sie bei
unbegrenzten Produzenten zusätzlich die Zeilenlänge und die Speicherung von
Ausgaben. `maxBuffer` der Ausführungs-Engine deckelt gesammelte Befehlsausgaben
und meldet Überläufe. Direkt beschreibbare Ziele eignen sich für Byte-Streams,
die dieses Erfassungsbudget überschreiten.

## Fehlerbehandlung in Streams {#error-handling-in-streams}

### Fehlertolerante Stream-Pipeline {#resilient-stream-pipeline}

Bewahren Sie sowohl das Prozessergebnis als auch jeden Transformationsfehler auf.
Wiederholen Sie einen Lesevorgang mit einem neuen Befehl und einem neuen Ziel.
Veröffentlichen Sie eine fertiggestellte Datei erst dann per atomarer
Umbenennung, wenn Produzent und Schreiber beide erfolgreich waren. Eine
unvollständige Ausgabedatei sollte ihren unvollständigen Status behalten.

## Vollständiges Streaming-Beispiel {#complete-streaming-example}

Dieser endliche Export validiert jeden Protokolldatensatz und veröffentlicht seine
Ausgabe erst, nachdem der vollständige Stream erfolgreich durchlaufen wurde.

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
