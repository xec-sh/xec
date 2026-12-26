---
title: "Migration von npm-Skripten"
description: "Eine npm-Prüfung nach Xec migrieren und dabei Befehlsreihenfolge, Fehler und bestehende Aufrufer bewahren."
slug: "/de/docs/migration/from-npm-scripts"
locale: "de"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migration von npm-Skripten zu Xec {#migrating-from-npm-scripts-to-xec}

## Überblick {#overview}

Ein Shop prüft Katalogpreise, bevor er den Checkout testet. Ein ungültiger
Preis muss den Lauf stoppen. Verschieben Sie diese Entscheidung in einen
einzigen Xec-Task und belassen Sie beide Geschäftsregeln in den vorhandenen
Tests.

## Warum migrieren? {#why-migrate-to-xec}

### Wo npm-Skripte schwer wartbar werden {#limitations-of-npm-scripts}

Angenommen, `package.json` enthält dieses Skript und beide Dateien existieren.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

Die Kette funktioniert. Probleme beginnen, wenn CI sie mit anderen Flags
wiederholt oder ein anderer Entwickler einen Bereinigungsbefehl hinzufügt, der
den Exit-Status verdeckt.

### Was Xec hinzufügt {#xec-advantages}

Ein Task gibt jedem Schritt einen Namen, eine Reihenfolge und eine
Fehlerbehandlungsrichtlinie. CI und Entwickler können diesen Task vom selben
Projektstammverzeichnis aus prüfen und ausführen.

## Eine Migrationsstrategie wählen {#migration-strategies}

### Bestehende Aufrufer beibehalten {#strategy-1-gradual-migration}

[Installieren Sie die CLI lokal](../introduction/installation.md#project-installation)
und committen Sie die Lockfile. Vergleichen Sie den alten und den neuen Befehl
sowohl bei erfolgreichen als auch bei fehlschlagenden Eingaben. Ersetzen Sie
danach die alte Implementierung durch den
[Kompatibilitäts-Alias](#compatibility-bridge).

### Alle Aufrufer auf einmal umstellen {#strategy-2-full-migration}

Wenn das Projekt alle Aufrufer selbst kontrolliert, aktualisieren Sie CI,
Entwickleranleitungen und Editor-Tasks gemeinsam. Entfernen Sie das alte Skript
in derselben Änderung.

## Häufige Muster umziehen {#common-patterns-migration}

### Ein Befehl {#1-simple-commands}

Eine einzelne ausführbare Datei passt in das Feld `command` des Tasks.
[Ihre erste Automatisierung](../guides/automation/first-automation.md) enthält
einen vollständigen Katalogtest, den Sie aus einem leeren Projekt heraus
ausführen können.

### Befehle der Reihe nach {#2-sequential-commands}

Speichern Sie für den Shop beide Schritte in `.xec/config.yaml`. Standard ist
die sequenzielle Ausführung, wobei ein Fehler die übrigen regulären Schritte
stoppt.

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

Verwenden Sie die lokal installierte CLI. Zeigen Sie die Schrittreihenfolge in
der Vorschau an und führen Sie dann die Tests aus.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Machen Sie einen Katalogpreis ungültig. Der zweite Befehl muss fehlschlagen,
bevor der Checkout startet. Stellen Sie den Preis wieder her und bestätigen Sie,
dass beide Tests bestehen.

### Unabhängige Befehle {#3-parallel-commands}

Setzen Sie für unabhängige Schritte `parallel: true` und `maxConcurrent` auf
dem Task. Halten Sie die Prüfungen des Shops sequenziell, da der Checkout von
gültigen Preisen abhängt.

### Umgebungsvariablen {#4-environment-variables}

Verschieben Sie gemeinsame Einstellungen in `env` des Tasks. Verwenden Sie
`env` auf Schrittebene für einen einzelnen Befehl, zum Beispiel
`env: { NODE_ENV: test }`. Stellen Sie Secrets über den Runner bereit.

### Lifecycle-Hooks {#5-prepost-hooks}

Prüfen Sie vor dem Umstellen von Aufrufern auf `precheck` und `postcheck`. Ein
direkter Xec-Aufruf überspringt die Lifecycle-Hooks von npm. Verschieben Sie
erforderliche Vorbereitungen in einen früheren Schritt. Verwenden Sie
`alwaysRun: true` für Bereinigungen, die auch nach einem Fehler laufen müssen.
Sie müssen eine unvollständige Vorbereitung tolerieren.

### Plattformübergreifende Befehle {#6-cross-platform-commands}

Verwenden Sie auf jedem unterstützten Runner dieselbe ausführbare Datei und
dieselben Argumente. Prüfen Sie shell-spezifische Befehle wie `cp` oder
`export` separat.

## Komplexe Workflows {#complex-workflows}

### Build und Deployment {#build-and-deploy-pipeline}

Verwenden Sie eine [Pipeline](../ops/pipeline.md), wenn mehrere Prüfungen von
einem Build abhängen. Verifizieren Sie das resultierende Artefakt vor dem
Deployment. Folgen Sie bei Paketen dem [Release-Workflow](../ops/release.md),
um die Veröffentlichung genau der Archive fortzusetzen, die die Verifizierung
bestanden haben.

## Arbeiten mit Monorepos {#working-with-monorepos}

Führen Sie den Task vom Workspace-Root aus. Wenn Turbo bereits bestimmt,
welche Pakete zuerst gebaut werden müssen, rufen Sie dessen Graphen einmal auf.
Belassen Sie diese Abhängigkeitsreihenfolge in `turbo.json`.

## Migrations-Checkliste {#migration-checklist}

### 1. Ausgangszustand festhalten {#phase-1-setup}

Notieren Sie Arbeitsverzeichnis, Werkzeuge, Eingaben, Ausgaben und Exit-Codes.

### 2. Einen Befehl prüfen {#phase-2-migrate-simple-scripts}

Vergleichen Sie einen bekannten Fehler und Erfolg mit dem ursprünglichen
npm-Skript.

### 3. Reihenfolge prüfen {#phase-3-migrate-complex-workflows}

Lassen Sie einen frühen Schritt fehlschlagen. Prüfen Sie, dass abhängige Arbeit
stoppt und die Bereinigung läuft.

### 4. Jede Umgebung prüfen {#phase-4-migrate-environment-specific-scripts}

Testen Sie von einem sauberen Checkout aus mit `npm ci` und derselben
Node-Version wie in CI.

### 5. Aufrufer umstellen {#phase-5-complete-migration}

Suchen Sie nach verbleibenden Aufrufen von `npm run check`. Behalten Sie einen
Alias nur so lange bei, wie ein Aufrufer ihn noch benötigt.

## Kompatibilitätsbrücke {#compatibility-bridge}

Wenn andere Projekte `npm run check` aufrufen, ersetzen Sie das ursprüngliche
Skript nach der Migration aller Hooks durch diesen Alias.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Belassen Sie die Testbefehle in Xec. Ein Aufruf von `npm run check` innerhalb
des Xec-Tasks würde zu einer Rekursion führen.

## Wie es weitergeht {#advanced-features-after-migration}

### Mehrere Ziele {#1-multi-target-deployment}

Definieren Sie benannte [Ziele](../configuration/overview.md). Prüfen Sie, wo
die Eingabedateien liegen, bevor Sie einen Befehl auf einen anderen Host
verlagern.

### Bedingte Ausführung {#2-conditional-execution}

Verwenden Sie `when` eines Schritts für optionale Arbeit. Halten Sie
erforderliche Prüfungen unbedingt.

### Interaktive Eingabeaufforderungen {#3-interactive-prompts}

Verwenden Sie [Kit](../kit/index.md), um lokale Auswahlen abzufragen.
Akzeptieren Sie explizite Eingaben in CI, wo niemand eine Eingabeaufforderung
beantworten kann.

### Fortschrittsverfolgung {#4-progress-tracking}

Benennen Sie jeden Schritt nach seinem beobachtbaren Ergebnis. Eine
fehlgeschlagene Prüfung sollte dem Bediener mitteilen, welcher Test direkt
auszuführen ist.

## Fehlerbehebung {#common-gotchas}

### Pfade {#1-path-differences}

Wenn eine Datei fehlt, vergleichen Sie das ursprüngliche Paketverzeichnis mit
dem Verzeichnis, in dem Sie Xec aufgerufen haben.

### Shells {#2-shell-differences}

Wenn Maskierung die Argumente verändert, verwenden Sie die
[API für direkte Argumente](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Umgebung {#3-environment-variables}

Wenn ein Befehl auf `npm_package_*` oder `npm_lifecycle_event` angewiesen ist,
übergeben Sie den erforderlichen Wert explizit. Prüfen Sie den Variablennamen,
ohne seinen Inhalt zu protokollieren.

## Hilfe erhalten {#getting-help}

Verwenden Sie `npm exec -- xec inspect tasks`, um die Erkennung zu prüfen, und
die [Run-Referenz](../commands/built-in/run.md), um Optionen nachzuschlagen.

## Zusammenfassung {#summary}

Die Migration ist abgeschlossen, wenn lokale Läufe und CI-Läufe bei den
Eingaben, dem Ergebnis und den nach einem Fehler übersprungenen Schritten
übereinstimmen. Beide verwenden denselben Task.
