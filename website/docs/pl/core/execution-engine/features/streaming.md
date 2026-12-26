---
title: "Strumieniowanie"
description: "Strumieniowanie wyjścia poleceń w miarę jego pojawiania się"
slug: "/pl/docs/core/execution-engine/features/streaming"
locale: "pl"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Strumieniowanie {#streaming}

Silnik wykonywania Xec strumieniuje wyjście poleceń w miarę jego napływania, zamiast buforować je do zakończenia wykonania, i może przekazywać to wyjście potokiem do innego polecenia, funkcji przetwarzającej wiersze lub strumienia Node.js.

## Przegląd {#overview}

Obsługa strumieniowania (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) zapewnia:

- **Iterację linia po linii w czasie rzeczywistym** za pomocą `for await`
- **Operacje potokowe** kierujące wyjście do innego polecenia, funkcji wierszowej, `Transform` lub `Writable`
- **Połączone wyjście** (`stdall`) zachowujące kolejność napływania stdout i stderr
- **Dostęp do działającego procesu** (`.spawned`/`.child`) w celu budowania niestandardowych potoków strumieni

## Podstawowe strumieniowanie {#basic-streaming}

### Iteracja linia po linii {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Iteruje to wyłącznie po stdout.

### Funkcje zwrotne dla linii {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` i `.stderr((line) => ...)` **nie** działają w ten sposób — `.stdout()` i `.stderr()` przyjmują strumień docelowy, tryb strumienia albo funkcję zwrotną dla fragmentu danych (chunk). `.pipe(fn)` grupuje stdout w wiersze.

### Strumieniowanie do pliku {#stream-to-file}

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

## Operacje potokowe {#pipe-operations}

### Łączenie poleceń w potoki {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Celem potoku może być leniwy `ProcessPromise`, ciąg znaków polecenia, obiekt polecenia lub szablon znakowy (tagged template). Skonfiguruj każde polecenie przed wykonaniem potoku. Zwrócone wyniki ukończonych operacji zawierają wyjście oraz metadane.

### Potoki między środowiskami {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Cel zachowuje swój adapter oraz opcje. W przypadku dużych plików lub plików binarnych użyj interfejsu API transferu. Potoki poleceń mogą buforować wyjście zgodnie z implementacją adaptera i potoku.

## Strumienie transformujące {#transform-streams}

### Transformacja danych {#data-transformation}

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

`pipeUtils`, również eksportowane z `@xec-sh/core`, zawiera kilka gotowych transformacji do tego celu: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`, `pipeUtils.replace(search, replacement)` oraz `pipeUtils.tee(...destinations)` (zapisuje każdy fragment do każdego celu, a następnie przekazuje go dalej).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Przetwarzanie linii {#line-processing}

Do przetwarzania zorientowanego na wiersze metoda `.pipe(fn)` (pokazana powyżej) jest prostsza niż ręcznie tworzony `Transform` i ma już poprawnie zaimplementowane buforowanie wierszy — surowa funkcja zwrotna `transform()` obiektu `Transform` otrzymuje dowolne fragmenty danych, więc dzielenie po `\n` wewnątrz niej może rozdzielić pojedynczy wiersz między dwa wywołania. `.pipe(fn)` nie ma tego problemu:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Zarządzanie wieloma strumieniami {#multi-stream-management}

### Oddzielna obsługa strumieni {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Aby reagować inaczej na stdout i stderr w miarę ich napływania, odczytuj je bezpośrednio z uchwytu działającego procesu:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Połączone wyjście {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Strumieniowanie logów {#log-streaming}

### Logi w czasie rzeczywistym {#real-time-logs}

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

### Agregacja logów z wielu źródeł {#multi-source-log-aggregation}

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

## Budowanie niestandardowego potoku {#building-a-custom-pipeline}

`.spawned` rozwiązuje się do działającego `ProcessHandle`, gdy polecenie jest już uruchomione, z rzeczywistymi strumieniami Node.js `stdout`/`stderr`/`stdin` — jest to sposób na dostęp do natywnych interfejsów API strumieni Node (`pause()`/`resume()`, `pipeline()`, niestandardowego `highWaterMark` itd.) dla wszystkiego, czego `.pipe()`/`.stdout()` nie obsługują bezpośrednio:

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

## Obsługa błędów w strumieniach {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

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

### Czego unikać ❌ {#donts-}

Wybierz miejsce docelowe przed oczekiwaniem na wykonanie (`await`). Śledź zakończenie oraz błędy miejsca docelowego, zwalniaj posiadane strumienie w bloku `finally` i utrzymuj limity wyjścia odpowiednie dla sposobu buforowania danego adaptera. Zwrócony obiekt `ExecutionResult` reprezentuje zakończone polecenie.

## Szczegóły implementacji {#implementation-details}

Strumieniowanie jest zaimplementowane w:
- `packages/core/src/core/process-context.ts` - iteracja po wierszach (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` oraz `pipeUtils`
- `packages/core/src/types/process-handle.ts` - ujednolicony uchwyt działającego procesu

## Zobacz też {#see-also}

- [API wykonywania](/pl/docs/core/execution-engine/api/execution-api)
- [Operacje potokowe](/pl/docs/core/execution-engine/api/chaining)
- [Operacje na plikach](/pl/docs/core/execution-engine/features/file-operations)
- [Optymalizacja wydajności](/pl/docs/core/execution-engine/performance/optimization)
