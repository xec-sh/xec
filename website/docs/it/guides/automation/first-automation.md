---
sidebar_position: 1
title: "La tua prima automazione con Xec"
description: "Trasforma una regola sui prezzi del catalogo in un controllo ripetibile per sviluppatori e CI."
slug: "/it/docs/guides/automation/first-automation"
locale: "it"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# La tua prima automazione con Xec {#your-first-xec-automation}

Un negozio importa i prezzi in centesimi. Un valore di `12.50` significherebbe dodici centesimi e mezzo, quindi il team vuole intercettarlo prima di pubblicare il catalogo. Offri agli sviluppatori e alla CI un unico comando, `xec run check`, che fallisce in presenza di dati errati.

## Prerequisiti {#prerequisites}

Inizia in un progetto con Node.js 22.18 o successivo, pnpm e la [CLI installata localmente](../../introduction/installation.md#project-installation). Esegui gli esempi dalla directory che contiene `package.json`. Verifica che `pnpm exec xec --version` stampi la versione fissata.

Crea due directory, `test` e `.xec`. I tre file seguenti costituiscono il controllo completo. Node esegue le asserzioni e Xec fornisce al team un singolo task con nome. Non c'è alcuna build o servizio da avviare.

## Scrivere il test del catalogo {#your-first-script}

### 1. Creare un piccolo catalogo {#1-create-a-simple-script}

Salva questo elenco come `catalog.json`. Un articolo gratuito è valido.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Far fallire il controllo sui dati non validi {#2-add-error-handling}

Crea `test/catalog.test.mjs`. Inserisci la regola sui prezzi nel test in modo che possa spiegare esattamente quale prodotto ha fallito.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Decidere dove collocare l'interazione {#3-make-it-interactive}

Lo stesso file deve avere esito positivo o negativo in modo identico in un terminale e in CI. Mantieni il test non presidiato. Se un editor necessita di aiuto per scegliere un catalogo, inserisci tale scelta in un [prompt di Kit](../../kit/index.md) separato prima di avviare il controllo.

## Uso dei file di configurazione {#using-configuration-files}

### Creare `.xec/config.yaml` {#create-xecconfigyaml}

Assegna al controllo un nome e una scadenza. Xec esegue il test direttamente.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Eseguire il task configurato {#use-configuration-in-scripts}

Esegui `pnpm exec xec inspect tasks` e cerca `check`. Visualizza l'anteprima del task, quindi eseguilo.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

Il primo comando mostra il piano. Il secondo esegue il test e termina con successo per il catalogo di esempio. Cambia il valore `priceCents` della tazza da `1250` a `12.50` ed esegui nuovamente il secondo comando. Aspettati un codice di uscita diverso da zero. Esegui `node --test test/catalog.test.mjs` per vedere direttamente l'asserzione. Ripristina `1250` e ripeti il controllo.

## Automazione multi-ambiente {#multi-environment-automation}

### Esecuzione locale e remota {#local-and-remote-execution}

Per la CI, esegui il checkout della stessa revisione ed esegui `pnpm install --frozen-lockfile`. Usa `pnpm exec xec run check` nel passaggio di verifica della [ricetta GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). La ricetta usa `ci` per una suite più ampia, quindi sostituiscilo con il nome del task di questo progetto.

Se il catalogo risiede su un altro host, decidi quale copia validare. Un `readFile` locale legge la copia locale anche quando uno script esegue inoltre [comandi SSH](../../targets/ssh/overview.md).

### Automazione con container Docker {#docker-container-automation}

Per un test in container, fornisci Node, il test e il catalogo nella stessa struttura di directory di lavoro. Esegui il controllo all'interno di quell'ambiente. Passare soltanto il nome di un container non copia i file né installa gli strumenti.

## Esecuzione parallela {#parallel-execution}

Un secondo controllo indipendente del catalogo può risiedere nella stessa suite di test. Mantieni la pubblicazione dopo il superamento di ogni controllo obbligatorio. Per comandi separati con prerequisiti diversi, usa una [pipeline](../../ops/pipeline.md).

## Best practice {#best-practices}

### 1. Preservare l'errore {#1-always-handle-errors}

Un'asserzione non intercettata fa già fallire il runner. Intercettala solo per aggiungere contesto utile, poi propaga l'errore.

### 2. Limitare l'ambiente {#2-use-environment-variables-safely}

Il test legge dati pubblici di fixture. Non richiede alcun registro né token di deploy.

### 3. Fornire feedback sullo stato di avanzamento {#3-provide-progress-feedback}

Dai a ogni test il nome della regola che applica. Includi l'identificatore del prodotto nei fallimenti in modo che chi modifica i dati possa correggere la riga giusta.

### 4. Rendere sicure le riesecuzioni {#4-make-scripts-idempotent}

Il controllo lascia invariato l'input. Eseguilo due volte sullo stesso file prima di aggiungerlo alla CI.

## Pattern comuni {#common-patterns}

### Pulizia all'uscita {#cleanup-on-exit}

Se un test successivo crea una copia temporanea, registra la pulizia con il test runner appena la copia esiste. Rimuovi solo la copia di proprietà di quel test.

### Esecuzione condizionale {#conditional-execution}

Decidi se un catalogo mancante sia un errore. Qui è obbligatorio, quindi una lettura fallita interrompe il controllo.

### Template con variabili {#template-with-variables}

Mantieni fisso il nome del file finché non c'è un secondo catalogo. Quando aggiungi un [parametro del task](../../commands/built-in/run.md#task-parameters), valida il catalogo selezionato rispetto a un insieme consentito.

## Risoluzione dei problemi {#troubleshooting}

### Comando non trovato {#command-not-found}

Controlla `node --version` e `pnpm exec xec --version`. Usa `pnpm exec xec inspect tasks` per confermare che Xec abbia trovato `check`.

### Permesso negato {#permission-denied}

Il runner ha bisogno dell'accesso in lettura a entrambi i file. Controllane i permessi di proprietà e la directory di lavoro prima di modificare i permessi.

### Debug degli script {#debugging-scripts}

Esegui il test Node direttamente dalla radice del progetto. Se lì ha successo, confronta l'anteprima del task con il comando che hai appena eseguito.

## Riepilogo {#summary}

Il test possiede una regola di business. Il task le assegna un nome stabile e una scadenza. La CI esegue lo stesso controllo sulla revisione che intende rilasciare.

## Prossimi passi {#next-steps}

- [Aggiungere un comando di progetto tipizzato usando un controllo Ops esistente](./workflow-design.md)
- [Eseguire diversi controlli in ordine](./ci-cd-pipelines.md#simple-build-pipeline)
- [Spostare uno script npm esistente](../../migration/from-npm-scripts.md)
- [Verificare il rilascio di un pacchetto](../../ops/release.md)
