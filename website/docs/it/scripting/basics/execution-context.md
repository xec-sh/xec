---
title: "Contesto di esecuzione degli script"
description: "Scegli dove eseguire i comandi, leggi gli argomenti dello script e mantieni espliciti gli effetti locali e remoti."
slug: "/it/docs/scripting/basics/execution-context"
locale: "it"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Contesto di esecuzione degli script {#script-execution-context}

Uno script viene eseguito nel processo locale di Xec. I suoi comandi possono essere eseguiti localmente oppure
sull'host SSH, sul container Docker o sul pod Kubernetes selezionato dalla CLI. Questa distinzione
è fondamentale: leggere un file locale ed eseguire un comando su un server sono effetti distinti.

## Comprendere `$target` e `$` {#understanding-target-and-}

| Engine | Dove vengono eseguiti i suoi comandi |
| --- | --- |
| `$` | La macchina locale che esegue Xec |
| `$target` | Il target selezionato da `xec run`, `xec on` o `xec in` |

`xec run inspect.ts`, `xec inspect.ts` e `xec -e` associano entrambi gli engine alla macchina
locale. `xec on hosts.staging inspect.ts` associa `$target` all'host SSH
configurato; `$` rimane locale. Selezionare un target remoto non sposta lo script stesso.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Un comando remoto fallito non deve ripiegare su `$`: ciò cambierebbe la
macchina che riceve l'operazione. Gestisci l'errore o arresta il workflow.

## Variabili di contesto globali {#global-context-variables}

Xec fornisce questi valori quando carica uno script:

| Globale | Significato |
| --- | --- |
| `$` | Execution engine locale richiamabile |
| `$target` | Execution engine richiamabile associato al target selezionato |
| `$targetInfo` | Identità e configurazione del target |
| `args` | Argomenti passati allo script, senza il percorso dell'eseguibile o dello script |
| `argv` | Interprete, percorso dello script, poi argomenti dello script |
| `__filename`, `__dirname` | Il file locale e la directory dello script |

Queste variabili globali appartengono al runner di Xec. Un semplice `node inspect.ts` non le
fornisce. Le librerie pensate per entrambi gli ambienti dovrebbero accettare un engine come
argomento anziché dipendere da variabili globali di ambiente.

### Informazioni sul target {#target-information}

`$targetInfo.type` è `local`, `ssh`, `docker` o `kubernetes`. `name` identifica
il target selezionato; `host`, `container`, `pod` e `namespace` sono metadati
opzionali per il tipo di target corrispondente.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Usa l'identità per validare le precondizioni di uno script. Non registrare nei log l'intero
oggetto `config`: può contenere impostazioni di autenticazione.

## Funzioni di utilità {#utility-functions}

Il runner fornisce anche utilità da `@xec-sh/ops`, tra cui `fs`, `path`,
`os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` e `csv`.
Gli helper per terminale includono `log`, `echo`, `prism`, `kit` e `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Le utilità del filesystem operano sulla macchina locale, anche quando `$target` è remoto.
`glob` restituisce percorsi relativi alla propria directory di lavoro con separatori `/` su ogni
piattaforma; `{ absolute: true }` restituisce percorsi assoluti nativi. `*` corrisponde all'interno di una
directory e `**` può attraversare le directory. Vedi [Configurazione TypeScript](./typescript-setup.md#type-definitions-for-global-context)
per le dichiarazioni globali complete e la configurazione dell'editor.

## Lavorare con più target {#working-with-multiple-targets}

Esegui lo stesso script su un target dichiarato:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

All'interno dello script, usa `$target` per i comandi destinati a quella selezione. Se uno
script richiede un solo tipo di target, rifiuta una selezione incompatibile prima di apportare
modifiche:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Per più target configurati in modo indipendente nello stesso workflow, usa gli
[adapter di Core](../../core/execution-engine/adapters/concept.md) o una
[pipeline](../../ops/pipeline.md). Riutilizza i loro contratti di connessione e annullamento
anziché invocare un altro processo CLI per ricostruire un target.

## Analisi dei parametri {#parameter-parsing}

Uno script riceve gli `args` grezzi. La funzione `parseArgs` fornita gestisce flag semplici,
coppie `--key=value` e argomenti posizionali:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

I valori restano stringhe o booleani. Valida i valori richiesti prima degli effetti.
Quando un workflow necessita di opzioni tipizzate, testo di aiuto o completamento automatico, definisci un
[comando di progetto](../../commands/custom/creating-commands.md) con lo schema dei comandi
di Xec anziché costruire un altro parser di argomenti.

I flag gestiti dalla CLI come `--watch` e `--dry-run` vengono consumati dal runner.
Posizionali dopo `--` per passarli allo script: `xec run inspect.ts -- --dry-run`.
Uno script che riceve quell'argomento deve implementare il proprio comportamento dry-run.

## Isolamento del contesto {#context-isolation}

Un'invocazione della CLI ha il proprio processo. Xec ripristina le variabili globali iniettate quando
lo script termina. Non isola lo script in una sandbox né tiene traccia di valori arbitrari
assegnati a `globalThis`.

La modalità watch riesegue il codice nello stesso processo. Helper con ambito di modulo e pulizia
esplicita evitano di disperdere stato, timer o risorse tra le esecuzioni. Esegui solo
script e importazioni di cui ti fidi.

## Contesto REPL {#repl-context}

Avvia il runner interattivo con `xec run --repl`. Fornisce gli stessi engine
locali e le stesse utilità globali. I comandi REPL di Node come `.help` e `.clear` sono
comandi con punto, non funzioni JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Estensione personalizzata del contesto {#custom-context-extension}

Preferisci una normale funzione con un argomento engine esplicito. Può essere importata,
testata e usata localmente o da remoto senza modificare le variabili globali:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Variabili d'ambiente {#environment-variables}

I comandi locali ereditano l'ambiente del processo locale. Dichiara esplicitamente l'ambiente
dei comandi remoti con `.env()`; non dare per scontato che il target disponga delle tue variabili
o dei tuoi strumenti locali.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec legge `XEC_CONFIG` per selezionare un file di configurazione, `XEC_PROFILE` per selezionare un
profilo e `XEC_DEBUG` per l'output di debug. Le sovrascritture della configurazione sono limitate ai
percorsi dati supportati come `XEC_VARS_APP_NAME`; una variabile d'ambiente non può
sostituire un comando di un task. Vedi [variabili d'ambiente](../../configuration/variables/environment.md)
per il contratto di configurazione esatto. Passa i segreti tramite l'ambiente previsto
o il provider di segreti e mantieni i loro valori fuori dalle stringhe di comando e dai log.

## Best practice {#best-practices}

- Valida il target e gli argomenti prima di apportare modifiche.
- Mantieni la preparazione locale su `$` e le operazioni sul target selezionato su `$target`.
- Usa l'interpolazione dei template taggati per i dati; usa `exec` con `args` e
  `shell: false` quando non è necessaria alcuna shell.
- Preserva errori e annullamenti. `.nothrow()` permette di ispezionare il codice di uscita
  di un comando completato; non dimostra che un'operazione remota persa non abbia avuto effetto.
- Gestisci la proprietà delle risorse che crei e attendi la loro pulizia nel blocco `finally`.

## Esempio completo {#complete-example}

Questa ispezione in sola lettura richiede Node sul target selezionato. Un errore sul target
termina lo script; non riprova mai il comando localmente.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Guide correlate {#related-guides}

- [Script portatili](../../introduction/portable-scripts.md)
- [Configurazione TypeScript](./typescript-setup.md)
- [Comandi di progetto](../../commands/custom/creating-commands.md)
- [Gestione degli errori](../../core/execution-engine/features/error-handling.md)
