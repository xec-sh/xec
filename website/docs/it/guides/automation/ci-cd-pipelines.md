---
sidebar_position: 2
title: "Creazione di pipeline CI/CD"
description: "Esegui un singolo task Xec in locale e in CI, testane il percorso di errore e passa un artefatto accettato al deployment."
slug: "/it/docs/guides/automation/ci-cd-pipelines"
locale: "it"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# Creazione di pipeline CI/CD {#building-cicd-pipelines}

Fornisci ai collaboratori e al runner CI lo stesso comando, `pnpm exec xec run ci`.
Inizia con un task ordinato. Aggiungi un comando di progetto quando hai bisogno di un'interfaccia tipizzata,
di un grafo delle dipendenze o di un report leggibile automaticamente.

## Perché usare Xec per CI/CD? {#why-xec-for-cicd}

Un revisore dovrebbe poter riprodurre un job fallito a partire dallo stesso commit e
lockfile. Il repository definisce cosa verificare. Il provider CI fornisce il
runner, l'evento, i permessi e l'archiviazione degli artefatti. Un sistema di build per pacchetti come
Turbo può comunque gestire l'ordinamento e la cache del workspace.

## Struttura base della pipeline {#basic-pipeline-structure}

### Pipeline di build semplice {#simple-build-pipeline}

Usa un progetto Node con `src/index.mjs` e `test/unit.test.mjs`. Se hai
appena completato il [controllo del catalogo](./first-automation.md), puoi mantenere il suo
task `check` e usare `task: check` al posto dello step di unit test qui sotto.
Per l'esempio così come è scritto, entrambi i file sono necessari. Segui
l'[installazione nel progetto](../../introduction/installation.md#project-installation)
per fissare la CLI pubblicata ed eseguire il commit del lockfile. Unisci i seguenti task
in `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  ci:syntax:
    command: node --check src/index.mjs
  ci:unit:
    command: node --test test/unit.test.mjs
  ci:
    description: Check syntax before starting unit tests
    timeout: 2m
    steps:
      - name: Check source
        task: ci:syntax
      - name: Run unit tests
        task: ci:unit
```

Esegui dalla radice del repository. Su un checkout pulito, installa prima le dipendenze bloccate.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

L'anteprima descrive gli step configurati senza eseguire i test. Per verificare la
gestione degli errori in una copia usa e getta, introduci un errore di sintassi in `src/index.mjs`.
Il comando deve fallire prima che parta il test runner. Correggi l'errore ed esegui nuovamente.
Per isolare una suite che fallisce, usa `pnpm exec xec run ci:unit`.

### Pipeline a fasi {#pipeline-with-stages}

Gli step vengono eseguiti in ordine e per impostazione predefinita si arrestano su un errore non gestito. Assegna a ciascun task figlio un timeout se il relativo eseguibile necessita di una scadenza specifica.
Imposta un budget separato per l'intero job CI.
Se il tuo progetto ha già un comando di build, chiamalo una volta nel task dopo i
controlli. Per un workspace con un grafo di build, lascia che sia il suo strumento di build a risolvere i prerequisiti.

Usa i [task multi-step](../../configuration/tasks/multi-step-tasks.md) per
controlli ordinati o gruppi indipendenti. Per dipendenze tra singoli
step, usa `Pipeline` da `@xec-sh/ops/pipeline` all'interno di un comando di progetto.
L'[esempio di testing](./testing.md#test-suite-manager) mostra come
testare il fallimento di una dipendenza senza un runner CI.

## Integrazione con GitHub Actions {#github-actions-integration}

### GitHub Action basata su Xec {#xec-powered-github-action}

La [ricetta per GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow)
esegue il checkout dei sorgenti, predispone la toolchain, installa dal
lockfile bloccato ed esegue `ci`. Una modifica alla suite appartiene al task.

### Script della pipeline CI {#ci-pipeline-script}

Per un esempio con opzioni, il repository Xec registra `verify` in
`.xec/commands/verify.ts`. In un checkout di Xec con le relative dipendenze installate,
ispeziona entrambi i piani.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Il piano locale verifica i tipi del progetto ed esercita il comando di verifica
e gli esempi introduttivi. Il piano CI aggiunge la build dei pacchetti e le fixture
di rilascio. Esegui uno dei due piani rimuovendo `--dry-run`. Entrambi i comandi si fermano in caso di
errore. `pnpm exec xec verify --audit` è un controllo online separato rispetto a
OSV. Visualizzane l'anteprima con `--audit --dry-run` prima di usarlo in un job con restrizioni.
Queste opzioni
appartengono al comando di questo repository. Definisci i tuoi comandi in
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Deployment multi-ambiente {#multi-environment-deployments}

### Pipeline di deployment progressivo {#progressive-deployment-pipeline}

1. Compila il candidato una sola volta. Registra il commit sorgente, la toolchain e il digest dell'artefatto.
2. Testa l'artefatto effettivo. Conserva i risultati insieme al suo digest.
3. Richiedi approvazione per il target previsto e la revisione precedente. Verifica il
   digest dopo il trasferimento e prima dell'attivazione.
4. Controlla la revisione servita e lo stato di salute sul primo target prima di ammettere
   gli altri. [Simula in locale un canary fallito](./deployment.md#simple-file-based-deployment).

## CI/CD basata su Docker {#docker-based-cicd}

### Build e test nei container {#building-and-testing-in-containers}

Usa un'immagine di build verificata e un workspace isolato per singolo job. Esegui lo stesso
task all'interno dell'immagine. Mantieni separate le dipendenze native tra sistemi operativi, architetture
e versioni del runtime. Uno smoke test dell'immagine finale dovrebbe avviare il suo vero
entry point e verificarne la disponibilità prima che il job registri il digest dell'immagine.

### Pipeline di deployment Kubernetes {#kubernetes-deployment-pipeline}

Fornisci a un job di deployment protetto il digest dell'immagine accettata e l'esatto cluster,
namespace e workload. Lascia che il controller del cluster esegua il rollout. Osserva
la generazione richiesta e le repliche pronte prima di contrassegnare il job come riuscito.
Tieni le credenziali di deployment fuori dai job delle pull request.

## Funzionalità avanzate della pipeline {#advanced-pipeline-features}

### Esecuzione condizionale {#conditional-execution}

In `Pipeline`, una `condition` falsa produce uno step saltato riuscito. Gli step
a valle possono comunque essere eseguiti. Un prerequisito fallito normalmente salta i suoi dipendenti con
`success: false`. Quando un'approvazione è obbligatoria, richiedi un riscontro positivo
prima dell'azione di deployment. Un controllo saltato non può fornirlo.

### Test a matrice {#matrix-testing}

Usa una matrice del provider per predisporre diverse versioni di Node o sistemi operativi.
Usa una `matrix` di `Pipeline` per combinazioni di input che possono condividere un runner.
Le varianti vengono eseguite in sequenza all'interno del rispettivo gruppo di step. L'opzione `concurrency`
limita i gruppi simultanei.

### Monitoraggio della pipeline {#pipeline-monitoring}

`Pipeline.run` accetta un osservatore `onEvent` per `step-start`, `step-output`
e `step-complete`. Tieni l'output sensibile fuori dai log. Un osservatore che fallisce
può rigettare l'esecuzione. Per i risultati restituiti controlla `success`, `status` e i
singoli step prima di accettare un artefatto.

## Integrazione con piattaforme CI/CD {#integration-with-cicd-platforms}

### Integrazione con GitLab CI {#gitlab-ci-integration}

In un job con le versioni fissate di Node e pnpm disponibili, usa l'installazione bloccata e
`pnpm exec xec run ci` come i due comandi del job. Conserva i report usa e getta nella
directory degli artefatti del job e limita qualsiasi variabile protetta al deployment.

### Pipeline Jenkins {#jenkins-pipeline}

Usa gli stessi comandi in un workspace pulito dell'agente. Lascia che lo step shell propaghi
lo stato di uscita. Se il job acquisisce uno stato numerico, fai fallire esplicitamente la
fase su un valore diverso da zero. Raccogli i report nella fase di finalizzazione del job.

## Best practice {#best-practices}

### 1. Pipeline come codice {#1-pipeline-as-code}

Revisiona insieme il task, i comandi di progetto e il lockfile. Includi il comando di
riproduzione più breve nell'output del job fallito.

### 2. Configurazione dell'ambiente {#2-environment-configuration}

Dichiara le versioni del runtime e i requisiti di servizio. Riserva porte separate,
directory temporanee e nomi di database per esecuzioni concorrenti.

### 3. Gestione dei segreti {#3-secrets-management}

Usa letture anonime per le dipendenze pubbliche. Fornisci un'identità di publisher solo
all'operazione protetta di caricamento. Tratta il codice proveniente da una pull request come non attendibile.

### 4. Gestione degli artefatti {#4-artifact-management}

Conserva i byte accettati e i relativi record di verifica tra i tentativi. Per i rilasci di
pacchetti, usa l'[API di rilascio Ops](../../ops/release.md) per preparare, pubblicare
e riconciliare lo stesso batch. Un cache hit da solo non può dimostrare l'accettazione.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

| Sintomo | Primo controllo |
| --- | --- |
| Task mancante | Conferma la radice del checkout e il nome del task in `.xec/config.yaml`. |
| Anteprima superata ma esecuzione fallita | Ispeziona il primo comando effettivo, gli strumenti installati e le fixture di test. |
| Un controllo richiesto è stato saltato | Esamina il risultato della dipendenza, le condizioni e lo stato di annullamento. |
| Attivazione scaduta per timeout | Leggi l'operazione originale e la revisione servita prima di valutare un nuovo tentativo. |

## Passi successivi {#next-steps}

- [Progettare un workflow di progetto](./workflow-design.md)
- [Automazione dei test](./testing.md)
- [API Pipeline](../../ops/pipeline.md)

## Riepilogo {#summary}

Lo stesso comando del repository dovrebbe riprodurre in locale un errore CI. Il deployment
prende l'output verificato di quel comando e registra ciò che ha raggiunto ciascun target.
