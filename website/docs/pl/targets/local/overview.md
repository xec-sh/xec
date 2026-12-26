---
sidebar_position: 1
title: "Przegląd celu lokalnego"
description: "Lokalne wykonywanie poleceń i zarządzanie środowiskiem powłoki"
slug: "/pl/docs/targets/local/overview"
locale: "pl"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Przegląd celu lokalnego {#local-target-overview}

Cele lokalne uruchamiają polecenia bezpośrednio na maszynie wykonującej skrypt poprzez interfejs `node:child_process` obsługiwany przez Node, Bun i Deno. Jest to cel domyślny — jego użycie nie wymaga żadnej konfiguracji.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Konfiguracja celu {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Wszystkie pola są opcjonalne; `local` akceptuje również `timeout`, `encoding`, `maxBuffer` oraz `throwOnNonZeroExit`. `shell` przyjmuje wartość logiczną lub ścieżkę do pojedynczego pliku wykonywalnego — nie może zawierać dodatkowych argumentów (zobacz [Konfiguracja powłoki](./shell-config.md)).

## Model wykonania {#execution-model}

`LocalAdapter` używa jednej implementacji procesów w Node, Bun i Deno. Środowisko uruchomieniowe wybierasz, uruchamiając skrypt za pomocą wybranego pliku wykonywalnego. Xec 0.12 usuwa opcje `preferBun` oraz `forceImplementation`; oddzielna ścieżka dla Bun nie realizowała pełnego kontraktu anulowania i wyjścia.

Opcje poziomu systemu operacyjnego konfiguruje się podczas tworzenia silnika:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` i `gid` mają zastosowanie w systemach Unix. Anulowanie, kończenie drzewa procesów, ograniczenia wyjścia oraz zakończenie używają tego samego cyklu życia w każdym obsługiwanym środowisku uruchomieniowym. Zakończone lokalne anulowanie zgłasza `aborted: true`, niezależnie od natywnego kodu wyjścia lub sygnału.

## Zmienne środowiskowe {#environment-variables}

Polecenia dziedziczą `process.env`; wszystko, co zostanie przekazane jako `env`, jest nakładane na wierzch dla poszczególnych kluczy — nie ma możliwości uruchomienia polecenia z całkowicie pustym środowiskiem.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Katalog roboczy {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Odczytywanie wyjścia {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Wygodne metody odczytu dostępne bezpośrednio na oczekującym poleceniu:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Wyjście binarne wymaga wywołania `.buffer()` na oczekiwanym wyniku, które zwraca dokładne zapisane bajty zamiast ponownie zakodowanego ciągu znaków:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Strumieniuj długotrwałe polecenie wiersz po wierszu w trakcie jego działania:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

Przekieruj wyjście do innego polecenia lub strumienia:

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Przekaż dane wejściowe:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Dostęp do działającego procesu {#live-process-access}

`` $`cmd` `` jest leniwe — nic się nie uruchamia, dopóki polecenie nie zostanie oczekiwane (`await`), wystartowane lub dopóki nie zostanie odczytany jeden z poniższych akcesorów na żywo.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

W systemach POSIX polecenie uruchamia się domyślnie we własnej grupie procesów (`detached: true`, chyba że zostanie nadpisane), a `.kill()` wysyła sygnał do tej grupy oraz każdego potomka, który z niej wyszedł — powłoka opakowująca w rodzaju `sh -c 'node server.js'` nie może osierocić uruchomionego procesu.

## Limity czasu {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Polecenia domyślnie przekraczają limit czasu po 30 sekundach. Przekroczenie limitu czasu odrzuca obietnicę z `TimeoutError` i zabija drzewo procesów za pomocą sygnału `killSignal` adaptera (domyślnie `SIGTERM`, ustawianego przy konstrukcji, jak pokazano wyżej).

## Błędy {#errors}

Niezerowy kod wyjścia domyślnie rzuca `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`). Możesz zrezygnować z tego zachowania dla pojedynczego polecenia za pomocą `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Zobacz [Rozwiązywanie problemów](./troubleshooting.md), aby poznać znaczenie kodów wyjścia oraz typowe awarie.

## Powiązana dokumentacja {#related-documentation}

- [Konfiguracja powłoki](./shell-config.md) — wybór powłoki, cytowanie, dialekty
- [Rozwiązywanie problemów lokalnych](./troubleshooting.md) — typowe problemy i rozwiązania
- [Silnik wykonawczy](../../core/execution-engine/overview.md) — główna architektura wykonania
- [API adaptera lokalnego](../../core/execution-engine/adapters/local-adapter.md) — dokumentacja referencyjna API
