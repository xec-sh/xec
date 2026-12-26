---
sidebar_label: "Task semplici"
title: "Task di comando e script"
description: "Configurare un singolo comando o script con parametri espliciti, target e valori predefiniti di esecuzione"
slug: "/it/docs/configuration/tasks/simple-tasks"
locale: "it"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Task semplici {#simple-tasks}

Un task semplice indica un singolo comando shell o un singolo file di script. Inizia con un comando quando lo strumento offre già il comportamento desiderato; usa uno script quando l'operazione richiede dati tipizzati, diramazioni logiche o un ripristino esplicito.

Le correzioni relative a sicurezza ed ereditarietà descritte qui sono presenti in **Xec 0.13.0**. Consulta i [limiti della versione pubblicata 0.12.0](./overview.md#version-boundary) prima di usare parametri o dry-run su una release già installata.

## Task di comando {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` è codice sorgente shell attendibile. Operatori come pipe e reindirizzamenti appartengono a quel sorgente; un parametro contenente `|`, `;` o `$()` non acquisisce la stessa autorità nell'esecutore protetto. Per passare argomenti arbitrari a un programma, gli script possono usare l'API `shell: false` di Core.

## Proprietà dei task {#task-properties}

| Proprietà | Contratto |
| --- | --- |
| `description` | Testo della guida mostrato durante l'ispezione del task |
| `command` o `script` | Esattamente una forma eseguibile |
| `target` | Un riferimento a un target configurato o risolvibile |
| `targets` | Riferimenti distinti a più target, solo per task di comando |
| `maxConcurrent` | Intero positivo che limita il fan-out dei comandi; valore predefinito 8 |
| `workdir` | Directory di lavoro dei comandi sul rispettivo target di esecuzione |
| `env` | Ambiente esplicito inoltrato a quel target |
| `timeout` | Millisecondi per singolo comando o stringa `ms`/`s`/`m`/`h`; zero disabilita la scadenza |
| `params` | Definizioni e validazione dei parametri nominali |
| `private` | Nasconde il task dall'elenco normale; non ne limita l'esecuzione |

Il timeout predefinito di fallback per un comando è di 60 secondi, a meno che il chiamante, il task, il target o il valore predefinito dell'esecutore non ne fornisca uno diverso. Una stringa numerica priva di unità indica millisecondi nella definizione di un task; specificare unità esplicite rende la configurazione più facile da revisionare.

## Specifica del target {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

Il riferimento seleziona dove viene eseguito il comando. Non copia il checkout locale su quella macchina, non installa dipendenze e non concede autorizzazioni. SSH utilizza la propria policy dichiarata per la chiave host e l'autenticazione.

Per più macchine, `targets` è un elenco di riferimenti espliciti, non una stringa con caratteri jolly:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Entrambi gli host referenziati devono esistere nella configurazione del progetto. Tutti i target vengono risolti prima dell'avvio dell'esecuzione. Le operazioni avviate vengono attese fino al completamento anche se una fallisce; un fan-out parziale viene segnalato come fallimento. Usa task separati per gestire il ripristino per singolo target.

## Variabili d'ambiente {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

L'ordine di precedenza è: target, task, step e poi l'ambiente esplicito del chiamante. Il `process.env` locale è disponibile per la risoluzione di `${env.NAME}`, ma non viene copiato automaticamente su un host SSH, un container o un pod. Fornisci solo i valori necessari all'operazione remota. Le credenziali non devono comparire negli argomenti dei comandi o negli esempi.

## Parametri {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` è il programma di reportistica del progetto; Xec non lo fornisce.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

La validazione supporta `string`, `number`, `boolean`, `array` ed `enum`, con pattern per le stringhe, limiti numerici, limiti sugli elementi e sulla lunghezza degli array, parametri obbligatori e valori predefiniti. I parametri dei task sono nominali. I nomi CLI con notazione a punti sono chiavi letterali, non costruttori di oggetti; passa un valore JSON quando il programma necessita di un input strutturato.

## Task di script {#script-tasks}

Un valore `script` punta a un file. Non contiene JavaScript inline:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Il file viene eseguito nel processo Xec locale tramite il loader degli script. In uno script di un task, `$target` fornisce il target selezionato e le impostazioni predefinite del comando. Il semplice `$` rimane il normale motore Core. Le chiamate JavaScript al filesystem e le richieste HTTP continuano a essere eseguite localmente.

`workdir`, `env` e `timeout` configurano i comandi eseguiti tramite `$target`; non sono mutazioni valide per l'intero processo né un timeout per la CPU, i timer o le chiamate di rete dello script stesso. Inserisci un programma che necessita di una scadenza rigida di processo dietro un task di comando.

## Gestione degli errori {#error-handling}

Un'uscita diversa da zero del comando fa fallire il task e ne preserva il codice di uscita. `onError.command` a livello di task può eseguire un comando esplicito di pulizia; `onError.emit` emette un evento locale dell'esecutore per i sottoscrittori dell'API. Non è un broker di eventi esterno. Gli stessi campi sotto `onSuccess` vengono eseguiti dopo il successo sul ramo `main` protetto.

Il fallimento originale rimane visibile. Se anche il suo gestore di errore fallisce, vengono conservate entrambe le cause. Gli errori di configurazione non eseguono i gestori di errore. Non utilizzare un comando generico di pulizia come prova che un deployment completato parzialmente sia stato annullato.

## Vedi anche {#see-also}

- [Contratto dei task e limiti delle release](./overview.md)
- [Task multi-step](./multi-step-tasks.md)
- [Interpolazione nella configurazione](../variables/overview.md)
- [Template literal di Core](../../core/execution-engine/template-literals.md)
