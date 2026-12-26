---
sidebar_position: 2
title: "CI/CD-Pipelines erstellen"
description: "Einen Xec-Task lokal und in CI ausführen, seinen Fehlerpfad testen und ein akzeptiertes Artefakt ans Deployment übergeben."
slug: "/de/docs/guides/automation/ci-cd-pipelines"
locale: "de"
canonicalId: "guides/automation/ci-cd-pipelines"
canonicalSha256: "1805ec7df5212c34"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - .xec/commands/verify.ts
  - .xec/tests/first-automation.test.js
---

# CI/CD-Pipelines erstellen {#building-cicd-pipelines}

Geben Sie Mitwirkenden und dem CI-Runner denselben Befehl:
`pnpm exec xec run ci`. Beginnen Sie mit einem geordneten Task. Fügen Sie einen
Projektbefehl hinzu, wenn Sie eine typisierte Schnittstelle, einen
Abhängigkeitsgraphen oder einen maschinenlesbaren Bericht benötigen.

## Warum Xec für CI/CD? {#why-xec-for-cicd}

Ein Reviewer sollte einen fehlgeschlagenen Job anhand desselben Commits und
derselben Lockfile reproduzieren können. Das Repository legt fest, was zu prüfen
ist. Der CI-Anbieter stellt Runner, Ereignis, Berechtigungen und
Artefaktspeicher bereit. Ein Paket-Build-System wie Turbo kann weiterhin
Workspace-Reihenfolge und Caching übernehmen.

## Grundlegende Pipeline-Struktur {#basic-pipeline-structure}

### Einfache Build-Pipeline {#simple-build-pipeline}

Verwenden Sie ein Node-Projekt mit `src/index.mjs` und `test/unit.test.mjs`.
Wenn Sie gerade die [Katalogprüfung](./first-automation.md) abgeschlossen
haben, können Sie deren Task `check` behalten und `task: check` anstelle des
folgenden Unit-Test-Schritts verwenden. Für das Beispiel wie beschrieben sind
beide Dateien erforderlich. Folgen Sie der
[Projektinstallation](../../introduction/installation.md#project-installation),
um die veröffentlichte CLI zu pinnen und die Lockfile zu committen. Führen Sie
die folgenden Tasks in `.xec/config.yaml` zusammen.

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

Führen Sie den Befehl vom Repository-Root aus. Installieren Sie bei einem
frischen Checkout zuerst die gesperrten Abhängigkeiten.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Die Vorschau beschreibt die konfigurierten Schritte, ohne die Tests
auszuführen. Um die Fehlerbehandlung in einer Wegwerfkopie zu prüfen, fügen Sie
einen Syntaxfehler in `src/index.mjs` ein. Der Befehl muss fehlschlagen, bevor
der Test-Runner startet. Beheben Sie den Fehler und führen Sie den Befehl erneut
aus. Um eine einzelne fehlgeschlagene Suite zu isolieren, verwenden Sie
`pnpm exec xec run ci:unit`.

### Pipeline mit Phasen {#pipeline-with-stages}

Schritte laufen der Reihe nach ab und stoppen standardmäßig bei einem
unbehandelten Fehler. Geben Sie jedem Kind-Task ein Timeout, wenn seine
ausführbare Datei eine spezifische Frist benötigt. Setzen Sie ein separates
Budget für den gesamten CI-Job. Wenn Ihr Projekt bereits einen Build-Befehl hat,
rufen Sie ihn einmal im Task nach den Prüfungen auf. Bei einem Workspace mit
einem Build-Graphen lassen Sie dessen Build-Tool die Voraussetzungen auflösen.

Verwenden Sie
[mehrstufige Tasks](../../configuration/tasks/multi-step-tasks.md) für geordnete
Prüfungen oder unabhängige Gruppen. Für Abhängigkeiten zwischen bestimmten
Schritten verwenden Sie `Pipeline` aus `@xec-sh/ops/pipeline` innerhalb eines
Projektbefehls. Das [Testbeispiel](./testing.md#test-suite-manager) zeigt, wie
man einen Abhängigkeitsfehler ohne CI-Runner testet.

## GitHub-Actions-Integration {#github-actions-integration}

### Xec-gestützte GitHub Action {#xec-powered-github-action}

Das
[GitHub-Actions-Rezept](../../recipes/integration/github-actions.md#complete-cicd-workflow)
checkt den Quellcode aus, stellt die Toolchain bereit, installiert aus der
eingefrorenen Lockfile und führt `ci` aus. Eine Änderung an der Suite gehört in
den Task.

### CI-Pipeline-Skript {#ci-pipeline-script}

Als Beispiel mit Optionen registriert das Xec-Repository `verify` in
`.xec/commands/verify.ts`. Prüfen Sie in einem Checkout von Xec mit
installierten Abhängigkeiten beide Pläne.

```bash
pnpm exec xec verify --dry-run
pnpm exec xec verify --ci --dry-run
```

Der lokale Plan prüft Projekttypen und testet den Verifizierungsbefehl sowie
einführende Beispiele. Der CI-Plan fügt Paket-Builds und Release-Fixtures hinzu.
Führen Sie einen der Pläne aus, indem Sie `--dry-run` entfernen. Beide Befehle
stoppen bei einem Fehler. `pnpm exec xec verify --audit` ist eine separate
Online-Prüfung gegen OSV. Zeigen Sie sie mit `--audit --dry-run` in der Vorschau
an, bevor Sie sie in einem eingeschränkten Job verwenden. Diese Optionen gehören
zum Befehl dieses Repositories. Definieren Sie Ihre eigenen Befehle unter
[`.xec/commands`](../../commands/custom/creating-commands.md).

## Multi-Umgebungs-Deployments {#multi-environment-deployments}

### Progressive Deployment-Pipeline {#progressive-deployment-pipeline}

1. Erstellen Sie den Kandidaten einmal. Erfassen Sie Quell-Commit, Toolchain und
   Artefakt-Digest.
2. Testen Sie das tatsächliche Artefakt. Bewahren Sie die Ergebnisse zusammen
   mit seinem Digest auf.
3. Verlangen Sie eine Freigabe für das vorgesehene Ziel und die vorherige
   Revision. Prüfen Sie den Digest nach der Übertragung und vor der Aktivierung.
4. Prüfen Sie die aktive Revision und Gesundheit auf dem ersten Ziel, bevor Sie
   die übrigen zulassen.
   [Üben Sie einen fehlgeschlagenen Canary lokal](./deployment.md#simple-file-based-deployment).

## Docker-basiertes CI/CD {#docker-based-cicd}

### Erstellen und Testen in Containern {#building-and-testing-in-containers}

Verwenden Sie ein geprüftes Build-Image und einen pro Job isolierten Workspace.
Führen Sie denselben Task innerhalb des Images aus. Halten Sie native
Abhängigkeiten über Betriebssysteme, Architekturen und Laufzeitversionen
hinweg getrennt. Ein Smoke-Test des finalen Images sollte seinen echten
Einstiegspunkt starten und die Bereitschaft prüfen, bevor der Job den
Image-Digest erfasst.

### Kubernetes-Deployment-Pipeline {#kubernetes-deployment-pipeline}

Übergeben Sie einem geschützten Deployment-Job den akzeptierten Image-Digest
sowie den genauen Cluster, Namespace und Workload. Lassen Sie den
Cluster-Controller den Rollout durchführen. Beobachten Sie die angeforderte
Generation und die bereiten Replicas, bevor Sie den Job als erfolgreich
markieren. Halten Sie Deployment-Anmeldedaten aus Pull-Request-Jobs heraus.

## Erweiterte Pipeline-Funktionen {#advanced-pipeline-features}

### Bedingte Ausführung {#conditional-execution}

In `Pipeline` erzeugt eine falsche `condition` einen erfolgreich übersprungenen
Schritt. Nachfolgende Schritte können weiterlaufen. Eine fehlgeschlagene
Voraussetzung überspringt ihre abhängigen Schritte normalerweise mit
`success: false`. Wenn eine Freigabe zwingend erforderlich ist, verlangen Sie
einen positiven Nachweis vor der Deployment-Aktion. Eine übersprungene Prüfung
kann diesen nicht liefern.

### Matrix-Tests {#matrix-testing}

Verwenden Sie eine Provider-Matrix, um verschiedene Node-Versionen oder
Betriebssysteme bereitzustellen. Verwenden Sie eine Pipeline-`matrix` für
Eingabekombinationen, die sich einen Runner teilen können. Varianten laufen
innerhalb ihrer Schrittgruppe sequenziell. Die Option `concurrency` begrenzt
gleichzeitige Gruppen.

### Pipeline-Überwachung {#pipeline-monitoring}

`Pipeline.run` akzeptiert einen `onEvent`-Beobachter für `step-start`,
`step-output` und `step-complete`. Halten Sie sensible Ausgaben aus Logs fern.
Ein fehlgeschlagener Beobachter kann den Lauf abbrechen. Prüfen Sie bei
zurückgegebenen Ergebnissen `success`, `status` und die einzelnen Schritte,
bevor Sie ein Artefakt akzeptieren.

## Integration mit CI/CD-Plattformen {#integration-with-cicd-platforms}

### GitLab-CI-Integration {#gitlab-ci-integration}

Verwenden Sie in einem Job, in dem das gepinnte Node und pnpm verfügbar sind,
die eingefrorene Installation und `pnpm exec xec run ci` als die beiden
Job-Befehle. Bewahren Sie Wegwerfberichte im Artefaktverzeichnis des Jobs auf
und beschränken Sie geschützte Variablen auf das Deployment.

### Jenkins-Pipeline {#jenkins-pipeline}

Verwenden Sie dieselben Befehle in einem sauberen Agent-Workspace. Lassen Sie
den Shell-Schritt den Exit-Status weitergeben. Wenn der Job einen numerischen
Status erfasst, lassen Sie die Stage bei einem Wert ungleich null explizit
fehlschlagen. Sammeln Sie Berichte in der Abschlussphase des Jobs.

## Bewährte Praktiken {#best-practices}

### 1. Pipeline als Code {#1-pipeline-as-code}

Prüfen Sie Task, Projektbefehle und Lockfile gemeinsam im Review. Nehmen Sie den
kürzesten Reproduktionsbefehl in die Ausgabe des fehlgeschlagenen Jobs auf.

### 2. Umgebungskonfiguration {#2-environment-configuration}

Deklarieren Sie Laufzeitversionen und Dienstanforderungen. Reservieren Sie
separate Ports, temporäre Verzeichnisse und Datenbanknamen für parallele Läufe.

### 3. Secrets-Verwaltung {#3-secrets-management}

Verwenden Sie anonyme Lesezugriffe für öffentliche Abhängigkeiten. Stellen Sie
eine Publisher-Identität nur dem geschützten Upload-Vorgang bereit. Behandeln
Sie Code aus einem Pull Request als nicht vertrauenswürdig.

### 4. Artefakt-Verwaltung {#4-artifact-management}

Bewahren Sie akzeptierte Bytes und ihre Verifizierungsnachweise über
Wiederholungsversuche hinweg auf. Verwenden Sie für Paket-Releases die
[Ops-Release-API](../../ops/release.md), um denselben Batch vorzubereiten, zu
veröffentlichen und abzugleichen. Ein Cache-Treffer allein begründet keine
Akzeptanz.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

| Symptom | Erste Prüfung |
| --- | --- |
| Task fehlt | Prüfen Sie das Checkout-Stammverzeichnis und den Task-Namen in `.xec/config.yaml`. |
| Vorschau bestanden, aber Ausführung fehlgeschlagen | Prüfen Sie den ersten tatsächlichen Befehl, installierte Werkzeuge und Test-Fixtures. |
| Eine erforderliche Prüfung wurde übersprungen | Untersuchen Sie das Abhängigkeitsergebnis, Bedingungen und Abbruchstatus. |
| Aktivierung hat das Zeitlimit überschritten | Lesen Sie die ursprüngliche Operation und die aktive Revision, bevor Sie einen erneuten Versuch in Betracht ziehen. |

## Nächste Schritte {#next-steps}

- [Einen Projekt-Workflow entwerfen](./workflow-design.md)
- [Testautomatisierung](./testing.md)
- [Pipeline-API](../../ops/pipeline.md)

## Zusammenfassung {#summary}

Derselbe Repository-Befehl sollte einen CI-Fehler lokal reproduzieren. Das
Deployment übernimmt die verifizierte Ausgabe dieses Befehls und protokolliert,
was jedes Ziel erreicht hat.
