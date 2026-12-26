---
title: "Struttura dei comandi"
description: "Come sono strutturati e instradati i comandi integrati della CLI"
slug: "/it/docs/commands/custom/command-structure"
locale: "it"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Struttura dei comandi {#command-structure}

Come sono organizzati i comandi integrati della CLI e come un'invocazione
li raggiunge. Questa è documentazione interna — nulla di ciò che segue è necessario per
scrivere i propri comandi; per quello, consulta
[Creazione dei comandi](./creating-commands.md).

## Struttura dei sorgenti {#source-layout}

- `apps/xec/src/main.ts` — configurazione del programma e instradamento dell'invocazione
- `apps/xec/src/utils/command-manifest.ts` — nomi, descrizioni e alias
  dei comandi integrati
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  gestione delle opzioni
- `apps/xec/src/commands/*.ts` — un modulo per ciascun comando integrato
- `apps/xec/src/utils/cli-command-manager.ts` — individuazione e caricamento dei
  comandi dinamici da `.xec/commands/`

## Il manifest dei comandi {#the-command-manifest}

`xec --help` necessita di un nome e di una riga di descrizione per ciascun comando — non delle
implementazioni. Un manifest contiene i metadati necessari all'aiuto senza importare in anticipo ogni
implementazione e le relative dipendenze. Il modulo di un comando viene
importato solo quando quel comando viene effettivamente invocato:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Le divergenze tra il manifest e i moduli reali vengono intercettate da
`apps/xec/test/command-manifest.test.ts`, che carica ogni modulo e fallisce
se i due non coincidono.

All'avvio, `registerBuiltInCommands()` (in `main.ts`) importa l'unico
modulo a cui fa riferimento la parola del comando risolta (`findCommand()` risolve
nomi e alias — `xec cfg` carica il modulo `config`). Ogni altro
comando viene registrato come stub contenente solo il nome, la descrizione
e gli alias presenti nel manifest. Il parser radice distingue i valori delle opzioni dalla parola del comando:
`xec --cwd /x config get` seleziona `config`, non `/x`. Se viene invocato uno stub
descritto, la sua azione registra lo schema nativo reale ed esegue il parsing dell'invocazione.

I comandi dinamici ricevono lo stesso trattamento: il loro nome, la descrizione e le
stringhe letterali `.alias()` vengono letti dal testo sorgente senza
importare il file, e il modulo viene importato solo al momento dell'invocazione. Questo è
il motivo per cui la descrizione e gli alias di un comando dinamico compaiono in `--help` senza
che il file venga mai eseguito.

## BaseCommand {#basecommand}

Ogni comando integrato è una classe che estende `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). Il costruttore accetta una configurazione
dichiarativa; `create()` la trasforma in un `Command` di commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` aggiunge tre opzioni a ogni comando — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` e `--dry-run` — oltre agli
argomenti dichiarati, agli alias e alle opzioni personalizzate. Le forme brevi `-v` e `-q` appartengono alla radice; anche le forme lunghe `--verbose` e `--quiet`
sono registrate sul comando. Un flag dichiarato non garantisce che ogni
comando supporti ogni formato di output o anteprima: l'azione proprietaria valida
tali combinazioni prima di produrre effetti. Gli esempi dichiarati vengono accodati all'output di `--help`.

### Da argv a execute() {#from-argv-to-execute}

Il gestore dell'azione installato da `create()` estrae la forma di chiamata di commander
`(...positionals, options, command)`, unisce le opzioni del comando
con `verbose`/`quiet` del programma radice, conserva la provenienza delle opzioni di Commander,
esegue l'hook `validateOptions`
se dichiarato, configura il formattatore dell'output e infine chiama:

`this.execute([...positionalArgs, this.options])`. Questa è una forma di chiamata interna, non uno script autonomo.

Quindi all'interno di `execute()` l'oggetto delle opzioni unite è l'**ultimo** elemento e
i parametri posizionali vengono prima di esso — il modello seguito da ogni comando:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Qualsiasi eccezione lanciata da `execute()` viene catturata dal gestore dell'azione e
instradata a `handleError()` da `@xec-sh/ops`, che stampa l'errore arricchito
ed esce con il codice restituito dalla sua mappatura `getExitCode()` — la tabella
è disponibile nel [riferimento della CLI](../cli-reference.md#exit-codes).

### Registrazione {#registration}

Un modulo di comando esporta in modo predefinito una funzione che lo registra:

La funzione di registrazione integrata istanzia la classe del comando e passa
`cmd.create()` a `program.addCommand(...)`. I comandi di progetto usano la registrazione pubblica
`command(program)` mostrata in [Creazione dei comandi](./creating-commands.md)
e non importano i moduli interni `RunCommand` o `BaseCommand`.

### Helper consapevoli della configurazione {#configuration-aware-helpers}

`BaseCommand` include i meccanismi necessari a un comando per operare con la
configurazione del progetto; tutto viene inizializzato su richiesta da
`initializeConfig()`:

- `initializeConfig(options)` — crea un `ConfigurationManager` (rispettando
  `--config` e il profilo), un `TargetResolver` e un `TaskManager`.
- `getCommandDefaults()` — i valori predefiniti propri del comando dalla
  sezione `commands.<name>` della configurazione; `applyDefaults()` esegue l'unione
  solo dopo la validazione rispetto allo schema nativo reale. I valori espliciti prevalgono
  su quelli configurati, e la configurazione prevale sui valori predefiniti del parser. Solo i
  comandi che dichiarano il supporto ai valori predefiniti di configurazione vi partecipano.
- `resolveTarget(spec)` / `findTargets(pattern)` — ricerca dei target configurati
  (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — mappa un target risolto a un motore di
  esecuzione: `local` restituisce il `$` globale, `ssh`/`docker`/`kubernetes`
  restituiscono `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)` costruiti dalla
  configurazione del target (inclusa la policy sulle host-key SSH e le variabili `env` per target).

### Helper di output e interazione {#output-and-interaction-helpers}

Un'esperienza utente uniforme deriva dalla classe base anziché da ciascun comando:
`output()`/`table()` passano attraverso `OutputFormatter` e rispettano
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` e `log()` tengono conto
della modalità quiet; le azioni interattive usano `@xec-sh/kit` e devono gestire l'annullamento in modo esplicito;
`isDryRun()`/`isVerbose()`/`isQuiet()` leggono le opzioni unite.

### SubcommandBase {#subcommandbase}

I comandi che raggruppano sottocomandi (`docker` è uno di questi) estendono
`SubcommandBase`, implementano `setupSubcommands(command)` ed ereditano un
`execute()` che stampa la guida quando non viene fornito alcun sottocomando.

`ConfigAwareCommand` è un alias di retrocompatibilità per `BaseCommand` —
alcuni moduli lo importano ancora con quel nome.

## Instradamento dell'invocazione {#invocation-routing}

`run()` in `main.ts` instrada il codice sorgente attuale in questo ordine. Il confine esplicito per `argv` locali
e l'ambito corretto delle opzioni sono successivi alla versione npm 0.12.0:

1. Un `--version`/`-V` isolato stampa la versione ed esce — nessun caricamento
   di comandi, nessuna lettura della configurazione.
2. Risolve le opzioni radice e applica `--cwd`. `-- <executable> [args]` esplicito
   esegue `argv` locali senza caricare comandi di progetto, configurazione o target.
3. Individua il comando nativo selezionato. `-e` / `--eval` e `--repl` radice
   passano attraverso il comando `run`; le stesse forme dopo la parola di un comando appartengono
   a quel comando o script.
4. Una parola di comando che corrisponde al percorso di uno script viene eseguita tramite il runtime degli script.
5. Un nome di task configurato non posseduto da un comando viene eseguito tramite `TaskManager`, con
   la stessa grammatica a parametri nominati di `xec run <task>`.
6. Altri nomi di eseguibili vengono eseguiti localmente con `argv` letterali. Non esistono
   forme dirette con prefisso target; `on`, `in` e le definizioni dei task gestiscono la selezione
   del target. Un probabile errore di battitura di un comando integrato non presente nel PATH riceve un
   suggerimento ed esce con codice `127`.
7. Il dispatch nativo di Commander gestisce i comandi integrati e di progetto per nome o
   alias. Nessun argomento mostra la guida; opzioni o argomenti non validi generano errori del parser.

## Argomenti correlati {#related-topics}

- [Creazione dei comandi](./creating-commands.md) — scrivere comandi dinamici in
  `.xec/commands/`
- [Test dei comandi](./command-testing.md) — strategie di test
- [Riferimento della CLI](../cli-reference.md) — flag, variabili d'ambiente, codici
  di uscita
