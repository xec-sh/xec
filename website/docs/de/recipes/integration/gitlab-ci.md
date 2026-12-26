---
title: "Rezept für die GitLab-CI-Integration"
description: "Einen gesperrten Xec-Verifizierungs-Task wiederverwenden und den Produktionszugriff in einem separaten GitLab-Job isolieren."
slug: "/de/docs/recipes/integration/gitlab-ci"
locale: "de"
canonicalId: "recipes/integration/gitlab-ci"
canonicalSha256: "d3f5575cf9148cfa"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
---

# Rezept für die GitLab-CI-Integration {#gitlab-ci-integration-recipe}

## Implementierungsreferenz {#implementation-reference}

Der [run-Befehl](../../commands/built-in/run.md) führt den Projekt-Task aus.
Für explizite Abhängigkeiten zwischen Operationen innerhalb eines Jobs verwenden Sie die
[Pipeline-API](../../ops/pipeline.md).

## Übersicht {#overview}

Deklarieren Sie den [gemeinsamen CI-Task](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
in `.xec/config.yaml`. Dieses Beispiel verwendet npm. Committen Sie die
[Projekt-Registry-Einstellungen](../../introduction/installation.md#project-installation),
`package.json` mit einer exakten CLI-Abhängigkeit sowie `package-lock.json`. GitLab
stellt Runner, Job-Artefakte, geschützte Variablen und Zeitpläne bereit.

## Grundlegende GitLab-CI-Konfiguration {#basic-gitlab-ci-configuration}

### Einfache Pipeline mit Xec {#simple-pipeline-with-xec}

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

Fixieren Sie den Digest des gewählten Runner-Images für unveränderliche CI-Eingaben. Validieren Sie Workflow-Änderungen mit den [CI-Konfigurationswerkzeugen von GitLab](https://docs.gitlab.com/ci/yaml/).

## Erweiterte Pipeline-Konfiguration {#advanced-pipeline-configuration}

### Bereitstellung in mehreren Umgebungen {#multi-environment-deployment}

Das folgende Beispiel setzt einen geschützten Projektbefehl namens `activate` voraus.
Registrieren Sie ihn nur, wenn ein Artefakt-Erzeuger das freigegebene Release
und dessen Digest liefern kann. Der obige Verifizierungs-Task führt Tests aus und erstellt kein Release.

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

Der Befehl muss fehlende Release-Nachweise ablehnen und das Artefakt
vor der Aktivierung verifizieren. Konfigurieren Sie geschützte Zugangsdaten und die Deployment-Umgebung,
bevor Sie den Job aktivieren. Die Resource Group serialisiert Jobs
innerhalb dieses Projekts.

## GitLab-Runner-Konfiguration {#gitlab-runner-configuration}

### Einrichtung des Docker-Executors {#docker-executor-setup}

Wählen Sie ein gepflegtes Node-24-Runner-Image mit den Werkzeugen, die der Job benötigt. Ein Node-Image enthält nicht automatisch Docker, kubectl, Helm oder Cloud-CLIs. Stellen Sie diese über das geprüfte Image des Runners bereit, anstatt in jedem Skript veränderliche Werkzeuge nachzuinstallieren.

### Kubernetes-Executor {#kubernetes-executor}

Der Runner besitzt seine Pod-Identität und Ressourcenlimits. Gewähren Sie dem Job nur den Namespace-Zugriff, den sein Deployment benötigt. Binden Sie nicht einfach einen uneingeschränkten Host-Docker-Socket oder eine Cluster-Admin-Kubeconfig ein, nur um Xec auszuführen.

## Geheimnisverwaltung {#secret-management}

### Verwendung von GitLab-CI-Variablen {#using-gitlab-ci-variables}

```typescript
// Inside the project's activation command
const commit = process.env.RELEASE_COMMIT;
const target = process.env.DEPLOY_TARGET;
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('A full release commit is required');
if (target !== 'staging' && target !== 'production') throw new Error('Select a declared deployment target');
console.log(`Prepared inputs for ${target} at ${commit}`);
```

Verwenden Sie je nach Bedarf geschützte, maskierte oder Dateivariablen für Zugangsdaten; geben Sie deren Werte niemals aus und dumpen Sie nicht die Prozessumgebung.

### Vault-Integration {#vault-integration}

Nutzen Sie die konfigurierte Integration für externe Geheimnisse des Runners, um zeitlich begrenzte Zugangsdaten bereitzustellen. Xec konsumiert die resultierende Datei oder Umgebungsvariable. Token-Austausch, Audience und Vertrauensrichtlinie gehören zu dieser Integration; ein Skript darf keinen unauthentifizierten Lese-Pfad für Vault erfinden.

## Überwachung und Benachrichtigungen {#monitoring-and-notifications}

### Benachrichtigungen zum Pipeline-Status {#pipeline-status-notifications}

Bevorzugen Sie die Benachrichtigungsintegration des Anbieters. Ein eigener Webhook muss seine Antwort prüfen und die URL aus den Protokollen heraushalten:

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

Führen Sie dies in der Finalisierungsphase des Anbieters aus; lassen Sie eine erfolgreiche Benachrichtigung nicht den ursprünglichen Job-Fehler überschreiben.

## Caching-Strategien {#caching-strategies}

### Effiziente Caching-Konfiguration {#efficient-caching-configuration}

Cachen Sie Downloads des Paketmanagers wie oben über den Lockfile-Schlüssel. Halten Sie Zugangsdaten und veränderlichen Deployment-Zustand aus dem Cache heraus. Ein wiederhergestellter Cache ersetzt weder die Installation anhand des Lockfiles noch die Artefaktverifizierung.

## Leistungsoptimierung {#performance-optimization}

### Parallele Job-Ausführung {#parallel-job-execution}

Verwenden Sie GitLab-Jobs für unabhängige OS-/Runtime- oder Test-Shards und die gemeinsame Xec-`Pipeline` für Schritte innerhalb eines Jobs. Vermeiden Sie es, beide Nebenläufigkeitsebenen über die Kapazität des Runners hinaus zu multiplizieren.

## GitLab-spezifische Funktionen {#gitlab-specific-features}

### Merge-Request-Pipelines {#merge-request-pipelines}

Führen Sie die Verifizierung bei Merge Requests aus, ohne Produktionszugangsdaten offenzulegen. Eine Merge-Request-Pipeline ist keine Autorisierung, ihren Quellstand in eine geschützte Umgebung bereitzustellen.

### Dynamische Child-Pipelines {#dynamic-child-pipelines}

Erzeugen Sie Child-Konfigurationen ausschließlich aus geprüften Repository-Daten und validieren Sie sie mit dem Parser von GitLab. Belassen Sie die Xec-Task-Ausführung im expliziten Skript-Einstiegspunkt des Child-Jobs; werten Sie beliebige Konfigurationen nicht als JavaScript aus.

## Xec-Konfiguration für GitLab {#xec-configuration-for-gitlab}

Prüfen Sie denselben Task nach der Installation mit `npm ci` vom Projektstamm aus in der Vorschau.

```bash
npx --no-install xec run ci --dry-run
npx --no-install xec run ci
```

Belassen Sie die Liste der Prüfungen im Task. Der GitLab-Job legt fest, wann er läuft und
wer seine Ergebnisse verwenden darf.

## Leistungsmerkmale {#performance-characteristics}

### Pipeline-Leistung {#pipeline-performance}

Messen Sie Installations-, Build-, Test- und Auslieferungsdauern getrennt. Verwenden Sie ein akzeptiertes Artefakt nach der Verifizierung weiter, statt den Build während der Veröffentlichung zu wiederholen.

### Job-Ausführung {#job-execution}

Setzen Sie Job-Fristen des Anbieters und Operations-Timeouts basierend auf gemessener Arbeit. Ein Abbruch muss die Bereinigung eigener Prozesse abwarten, bevor ein anderer Job dieselbe Installation wiederverwendet.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

Eine fehlende CLI weist auf eine unvollständige Lockfile-Installation hin. Ein Fehler bei der Zielauflösung deutet auf eine fehlende Projektkonfiguration hin. Ein Cloud-Autorisierungsfehler gehört zum Zugangsdatenvertrag des Jobs. Diagnostizieren Sie die fehlgeschlagene Schicht, statt das gesamte Deployment blind zu wiederholen.

## Verwandte Rezepte {#related-recipes}

- [GitHub Actions](github-actions.md)
- [Jenkins](jenkins.md)
- [Node.js-Deployment](../deployment/node-app-deploy.md)

## Siehe auch {#see-also}

- [Pipeline-API](../../ops/pipeline.md)
- [Konfiguration](../../configuration/overview.md)
