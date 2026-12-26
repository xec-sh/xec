---
title: "Pattern di concatenamento"
description: "Componi impostazioni di esecuzione, pipeline e trasformazioni dei risultati con le API pubbliche di Xec"
slug: "/it/docs/scripting/patterns/chaining"
locale: "it"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Pattern di concatenamento dei metodi {#method-chaining-patterns}

Configura un comando prima di avviarlo, attendine l'esito e poi trasformane il
risultato. I motori condivisi propagano impostazioni predefinite attraverso i
comandi. Pipeline e Workflow descrivono le dipendenze tra gli step.

## Concatenamento base dei metodi {#basic-method-chaining}

### Metodi a catena di ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Ogni comando viene eseguito una sola volta. Attendere ripetutamente la stessa
`ProcessPromise` osserva la medesima esecuzione. Applica i modificatori prima di
attendere, leggere `.spawned` o inviare il risultato in pipe.

### Concatenamento condizionale {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Catene con pattern Builder {#builder-pattern-chains}

### Builder dei comandi {#command-builder}

Un motore configurato con `.cd()`, `.env()` e `.timeout()` fornisce valori
predefiniti riutilizzabili. I modificatori per singolo comando possono
sovrascriverli.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Builder di Pipeline {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

Pipeline valida le dipendenze prima dell'esecuzione. Il suo risultato include
gli step falliti, saltati e cancellati. Il chiamante deve ispezionare `success`
quando decide se continuare.

## Concatenamento funzionale {#functional-chaining}

### Composizione con la funzione pipe {#pipe-function-composition}

Trasforma l'output completato con normali funzioni tipizzate.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Wrapper concatenabile {#chainable-wrapper}

Usa il motore pubblico per associare una volta sola la directory
dell'applicazione. Una piccola funzione di dominio può restituire la sua
`ProcessPromise`, preservando `.timeout()`, `.signal()` e `.nothrow()` per i
chiamanti.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Pattern di catene complesse {#complex-chain-patterns}

### Catene ramificate {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Router a catena {#chain-router}

Valida una scelta esterna rispetto ai comandi consentiti dalla tua applicazione.
Mantieni il testo degli script sotto il controllo dell'applicazione.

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

## Pattern di catene asincrone {#async-chain-patterns}

### Catena sequenziale {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Il comportamento predefinito dei comandi lancia un'eccezione in caso di uscita
fallita. Un'installazione fallita impedisce quindi l'esecuzione dell'istruzione
successiva.

### Catena parallela {#parallel-chain}

Invia le descrizioni dei comandi allo scheduler in modo che controlli quando
ciascun comando viene avviato.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Una promise già avviata consuma risorse prima che lo scheduler la riceva. Passa
stringhe o oggetti `Command` quando il limite di concorrenza deve controllare
l'invio in esecuzione.

## Catene di trasformazione {#transformation-chains}

### Catena di trasformazione dei risultati {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` trasforma l'output bufferizzato del comando dopo il
completamento. L'output in tempo reale usa `.stdout()`, `.stderr()` o
l'iteratore asincrono di righe. Vedi [elaborazione degli stream](./streaming.md).

## Esempio completo di concatenamento {#complete-chaining-example}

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
