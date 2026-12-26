---
title: "Pattern asincroni"
description: "Concorrenza, annullamento e pianificazione delle dipendenze tramite Xec"
slug: "/it/docs/scripting/patterns/async-patterns"
locale: "it"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Pattern asincroni per l'esecuzione dei comandi {#async-patterns-for-command-execution}

I comandi Xec sono compatibili con `await`. Usa il motore di esecuzione per la gestione della proprietà dei processi e le API standard delle promise per coordinarne i risultati.

## Esecuzione sequenziale vs parallela {#sequential-vs-parallel-execution}

### Esecuzione sequenziale {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Esecuzione parallela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Esecuzione mista sequenziale e parallela {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Pattern di controllo delle promise {#promise-control-patterns}

### Promise.allSettled per un'esecuzione resiliente {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Questo attende ogni operazione inviata. Con `.nothrow()`, ispeziona anche `result.ok` perché una promise soddisfatta può contenere un codice di uscita di errore.

### Promise.race per i timeout {#promiserace-for-timeouts}

Assegna al comando la sua scadenza tramite `.timeout()`. Un timer messo in race contro un comando risolve o rigetta soltanto la promise esterna e lascia il comando in esecuzione.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any per server di fallback {#promiseany-for-fallback-servers}

Un'operazione di lettura può interrogare endpoint ridondanti. Annulla e attendi i tentativi rimanenti dopo il primo risultato riuscito. Usa questo pattern solo quando le richieste possono essere eseguite in sicurezza in modo concorrente.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Controllo della concorrenza {#concurrency-control}

### Parallelismo limitato {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Elaborazione in batch {#batch-processing}

Usa `maxConcurrent` per una coda di lavoro continua. Una barriera di batch è utile quando il gruppo successivo dipende dal risultato completo del gruppo corrente. Attendi con `await` e ispeziona quel risultato prima di inviare un altro gruppo.

## Iteratori e generatori asincroni {#async-iterators-and-generators}

### Generatore asincrono per risultati in streaming {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Iteratore asincrono per aggiornamenti di avanzamento {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

L'iteratore emette righe di output complete. Le eccezioni provenienti dal comando continuano a propagarsi al consumer.

## Pattern asincroni basati su eventi {#event-driven-async-patterns}

### Event Emitter per operazioni lunghe {#event-emitter-for-long-operations}

Pipeline fornisce eventi tipizzati di avvio, output e completamento. Usa il suo observer per l'avanzamento dei task. Se un observer fallisce, Pipeline annulla l'esecuzione e la rigetta.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Gestione delle code {#queue-management}

### Coda con priorità {#priority-queue}

Per un elenco finito di job, ordina le descrizioni dei comandi per priorità prima di inviarle a `$.parallel`. Lo scheduler preserva l'ordine di invio entro il limite di concorrenza. Riprioritizzare lavori già in esecuzione richiede una pianificazione specifica dell'applicazione.

## Pattern di coordinamento asincrono {#async-coordination-patterns}

### Semaforo per la limitazione delle risorse {#semaphore-for-resource-limiting}

Condividi uno scheduler per lavori che competono per una singola risorsa. Chiamate separate a `$.parallel` hanno limiti indipendenti. Una sezione critica tra processi può usare l'utility `withFileLock` supportata dal kernel in [Ops](../../ops/index.md).

### Sincronizzazione a barriera {#barrier-synchronization}

Uno step di Pipeline con più voci in `dependsOn` diventa eseguibile dopo che tali dipendenze sono state completate con successo. Un fallimento salta il lavoro dipendente e rimane visibile nel risultato finale.

## Pipeline asincrone {#async-pipelines}

### Pipeline Builder {#pipeline-builder}

Usa [Pipeline](../../ops/pipeline.md) per grafi di comandi e [Workflow](../../ops/workflow.md) per task che passano dati applicativi tipizzati. Entrambi validano le dipendenze prima dell'esecuzione. Le callback delle funzioni devono rispettare il proprio segnale di annullamento.

## Elaborazione asincrona degli stream {#async-stream-processing}

### Transform stream per l'output dei comandi {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

L'adapter locale rispetta la backpressure scrivibile e il completamento. Vedi [streaming](./streaming.md) per le trasformazioni per riga e l'annullamento.

## Esempio completo di workflow asincrono {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
