---
title: "Creazione di comandi personalizzati"
description: "Aggiungere comandi specifici del progetto nella directory .xec/commands"
slug: "/it/docs/commands/custom/creating-commands"
locale: "it"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Creazione di comandi personalizzati {#creating-custom-commands}

Usa un comando di progetto quando un'operazione richiede i propri argomenti, una validazione dedicata e una guida integrata. Inseriscilo in `.xec/commands/` e richiamalo con `xec <name>`. Usa invece un task per una sequenza configurata, oppure uno script TypeScript per un programma riutilizzabile; un comando personalizzato non richiede un secondo runner CLI.

## Struttura del comando {#command-structure}

Un file di comando esporta una funzione che riceve il programma
[Commander](https://github.com/tj/commander.js) della CLI e si registra su di esso:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

L'esportazione può chiamarsi `command`, `setup`, oppure essere l'esportazione predefinita (`default`) — il loader le accetta tutte e tre. Il nome registrato deve corrispondere al nome del file individuato (o al suo nome nidificato). TypeScript viene trasformato su richiesta; l'importazione di un comando deve limitarsi a registrarne lo schema. Inserisci gli effetti collaterali all'interno dell'azione (`action`), così l'help e il rilevamento restano sicuri. Installa `commander` come dipendenza di sviluppo per il tipo `Command` utilizzato in questi esempi.

Il loader della versione 0.13.0 preserva la directory originale per le importazioni TypeScript nidificate, incluse le importazioni eseguite successivamente da un'azione. Richiede gli hook sincroni dei moduli di Node (Node 22.15 o successivo con tale API; la CLI richiede Node 22.18). La versione npm 0.12.0 sposta invece l'entry point trasformato in `.xec/.tmp/`, quindi le importazioni relative e `import.meta.url` possono fare riferimento alla posizione errata. Questa correzione è disponibile dalla versione 0.13.0.

## Cosa può utilizzare un comando {#what-a-command-can-use}

### Variabili globali degli script — senza importazioni {#script-globals--no-imports}

Tutte le variabili globali disponibili negli script `xec run` sono disponibili anche all'interno di un comando:
`$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml` e le altre. Consulta il [Contesto di esecuzione](../../scripting/basics/execution-context.md) per l'elenco completo.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Importazioni tipizzate — anche in un progetto minimale {#typed-imports--even-in-a-bare-project}

Per avere IntelliSense e dipendenze esplicite, importa i pacchetti in modo statico.
Nella CLI Node supportata, `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` e `@xec-sh/loader` sono dipendenze integrate e vengono forniti al comando quando il progetto non li ha installati. Un progetto che *ha* installato uno di questi pacchetti — per fissare una versione — mantiene la propria copia: la risoluzione ordinaria ha sempre la precedenza. Installa i pacchetti nel progetto quando hai bisogno dei tipi nell'editor o di una versione runtime fissata. Altre importazioni di terze parti devono essere dichiarate e installate dal progetto.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Target {#targets}

Il motore gestisce l'esecuzione remota e la relativa policy di trasporto. Esegui l'anteprima prima di creare il motore o eseguire qualsiasi comando; un semplice flag non rende un'azione sicura per l'anteprima. Questo esempio in sola lettura richiede un'impronta della chiave host verificata in modo indipendente e un agente SSH:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Un deployment richiede inoltre il contratto dell'applicazione per artefatti, proprietà delle risorse (`ownership`) e ripristino (`recovery`). Caricare una directory e riavviare un processo non costituisce un deployment transazionale. Riutilizza l'API di deployment responsabile anziché incorporare un protocollo di rilascio separato nell'azione di un comando CLI.

### Configurazione del progetto {#project-configuration}

La configurazione utilizzata dal resto della CLI è a una sola importazione di distanza:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Rilevamento {#discovery}

Xec cerca i file dei comandi in:

1. `.xec/commands/` e `.xec/cli/` nella directory corrente
2. `.xec/commands/` nelle directory padre, fino a tre livelli superiori
3. Le directory presenti in `XEC_COMMANDS_PATH`, separate dal delimitatore di percorso della piattaforma (`:` su Unix, `;` su Windows nel codice sorgente attuale; npm 0.12.0 suddivide su `:`)

Vengono registrati i file con estensione `.js`, `.mjs`, `.ts`, `.tsx`; i file `.test.*`, `.spec.*` e i file che iniziano con un punto vengono ignorati. Un comando dinamico con lo stesso nome di un comando integrato lo sostituisce.

### Comandi nidificati {#nested-commands}

Le sottodirectory diventano nomi separati da due punti:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Descrizioni e alias senza esecuzione {#descriptions-and-aliases-without-execution}

`xec --help` deve stampare una riga per comando senza eseguire ogni file di comando — caricarli tutti avvierebbe una trasformazione TypeScript e tutto ciò che ogni file importa, solo per stampare una frase. Pertanto, il rilevamento *legge* il file ed estrae:

1. Il primo argomento letterale di `.description('...')`, oppure una proprietà letterale `description: '...'`
2. In mancanza, la prima riga di un commento `/** ... */` che apre il file
3. In mancanza, un commento su riga singola `// Description: ...`

Gli alias funzionano allo stesso modo: le stringhe letterali di `.alias('...')` e `.aliases([...])` vengono riconosciute prima che il file venga caricato, quindi `xec dep` trova il tuo comando `deploy`. Una descrizione o un alias *calcolati* a runtime sono invisibili finché il comando non viene effettivamente invocato — mantienili letterali.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Il comando effettivamente invocato viene sempre caricato per intero, quindi le sue opzioni e il suo `--help` sono reali.

## Errori e codici di uscita {#errors-and-exit-codes}

Un'eccezione lanciata da un'azione viene segnalata e termina con un codice di uscita diverso da zero — in CI questo è il risultato osservabile. Un comando fallito potrebbe aver già applicato delle modifiche; conserva la causa dell'errore e ispeziona la destinazione prima di riprovare:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Test dei comandi {#testing-commands}

Un file di comando è un modulo; testalo come tale:

Importa la funzione `command` esportata dal file del tuo comando reale in una suite Vitest, quindi registrala su una nuova istanza `Command` di Commander. Verifica il nome registrato, le opzioni e la descrizione, ed esegui la CLI reale per verificarne il comportamento osservabile in esecuzione. La [guida al testing dei comandi](./command-testing.md#output-capture) contiene un test completo eseguito sulla CLI installata.

End-to-end, la CLI stessa funge da harness di test:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Risoluzione dei problemi {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

Nel loader 0.13.0 non viene scritto alcun sorgente TypeScript rilocalizzato. `import.meta.url` mantiene l'URL del file originale con una query privata del grafo; usa `fileURLToPath(import.meta.url)` per ottenere il percorso oppure `new URL('./asset', import.meta.url)` per dati relativi. Ogni caricamento ottiene uno stato ESM locale indipendente; i pacchetti bare e CommonJS mantengono la cache normale di Node. La CLI mantiene il grafo durante l'azione e la pulizia, poi deregistra i propri hook. Si tratta di codice locale attendibile, non di una sandbox.

I manutentori di librerie possono usare `ModuleGraph` da `@xec-sh/loader` nella versione 0.13.0. Mantienilo attivo durante i callback differiti ed eseguine il dispose al termine. Il dispose non annulla gli effetti collaterali né svuota il registro ESM di Node; usa un nuovo processo per cicli illimitati di watch/reload. La versione npm 0.12.0 continua invece a scrivere l'entry temporaneo e lo conserva quando `XEC_DEBUG` è abilitato.

## Condivisione dei comandi {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` aggiunge una directory al rilevamento
- La directory `.xec/commands/` di una directory padre serve ogni progetto sottostante — la root di un monorepo è la collocazione naturale per i comandi condivisi
