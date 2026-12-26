---
title: "Concetti fondamentali"
description: "Comprendi comandi, target, esiti e confini di orchestrazione"
slug: "/it/docs/introduction/core-concepts"
locale: "it"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Concetti fondamentali {#core-concepts}

Quattro concetti collegano gli strati di Xec: un contesto di esecuzione sceglie un target, un
comando descrive il lavoro, un risultato descrive l'esito osservato e un workflow
decide cosa fare dopo.

## Contesti di esecuzione e comandi {#execution-engine}

`$` da `@xec-sh/core` è il contesto di esecuzione predefinito. Invocarlo come template
etichettato restituisce una `ProcessPromise`; attenderla con `await` esegue il comando e produce
un risultato di esecuzione.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

I valori interpolati vengono sottoposti a escape per la shell selezionata. Mantieni attendibile il comando
letterale. L'escaping non può autorizzare un'operazione, validare un percorso o impedire a un valore
di diventare un'opzione del programma di destinazione; usa il delimitatore `--` del programma dove
opportuno.

Metodi come `.cd()`, `.env()` e `.timeout()` configurano l'esecuzione. Non
installano strumenti né copiano file su una macchina remota.

## Target e adapter {#targets}

Un adapter implementa l'esecuzione per un singolo ambiente:

| Target | Dove viene eseguito il comando | Prerequisiti |
| --- | --- | --- |
| Local | L'host della CLI o dell'applicazione | Eseguibile e permessi locali adeguati |
| SSH | Un host remoto | Connessione, credenziali e verifica della host-key |
| Docker | Dentro un container esistente o effimero richiesto esplicitamente | Daemon/CLI Docker e container o immagine |
| Kubernetes | Dentro un pod | `kubectl`, contesto del cluster e permessi sul pod |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH usa `username` nell'API programmatica. Le definizioni degli host YAML usano `user`.
Un nome di container Docker non è un host Docker, e un nome di pod Kubernetes non è un
contesto di cluster. Comandi e percorsi del filesystem appartengono al target selezionato.

## Configurazione del progetto {#configuration-system}

La configurazione assegna a target e task nomi stabili di progetto:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Esegui `xec run runtime-version`, oppure seleziona il profilo con
`XEC_PROFILE=staging xec run runtime-version` in una shell POSIX. I profili uniscono la
configurazione; non costituiscono ambiti di permessi separati.

I valori predefiniti di esecuzione appartengono a `targets.defaults`, non a una chiave di primo livello
`defaults`. Consulta il [riferimento della configurazione](../configuration/config-file.md) per la
precedenza e il [riferimento dei task](../configuration/tasks/overview.md) per le
limitazioni pubblicate dell'esecutore.

## Risultati ed errori {#error-handling}

Un comando riuscito fornisce `stdout`, `stderr`, `exitCode` e `ok`. I comandi
normalmente generano un rigetto in caso di errore. Per ispezionare un'uscita attesa con codice diverso da zero:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` restituisce `stdout` senza spazi iniziali/finali; `.json()` esegue il parsing di `stdout` come JSON. Usa il
risultato completo quando gli spazi bianchi o `stderr` separato sono rilevanti.

Un timeout locale o una connessione di rete chiusa non dimostra se un
effetto remoto sia stato completato. Tratta tale incertezza separatamente da un errore noto del
comando. Ripetere un'osservazione in sola lettura e ripetere una migrazione del database sono
policy diverse.

Anche l'API dei task segnala un valore esplicito di successo:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Qui `check` deve essere definito dal progetto. Attendere `tasks.run()` da solo non
garantisce il successo: gli errori di esecuzione possono essere restituiti all'interno del risultato.

## Sequenze, stream e concorrenza {#parallel-execution}

Espressioni `await` separate stabiliscono l'ordine:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Una pipe collega l'output all'input di un altro comando; non è un arco di dipendenza
per comandi di build non correlati. Usa una concorrenza limitata per lavori indipendenti:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Per streaming, limiti di output e backpressure, consulta la
[guida al motore di esecuzione](../core/execution-engine/overview.md). L'output in streaming
non implica che ogni limite di buffering sia disabilitato.

## Titolarità delle risorse {#connection-pooling}

Riutilizza un motore configurato per tutta la durata dell'operazione che possiede. Chiudi le sue connessioni
e risorse in `finally` quando l'operazione termina. Non dismettere un motore
condiviso da un helper mentre chiamanti non correlati lo stanno ancora utilizzando.

L'annullamento deve completare la pulizia propria dell'operazione. Preserva un fallimento o un
esito sconosciuto quando la pulizia non può essere confermata; un client annullato non è
prova che un comando remoto si sia fermato.

## Scegliere lo strato del workflow {#architecture-overview}

- **Core** integra l'esecuzione dei comandi in un'applicazione esistente.
- **Script** esprimono flusso di dati, validazione e pulizia con TypeScript.
- **Task YAML** assegnano un nome a comandi di progetto diretti e step ordinati/paralleli.
- **Comandi dinamici** espongono una CLI di progetto con argomenti, opzioni e aiuto.
- **Pipeline, workflow e rilasci Ops** governano i rispettivi contratti di orchestrazione.
- **Kit** fornisce l'interfaccia terminale condivisa.

I globali iniettati dalla CLI sono comodità per gli script eseguiti tramite Xec. Non sono
globali ambientali in un programma che importa semplicemente Core. Anche l'interpolazione dei task YAML
è distinta dall'escaping degli argomenti nei template etichettati.

## Vedi anche {#see-also}

- [Architettura](./architecture.md): implementazione e responsabilità dei pacchetti.
- [Quando usare Xec](./when-to-use.md): scelta di un entry point.
- [Script portabili](./portable-scripts.md): confini di runtime e shell.
- [Task](../configuration/tasks/overview.md): comportamento supportato nella versione 0.13.0.
