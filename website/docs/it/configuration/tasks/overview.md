---
title: "Panoramica dei task"
description: "Comandi denominati e pipeline limitate, con contratti espliciti di esecuzione e fallimento"
slug: "/it/docs/configuration/tasks/overview"
locale: "it"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Panoramica dei task {#tasks-overview}

Usa un task quando un'operazione deve avere un comando di progetto stabile: `xec run check`,
`xec run build` o `xec run report --format json`. Un task assegna un nome a strumenti esistenti e
ne coordina l'esecuzione. Non sostituisce il loro grafo di build, la cache, le regole di
migrazione dello schema o il ciclo di vita del servizio.

Ad esempio, Xec gestisce questo repository tramite i comandi e i task `.xec`;
Turbo continua a gestire il grafo di build/test dei pacchetti e la cache. Omnitron gestisce le
applicazioni che amministra. Mantieni questa separazione quando scrivi la tua automazione.

## Limite di versione {#version-boundary}

La CLI **0.12.0** pubblicata supporta i task, ma il suo esecutore presenta difetti importanti:
i valori dei comandi YAML vengono inseriti come testo shell grezzo, i task basati su script ignorano il dry-run,
`fail-fast` può saltare `alwaysRun` e i valori predefiniti della pipeline possono andare persi. Non usare quella
versione per accettare parametri di task non attendibili o per visualizzare in anteprima un'operazione con effetti
collaterali. Un programma TypeScript con array di argomenti Core espliciti rappresenta il confine
appropriato per input non attendibili in quella release.

Il contratto descritto di seguito è disponibile in **Xec 0.13.0**. Aggiorna le installazioni più vecchie
prima di fare affidamento su queste garanzie di parametri, anteprima e pulizia.

## Struttura di base del task {#basic-task-structure}

Inserisci i task in `.xec/config.yaml`:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Questi comandi presuppongono che la CLI sia fissata nelle dipendenze del progetto e che il
pacchetto fornisca gli script `typecheck` e `test`. È disponibile anche un nome di task diretto
tramite il dispatcher della CLI; `xec run <name>` non è ambiguo quando un nome di task potrebbe
entrare in collisione con un comando integrato o di progetto.

## Tipi di task {#task-types}

Un task definisce esattamente una sola forma di esecuzione:

| Forma | Significato |
| --- | --- |
| `command: string` | Programma shell attendibile, con valori configurati passati attraverso il confine di escaping di Core |
| `script: path` | File JavaScript/TypeScript locale caricato tramite Xec; il valore è un percorso di file, non codice inline |
| `steps: [...]` | Una pipeline ordinata o parallela limitata di comandi, task annidati e file script |

Usa uno script TypeScript per diramazioni, elaborazione tipizzata dei dati, API esterne o
un'operazione il cui stato debba essere riconciliato dopo un'interruzione. Usa un
[comando di progetto](../../commands/custom/creating-commands.md) dinamico per una CLI dedicata con
le proprie opzioni e guida. I task YAML sono intenzionalmente più essenziali rispetto a tali API.

## Parametri e dati {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

Nell'esecutore rafforzato, parametri, valori d'ambiente, segreti, output dei comandi
e output registrati degli step restano dati. Un valore contenente `${cmd:...}` non viene
eseguito nuovamente. Solo i template di variabili definiti nella configurazione possono fare riferimento
ricorsivamente ad altre variabili dichiarate. Ciò non rende sicura una configurazione non
attendibile: i suoi comandi letterali e i suoi script sono codice eseguibile.

Le sovrascritture d'ambiente come `XEC_VARS_NAME` restano dati letterali anche attraverso
i riferimenti alle variabili e il salvataggio/ricaricamento. Non possono introdurre definizioni di task, profili o
estensioni. Un file YAML di profilo separato è soggetto allo stesso
controllo di attendibilità della sostituzione di comando della configurazione principale. Queste protezioni sono
incluse nella 0.13.0.

Gli array si espandono in argomenti separati e devono comparire al di fuori delle virgolette letterali.
Sono supportati i normali valori scalari quotati POSIX/PowerShell. Espansioni shell complesse,
here-document e posizioni di interpolazione con escape falliscono esplicitamente;
sposta tale logica in uno script e usa un array di argomenti esplicito.

## Ambito di esecuzione {#execution-scope}

Una pipeline propaga i propri `target`, `workdir`, `env` e `timeout` di comando nei propri
step e task annidati. Un target esplicito sullo step sovrascrive il target ereditato;
le opzioni del chiamante sovrascrivono i valori predefiniti del task. L'inoltro dell'ambiente include solo
la configurazione esplicita di target/task/step/chiamante. I comandi locali continuano a ereditare
l'ambiente del processo locale nell'adapter locale.

Un task di comando può fornire `targets` distinti per il fan-out. Ogni target viene risolto
prima che i comandi inizino; il limite di concorrenza predefinito è 8. Imposta `maxConcurrent`
quando è appropriato un fan-out limitato più piccolo o più grande. `target` e `targets`
sono mutuamente esclusivi. Target multipli nelle definizioni di script o pipeline vengono
rifiutati; richiama invece task espliciti per singolo target.

Uno script viene eseguito localmente. I valori predefiniti ereditati dal comando configurano il suo handle `$target`;
non modificano `process.cwd()`, non alterano `process.env`, non spostano JavaScript
sull'host remoto e non impongono una scadenza a codice JavaScript arbitrario. Gli step script in-process,
inclusi i task script annidati, non possono essere eseguiti in una pipeline parallela.

## Completamento e fallimento {#completion-and-failure}

La CLI esce con codice diverso da zero per un task fallito. L'API `TaskManager` restituisce un
`TaskResult`; i chiamanti devono ispezionare `success` invece di dare per scontato che una promise
risolta dimostri il successo.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

I risultati della pipeline mantengono l'ordine e gli indici sorgente, anche quando i nomi si ripetono o gli step
terminano in modo concorrente. Gli step saltati includono una motivazione. `alwaysRun` esegue la pulizia
dopo un fallimento; in una pipeline parallela attende ogni step già avviato.
Una pulizia riuscita non trasforma in successo l'operazione fallita.

`failFast` arresta il lavoro in coda; non annulla il lavoro già in esecuzione. Il retry
automatico è limitato a un singolo comando con un'uscita confermata diversa da zero. Un timeout
o una risposta persa non provano che un effetto non si sia verificato. Il ripristino per operazioni critiche
richiede un contratto di stato/proprietà specifico dell'operazione; una generica pipeline di task
non fornisce transazioni durevoli né rollback automatico.

## Anteprima {#preview}

In Xec 0.13.0, `xec run <task> --dry-run` valida la forma del task e mostra
le operazioni definite senza caricare script, risolvere target, valutare
condizioni o eseguire provider di valori eseguibili. I valori che richiedono la valutazione di comandi o
provider di segreti durante il caricamento della configurazione provocano un rifiuto esplicito.
Sono sconosciuti, non sostituiti con valori inventati.

Il successo dell'anteprima indica che l'anteprima è stata completata. Non è una ricevuta di esecuzione né
la prova che un target sia raggiungibile. Usa la 0.13.0 o successiva per questo contratto di anteprima.

## Limiti intenzionali {#deliberate-limits}

L'esecutore dei task non implementa `hooks`, `emits`, sottoscrizioni a eventi tramite
`on`, `cache`, `schedule`, `template` o `dependsOn`. Xec 0.13.0 rifiuta queste
chiavi invece di ignorarle silenziosamente, e il tipo pubblico `TaskDefinition` non
le espone (`@xec-sh/ops/config/types`). Anche `TaskStep.parallel` viene rifiutato; la concorrenza appartiene al
task contenitore. Restano disponibili `register`, `onSuccess` sullo step e i gestori `onSuccess`/`onError`
sul task. Usa step espliciti, l'API dell'operazione proprietaria, uno scheduler esterno e la cache dello strumento di build dove applicabile.

`private` nasconde un task dall'elenco ordinario. Non è autorizzazione: un chiamante
che conosce il nome può comunque eseguirlo.

## Vedi anche {#see-also}

- [Task di comando e script](./simple-tasks.md)
- [Esecuzione ed errore nella pipeline](./multi-step-tasks.md)
- [Comando `run`](../../commands/built-in/run.md)
- [Scelta tra CLI, script, task o API di libreria](../../introduction/when-to-use.md)
