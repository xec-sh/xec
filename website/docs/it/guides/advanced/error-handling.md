---
sidebar_position: 2
title: "Gestione degli errori"
description: "Classificare i fallimenti dei comandi, preservare gli esiti e verificare il ripristino"
slug: "/it/docs/guides/advanced/error-handling"
locale: "it"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Gestione degli errori {#error-handling}

## Problema {#problem}

Un comando può fallire prima dell'avvio, terminare con un errore, andare in timeout o
perdere la connessione dopo aver modificato lo stato remoto. Registra l'esito osservato
e lascia che l'applicazione decida quali operazioni possono essere ripetute in sicurezza.

La diagnostica della CLI mantiene le spiegazioni annidate `Error.cause` e i fallimenti
paralleli da `AggregateError`. L'output testuale li mostra senza richiedere la modalità
verbose; JSON e YAML includono un array `causes`. Entrambi usano la stessa mascheratura
delle credenziali. I riferimenti ciclici vengono deduplicati; un limite di 32 cause
viene segnalato esplicitamente quando ulteriori voci vengono omesse.

## Prerequisiti {#prerequisites}

- CLI di Xec e i suoi pacchetti pubblici
- Promise JavaScript e `async`/`await`
- Un controllo di integrità specifico dell'applicazione e una procedura di ripristino per
  i deployment

## Soluzione {#solution}

### Passaggio 1: Gestione di base degli errori {#step-1-basic-error-handling}

Per impostazione predefinita, Xec rifiuta le uscite diverse da zero. `CommandError` espone
il risultato del comando fallito. `ExecutionError.kind` classifica inoltre i fallimenti di
trasporto e del ciclo di vita.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Per un'uscita diversa da zero prevista, ispeziona esplicitamente un risultato.
`.nothrow()` consente comunque ai fallimenti di trasporto di generare un rifiuto.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Passaggio 2: Contesto e arricchimento degli errori {#step-2-error-context-and-enrichment}

Allega l'errore originale come `cause`. Mantieni il contesto strutturato limitato ai
campi necessari all'operatore, come un identificatore di operazione e di target.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

La causa conserva il tipo di errore di Xec e l'esito classificato. Evita di
serializzare un'intera configurazione o un intero ambiente, che può includere
credenziali.

### Passaggio 3: Gestione degli errori nell'esecuzione remota {#step-3-remote-execution-error-handling}

Usa il timeout proprio del comando e l'helper condiviso `parallel`. I risultati
preservano l'ordine di input, inclusi gli errori restituiti prima che un comando potesse
essere completato.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Un fallimento `outcome-unknown` richiede la lettura dello stato durevole
dell'applicazione remota prima di ritentare una mutazione. Un errore di connessione da
solo non può stabilire se l'operazione remota abbia avuto effetto.

### Passaggio 4: Ripristino degli errori in stile transazionale {#step-4-transaction-style-error-recovery}

Usa il meccanismo transazionale del database per le operazioni che lo supportano. I
seguenti file di migrazione PostgreSQL devono contenere SQL compatibile con le
transazioni. `ON_ERROR_STOP` fa fallire il comando in caso di errore SQL e
`--single-transaction` mantiene entrambi i file in un'unica transazione.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Le operazioni cross-service richiedono un ripristino esplicito. Definisci la versione
precedente, la relativa procedura di ripristino e un passaggio di verifica nel contratto
di deployment dell'applicazione. Preserva i fallimenti sia dell'operazione tentata sia
del ripristino. Questo wrapper accetta tali procedure dal chiamante.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Usa questo wrapper solo quando l'applicazione può determinare l'esito dell'operazione
fallita e supporta il ripristino dichiarato. Conserva il record durevole del deployment
e tutti i backup richiesti da tale procedura. Per strategie multi-target, usa l'API
condivisa di deployment. [Operazioni di deployment](../../ops/deploy.md)

### Passaggio 5: Aggregazione e segnalazione degli errori {#step-5-error-aggregation-and-reporting}

L'engine emette già eventi di comando strutturati. Iscriviti una sola volta e inoltra
solo i campi richiesti dal tuo backend di logging.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Buone pratiche {#best-practices}

- Attendi ogni operazione e la relativa pulizia prima di terminare lo script.
- Usa codici di uscita, segnali e `FailureKind` per decidere come eseguire il ripristino.
- Ritenta comandi di sola lettura o idempotenti con una politica limitata.
- Verifica lo stato ripristinato prima di registrare il ripristino come completato.
- Tieni i segreti fuori dai campi di contesto e usa il confine di oscuramento condiviso.

## Errori comuni {#common-pitfalls}

Una stringa di comando contenuta in una variabile appartiene a `$.exec(command)`.
Un'interpolazione tagged rappresenta un argomento. Costruisci comandi dinamici da un
eseguibile affidabile e separa gli argomenti ovunque possibile.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Risoluzione dei problemi {#troubleshooting}

### Problema: Ripetere ciò che l'errore dice già {#issue-restating-what-the-error-already-says}

Il messaggio di errore include il fallimento del comando e il punto di chiamata.
Ispeziona i singoli campi per prendere decisioni e stampa il messaggio per la
diagnostica.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Problema: Concorrenza manuale per un semplice fan-out {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` limita l'esecuzione e raccoglie i risultati di successo e fallimento.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Problema: Errori privi di contesto {#issue-errors-without-context}

Intercetta gli errori al punto di ingresso atteso. Un'operazione di livello superiore
rifiutata dovrebbe lasciare uno stato di uscita di errore dopo la pulizia attesa.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problema: Dettagli dell'errore persi {#issue-lost-error-details}

Usa il campo standard `cause` quando aggiungi un messaggio a livello di operazione.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Problema: Gestione dei timeout {#issue-timeout-handling}

Allega la scadenza al comando in modo che l'adattatore gestisca la terminazione e la
relativa conferma. Un timeout in una promise non correlata lascia il processo in
esecuzione.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Problema: Perdite di risorse {#issue-resource-leaks}

Rilascia l'engine di proprietà nel blocco `finally`. Chiudi le risorse ottenute dalla
sua API target, come i tunnel, nell'ambito in cui sono state create.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Guide correlate {#related-guides}

- [Debug](../development/debugging.md)
- [Testing](../automation/testing.md)
- [Sicurezza](./security.md)
