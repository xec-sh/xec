---
title: "Esecuzione parallela"
description: "Esecuzione simultanea di comandi in più ambienti"
slug: "/it/docs/core/execution-engine/performance/parallel-execution"
locale: "it"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Esecuzione parallela {#parallel-execution}

Esegui comandi simultaneamente su più ambienti, massimizzando il throughput e riducendo il tempo totale di esecuzione.

## Panoramica {#overview}

L'esecuzione parallela (`packages/core/src/utils/parallel.ts`) offre:

- **Esecuzione simultanea di comandi** su più ambienti
- **Limitazione della concorrenza** per prevenire l'esaurimento delle risorse
- **Aggregazione dei risultati** con gestione degli errori
- **Tracciamento dell'avanzamento** per operazioni di lunga durata

## L'API reale {#the-real-api}

`parallel(commands, options)` esegue comandi lazy con un limite di concorrenza e restituisce `results` ordinati, `succeeded`, `failed` e la `duration` trascorsa. Un risultato terminato da segnale o con codice diverso da zero entra in `failed`, anche quando `.nothrow()` è abilitato. Un comando rifiutato entra in `failed` come errore.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` mette a disposizione `all`, `settled`, `race`, `map`, `filter`, `some` ed `every`. I callback di `map` e `filter` restituiscono un comando. `$.batch` accetta `concurrency` e `onProgress`.

## Esecuzione parallela di base {#basic-parallel-execution}

### Pattern Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` è un thenable lazy accettato dai combinatori di promise nativi. `Promise.all` rifiuta quando un input rifiuta mentre gli altri comandi possono continuare l'esecuzione.

### Promise.allSettled per la resilienza {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` e `$.parallel.settled()` mostrati sopra offrono la stessa suddivisione tra successi e fallimenti senza il passaggio di estrazione di `Promise.allSettled`.

## Controllo della concorrenza {#concurrency-control}

### Limitazione del parallelismo {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` deve essere un intero sicuro positivo o `Infinity`; un limite non valido genera un rifiuto prima dell'esecuzione. `maxConcurrency` è un alias. Lo stesso scheduler e limite si applicano a `filter` e `some`; entrambi attendono il completamento del lavoro avviato prima di restituire il risultato.

`timeout` è una scadenza per singolo comando in millisecondi (`0` la disabilita). Si combina con il segnale di cancellazione esistente del comando e con l'ambito `within()` circostante. Mantieni lazy gli input `ProcessPromise` affinché lo scheduler possa applicare il proprio limite e la scadenza prima dell'esecuzione. Un comando avviato esplicitamente altrove è già proprietario del proprio ciclo di vita in esecuzione.

## Pattern Map-Reduce {#map-reduce-pattern}

### Map parallelo {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce con parallelismo {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Tracciamento dell'avanzamento {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Gestione degli errori in parallelo {#error-handling-in-parallel}

### Gestione dei fallimenti parziali {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Fast-Fail rispetto a Fail-Safe {#fast-fail-vs-fail-safe}

Con concorrenza finita, `stopOnError: true` interrompe la pianificazione di nuovo lavoro dopo un fallimento osservato. I comandi già avviati terminano. `stopOnError: false` è il comportamento predefinito e raccoglie ogni esito. La concorrenza illimitata sottomette tutti i comandi prima di osservare i risultati, quindi usa un limite finito quando interrompere il lavoro successivo è importante.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Migliori pratiche {#best-practices}

### Cosa fare ✅ {#dos-}

Mantieni i comandi lazy finché il limitatore non li pianifica. Seleziona un limite adeguato alle risorse di destinazione, mantieni l'identità tra input e risultato e segnala tutti i fallimenti osservati. Usa le dipendenze dei task per le operazioni che richiedono ordinamento.

### Cosa non fare ❌ {#donts-}

Evita di avviare ogni comando prima di passarlo al limitatore. Una promise fallita non annulla le operazioni sorelle. Ispeziona lo stato delle mutazioni avviate prima di riprovare un batch.

## Dettagli di implementazione {#implementation-details}

L'esecuzione parallela è implementata in:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - l'export autonomo `parallel()` associato al `$` predefinito
- `packages/core/src/utils/retry-adapter.ts` - l'export autonomo `retry()` e `RetryError`

## Vedi anche {#see-also}

- [Ottimizzazione delle prestazioni](/it/docs/core/execution-engine/performance/optimization)
- [Riutilizzo delle connessioni](/it/docs/core/execution-engine/performance/connection-reuse)
- [Gestione degli errori](/it/docs/core/execution-engine/features/error-handling)
- [Composizione](/it/docs/core/execution-engine/api/composition)
