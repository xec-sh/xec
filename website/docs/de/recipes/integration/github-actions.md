---
title: "GitHub-Actions-Integration"
description: "Ein gesichertes Xec-Projekt auf einem GitHub-Runner einrichten und denselben Verifizierungs-Task wie lokal aufrufen."
slug: "/de/docs/recipes/integration/github-actions"
locale: "de"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# GitHub-Actions-Integration {#github-actions-integration}

## Problem {#problem}

Ein Test, der zum lokalen Befehl eines Entwicklers hinzugefügt wurde, kann aus der CI verschwinden, wenn ein Workflow eine zweite Liste von Prüfungen pflegt. Geben Sie dem Job einen einzigen Projekteinstiegspunkt und belassen Sie die Runner-Einrichtung in GitHub Actions.

## Lösung {#solution}

Verwenden Sie eine eingecheckte `.xec/config.yaml` für die Prüfungen und eine festgeschriebene Entwicklungsabhängigkeit zu `@xec-sh/cli`. Ein Pull Request kann dann denselben Code mit schreibgeschütztem Repository-Zugriff und ohne Veröffentlichungs-Zugangsdaten ausführen.

## Schnelles Beispiel {#quick-example}

Beginnen Sie mit dem [`ci`-Task](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline). Nach dem Checkout und einer Frozen-Installation rufen Sie ihn in einem Schritt auf.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` ist der Task-Name des Projekts. Verwenden Sie in einem Repository mit einem typisierten Verifizierungsbefehl stattdessen dessen deklarierte Schnittstelle. Das Xec-Repository verwendet beispielsweise `pnpm exec xec verify --ci` für seine Automatisierungsprüfungen.

## Vollständige GitHub-Actions-Rezepte {#complete-github-actions-recipes}

### Einrichtung der Xec-Action {#xec-action-setup}

Die [setup-pnpm-Action](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm) läuft mit Node-Built-ins, bevor Xec installiert wird. Sie liest die exakte `packageManager`-Version aus der `package.json` des ausgecheckten Projekts und erfordert einen passenden Eintrag im ersten Dokument von `pnpm-lock.yaml`. Plattform und Architektur des Runners wählen das `@pnpm/exe.*`-Archiv aus. Die Action lädt es anonym von `https://registry.omnitron.dev/` herunter, verifiziert vor dem Entpacken SHA-512 und prüft die Version der ausführbaren Datei.

Führen Sie zuerst `actions/setup-node` aus. Lassen Sie Registry-Zugangsdaten weg und führen Sie die Frozen-Installation im **nächsten** Schritt aus, damit sie den neuen `PATH` und die isolierte npm-Konfiguration sieht. Für native Abhängigkeiten unter Linux setzen Sie `node-gyp: 'true'` unter `with`, um den Shim und die Header der gewählten Node-Laufzeit zu verwenden. Andere Plattformen ignorieren diese Option.

Das Beispiel verwendet die Action aus einem geprüften Xec-Commit. Sie können sie wiederverwenden, ohne Skripte in Ihr Repository zu kopieren. In Xec selbst nutzen die Workflows `./.github/actions/setup-pnpm`, um die ausgecheckte Revision zu testen. Konfigurieren Sie den [Registry-Zugriff](../../introduction/installation.md#project-installation) und committen Sie das Lockfile, bevor Sie den Workflow aktivieren.

### Vollständiger CI/CD-Workflow {#complete-cicd-workflow}

Speichern Sie dies als `.github/workflows/ci.yml` in dem Projekt, das den `ci`-Task enthält. Dieser Job deckt die Validierung ab. Belassen Sie das Deployment in einem geschützten Job, der ein akzeptiertes Artefakt vom geprüften Commit verarbeitet.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

Das Beispiel pinnt die Action-Revisionen. Überprüfen Sie diese Pins und die Node-Matrix zusammen mit Änderungen an den unterstützten Laufzeitumgebungen des Projekts.

### Xec-Skripte für CI/CD {#xec-scripts-for-cicd}

Wenn ein Task typisierte Optionen oder strukturierte Ausgaben benötigt, registrieren Sie einen Befehl in `.xec/commands/`. Überlassen Sie dem Befehl Argumentvalidierung, Schrittreihenfolge, Fristen und Fehlerweiterleitung. Prüfen Sie seine generierte Hilfe, bevor Sie ihn in einem Job verwenden. Ein Automatisierungsbefehl kann einen Plan melden, ohne ihn auszuführen, sofern das Projekt diese Option implementiert.

### Matrix-Tests {#matrix-testing}

Jeder Matrix-Job installiert den festgeschriebenen Abhängigkeitsgraphen auf seiner eigenen Laufzeit. Mit `fail-fast: false` lässt ein Fehler auf einer älteren Node-Version den Job auf einer neueren Node-Version dennoch zu Ende laufen. Nehmen Sie Laufzeit und Plattform in Artefaktnamen auf. Behalten Sie einen festgelegten Erzeuger für den Release-Batch bei, damit getrennte Läufe keine konkurrierenden Bytes veröffentlichen können.

### Wiederverwendbare Workflows {#reusable-workflows}

Teilen Sie die Runner-Einrichtung über `workflow_call`, wenn mehrere Projekte denselben Vertrag nutzen. Halten Sie den Befehl fest und übergeben Sie eingeschränkte Eingaben wie unterstützte Laufzeitversionen. Vermeiden Sie es, beliebigen Shell-Text anzunehmen oder jedes Secret vom Aufrufer weiterzuleiten.

## Anwendungsbeispiele {#usage-examples}

Wenn das gepinnte `pnpm` bereits verfügbar ist, reproduzieren Sie den fehlgeschlagenen Matrix-Job aus einem sauberen Checkout auf derselben Node-Version.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

Die Vorschau hilft dabei, die Reihenfolge zu prüfen. Erst der letzte Aufruf führt die Prüfungen aus. In diesem Beispiel isoliert `pnpm exec xec run ci:unit` die Tests.

## Best Practices {#best-practices}

Halten Sie privilegierte Veröffentlichungen von Pull Requests getrennt. Wenn eine Veröffentlichung einen erfolgreichen `push` auf `main` erfordert, verifizieren Sie Workflow, Event, Branch, Commit und Abschlussstatus vor dem ersten Upload. Die [Release-API](../../ops/release.md) von Ops stellt einen gemeinsamen Veröffentlichungspfad für Projektbefehle bereit. Ein erfolgreicher Test auf einem PR-Merge-Ref deckt eine andere Quellidentität ab.

## Fehlerbehebung {#troubleshooting}

### Workflow-Debugging {#workflow-debugging}

| Symptom | Prüfen |
| --- | --- |
| Lockfile-Abweichung des Paketmanagers | Den exakten `packageManager` und das erste YAML-Dokument im Lockfile. |
| `pnpm` fehlt | Den Bootstrap-Schritt, seinen Exit-Status und ob die Installation erst in einem späteren Schritt startet. |
| `Task 'ci' not found` | Checkout-Verzeichnis, `.xec/config.yaml` und den Task-Namen. |
| Job meldet Erfolg nach fehlgeschlagenem Test | Schritt-Fehlerbehandlung, übersprungene Bedingungen und ob der Befehl das fehlgeschlagene Ergebnis weiterreicht. |

### Berechtigungsprobleme {#permission-issues}

Ein Lesefehler während der Installation von Abhängigkeiten erfordert die Prüfung von Registry-URLs, Scope-Konfiguration und angeforderter Version. Öffentliche Xec-Pakete sind ohne Publisher-Token verfügbar. Bei einem Berechtigungsfehler für Artefakte oder Deployments prüfen Sie den betroffenen Job und die geschützte Umgebung separat.

## Verwandte Themen {#related-topics}

- [CI/CD-Pipelines](../../guides/automation/ci-cd-pipelines.md)
- [Projektbefehle](../../commands/custom/creating-commands.md)
- [Deployment-Automatisierung](../../guides/automation/deployment.md)
