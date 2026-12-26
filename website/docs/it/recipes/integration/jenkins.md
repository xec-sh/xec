---
title: "Ricetta di integrazione Jenkins"
description: "Usa lo stesso task di verifica Xec nelle pipeline Jenkins dichiarative e scripted."
slug: "/it/docs/recipes/integration/jenkins"
locale: "it"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Ricetta di integrazione Jenkins {#jenkins-integration-recipe}

## Riferimento di implementazione {#implementation-reference}

`apps/xec/src/commands/run.ts` implementa il punto di ingresso degli script; `packages/ops/src/pipeline/index.ts` fornisce passaggi ed esiti condivisi.

## Panoramica {#overview}

Jenkins seleziona agenti, credenziali e confini dei job. Usa il
[task ci condiviso](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
per offrire agli sviluppatori e a Jenkins un unico elenco di verifiche. Scegli uno degli stili di
pipeline riportati sotto.

## Pipeline dichiarativa {#declarative-pipeline}

### Pipeline Jenkins di base {#basic-jenkins-pipeline}

Predisponi un agente etichettato `node24` con Node 24 e gli strumenti richiesti.
Questi esempi usano npm. Esegui il commit delle [impostazioni del registro di progetto](../../introduction/installation.md#project-installation),
di una dipendenza `@xec-sh/cli` fissata e del lockfile npm.

```groovy
pipeline {
  agent { label 'node24' }
  options {
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
  }
  stages {
    stage('Install') { steps { sh 'npm ci' } }
    stage('Verify') { steps { sh 'npx --no-install xec run ci' } }
  }
}
```

Questo esempio usa step di agente Unix. Usa lo step `bat` o `powershell` di Jenkins su un agente Windows. Consulta la [sintassi della pipeline Jenkins](https://www.jenkins.io/doc/book/pipeline/syntax/) per le direttive e i plugin installati.

## Pipeline avanzata con Docker {#advanced-pipeline-with-docker}

### Pipeline Docker multi-stage {#multi-stage-docker-pipeline}

Usa un agente abilitato per Docker e sottoposto a revisione quando l'applicazione costruisce o distribuisce effettivamente immagini. Mantieni il digest dell'immagine e l'accettazione dell'artefatto nello script di deployment Xec dell'applicazione. Eseguire Xec all'interno di un container non garantisce automaticamente un accesso sicuro al demone Docker dell'host.

## Pipeline scripted {#scripted-pipeline}

### Generazione dinamica della pipeline {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Mantieni le fasi selezionate dinamicamente limitate ai dati di progetto sottoposti a revisione. Non costruire codice shell dal testo delle pull request.

## Libreria condivisa Jenkins {#jenkins-shared-library}

### Libreria pipeline Xec {#xec-pipeline-library}

Mantieni la selezione dell'agente e il binding delle credenziali nella libreria condivisa. Chiama
`npx --no-install xec run ci` dal progetto estratto. Modificare le
verifiche richiede quindi una sola revisione nel repository del progetto.

## Pipeline Blue Ocean {#blue-ocean-pipeline}

### Configurazione visiva della pipeline {#visual-pipeline-configuration}

Assegna alle fasi Jenkins nomi corrispondenti a confini significativi come installazione, verifica e attivazione. Gli eventi strutturati della pipeline di Xec descrivono i passaggi interni a una fase. Un visualizzatore cambia la presentazione, non il contratto di esecuzione.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC con job Xec {#jcasc-with-xec-jobs}

Gestisci etichette degli agenti, credenziali e configurazione dei job tramite Jenkins Configuration as Code e i plugin dei job installati. Xec non fornisce uno schema JCasC separato. Valida la configurazione rispetto alle versioni esatte dei plugin presenti su quel controller.

## Gestione delle credenziali {#credentials-management}

### Uso delle credenziali Jenkins {#using-jenkins-credentials}

In un job protetto separato, associa le credenziali solo durante l'esecuzione del
[comando di progetto](../../commands/custom/creating-commands.md) approvato.
Questo esempio presuppone un comando `activate` definito dal progetto che verifica una
release di staging sottoposta a revisione. Non eseguire mai questo job su un checkout non fidato.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Il comando legge `process.env.DEPLOY_TOKEN` e deve mantenerlo fuori dai log. I permessi di deployment appartengono comunque al provider configurato.

## Monitoraggio delle prestazioni {#performance-monitoring}

### Raccolta delle metriche della pipeline {#pipeline-metrics-collection}

Registra la durata e lo stato di uscita della fase di verifica. Quando il job
utilizza già una [pipeline Ops](../../ops/pipeline.md), il risultato dell'esecuzione
include anche `duration`, `status` e una suddivisione per singolo passaggio. Raccogli questi dati
dall'invocazione originale. Preserva un esito fallito anche se il caricamento delle metriche riesce.

## Agenti Jenkins con Xec {#jenkins-agents-with-xec}

### Configurazione dell'agente Docker {#docker-agent-configuration}

Costruisci l'immagine dell'agente da una base Node 24 sottoposta a revisione e fissane il digest in Jenkins. Installa le dipendenze del progetto con il lockfile all'interno del job. Tieni le credenziali SSH, del registro e del cloud fuori dall'immagine.

### Agente Kubernetes {#kubernetes-agent}

Il plugin Kubernetes di Jenkins possiede il pod dell'agente. Il suo service account deve corrispondere agli accessi richiesti dal job e i limiti di risorse devono riflettere la concorrenza dichiarata. Un agente Kubernetes non è automaticamente un target di deployment.

## Configurazione Xec per Jenkins {#xec-configuration-for-jenkins}

Prima di modificare la configurazione dell'agente, riproduci il job dalla root del
repository con la stessa versione di Node.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Se `ci` manca, controlla la dichiarazione del task e la directory di lavoro.

## Caratteristiche delle prestazioni {#performance-characteristics}

### Prestazioni della pipeline {#pipeline-performance}

Misura separatamente l'installazione dei pacchetti, la compilazione, i test e il trasferimento. Riutilizza gli artefatti verificati e le cache di download dei pacchetti senza memorizzare in cache credenziali o stati di installazione mutabili.

### Suggerimenti per l'ottimizzazione {#optimization-tips}

Parallelizza i job di verifica indipendenti entro la capacità dell'agente. Serializza le mutazioni su una singola installazione. Non eseguire contemporaneamente una matrice Jenkins e un pool interno illimitato di worker sulla stessa macchina.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

Verifica la versione di Node dell'agente, l'installazione tramite lockfile, la root del progetto e l'ambito delle credenziali del provider. Se un job viene interrotto, attendi la pulizia delle risorse possedute e ispeziona lo stato registrato del target prima di riavviare un deployment.

## Ricette correlate {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Deployment Docker](../deployment/docker-deploy.md)

## Vedi anche {#see-also}

- [API Pipeline](../../ops/pipeline.md)
- [Comando CLI Run](../../commands/built-in/run.md)
