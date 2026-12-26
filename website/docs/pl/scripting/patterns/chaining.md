---
title: "Wzorce łańcuchowania"
description: "Łącz ustawienia wykonywania, potoki i transformacje wyników za pomocą publicznych interfejsów API Xec"
slug: "/pl/docs/scripting/patterns/chaining"
locale: "pl"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Wzorce łańcuchowania metod {#method-chaining-patterns}

Skonfiguruj polecenie przed jego uruchomieniem, poczekaj na jego wynik, a następnie przekształć rezultat. Współdzielone silniki przenoszą ustawienia domyślne między poleceniami. Pipeline i Workflow opisują zależności między krokami.

## Podstawowe łańcuchowanie metod {#basic-method-chaining}

### Metody łańcuchowe ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Każde polecenie wykonuje się raz. Wielokrotne oczekiwanie (`await`) na ten sam obiekt `ProcessPromise` obserwuje to samo wykonanie. Stosuj modyfikatory przed oczekiwaniem, odczytaniem `.spawned` lub przekierowaniem jego wyniku przez potok.

### Łańcuchowanie warunkowe {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Łańcuchy wzorca Builder {#builder-pattern-chains}

### Builder poleceń {#command-builder}

Silnik skonfigurowany za pomocą `.cd()`, `.env()` oraz `.timeout()` dostarcza wielokrotnego użytku wartości domyślne. Modyfikatory na poziomie pojedynczego polecenia mogą je nadpisać.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Builder potoków {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline waliduje zależności przed wykonaniem. Jego wynik zawiera kroki zakończone błędem, pominięte oraz anulowane. Wywołujący musi sprawdzić `success` podczas podejmowania decyzji o kontynuacji.

## Łańcuchowanie funkcyjne {#functional-chaining}

### Kompozycja funkcji potoku {#pipe-function-composition}

Przekształcaj ukończone wyjście za pomocą zwykłych typowanych funkcji.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Łańcuchowalny wrapper {#chainable-wrapper}

Użyj publicznego silnika, aby raz powiązać katalog aplikacji. Mała funkcja domenowa może zwrócić jego `ProcessPromise`, zachowując dla wywołujących metody `.timeout()`, `.signal()` oraz `.nothrow()`.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Złożone wzorce łańcuchów {#complex-chain-patterns}

### Łańcuchy rozgałęzione {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Router łańcuchów {#chain-router}

Waliduj zewnętrzny wybór względem poleceń dozwolonych przez aplikację. Utrzymuj tekst skryptu pod kontrolą aplikacji.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Asynchroniczne wzorce łańcuchów {#async-chain-patterns}

### Łańcuch sekwencyjny {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Domyślne zachowanie polecenia rzuca wyjątek przy niepowodzeniu zakończenia. Nieudana instalacja uniemożliwia więc uruchomienie kolejnej instrukcji.

### Łańcuch równoległy {#parallel-chain}

Przekazuj opisy poleceń do harmonogramu, aby sam kontrolował moment uruchomienia każdego polecenia.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Obietnica, która została już uruchomiona, zużywa zasoby jeszcze przed otrzymaniem jej przez harmonogram. Przekazuj ciągi znaków lub obiekty `Command`, gdy limit współbieżności ma sterować uruchamianiem.

## Łańcuchy transformacji {#transformation-chains}

### Łańcuch transformacji wyników {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` przekształca zbuforowane wyjście polecenia po zakończeniu. Wyjście na żywo korzysta z `.stdout()`, `.stderr()` lub asynchronicznego iteratora linii. Zobacz [przetwarzanie strumieni](./streaming.md).

## Kompletny przykład łańcuchowania {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
