---
sidebar_position: 1
title: "Ihre erste Xec-Automatisierung"
description: "Machen Sie aus einer Katalogpreisregel eine wiederholbare Prüfung für Entwicklung und CI."
slug: "/de/docs/guides/automation/first-automation"
locale: "de"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Ihre erste Xec-Automatisierung {#your-first-xec-automation}

Ein Shop importiert Preise in Cent. Ein Wert von `12.50` würde zwölfeinhalb Cent bedeuten, weshalb das Team dies vor der Veröffentlichung des Katalogs abfangen möchte. Geben Sie Entwicklung und CI einen einzigen Befehl, `xec run check`, der bei fehlerhaften Daten fehlschlägt.

## Voraussetzungen {#prerequisites}

Beginnen Sie in einem Projekt mit Node.js 22.18 oder neuer, pnpm und der [lokal installierten CLI](../../introduction/installation.md#project-installation). Führen Sie die Beispiele aus dem Verzeichnis aus, in dem `package.json` liegt. Prüfen Sie, ob `pnpm exec xec --version` die von Ihnen gepinnte Version ausgibt.

Legen Sie zwei Verzeichnisse an: `test` und `.xec`. Die folgenden drei Dateien bilden die vollständige Prüfung. Node führt die Assertions aus und Xec stellt dem Team eine benannte Aufgabe bereit. Es muss kein Build ausgeführt und kein Dienst gestartet werden.

## Den Katalogtest schreiben {#your-first-script}

### 1. Einen kleinen Katalog anlegen {#1-create-a-simple-script}

Speichern Sie diese Liste als `catalog.json`. Ein kostenloser Artikel ist zulässig.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Ungültige Daten die Prüfung fehlschlagen lassen {#2-add-error-handling}

Erstellen Sie `test/catalog.test.mjs`. Hinterlegen Sie die Preisregel direkt im Test, damit dieser genau erklären kann, welches Produkt fehlgeschlagen ist.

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

### 3. Festlegen, wohin Interaktion gehört {#3-make-it-interactive}

Dieselbe Datei sollte im Terminal und in der CI identisch bestehen oder fehlschlagen. Halten Sie den Test unbeaufsichtigt. Wenn eine Redakteurin oder ein Redakteur Hilfe bei der Auswahl eines Katalogs benötigt, legen Sie diese Auswahl vor dem Start der Prüfung in einen separaten [Kit-Prompt](../../kit/index.md).

## Konfigurationsdateien verwenden {#using-configuration-files}

### `.xec/config.yaml` erstellen {#create-xecconfigyaml}

Geben Sie der Prüfung einen Namen und eine Frist. Xec führt den Test direkt aus.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Die konfigurierte Aufgabe ausführen {#use-configuration-in-scripts}

Führen Sie `pnpm exec xec inspect tasks` aus und suchen Sie nach `check`. Lassen Sie sich zuerst die Vorschau der Aufgabe anzeigen und führen Sie sie dann aus.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

Der erste Befehl zeigt den Plan. Der zweite führt den Test aus und beendet sich für den Beispielkatalog erfolgreich. Ändern Sie `priceCents` des Bechers von `1250` auf `12.50` und führen Sie den zweiten Befehl erneut aus. Es wird ein Exit-Status ungleich null erwartet. Führen Sie `node --test test/catalog.test.mjs` aus, um die Assertion direkt zu sehen. Stellen Sie `1250` wieder her und wiederholen Sie die Prüfung.

## Automatisierung über mehrere Umgebungen {#multi-environment-automation}

### Lokale und Remote-Ausführung {#local-and-remote-execution}

Checken Sie für die CI exakt dieselbe Revision aus und führen Sie `pnpm install --frozen-lockfile` aus. Verwenden Sie `pnpm exec xec run check` im Verifizierungsschritt des [GitHub-Actions-Rezepts](../../recipes/integration/github-actions.md#complete-cicd-workflow). Das Rezept nutzt `ci` für eine größere Suite, ersetzen Sie dort also den Aufgabennamen durch den Namen aus diesem Projekt.

Wenn der Katalog auf einem anderen Host liegt, entscheiden Sie, welche Kopie validiert werden soll. Ein lokales `readFile` liest die lokale Kopie, selbst wenn ein Skript zusätzlich [SSH-Befehle](../../targets/ssh/overview.md) ausführt.

### Automatisierung in Docker-Containern {#docker-container-automation}

Stellen Sie für einen Containertest Node, den Test und den Katalog in derselben Arbeitsverzeichnis-Struktur bereit. Führen Sie die Prüfung innerhalb dieser Umgebung aus. Die bloße Angabe eines Containernamens kopiert keine Dateien und installiert keine Werkzeuge.

## Parallele Ausführung {#parallel-execution}

Eine zweite unabhängige Katalogprüfung kann in derselben Test-Suite liegen. Halten Sie die Veröffentlichung hinter dem erfolgreichen Abschluss aller erforderlichen Prüfungen. Für separate Befehle mit unterschiedlichen Voraussetzungen verwenden Sie eine [Pipeline](../../ops/pipeline.md).

## Bewährte Praktiken {#best-practices}

### 1. Den Fehler erhalten {#1-always-handle-errors}

Eine nicht abgefangene Assertion lässt den Runner bereits fehlschlagen. Fangen Sie sie nur ab, um nützlichen Kontext hinzuzufügen, und reichen Sie den Fehler danach weiter.

### 2. Die Umgebung begrenzen {#2-use-environment-variables-safely}

Der Test liest öffentliche Fixture-Daten. Er benötigt weder ein Registry- noch ein Deployment-Token.

### 3. Fortschrittsrückmeldung geben {#3-provide-progress-feedback}

Benennen Sie jeden Test nach der Regel, die er durchsetzt. Geben Sie bei Fehlschlägen die Produktkennung an, damit die Redaktion die richtige Zeile korrigieren kann.

### 4. Wiederholungen sicher machen {#4-make-scripts-idempotent}

Die Prüfung lässt die Eingabe unverändert. Führen Sie sie zweimal gegen dieselbe Datei aus, bevor Sie sie in die CI aufnehmen.

## Häufige Muster {#common-patterns}

### Bereinigung beim Beenden {#cleanup-on-exit}

Wenn ein späterer Test eine temporäre Kopie anlegt, registrieren Sie die Bereinigung beim Test-Runner, sobald die Kopie existiert. Entfernen Sie nur die Kopie, die diesem Test gehört.

### Bedingte Ausführung {#conditional-execution}

Legen Sie fest, ob ein fehlender Katalog ein Fehler ist. Hier ist er erforderlich, sodass ein fehlgeschlagener Lesevorgang die Prüfung stoppt.

### Vorlagen mit Variablen {#template-with-variables}

Belassen Sie den Dateinamen fest, bis ein zweiter Katalog hinzukommt. Wenn Sie einen [Aufgabenparameter](../../commands/built-in/run.md#task-parameters) hinzufügen, validieren Sie den ausgewählten Katalog gegen eine zulässige Menge.

## Fehlerbehebung {#troubleshooting}

### Befehl nicht gefunden {#command-not-found}

Prüfen Sie `node --version` und `pnpm exec xec --version`. Verwenden Sie `pnpm exec xec inspect tasks`, um zu bestätigen, dass Xec `check` gefunden hat.

### Zugriff verweigert {#permission-denied}

Der Runner benötigt Lesezugriff auf beide Dateien. Prüfen Sie deren Eigentümerschaft und das Arbeitsverzeichnis, bevor Sie Berechtigungen ändern.

### Skripte debuggen {#debugging-scripts}

Führen Sie den Node-Test direkt aus dem Projektstammverzeichnis aus. Wenn er dort besteht, vergleichen Sie die Aufgabenvorschau mit dem Befehl, den Sie gerade ausgeführt haben.

## Zusammenfassung {#summary}

Der Test kapselt eine Geschäftsregel. Die Aufgabe gibt ihr einen stabilen Namen und eine Frist. Die CI führt exakt dieselbe Prüfung gegen die Revision aus, die ausgeliefert werden soll.

## Nächste Schritte {#next-steps}

- [Einen typisierten Projektbefehl mit einer vorhandenen Ops-Prüfung hinzufügen](./workflow-design.md)
- [Mehrere Prüfungen der Reihe nach ausführen](./ci-cd-pipelines.md#simple-build-pipeline)
- [Ein bestehendes npm-Skript migrieren](../../migration/from-npm-scripts.md)
- [Ein Paket-Release verifizieren](../../ops/release.md)
