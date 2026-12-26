---
title: "Pattern di gestione degli errori"
description: "Pattern di gestione degli errori per script di produzione"
slug: "/it/docs/scripting/patterns/error-handling"
locale: "it"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Pattern di gestione degli errori {#error-handling-patterns}

Una gestione robusta degli errori è fondamentale per gli script di produzione. Questa guida illustra pattern completi per la gestione degli errori negli script Xec, dal try-catch di base fino a strategie avanzate di ripristino.

## Gestione di base degli errori {#basic-error-handling}

### Pattern Try-Catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Comandi che non lanciano eccezioni {#non-throwing-commands}

Usa `.nothrow()` per evitare eccezioni e gestire gli errori manualmente:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` è `true` solo quando il comando è terminato con zero e non è stato ucciso da
un segnale; quando è `false`, `result.cause` fornisce il motivo sintetico
(`exitCode: 1` o `signal: SIGTERM`).

## Pattern di ripristino dagli errori {#error-recovery-patterns}

### Retry con backoff esponenziale {#retry-with-exponential-backoff}

Crea un nuovo comando all'interno di ogni tentativo. Riprova operazioni i cui effetti possono essere ripetuti in sicurezza.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Un errore di trasporto dopo una mutazione può lasciare un esito sconosciuto. Verifica lo stato risultante prima di ripetere tale mutazione.

### Pattern Circuit Breaker {#circuit-breaker-pattern}

Un chiamante a lunga durata può smettere di accettare lavoro dopo ripetuti errori e sondare il ripristino dopo un periodo di cooldown. Mantieni quello stato nel servizio proprietario e registra il target interessato. Xec fornisce esecuzione e annullamento per i comandi ammessi. Uno script di breve durata può fermarsi al primo prerequisito fallito.

### Strategia di fallback {#fallback-strategy}

L'endpoint alternativo deve soddisfare lo stesso contratto di lettura. Preserva entrambe le cause se nessuna delle due sorgenti ha successo.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Tipi di errore strutturati {#structured-error-types}

### Classi di errore personalizzate {#custom-error-classes}

Aggiungi il contesto di dominio preservando al contempo la causa originale.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Contesto degli errori e logging {#error-context-and-logging}

### Avvolgimento contestuale degli errori {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Logging strutturato {#structured-logging}

Usa il sanitizzatore condiviso quando scrivi errori nei dati diagnostici.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Degradazione controllata {#graceful-degradation}

### Feature flag {#feature-flags}

Controlla i prerequisiti opzionali prima dell'invio. Registra nel risultato le funzionalità saltate intenzionalmente. Un prerequisito obbligatorio deve far fallire l'operazione.

### Gestione del successo parziale {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Pulizia e gestione delle risorse {#cleanup-and-resource-management}

### Blocchi Finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Pool di risorse con ripristino dagli errori {#resource-pool-with-error-recovery}

L'adapter SSH gestisce il proprio pool di connessioni. Riutilizza un engine e opzioni target stabili, poi attendi la chiusura con `dispose` quando l'applicazione proprietaria termina. Il risultato di un comando rappresenta i dati di esecuzione e non espone alcun metodo di rilascio delle risorse.

## Aggregazione degli errori {#error-aggregation}

### Raccolta di più errori {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Esempio completo di gestione degli errori {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
