---
title: "Wzorce strumieniowania"
description: "Wyjście na żywo, mechanizm backpressure, anulowanie oraz ograniczone przetwarzanie w Xec"
slug: "/pl/docs/scripting/patterns/streaming"
locale: "pl"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Wzorce przetwarzania strumieniowego {#stream-processing-patterns}

Xec zarządza wykonywaniem oraz anulowaniem poleceń. Jego wyjście łączy się ze
strumieniami Node i iteratorami asynchronicznymi na potrzeby przyrostowego
przetwarzania.

## Jak naprawdę działa `.pipe()` {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` czeka na zakończenie polecenia i przekazuje zebrane z
niego wyjście. Skonfiguruj polecenie przed jego wywołaniem.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Aby uzyskać wyjście na żywo, skonfiguruj `.stdout()` oraz `.stderr()`, konsumuj
iterator asynchroniczny polecenia lub sięgnij do strumieni odczytu poprzez
`await command.spawned`. Dla poleceń, które śledzą logi bez końca, użyj limitu
czasu albo `AbortSignal`.

## Podstawowe strumieniowanie wyjścia {#basic-output-streaming}

### Strumieniowanie do konsoli {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

Polecenie kończy się po zakończeniu procesu i dostarczeniu wyjścia. Niezerowy
kod wyjścia odrzuca obietnicę. Globalne strumienie wyjścia pozostają otwarte.

### Strumieniowanie do plików {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

Adapter lokalny zamyka dostarczony plik docelowy i oczekuje na zakończenie
zapisu. Współbieżnym poleceniom przypisuj osobne miejsca docelowe lub użyj
jednego jawnego właściciela do serializowania ich zapisów.

## Przetwarzanie logów w czasie rzeczywistym {#real-time-log-processing}

### Parsowanie i filtrowanie logów {#log-parsing-and-filtering}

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

Iterator zachowuje znaki UTF-8 oraz kompletne granice wierszy między
porcjami (chunkami) danych. Błędy parsowania JSON są propagowane dalej. Wyjście z
pętli anuluje polecenie i oczekuje na jego zakończenie.

### Agregacja logów z wielu źródeł {#multi-source-log-aggregation}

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

Każde źródło zachowuje własną kolejność. Podczas odtwarzania kolejności zdarzeń
między maszynami zapisuj znaczniki czasu ze źródła obok znaczników czasu odbioru.

## Transformacja strumieni {#stream-transformation}

### Potok transformacji danych {#data-transformation-pipeline}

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

Potok `pipeline` z Node propaguje błędy miejsca docelowego i zamyka swoje
wejścia. Iterator Xec utrzymuje powiązany czas życia procesu przyłączony do
tego potoku.

### Przetwarzanie strumieni JSON {#json-stream-processing}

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

Przed użyciem pól zdekodowanego rekordu zwaliduj każdy z nich względem schematu
aplikacji. Zgłaszaj niepoprawne dane wejściowe wraz z ich źródłem oraz pozycją.

## Monitorowanie postępu {#progress-monitoring}

### Strumień postępu {#progress-stream}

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

Używaj wartości procentowych wyłącznie wtedy, gdy producent dostarcza sensowną
wartość całkowitą. Liczniki bajtów wyjścia opisują zaobserwowaną aktywność.

## Równoległe przetwarzanie strumieni {#parallel-stream-processing}

### Procesor wielu strumieni {#multi-stream-processor}

Dla niezależnych poleceń `$.parallel.settled()` zapewnia limit współbieżności,
anulowanie oraz wynik dla każdego dopuszczonego polecenia. W przypadku
transformacji jednego strumienia oczekuj na każdą ograniczoną grupę przed
konsumpcją kolejnej. Zachowuj kolejność jawnie, gdy kolejność kończenia
transformacji może różnić się od kolejności wejściowej.

## Buforowanie i przetwarzanie wsadowe {#buffering-and-batching}

### Procesor wsadowy strumienia {#batch-stream-processor}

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

Konsument przechowuje jednocześnie co najwyżej 100 wierszy. Dla nieograniczonych
producentów ograniczaj także długość wiersza oraz retencję wyjścia. Opcja
`maxBuffer` silnika wykonania ogranicza ilość buforowanego wyjścia polecenia i
zgłasza przepełnienie. Bezpośrednie zapisywalne miejsca docelowe są odpowiednie
dla strumieni bajtów przekraczających ten budżet przechwytywania.

## Obsługa błędów w strumieniach {#error-handling-in-streams}

### Odporny potok strumieniowy {#resilient-stream-pipeline}

Zachowuj zarówno wynik procesu, jak i ewentualny błąd transformacji. Ponawiaj
odczyt z nowym poleceniem oraz nowym miejscem docelowym. Publikuj ukończony
plik za pomocą atomowej zmiany nazwy dopiero wtedy, gdy zarówno producent, jak i
zapisujący zakończą pracę sukcesem. Częściowy plik wyjściowy powinien zachować
swój status pliku niekompletnego.

## Kompletny przykład strumieniowania {#complete-streaming-example}

Ten skończony eksport waliduje każdy rekord logu i publikuje plik wyjściowy
dopiero po pomyślnym przetworzeniu całego strumienia.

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
