---
sidebar_position: 4
title: "Automazione dei test"
description: "Esegui test mirati tramite i task di Xec e verifica che i prerequisiti falliti blocchino le azioni successive."
slug: "/it/docs/guides/automation/testing"
locale: "it"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Automazione dei test {#test-automation}

Un comando di test efficace ti consente di riprodurre un errore in locale e indica alla CI quando fermarsi. Testa anche l'automazione stessa. In particolare, una verifica fallita deve impedire l'esecuzione dell'azione dipendente.

## Panoramica {#overview}

Scegli l'interfaccia più piccola adatta alla suite.

| Esigenza | Responsabile |
| --- | --- |
| Asserzioni, fixture, snapshot e report dei test | Il test runner esistente |
| Un comando con nome o verifiche ordinate | Un task in `.xec/config.yaml` |
| Opzioni, un piano leggibile dalla macchina o un grafo delle dipendenze | Un comando di progetto in `.xec/commands/` che usa Ops |
| Versioni del runtime, container di servizio e conservazione dei report | Il provider CI |

## Automazione degli unit test {#unit-testing-automation}

### Test runner di base {#basic-test-runner}

L'[esempio CI](./ci-cd-pipelines.md#simple-build-pipeline) definisce `ci:unit` e il task contenitore `ci`. In un progetto con la CLI pubblicata installata, esegui prima la suite che fallisce più piccola, poi verifica il percorso completo.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Se un package definisce già il proprio comando di unit test, punta il task a quel comando. Mantieni la configurazione del test runner e la selezione dei file in un unico posto.

### Gestore delle suite di test {#test-suite-manager}

Per un grafo delle dipendenze, testa il risultato osservabile di un errore. Con `@xec-sh/ops` nelle dipendenze di sviluppo del progetto, salva questo file come `.xec/tests/gate.test.mjs`. Avvia un processo Node reale che esce con codice 7 e verifica che la funzione dipendente non venga mai eseguita.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Aggiungi un task alla mappatura `tasks` esistente in `.xec/config.yaml`.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

Il test ha esito positivo quando la pipeline interna fallisce nel modo previsto. Rimuovi `dependsOn` in una copia usa e getta e conferma che il test rilevi l'errore. Ripristinalo prima di aggiungere `- task: test:automation` ai passaggi di `ci`. Per le verifiche in produzione, propaga il risultato di una pipeline fallita al chiamante. L'[API Pipeline](../../ops/pipeline.md) documenta anche l'annullamento e gli observer.

## Test di integrazione {#integration-testing}

### Test delle API {#api-testing}

Avvia un'istanza usa e getta su una porta univoca. Attendi l'identità di servizio prevista e la disponibilità entro una scadenza. Esegui una richiesta pubblica, verificane la risposta e controlla qualsiasi effetto persistito tramite una seconda richiesta. Una porta che accetta connessioni dimostra soltanto che qualcosa è in ascolto.

### Test del database {#database-testing}

Assegna a ciascun worker un database o uno schema di sua proprietà. Esegui le migrazioni reali ed esercita una transazione tramite lo stesso driver usato dall'applicazione. Per una scrittura ritentata, verifica il conteggio finale delle righe e i valori. Registra un database mancante come requisito non soddisfatto quando il job promette la copertura di integrazione.

## Test end-to-end {#end-to-end-testing}

### Test nel browser con Playwright {#browser-testing-with-playwright}

Esegui il build una sola volta, controlla le route generate e servi quello stesso output al browser. Testa un URL diretto, il ricaricamento, la navigazione lato client e il focus da tastiera. Includi una verifica prima dell'idratazione se il prodotto promette contenuti renderizzati lato server.

Il task `docs:build` del repository Xec esegue Lumen e il controllo delle route. Il relativo flusso di lavoro del sito web esegue poi gli esempi CLI documentati e la suite browser. Il job browser esegue esplicitamente il provisioning di Chromium. Conserva una traccia in caso di errore e rimuovi credenziali e dati personali prima di condividerla.

### Test su dispositivi mobili {#mobile-testing}

Testa il viewport piccolo con input touch e navigazione da tastiera. Includi l'apertura di un menu, un cambio di route e il ritorno alla pagina precedente. Traccia la copertura su dispositivi fisici separatamente dall'emulazione nel browser.

## Test delle prestazioni {#performance-testing}

### Test di carico {#load-testing}

Mantieni fissi l'artefatto, la macchina, il set di dati e il mix di richieste. Misura una baseline, riscalda il servizio, quindi esegui lo stesso carico di lavoro sul candidato. Separa i campioni a freddo da quelli a caldo. Riporta insieme il numero di campioni, il tasso di errore, il throughput e i percentili di latenza.

### Stress test {#stress-testing}

Usa un ambiente isolato e definisci una condizione di arresto prima di aumentare la concorrenza. Verifica come il servizio si riprende quando il traffico torna alla normalità. Rileva l'utilizzo delle risorse e le richieste incomplete in modo che un throughput inferiore non possa apparire come un miglioramento della latenza.

## Test di sicurezza {#security-testing}

### Scansione delle vulnerabilità {#vulnerability-scanning}

Esegui l'audit delle dipendenze del progetto rispetto al grafo bloccato. Mantieni il report dell'audit legato al digest del lockfile. Traccia i dati di advisory non disponibili come verifica incompleta. Un test per l'accesso negato deve verificare che il record protetto sia rimasto invariato oltre a controllare la risposta.

## Gestione dei dati di test {#test-data-management}

### Generatore di dati di test {#test-data-generator}

Mantieni i dati sintetici nelle fixture del runner. Registra il seed e l'identificativo del worker per ogni fallimento. Se un test richiede l'avanzamento del tempo, inietta un clock o usa i controlli temporali del runner. Mantieni orologi reali per i test di scadenza e annullamento.

## Test continui {#continuous-testing}

### Test in modalità watch {#watch-mode-testing}

Esponi un task locale separato per il comando watch del test runner. La CI richiede un'invocazione finita con una scadenza. Un processo in modalità watch che ha stampato un esito positivo continua a possedere risorse finché non termina.

### Analisi dell'impatto dei test {#test-impact-analysis}

Usa il grafo delle dipendenze dello strumento di workspace per i package interessati. Includi i package dipendenti dalle interfacce pubbliche modificate. Una modifica al lockfile, alla configurazione condivisa o all'automazione può influire su più package, quindi esegui la suite più ampia quando l'insieme interessato è incerto.

## Reportistica dei test {#test-reporting}

### Reporter completo dei test {#comprehensive-test-reporter}

Conserva il report del test runner per i dettagli delle asserzioni e usa il risultato della pipeline per spiegare quali fasi sono state eseguite.

| Campo | Interpretazione |
| --- | --- |
| `status` | Stato complessivo `success`, `failed` o `cancelled`. |
| `steps[].skipped` | Controlla la condizione o il prerequisito fallito. Uno skip non fornisce alcuna prova di test superato. |
| `steps[].continued` | È stato consentito a uno step fallito di continuare. Esaminalo prima di accettare il risultato. |
| `steps[].outputTruncated` | L'output conservato è parziale. Preserva un report del runner appropriato. |

## Best practice {#best-practices}

### 1. Isolamento dei test {#1-test-isolation}

Crea le risorse per ogni esecuzione e registra la pulizia non appena la titolarità è nota. Chiudi i client prima di arrestare i relativi servizi. Fai emergere gli errori di pulizia insieme all'errore originale del test.

### 2. Gestione dei test instabili {#2-flaky-test-management}

Conserva il primo errore, il suo seed e gli input esatti. Ritenta una verifica di disponibilità di sola lettura entro la sua scadenza. Per una scrittura con una risposta persa, riconcilia l'operazione originale prima di inviare un'altra richiesta.

### 3. Parallelizzazione dei test {#3-test-parallelization}

Pianifica i worker tra i vari livelli. Due job CI che eseguono tre suite con quattro worker ciascuna possono usare 24 worker. Imposta i limiti nel punto in cui il lavoro viene pianificato e misura connessioni al database, memoria e contesa sul disco.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

| Sintomo | Diagnostica |
| --- | --- |
| Un'azione dipendente è stata eseguita dopo un errore | Controlla i nomi in `dependsOn` e qualsiasi impostazione `continueOnError`. |
| Il task si blocca dopo aver superato i test | Controlla la modalità watch, i socket aperti e gli hook di teardown. |
| Una funzione con timeout continua l'esecuzione | Passa `ctx.signal` all'operazione attesa e attendi la pulizia. Gli step funzione richiedono cooperazione. |
| Il browser supera i test su un output vecchio | Controlla la directory servita e la revisione prodotta dallo step di build. |

## Prossimi passi {#next-steps}

- [Testa i comandi di progetto](../../commands/custom/command-testing.md)
- [Integrazione con GitHub Actions](../../recipes/integration/github-actions.md)
- [Simula un errore di deployment](./deployment.md#simple-file-based-deployment)

## Riepilogo {#summary}

Un report di test utile identifica l'asserzione fallita, il lavoro saltato e le risorse che richiedono ancora pulizia. Esercita quel percorso di reportistica prima di affidargli il controllo di accesso di un deployment.
