---
title: "Architettura"
description: "Architettura tecnica e progettazione di Xec"
slug: "/it/docs/introduction/architecture"
locale: "it"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Architettura {#architecture}

## Panoramica del sistema {#system-overview}

Xec offre tre punti di ingresso per lo stesso modello di esecuzione: la CLI per le operazioni dirette, gli script TypeScript e le chiamate di libreria per il controllo programmatico, e i task di progetto per i flussi di lavoro ripetibili. Core gestisce l'esecuzione dei comandi; Ops gestisce la composizione delle operazioni. La CLI aggiunge il parsing, la configurazione e l'interazione senza creare un motore di esecuzione separato.

Questa pagina descrive l'architettura del repository. Le versioni installate espongono esclusivamente le proprie API pubblicate; una modifica ai sorgenti non ancora rilasciata non diventa disponibile solo perché la sua documentazione è stata aggiornata. [Quando usare Xec](./when-to-use.md) spiega la scelta tra i vari punti di ingresso e i relativi confini.

## Struttura del monorepo {#monorepo-structure}

I comandi Xec pubblicati gestiscono il flusso di lavoro del repository; Turborepo gestisce il grafo di build del workspace e la cache:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Applicazione CLI (@xec-sh/cli) — wrapper leggero
- `packages/`
  - `core/` — Motore di esecuzione shell (@xec-sh/core)
  - `ssh/` — Protocollo SSH, trust e gestione delle connessioni (@xec-sh/ssh)
  - `ops/` — Libreria per operazioni DevOps (@xec-sh/ops)
  - `kit/` — Componenti TUI/CLI (@xec-sh/kit)
  - `loader/` — Caricamento script e moduli (@xec-sh/loader)
  - `testing/` — Utilità di test condivise (@xec-sh/testing)
- `.xec/`
  - `commands/` — Comandi nativi di progetto e relativi schemi degli argomenti
  - `lib/` — Implementazione condivisa dei comandi del repository
  - `config.yaml` — Flussi di lavoro del progetto
- `website/` — Sito di documentazione Lumen + Prism
- `turbo.json` — Grafo dei task e cache del workspace
:::
### Dipendenze tra pacchetti {#package-dependencies}

Le frecce puntano da ciascun pacchetto ai pacchetti che importa a runtime. `@xec-sh/testing` non è mostrato: non dipende da altri pacchetti Xec e viene utilizzato dalle suite Vitest tramite il runner richiesto come peer dependency.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Componenti principali {#core-components}

### 1. Motore di esecuzione {#1-execution-engine}

Il motore di esecuzione (`packages/core/src/core/execution-engine.ts`) è il componente centrale che:

- Analizza i template dei comandi
- Seleziona gli adapter appropriati
- Gestisce il ciclo di vita dell'esecuzione
- Gestisce streaming e buffering
- Fornisce la gestione degli errori

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Sistema di adapter {#2-adapter-system}

Gli adapter (`packages/core/src/adapters/`) forniscono implementazioni specifiche per ciascun ambiente:

#### Interfaccia BaseAdapter {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Implementazioni degli adapter {#adapter-implementations}

- **LocalAdapter**: Esecuzione di processi nativi
- **SSHAdapter**: Esecuzione remota tramite SSH
- **DockerAdapter**: Esecuzione in container tramite Docker API
- **KubernetesAdapter**: Esecuzione in pod tramite kubectl

### 3. Command Builder {#3-command-builder}

L'engine analizza i tagged template, esegue l'escaping dei valori interpolati e passa un `Command` all'adapter selezionato. La sintassi shell nelle stringhe rimane esplicita; i valori non vengono trattati come programmi shell:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Gestione delle connessioni {#4-connection-management}

#### Pool di connessioni {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Pool di connessioni SSH {#ssh-connection-pool}

Nell'architettura pubblicata 0.13.0, `@xec-sh/ssh` è proprietario di questo pool. Core gestisce le policy dei comandi e la mappatura dei risultati, senza un secondo registro delle connessioni. Vedi [connessioni e guasti](../ssh/connections.md).

- Mantiene connessioni SSH persistenti
- Dimensione del pool e timeout di inattività configurabili
- Le connessioni interrotte vengono scartate; gli esiti remoti incerti non vengono rieseguiti silenziosamente
- Controlli sullo stato delle connessioni (health check)

### 5. Livello CLI {#5-cli-layer}

La CLI (`apps/xec/src/`) fornisce:

- Parsing e instradamento dei comandi
- Caricamento della configurazione
- Esecuzione degli script
- Gestione dei task
- Funzionalità interattive

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Flusso dei dati {#data-flow}

### Flusso di esecuzione dei comandi {#command-execution-flow}

Un comando attraversa la CLI e l'engine fino all'adapter selezionato, e il risultato percorre il cammino inverso:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Caricamento della configurazione {#configuration-loading}

La configurazione viene unita da tre fonti prima che inizi l'esecuzione:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Elaborazione dei template literal {#template-literal-processing}

### Fase di parsing {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Fase di compilazione {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Architettura degli errori {#error-architecture}

### Gerarchia degli errori {#error-hierarchy}

I fallimenti di esecuzione utilizzano le classi di errore esportate in `packages/core/src/core/error.ts`. Gli errori di input e applicativi possono essere anche normali errori JavaScript. Usa le classi reali e i campi stabili `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Flusso degli errori {#error-flow}

Un'esecuzione non riuscita emerge come la sottoclasse corrispondente a ciò che è andato storto:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Ottimizzazioni delle prestazioni {#performance-optimizations}

### 1. Pooling delle connessioni {#1-connection-pooling}

- **SSH**: Riutilizzo delle connessioni SSH tra comandi diversi
- **Docker**: Mantenimento delle connessioni al client Docker
- **Kubernetes**: Mantenimento esplicito del contesto e del kubeconfig selezionati per ogni operazione

### 2. Caricamento lazy {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Elaborazione in streaming {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Esecuzione parallela {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Architettura di sicurezza {#security-architecture}

### 1. Sanitizzazione degli input {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Gestione dei segreti {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Modello dei permessi {#3-permission-model}

Xec viene eseguito con i privilegi del proprio processo locale e dell'identità remota configurata. Non è una sandbox a livello di sistema operativo. Usa identità di servizio e credenziali di destinazione con privilegi minimi e abilita solo gli adapter e le operazioni richiesti dalla tua applicazione. L'escaping dei comandi e la redazione dei dati diagnostici non sostituiscono l'autorizzazione.

## Punti di estensione {#extension-points}

### 1. Adapter personalizzati {#1-custom-adapters}

Le implementazioni degli adapter seguono il contratto interno `BaseAdapter` e il registro dell'engine. Si tratta di un contributo a Core, non di un'API pubblica separata per plugin. La [guida allo sviluppo degli adapter](../core/execution-engine/adapters/concept.md) descrive validazione, streaming, errori e dismissione delle risorse. Non copiare un'interfaccia abbreviata dalla documentazione in un meccanismo di esecuzione separato.

### 2. Hook dei comandi {#2-command-hooks}

Usa gli hook e i tipi di evento dichiarati dall'engine per l'osservazione. Mantieni la telemetria separata dall'input eseguibile e preserva la propagazione degli errori e l'annullamento. Il [riferimento di execution-engine](../api/execution-engine.md) documenta la superficie pubblica.

### 3. Sistema di plugin {#3-plugin-system}

La CLI individua i comandi di progetto da `.xec/commands`; le librerie si compongono tramite normali import e funzioni. Non esiste un contratto pubblico separato `Plugin.install(xec)`. Vedi [creazione dei comandi](../commands/custom/creating-commands.md).

## Architettura di testing {#testing-architecture}

### Unit testing {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Integration testing {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Utilità di test {#test-utilities}

`@xec-sh/testing` fornisce fixture SSH/Docker nominate, un gestore di cluster Kind, l'individuazione dei binari e la validazione dei nomi di shell. Richiede il runner Vitest dichiarato; gli skip delle fixture devono rimanere visibili nei risultati dei test.

## Sistema di build {#build-system}

### Pipeline Turborepo {#turborepo-pipeline}

Il repository utilizza la CLI Xec pubblicata e fissata nella configurazione per eseguire i task di progetto da `.xec/config.yaml`. Xec gestisce il flusso di lavoro e la policy di rilascio; Turbo gestisce il grafo delle dipendenze del workspace, l'ordine di build e la cache dei task. `pnpm build` invoca `xec run build`, che esegue `turbo run build --filter=@xec-sh/cli`. Questo seleziona la CLI e le build dei suoi prerequisiti. `pnpm build:full` compila tutti i workspace.

Le build dipendono dalle build delle rispettive dipendenze nel workspace. I controlli dei tipi attendono le dichiarazioni pubbliche generate e poi riutilizzano la cache dei task di Turbo. La configurazione TypeScript condivisa e i launcher del compilatore sono input globali espliciti della cache: modificare il modo in cui un pacchetto compila invalida i risultati in cache interessati. I comandi del repository hanno un controllo dei tipi separato in `.xec/tsconfig.json` e vengono analizzati dal linter insieme ai sorgenti dei pacchetti.

Ogni script di pacchetto richiama il driver pubblicato dalla root del repository: ad esempio `pnpm --dir ../.. run package:build packages/core`. Lo script di root usa Node per eseguire direttamente la CLI Xec fissata, anche all'interno di uno snapshot di rilascio isolato con dipendenze appena installate. La pipeline comune di Ops valida la configurazione del compilatore, emette in una directory gemella privata di `dist`, opzionalmente impacchetta Kit con Bun e verifica l'output prima di sostituire `dist`. Preserva i percorsi dei source map ed esclude i file di cache del compilatore dall'artefatto. `xec package clean` rimuove soltanto la directory `dist` generata per quel pacchetto. Entrambe le operazioni acquisiscono lo stesso lock per singolo pacchetto della preparazione del rilascio.

I fallimenti di compilazione lasciano intatto l'artefatto precedente. Un'installazione fallita lo ripristina quando il filesystem conferma tale ripristino; un ripristino fallito mantiene la vecchia directory, la nuova directory e il lock di proprietà per l'ispezione. Questa pubblicazione a doppia rinomina non è una transazione crash-atomic sul filesystem: la terminazione improvvisa del processo tra le due rinomine richiede la riconciliazione di quei percorsi esatti. Gli errori durante la pulizia preservano il fallimento originale anziché mascherarlo.

Un hit nella cache di Turbo è un risultato riutilizzabile del task, non un'accettazione per il rilascio. L'API di rilascio verifica separatamente l'identità dei sorgenti, i byte dell'archivio e i contratti per i consumer prima della pubblicazione. I controlli di integrazione nativi richiedono comunque il proprio runtime effettivo e fixture esterne. Non possono essere sostituiti da un risultato unitario memorizzato in cache in precedenza.

### Configurazione TypeScript {#typescript-configuration}

Le build e i controlli dei tipi utilizzano **TypeScript 7** tramite l'alias dichiarato `@typescript/native`. Il suo eseguibile `tsc` è selezionato dagli script dei pacchetti e dal launcher condiviso del compilatore. L'import `typescript` è associato separatamente alla JavaScript Compiler API di TypeScript 6 per gli strumenti che ispezionano gli AST dei sorgenti; non seleziona il compilatore di build.

Il file `tsconfig.json` nella root fornisce controlli rigorosi e semantica dei moduli `NodeNext`. Le configurazioni dei pacchetti dichiarano i propri confini tra sorgenti e output. L'emissione JavaScript e la generazione delle dichiarazioni fanno parte della build del pacchetto; `typecheck` usa `--noEmit`. Le versioni esatte installate provengono dal lockfile bloccato.

Cambiare orchestratore non rende più veloce il compilatore. Valuta la velocità di build end-to-end con gli stessi sorgenti, compilatore, macchina e stato della cache, includendo i casi di build senza modifiche e di modifica a un singolo pacchetto. Mantieni esplicito il proprietario del grafo e della cache invece di aggiungere un secondo scheduler di build dentro un comando di progetto.

## Architettura di distribuzione {#deployment-architecture}

### Pubblicazione dei pacchetti {#package-publishing}

Il repository registra `workspaceRelease` da `@xec-sh/cli/release`. La sua policy specifica lo scope dei pacchetti, il repository GitHub, il registry, la CI richiesta e i controlli sugli archivi per Core, SSH e gli helper Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Un nuovo tentativo utilizza i byte sigillati e l'intervallo di note originale. Se rimane solo il ripristino su GitHub, `--github-only` verifica l'intero inventario del registry prima di scrivere il rilascio. Vedi [Rilasci verificati dei pacchetti](../ops/release.md) per prerequisiti, autenticazione e ripristino.

### Canali di distribuzione {#distribution-channels}

Il registry Omnitron distribuisce i pacchetti npm pubblici, incluso il client SSH. GitHub Releases registra il tag verificato, le note di rilascio e l'inventario dei pacchetti. La ricetta del workspace non pubblica binari autonomi, immagini Docker o formule Homebrew.

## Architettura della documentazione {#future-architecture}

### Lumen e Prism {#planned-enhancements}

Il sito web è compilato con i pacchetti pubblicati Lumen e Prism fissati in `website/package.json`. Lumen gestisce la compilazione Markdown, l'evidenziazione del codice, i controlli dei link nel corpus, l'indicizzazione della ricerca e l'idratazione selettiva React. Prism fornisce il tema condiviso, i controlli e le primitive di interazione accessibili.

Xec esegue la build del sito e verifica il contratto pubblico di rotte e ancore. Gli esempi della homepage provengono da un unico inventario sorgente, condiviso tra rendering lato server, schede interattive, azioni di copia e controllo del compilatore sulla documentazione. Il comando nativo `xec docs check` compila gli esempi rispetto agli export pubblici del workspace già compilati; non li esegue né sostituisce stub di API. I test nel browser verificano le pagine generate. [Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) descrive i controlli mirati e la distinzione tra il driver pubblicato e le dichiarazioni candidate nel workspace.

Le dipendenze tra task, le pipeline e l'orchestrazione dei flussi di lavoro sono funzionalità esistenti di [Ops](../ops/index.md); il sito web non implementa un motore di task separato.

## Responsabilità architetturali {#summary}

Mantieni ogni garanzia presso il relativo proprietario. Core preserva la semantica di identità dell'esecuzione, risultati, stream e ciclo di vita. Ops compone tali capacità in operazioni con policy esplicite di fallimento e ripristino. La CLI espone tali operazioni a persone e agenti con validazione nativa degli argomenti. Documentazione e test devono esercitare lo stesso percorso pubblico; un successo riportato deve descrivere un esito osservato, non un'operazione saltata o non implementata.


## Vedi anche {#related-documentation}

- [Concetti base](./core-concepts.md).
- [Motore di esecuzione](../core/execution-engine/overview.md).
- [Sviluppo degli adapter](../core/execution-engine/adapters/concept.md).
- [Prestazioni e ottimizzazione](../core/execution-engine/performance/optimization.md).
