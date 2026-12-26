---
title: "Migrazione dagli script npm"
description: "Sposta un controllo npm in Xec preservando l'ordine dei comandi, i fallimenti e i chiamanti esistenti."
slug: "/it/docs/migration/from-npm-scripts"
locale: "it"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migrazione dagli script npm a Xec {#migrating-from-npm-scripts-to-xec}

## Panoramica {#overview}

Un negozio verifica i prezzi del catalogo prima di testare il checkout. Un prezzo errato deve
fermare l'esecuzione. Sposta questa decisione in un unico task Xec e mantieni entrambe le regole
aziendali nei test esistenti.

## Perché migrare? {#why-migrate-to-xec}

### Dove gli script npm diventano difficili da mantenere {#limitations-of-npm-scripts}

Supponi che `package.json` contenga questo script ed entrambi i file esistano.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

La catena funziona. I problemi iniziano quando la CI la ripete con flag diversi
o un altro sviluppatore aggiunge un comando di pulizia che nasconde il codice di uscita.

### Cosa aggiunge Xec {#xec-advantages}

Un task assegna a ogni step un nome, un ordine e una policy sui fallimenti. CI e
sviluppatori possono ispezionare ed eseguire quel task dalla stessa radice del progetto.

## Scegliere una strategia di migrazione {#migration-strategies}

### Mantenere i chiamanti esistenti {#strategy-1-gradual-migration}

[Installa la CLI localmente](../introduction/installation.md#project-installation)
ed esegui il commit del lockfile. Confronta il vecchio e il nuovo comando sia sugli input validi
sia su quelli errati. Quindi sostituisci la vecchia implementazione con l'[alias
di compatibilità](#compatibility-bridge).

### Aggiornare tutti i chiamanti in una volta {#strategy-2-full-migration}

Se il progetto controlla tutti i chiamanti, aggiorna insieme CI, istruzioni per gli sviluppatori e
task dell'editor. Rimuovi il vecchio script nella stessa modifica.

## Spostare i pattern comuni {#common-patterns-migration}

### Un singolo comando {#1-simple-commands}

Un singolo eseguibile trova posto nel campo `command` del task.
[La tua prima automazione](../guides/automation/first-automation.md) include un
test completo del catalogo eseguibile da un progetto vuoto.

### Comandi in ordine {#2-sequential-commands}

Per il negozio, salva entrambi gli step in `.xec/config.yaml`. Il comportamento predefinito è
l'esecuzione sequenziale in cui il fallimento arresta i restanti step ordinari.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Usa la CLI installata localmente. Visualizza l'anteprima dell'ordine degli step, quindi esegui i test.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Rendi non valido un prezzo del catalogo. Il secondo comando deve fallire prima che il
checkout parta. Ripristina il prezzo e conferma che entrambi i test vengano superati.

### Comandi indipendenti {#3-parallel-commands}

Per step indipendenti, imposta `parallel: true` e `maxConcurrent` sul
task. Mantieni sequenziali i controlli del negozio perché il checkout dipende da
prezzi validi.

### Variabili d'ambiente {#4-environment-variables}

Sposta le impostazioni condivise in `env` del task. Usa `env` dello step per un singolo comando,
ad esempio `env: { NODE_ENV: test }`. Fornisci i segreti tramite il runner.

### Hook del ciclo di vita {#5-prepost-hooks}

Controlla la presenza di `precheck` e `postcheck` prima di cambiare i chiamanti. Un'invocazione
diretta di Xec salta gli hook del ciclo di vita di npm. Sposta la configurazione necessaria in uno
step precedente. Usa `alwaysRun: true` per la pulizia che deve essere eseguita anche dopo un
fallimento. Deve tollerare una configurazione incompleta.

### Comandi multipiattaforma {#6-cross-platform-commands}

Usa lo stesso eseguibile e gli stessi argomenti su ogni runner supportato. Verifica
separatamente i comandi specifici della shell come `cp` o `export`.

## Workflow complessi {#complex-workflows}

### Build e deployment {#build-and-deploy-pipeline}

Usa una [pipeline](../ops/pipeline.md) quando diversi controlli dipendono da una
build. Verifica l'artefatto risultante prima del deployment. Per i pacchetti,
segui il [workflow di rilascio](../ops/release.md) per riprendere la pubblicazione
degli esatti archivi che hanno superato la verifica.

## Lavorare con i monorepo {#working-with-monorepos}

Esegui il task dalla radice del workspace. Se Turbo determina già quali
pacchetti devono essere compilati per primi, invoca il suo grafo una sola volta. Mantieni quell'ordine
di dipendenze in `turbo.json`.

## Checklist di migrazione {#migration-checklist}

### 1. Registrare la baseline {#phase-1-setup}

Registra la directory di lavoro, gli strumenti, gli input, gli output e i codici di uscita.

### 2. Verificare un comando {#phase-2-migrate-simple-scripts}

Confronta un fallimento noto e un successo con lo script npm originale.

### 3. Verificare l'ordinamento {#phase-3-migrate-complex-workflows}

Fai fallire uno step iniziale. Verifica che il lavoro dipendente si arresti e che la pulizia venga eseguita.

### 4. Verificare ciascun ambiente {#phase-4-migrate-environment-specific-scripts}

Esegui il test da un checkout pulito con `npm ci` e la stessa versione di Node della CI.

### 5. Passare ai nuovi chiamanti {#phase-5-complete-migration}

Cerca le chiamate `npm run check` rimanenti. Mantieni un alias solo finché un
chiamante ne ha ancora bisogno.

## Ponte di compatibilità {#compatibility-bridge}

Se altri progetti invocano `npm run check`, sostituisci lo script originale
con questo alias dopo aver migrato eventuali hook.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Mantieni i comandi di test in Xec. Chiamare `npm run check` all'interno del task
Xec provocherebbe una ricorsione.

## Passi successivi {#advanced-features-after-migration}

### Target multipli {#1-multi-target-deployment}

Definisci [target](../configuration/overview.md) nominati. Verifica dove risiedono i
file di input prima di spostare un comando su un altro host.

### Esecuzione condizionale {#2-conditional-execution}

Usa `when` su uno step per il lavoro opzionale. Mantieni incondizionati i controlli obbligatori.

### Prompt interattivi {#3-interactive-prompts}

Usa [Kit](../kit/index.md) per raccogliere scelte locali. Accetta input espliciti
in CI, dove nessuno può rispondere a un prompt.

### Tracciamento dell'avanzamento {#4-progress-tracking}

Assegna a ogni step il nome del suo risultato osservabile. Un controllo fallito dovrebbe indicare
all'operatore quale test eseguire direttamente.

## Risoluzione dei problemi {#common-gotchas}

### Percorsi {#1-path-differences}

Se manca un file, confronta la directory originale del pacchetto con la
directory da cui hai invocato Xec.

### Shell {#2-shell-differences}

Se il quoting modifica gli argomenti, usa l'[API degli argomenti
diretti](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Ambiente {#3-environment-variables}

Se un comando fa affidamento su `npm_package_*` o `npm_lifecycle_event`, fornisci
esplicitamente il valore richiesto. Controlla il nome della variabile senza registrarne il
contenuto nei log.

## Ottenere aiuto {#getting-help}

Usa `npm exec -- xec inspect tasks` per verificare il rilevamento dei task e il
[riferimento di run](../commands/built-in/run.md) per controllare le opzioni.

## Riepilogo {#summary}

La migrazione è completa quando le esecuzioni locali e in CI concordano sugli input,
sul risultato e sugli step saltati dopo un fallimento. Entrambe usano lo stesso task.
