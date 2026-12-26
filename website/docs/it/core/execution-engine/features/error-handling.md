---
title: "Gestione degli errori"
description: "Tipi di errore, spiegazione dei codici di uscita e classificazione dei fallimenti"
slug: "/it/docs/core/execution-engine/features/error-handling"
locale: "it"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Gestione degli errori {#error-handling}

Usa i risultati dei comandi completati per le decisioni basate sul codice di uscita ed errori classificati per i
fallimenti che hanno impedito un risultato affidabile. Ripetere un'operazione è una decisione separata:
una risposta persa non dimostra che l'effetto remoto sia fallito.

## Panoramica {#overview}

La gestione degli errori (`packages/core/src/core/error.ts`) fornisce:

- **Pattern Result** per la gestione esplicita degli errori
- **Una classificazione stabile dei fallimenti** (`kind`) per diramazioni programmatiche indipendenti dalla formulazione dei messaggi
- **Logica di retry automatico** con backoff esponenziale
- **Preservazione del contesto dell'errore** tra adattatori
- **Strategie di degradazione controllata**
- **Registrazione basata su eventi** e ripristino

## Pattern Result {#result-pattern}

### Utilizzo di base {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Definizione del tipo Result {#result-type-definition}

Importa `ExecutionResult` da `@xec-sh/core`. I suoi campi `ok`, `exitCode`, `signal` e `cause` descrivono il completamento. `stdout`, `stderr`, `stdall` e `buffer()` espongono l'output acquisito. I metadati includono `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` e `container`. `throwIfFailed()` converte un risultato completato non riuscito in un `CommandError`.

In Xec 0.13.0, `.nothrow()` modifica solo la gestione di
un risultato completato non riuscito. Gli errori di risoluzione dell'input, autenticazione, spawn,
cancellazione ed esito sconosciuto restano rigetti, anche attraverso `.text()` e
`.cache()`. I tentativi rigettati o incerti non vengono memorizzati nella cache come risultati completati;
i risultati completati con codice diverso da zero possono essere memorizzati nella cache quando `.nothrow()` è esplicito. Un adattatore
può segnalare la terminazione confermata dopo cancellazione come risultato con il relativo segnale
o evidenza `aborted`. Deve accertare tale stato terminale anziché derivarlo
da un errore intercettato.

La versione pubblicata 0.12.0 presenta un difetto che può convertire tali fallimenti in un codice di uscita
sintetico 1 sotto `.nothrow()`. Non trattare tale valore sintetico come prova di
completamento remoto o come autorizzazione a riprovare; usa il percorso con eccezioni fino a quando non
adotti la release corretta.

## Classi di errore {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` e `MaxBufferExceededError` estendono `ExecutionError`. Il campo `code` identifica il tipo di errore, `kind` classifica il fallimento e `details` contiene il contesto specifico dell'adattatore.

`RetryError` estende `Error` e registra i risultati dei tentativi. Usa le classi pubbliche per i controlli `instanceof`.

### Gestione di errori specifici {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Perché un fallimento si è verificato {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Le classificazioni sono `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` e `unknown`. `recoverable` identifica i fallimenti di connessione per i quali un nuovo trasporto potrebbe riuscire. Le applicazioni devono stabilire separatamente se ripetere un'operazione sia sicuro.

## Logica di retry {#retry-logic}

### Retry automatici {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

L'esaurimento di tutti i tentativi genera `RetryError`, che contiene `attempts`,
`lastResult` e tutti i `results` intermedi:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Le stesse opzioni sono disponibili in catena, applicate a ogni comando eseguito
tramite il motore derivato: utile quando non vuoi avvolgere ogni singola chiamata in
`retry(() => ...)`:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Retry condizionali {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Questo esempio riprova una sonda di integrità in sola lettura per determinati fallimenti di connessione di curl. Un errore di trasporto al di fuori di `CommandError` si propaga immediatamente.

### Backoff {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` produce un ritardo costante. `maxRetries` esclude il tentativo iniziale. Le stesse opzioni di base sono disponibili tramite `$.retry(options)`.

## Contesto dell'errore {#error-context}

### Lettura del contesto da un risultato o da un errore {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Tutto ciò che un `ExecutionError` conosce sul fallimento è in `.details`:
la sua struttura dipende dalla classe. `CommandError.details` contiene `exitCode`,
`signal`, `stdout`, `stderr`, `duration` e `callSite`;
`ConnectionError.details` contiene `host` e `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Aggiunta di contesto personalizzato {#adding-custom-context}

Non esiste un modo integrato per allegare contesto personalizzato arbitrario (il nome di un
deployment, una versione di un servizio) a un errore generato. Usa invece la catena standard `cause`:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Ripristino dagli errori {#error-recovery}

### Catene di fallback {#fallback-chains}

Definisci target alternativi solo per letture la cui coerenza dei dati consente la sostituzione. Un deployment o una migrazione fallita richiede l'ispezione del target originale. Preserva l'errore originale quando segnali l'operazione non disponibile. Xec espone la classificazione del fallimento affinché l'applicazione possa prendere questa decisione.

### Pattern Circuit Breaker {#circuit-breaker-pattern}

Un circuit breaker appartiene alla policy di servizio del chiamante. Definisci esplicitamente soglia di fallimento, cooldown, sonda di ripristino in sola lettura e stato condiviso quando un flusso di lavoro ne ha bisogno. Xec espone fallimenti classificati ed eventi di esecuzione per tale policy. Il relativo pool di connessioni SSH gestisce in modo indipendente il riutilizzo del trasporto.

## Gestione dei timeout {#timeout-handling}

### Timeout dei comandi {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` accetta una durata e un segnale facoltativo: non esiste un'opzione separata
di periodo di grazia per forzare la terminazione dopo che quel segnale non riesce ad arrestare il
processo.

Un timeout locale confermato può produrre `TimeoutError`. Dopo l'invio remoto,
una scadenza può invece produrre `ExecutionOutcomeUnknownError` perché non è stato
confermato alcun completamento. Gestisci sia `timeout` sia `outcome-unknown`
in base alle rispettive evidenze; ispezionare solo `timeout` tralascia le operazioni remote
incerte. Un timeout o la chiusura del canale da soli non dimostrano la terminazione remota.

### Timeout a cascata {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Validazione e asserzioni {#validation-and-assertions}

### Validazione dell'input {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Valida l'operazione e i relativi argomenti prima dell'esecuzione. L'interpolazione nei template esegue l'escape dei valori degli argomenti. Controllare una stringa di comando per poche sottostringhe vietate non può garantire che l'intero programma shell sia sicuro.

### Asserzioni sull'output {#output-assertions}

Non esiste un `.assert()` integrato su `ProcessPromise`: verifica direttamente il risultato:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Aggregazione degli errori {#error-aggregation}

### Gestione parallela degli errori {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Riepiloghi degli errori {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Logging e debug {#logging-and-debugging}

### Registrazione degli errori {#error-logging}

`command:complete` segnala i risultati restituiti dall'adattatore. Un'uscita completata diversa da zero
con `.nothrow()` raggiunge quindi tale evento. Con la policy predefinita che genera eccezioni,
la stessa uscita diventa un `CommandError` e raggiunge `command:error`,
insieme agli errori di trasporto ed esecuzione. Mantieni gli observer dei risultati e dei rigetti
coerenti con la policy usata dal comando:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Telemetria degli errori {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Best practice {#best-practices}

### Cosa fare ✅ {#dos-}

Classifica il fallimento effettivo, preserva la causa, limita tentativi e scadenze e verifica lo stato dopo un esito remoto sconosciuto. Mantieni distinguibili nella diagnostica errori di autenticazione, fallimenti di autorizzazione e uscite completate diverse da zero.

### Cosa evitare ❌ {#donts-}

Evita di ripetere effetti collaterali solo perché una connessione è recuperabile, di ignorare risultati falliti o di cambiare target dopo una mutazione incerta. Segnala l'operazione e il target insieme all'errore originale.

## Dettagli di implementazione {#implementation-details}

La gestione degli errori è implementata in:
- `packages/core/src/types/result.ts` - definizione del tipo `ExecutionResult`
- `packages/core/src/core/result.ts` - implementazione di `ExecutionResult`
- `packages/core/src/core/error.ts` - classi di errore e `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - classificazione `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` - implementazione della logica di retry

## Vedi anche {#see-also}

- [API di esecuzione](/it/docs/core/execution-engine/api/execution-api)
- [Pool di connessioni](/it/docs/core/execution-engine/features/connection-pooling)
- [Ottimizzazione delle prestazioni](/it/docs/core/execution-engine/performance/optimization)
- [Guida al debug](/it/docs/guides/development/debugging)
