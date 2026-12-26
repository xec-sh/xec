---
title: "Ricetta di integrazione con GitLab CI"
description: "Riutilizza un task di verifica Xec bloccato e mantieni l'accesso in produzione in un job GitLab separato."
slug: "/it/docs/recipes/integration/gitlab-ci"
locale: "it"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Ricetta di integrazione con GitLab CI {#gitlab-ci-integration-recipe}

## Riferimento di implementazione {#implementation-reference}

Il [comando run](../../commands/built-in/run.md) esegue il task di progetto.
Per dipendenze esplicite tra operazioni all'interno di un job, usa l'[API Pipeline](../../ops/pipeline.md).

## Panoramica {#overview}

Dichiara il [task ci condiviso](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
in `.xec/config.yaml`. Questo esempio utilizza npm. Esegui il commit delle
[impostazioni del registry di progetto](../../introduction/installation.md#project-installation),
di `package.json` con una dipendenza CLI esatta e di `package-lock.json`. GitLab
fornisce runner, artefatti dei job, variabili protette e pianificazione.

## Configurazione di base di GitLab CI {#basic-gitlab-ci-configuration}

### Pipeline semplice con Xec {#simple-pipeline-with-xec}

```yaml
image: node:24-bookworm-slim
stages: [verify, deploy]
variables:
  npm_config_cache: $CI_PROJECT_DIR/.npm
default:
  before_script:
    - npm ci
  cache:
    key:
      files: [package-lock.json]
    paths: [.npm/]
verify:
  stage: verify
  script:
    - npx --no-install xec run ci
```

Fissa il digest dell'immagine del runner selezionata per avere input CI immutabili. Valida le modifiche al workflow con gli [strumenti di configurazione CI di GitLab](https://docs.gitlab.com/ci/yaml/).

## Configurazione avanzata della pipeline {#advanced-pipeline-configuration}

### Distribuzione multi-ambiente {#multi-environment-deployment}

L'esempio seguente presuppone un comando di progetto protetto chiamato `activate`.
Registralo solo quando un produttore di artefatti è in grado di fornire la release approvata
e il relativo digest. Il task di verifica sopra esegue i test e non crea alcuna release.

```yaml
# Additional job in the pipeline above.
deploy-production:
  stage: deploy
  needs: [verify]
  environment: production
  resource_group: production
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'
      when: manual
  script:
    - npx --no-install xec activate
  variables:
    RELEASE_COMMIT: $CI_COMMIT_SHA
    DEPLOY_TARGET: production
```

Il comando deve rifiutare le prove di release mancanti e verificare l'artefatto
prima dell'attivazione. Configura le credenziali protette e l'ambiente di
distribuzione prima di abilitare il job. Il resource group serializza i job
all'interno di questo progetto.

## Configurazione di GitLab Runner {#gitlab-runner-configuration}

### Configurazione dell'esecutore Docker {#docker-executor-setup}

Seleziona un'immagine runner Node 24 mantenuta con gli strumenti richiesti dal job. Un'immagine Node non include automaticamente Docker, kubectl, Helm o le CLI cloud. Fornisci tali strumenti tramite l'immagine revisionata del runner anziché installare strumenti mutabili all'interno di ogni script.

### Esecutore Kubernetes {#kubernetes-executor}

Il runner gestisce l'identità del proprio pod e i limiti delle risorse. Concedi al job solo l'accesso al namespace richiesto dalla distribuzione. Non montare un socket Docker host senza restrizioni o un kubeconfig cluster-admin semplicemente per eseguire Xec.

## Gestione dei segreti {#secret-management}

### Uso delle variabili di GitLab CI {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Usa variabili protette, mascherate o di tipo file per le credenziali a seconda del caso; non stamparne i valori né effettuare il dump dell'ambiente del processo.

### Integrazione con Vault {#vault-integration}

Usa l'integrazione configurata del runner per segreti esterni per materializzare una credenziale limitata. Xec consuma il file o la variabile d'ambiente risultante. Scambio di token, audience e policy di trust appartengono a tale integrazione; uno script non deve inventare un percorso di lettura Vault non autenticato.

## Monitoraggio e notifiche {#monitoring-and-notifications}

### Notifiche sullo stato della pipeline {#pipeline-status-notifications}

Preferisci l'integrazione di notifica del provider. Un webhook personalizzato deve verificare la propria risposta e tenere l'URL fuori dai log:

```typescript
const webhook = process.env.STATUS_WEBHOOK;
if (!webhook) throw new Error('STATUS_WEBHOOK is required');
const response = await fetch(webhook, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ project: process.env.CI_PROJECT_PATH, pipeline: process.env.CI_PIPELINE_ID, status: process.env.CI_JOB_STATUS }),
  signal: AbortSignal.timeout(5000)
});
if (!response.ok) throw new Error(`Notification failed (${response.status})`);
```

Eseguilo nella fase di finalizzazione del provider; non lasciare che una notifica riuscita sostituisca il fallimento originale del job.

## Strategie di caching {#caching-strategies}

### Configurazione efficiente della cache {#efficient-caching-configuration}

Metti in cache i download del gestore di pacchetti usando la chiave del lockfile, come sopra. Tieni credenziali e stato mutabile della distribuzione fuori dalla cache. Una cache ripristinata non sostituisce l'installazione da lockfile né la verifica dell'artefatto.

## Ottimizzazione delle prestazioni {#performance-optimization}

### Esecuzione parallela dei job {#parallel-job-execution}

Usa i job GitLab per shard di test o OS/runtime indipendenti e la `Pipeline` condivisa di Xec per gli step all'interno di un job. Evita di moltiplicare entrambi i livelli di concorrenza oltre la capacità del runner.

## Funzionalità specifiche di GitLab {#gitlab-specific-features}

### Pipeline delle merge request {#merge-request-pipelines}

Esegui la verifica sulle merge request senza esporre le credenziali di produzione. Una pipeline di merge request non costituisce un'autorizzazione a distribuire il relativo codice sorgente in un ambiente protetto.

### Pipeline figlie dinamiche {#dynamic-child-pipelines}

Genera la configurazione figlia solo da dati revisionati del repository e validala con il parser di GitLab. Mantieni l'esecuzione del task Xec nel punto di ingresso esplicito dello script del job figlio; non valutare configurazioni arbitrarie come JavaScript.

## Configurazione Xec per GitLab {#xec-configuration-for-gitlab}

Dopo aver installato con `npm ci`, visualizza in anteprima lo stesso task dalla root del progetto.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Mantieni l'elenco dei controlli nel task. Il job GitLab definisce quando viene eseguito e
chi può consumarne i risultati.

## Caratteristiche delle prestazioni {#performance-characteristics}

### Prestazioni della pipeline {#pipeline-performance}

Misura separatamente le durate di installazione, build, test e consegna. Riutilizza un artefatto accettato dopo la verifica anziché ripetere la build durante la pubblicazione.

### Esecuzione dei job {#job-execution}

Imposta i timeout dei job del provider e delle operazioni in base al lavoro misurato. La cancellazione deve attendere la pulizia dei processi di proprietà prima che un altro job riutilizzi la stessa installazione.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

Una CLI mancante indica un'installazione dal lockfile incompleta. Un errore di risoluzione del target indica una configurazione di progetto mancante. Un errore di autorizzazione cloud appartiene al contratto delle credenziali del job. Diagnostica il livello fallito anziché ritentare l'intera distribuzione.

## Ricette correlate {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Distribuzione Node.js](../deployment/node-app-deploy.md)

## Vedi anche {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Configurazione](../../configuration/overview.md)
