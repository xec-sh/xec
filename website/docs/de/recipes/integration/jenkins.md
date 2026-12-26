---
title: "Jenkins-Integrationsrezept"
description: "Dieselbe Xec-Verifizierungsaufgabe in deklarativen und skriptbasierten Jenkins-Pipelines verwenden."
slug: "/de/docs/recipes/integration/jenkins"
locale: "de"
canonicalId: "recipes/integration/jenkins"
canonicalSha256: "eea4b669745d8c40"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Jenkins-Integrationsrezept {#jenkins-integration-recipe}

## Implementierungsreferenz {#implementation-reference}

`apps/xec/src/commands/run.ts` implementiert den Skript-Einstiegspunkt; `packages/ops/src/pipeline/index.ts` stellt gemeinsame Schritte und Ergebnisse bereit.

## Überblick {#overview}

Jenkins wählt Agents, Anmeldeinformationen und Job-Grenzen aus. Nutzen Sie den
[gemeinsamen CI-Task](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline),
um Entwicklern und Jenkins eine einheitliche Liste von Prüfungen bereitzustellen. Wählen Sie unten einen der beiden
Pipeline-Stile.

## Deklarative Pipeline {#declarative-pipeline}

### Grundlegende Jenkins-Pipeline {#basic-jenkins-pipeline}

Stellen Sie einen Agent mit dem Label `node24`, Node 24 und den erforderlichen Werkzeugen bereit.
Diese Beispiele verwenden npm. Committen Sie die [Projekt-Registry-Einstellungen](../../introduction/installation.md#project-installation),
eine fest gepinnte `@xec-sh/cli`-Abhängigkeit und das npm-Lockfile.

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

Dieses Beispiel nutzt Unix-Agent-Schritte. Verwenden Sie auf einem Windows-Agent den `bat`- oder `powershell`-Schritt von Jenkins. Informationen zu installierten Direktiven und Plugins finden Sie in der [Jenkins-Pipeline-Syntax](https://www.jenkins.io/doc/book/pipeline/syntax/).

## Erweiterte Pipeline mit Docker {#advanced-pipeline-with-docker}

### Mehrstufige Docker-Pipeline {#multi-stage-docker-pipeline}

Verwenden Sie einen geprüften Docker-fähigen Agent, wenn die Anwendung tatsächlich Images baut oder bereitstellt. Belassen Sie den Image-Digest und die Artefaktabnahme im Xec-Deployment-Skript der Anwendung. Die Ausführung von Xec innerhalb eines Containers gewährt nicht automatisch sicheren Zugriff auf den Docker-Daemon des Hosts.

## Skriptbasierte Pipeline {#scripted-pipeline}

### Dynamische Pipeline-Generierung {#dynamic-pipeline-generation}

```groovy
node('node24') {
  checkout scm
  stage('Install') { sh 'npm ci' }
  stage('Verify') { sh 'npx --no-install xec run ci' }
}
```

Beschränken Sie dynamisch ausgewählte Stages auf geprüfte Projektdaten. Erzeugen Sie keinen Shell-Quellcode aus Pull-Request-Texten.

## Jenkins Shared Library {#jenkins-shared-library}

### Xec-Pipeline-Bibliothek {#xec-pipeline-library}

Halten Sie Agent-Auswahl und Bindung von Anmeldeinformationen in der Shared Library. Rufen Sie
`npx --no-install xec run ci` aus dem ausgecheckten Projekt auf. Eine Änderung der
Prüfungen erfordert dann nur noch ein einziges Review im Projekt-Repository.

## Blue-Ocean-Pipeline {#blue-ocean-pipeline}

### Visuelle Pipeline-Konfiguration {#visual-pipeline-configuration}

Benennen Sie Jenkins-Stages nach aussagekräftigen Grenzen wie Installation, Verifizierung und Aktivierung. Die strukturierten Pipeline-Ereignisse von Xec beschreiben Schritte innerhalb einer Stage. Eine visuelle Ansicht verändert die Darstellung, nicht den Ausführungsvertrag.

## Jenkins Configuration as Code {#jenkins-configuration-as-code}

### JCasC mit Xec-Jobs {#jcasc-with-xec-jobs}

Verwalten Sie Agent-Labels, Anmeldeinformationen und Job-Konfiguration über die installierten Plugins für Jenkins Configuration as Code und Jobs. Xec stellt kein separates JCasC-Schema bereit. Validieren Sie die Konfiguration gegen exakt die Plugin-Versionen auf diesem Controller.

## Anmeldeinformationsverwaltung {#credentials-management}

### Verwendung von Jenkins-Anmeldeinformationen {#using-jenkins-credentials}

Binden Sie in einem separaten geschützten Job Anmeldeinformationen nur während der Ausführung des
freigegebenen [Projektbefehls](../../commands/custom/creating-commands.md).
Dieses Beispiel setzt einen projektdefinierten `activate`-Befehl voraus, der ein
geprüftes Staging-Release verifiziert. Führen Sie diesen Job niemals auf einem nicht vertrauenswürdigen Checkout aus.

```groovy
node('node24') {
  checkout scm
  sh 'npm ci'
  withCredentials([string(credentialsId: 'staging-deploy-token', variable: 'DEPLOY_TOKEN')]) {
    sh 'npx --no-install xec activate'
  }
}
```

Der Befehl liest `process.env.DEPLOY_TOKEN` und muss diesen aus den Logs heraushalten. Deployment-Berechtigungen verbleiben weiterhin beim konfigurierten Anbieter.

## Leistungsüberwachung {#performance-monitoring}

### Erfassung von Pipeline-Metriken {#pipeline-metrics-collection}

Erfassen Sie die Dauer und den Exit-Status der Verifizierungs-Stage. Wenn der Job
bereits eine [Ops-Pipeline](../../ops/pipeline.md) verwendet, enthält dessen Ausführungsergebnis auch
`duration`, `status` und eine Aufschlüsselung je Schritt. Erheben Sie diese Werte aus dem
ursprünglichen Aufruf. Bewahren Sie ein fehlgeschlagenes Ergebnis auch dann auf, wenn das Hochladen der Metriken erfolgreich war.

## Jenkins-Agents mit Xec {#jenkins-agents-with-xec}

### Docker-Agent-Konfiguration {#docker-agent-configuration}

Bauen Sie das Agent-Image auf einer geprüften Node-24-Basis auf und pinnen Sie dessen Digest in Jenkins. Installieren Sie Projektabhängigkeiten im Job über das Lockfile. Halten Sie SSH-, Registry- und Cloud-Anmeldeinformationen außerhalb des Images.

### Kubernetes-Agent {#kubernetes-agent}

Das Jenkins-Kubernetes-Plugin verwaltet den Agent-Pod. Dessen Service-Account muss zu den erforderlichen Zugriffen des Jobs passen, und seine Ressourcenlimits sollten die deklarierte Parallelität widerspiegeln. Ein Kubernetes-Agent ist nicht automatisch ein Deployment-Ziel.

## Xec-Konfiguration für Jenkins {#xec-configuration-for-jenkins}

Reproduzieren Sie vor einer Änderung der Agent-Konfiguration den Job vom Repository-Stammverzeichnis
mit derselben Node-Version.

```bash
npm ci
npx --no-install xec inspect tasks
npx --no-install xec run ci
```

Wenn `ci` fehlt, prüfen Sie die Task-Deklaration und das Arbeitsverzeichnis.

## Leistungsmerkmale {#performance-characteristics}

### Pipeline-Leistung {#pipeline-performance}

Messen Sie Paketinstallation, Kompilierung, Tests und Übertragung getrennt. Verwenden Sie verifizierte Artefakte und Paket-Download-Caches wieder, ohne Anmeldeinformationen oder veränderliche Installationszustände zwischenzuspeichern.

### Optimierungstipps {#optimization-tips}

Parallelisieren Sie unabhängige Verifizierungsjobs innerhalb der Agent-Kapazität. Serialisieren Sie Änderungen an derselben Installation. Betreiben Sie nicht gleichzeitig eine Jenkins-Matrix und einen unbegrenzten inneren Worker-Pool auf derselben Maschine.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

Prüfen Sie die Node-Version des Agents, die Lockfile-Installation, das Projekt-Stammverzeichnis und den Geltungsbereich der Anbieter-Anmeldeinformationen. Wird ein Job unterbrochen, warten Sie die zugehörige Bereinigung ab und prüfen Sie den aufgezeichneten Zustand des Ziels, bevor Sie ein Deployment neu starten.

## Verwandte Rezepte {#related-recipes}

- [GitHub Actions](github-actions.md)
- [GitLab CI](gitlab-ci.md)
- [Docker-Deployment](../deployment/docker-deploy.md)

## Siehe auch {#see-also}

- [Pipeline-API](../../ops/pipeline.md)
- [CLI-Run-Befehl](../../commands/built-in/run.md)
