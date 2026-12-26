---
sidebar_label: "Concetto"
title: "Concetto di Adapter"
description: "Esecuzione, ciclo di vita e risultati condivisi tra gli ambienti Xec"
slug: "/it/docs/core/execution-engine/adapters/concept"
locale: "it"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Concetto di Adapter {#adapter-concept}

Un adapter collega l'execution engine a un ambiente. I comandi mantengono un
contratto comune per risultati, annullamento e diagnostica, mentre ogni adapter gestisce il
trasporto e il ciclo di vita dei processi richiesti dal proprio target.

## Architettura del sistema di adapter {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Classe BaseAdapter {#base-adapter-class}

`BaseAdapter` è l'implementazione interna condivisa dagli adapter concreti.
Unisce i valori predefiniti del comando, crea i risultati, maschera i dati diagnostici e fornisce
la gestione degli stream. Il pacchetto pubblico esporta l'engine e le classi degli adapter
concreti. Configura l'engine per l'esecuzione normale dei comandi.

### Configurazione dell'adapter {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Ciclo di vita dell'esecuzione {#execution-lifecycle}

### 1. Selezione dell'adapter {#1-adapter-selection}

Seleziona l'ambiente tramite la relativa API target o le opzioni tipizzate dell'adapter
del comando. Un normale comando `$` usa l'adapter locale.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Preparazione del comando {#2-command-preparation}

I valori specifici del comando sovrascrivono quelli predefiniti. I metodi di configurazione restituiscono un target
con le impostazioni richieste e mantengono le risorse condivise dell'adapter.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Esecuzione {#3-execution}

L'engine invoca l'adapter selezionato con il comando, gli argomenti e le
opzioni di esecuzione. Per un eseguibile locale, `shell: false` preserva gli argomenti
come valori separati.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Elaborazione del risultato {#4-result-processing}

Ogni comando completato restituisce `ExecutionResult`. La sua proprietà `ok` tiene conto
sia del codice di uscita sia del segnale di terminazione.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Tipi di adapter {#adapter-types}

### LocalAdapter {#localadapter}

L'adapter locale gestisce il processo del sistema operativo e i suoi stream standard.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

I target SSH supportano il riutilizzo delle connessioni, identità host verificate, trasferimenti e
tunnel. Un'applicazione dovrebbe associare le credenziali e la policy di verifica dell'host al
proprio target configurato.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Un target container esegue i comandi all'interno di un container esistente. L'API fluente
Docker espone inoltre operazioni per il ciclo di vita dei servizi e la build delle immagini.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Fissa il contesto del cluster e il namespace insieme al pod. Le operazioni sul pod condividono tale
target tra comandi, log, copia di file e port forwarding.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Docker remoto (tramite composizione SSH) {#remote-docker-via-ssh-composition}

Esegui comandi Docker sull'host remoto tramite il relativo target SSH.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Capacità comuni degli adapter {#common-adapter-capabilities}

### Elaborazione degli stream {#stream-processing}

Collega le callback di output prima di avviare il comando. La promise rimane
attendibile con `await` e preserva il risultato finale dell'esecuzione.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Mascheramento dei dati sensibili {#sensitive-data-masking}

Registra le credenziali che possono comparire in output non etichettati. Il confine condiviso
utilizza i valori registrati e i pattern di credenziali riconosciuti nei dati diagnostici.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Gestione dei timeout {#timeout-handling}

L'adapter gestisce la scadenza del comando, l'annullamento e la segnalazione della terminazione.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Eventi dell'adapter {#adapter-events}

Iscriviti agli eventi tipizzati sull'engine.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Creazione di un adapter personalizzato {#creating-your-own-adapter}

Il metodo pubblico `registerAdapter` accetta il contratto dell'adapter dell'engine.
`BaseAdapter` rimane attualmente interno, quindi le implementazioni di terze parti necessitano di un
contratto di estensione pubblico prima di poterne ereditare il comportamento protetto.
Per un target dotato di client a riga di comando, usa il percorso di esecuzione locale o SSH
esistente. I nuovi adapter interni al pacchetto devono preservare annullamento, risultati esatti dei comandi,
mascheramento delle credenziali e pulizia delle risorse possedute tramite l'implementazione comune.

## Gestione delle risorse {#resource-management}

### Pool di connessioni {#connection-pools}

Un adapter SSH gestisce il proprio pool. I comandi indirizzati a impostazioni compatibili di host, account e
credenziali riutilizzano tale pool. Configurane i limiti alla creazione dell'engine.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Inizializzazione lazy {#lazy-initialization}

La creazione di un contesto target descrive la destinazione di un'operazione. La sua connessione
viene acquisita quando parte un comando o un'operazione sul target. Attendi tutto il lavoro e poi
chiudi con `dispose` l'engine proprietario affinché le sue risorse di trasporto possano chiudersi.

## Gestione degli errori {#error-handling}

### Tipi di errore {#error-types}

Usa le classi di errore esportate e `ExecutionError.kind` nelle decisioni di ripristino.
Un'operazione remota può avere un esito sconosciuto quando una connessione si interrompe dopo
l'inizio dell'esecuzione.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Strategie di gestione {#handling-strategies}

I comandi di verifica della disponibilità in sola lettura possono usare l'API condivisa di retry con limiti definiti. Verifica
l'esito persistente di un'operazione che modifica lo stato prima di decidere un nuovo tentativo.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Prestazioni {#performance}

### Metriche dell'adapter {#adapter-metrics}

Raccogli le misurazioni dei comandi dagli eventi dell'engine e le misurazioni del pool dall'evento
delle metriche SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Ottimizzazioni {#optimizations}

Riutilizza l'engine, limita il parallelismo in base alle risorse disponibili e mantieni l'output
entro il limite di buffer dichiarato. Memorizza nella cache solo osservazioni il cui riutilizzo sia valido
rispetto ai requisiti di stato e aggiornamento dell'applicazione.

## Conclusione {#conclusion}

Il contratto comune di esecuzione permette alle applicazioni di selezionare il proprio ambiente mantenendo
risultati tipizzati, controllo del ciclo di vita e diagnostica. Componi le operazioni
attraverso quel contratto e mantieni la logica di ripristino specifica dell'applicazione al confine
dell'applicazione stessa.
