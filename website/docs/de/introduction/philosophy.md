---
sidebar_position: 3
sidebar_label: "Philosophie"
title: "Philosophie & Designprinzipien"
description: "Entscheiden Sie, was in einen Test, einen Task oder einen Befehl gehört und wie Ausführungsfehler behandelt werden."
slug: "/de/docs/introduction/philosophy"
locale: "de"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Philosophie & Designprinzipien {#philosophy--design-principles}

Ein Shop akzeptiert kostenlose Muster, lehnt aber Cent-Bruchteile ab. Wo sollte diese Regel liegen? Legen Sie sie im Katalogtest ab. Geben Sie dem Test mit einem Xec-Task einen stabilen Namen. Entwickler und CI können nun `xec run check` ausführen, ohne die Regel neu zu implementieren.

## Kernphilosophie {#core-philosophy}

### Einmal schreiben, überall ausführen {#write-once-execute-anywhere}

Xec bietet lokalen Befehlen sowie Befehlen über SSH, Docker und Kubernetes eine gemeinsame Ausführungs-API. Dennoch bestimmt das Ziel, welche Programme, Dateien und Berechtigungen verfügbar sind. Um ein Ergebnis zu reproduzieren, übertragen Sie dieselben Eingaben und Werkzeuge an jedes Ziel.

## Designprinzipien {#design-principles}

### 1. Klein anfangen {#1-simplicity-without-sacrifice}

Ein benannter Task mit einem `command` reicht aus, um einen Test auszuführen. Führen Sie TypeScript erst dann ein, wenn die nächste Aktion vom Ergebnis abhängt.

### 2. Daten von Befehlen trennen {#2-safety-by-default}

Verwenden Sie ein Argument-Array für Werte wie Dateinamen. Prüfen Sie, welche Dateien der Aufrufer auswählen darf, bevor Sie sie an ein Programm übergeben.

### 3. Vorhandene Werkzeuge kombinieren {#3-composability}

Überlassen Sie dem Test-Runner das Melden von Assertions und dem Build-Tool die Reihenfolge der Pakete. Xec koordiniert die Operationen, die über diese Grenzen hinausgehen.

### 4. Läufe reproduzierbar machen {#4-predictable-behavior}

Committen Sie Task, Test und Lockfile gemeinsam. Dokumentieren Sie das Arbeitsverzeichnis und die erforderliche Laufzeitumgebung.

### 5. Den nächsten Schritt klar machen {#5-developer-ergonomics}

Benennen Sie eine fehlgeschlagene Regel und das betroffene Element. „Invalid price for mug“ zeigt der Katalogredaktion sofort, wo sie suchen muss.

### 6. Fähigkeiten bedarfsgerecht ergänzen {#6-progressive-enhancement}

Fügen Sie einen Task-Parameter hinzu, wenn der Shop einen zweiten Katalog erhält. Fügen Sie einen [benutzerdefinierten Befehl](../commands/custom/creating-commands.md) hinzu, wenn Aufrufer eigene Flags und Hilfetexte benötigen.

### 7. Bei erforderlichen Fehlschlägen anhalten {#7-fail-fast-fail-clearly}

Eine fehlgeschlagene Katalogprüfung muss die Veröffentlichung verhindern. Ein optionaler Bericht kann eine andere Richtlinie haben. Machen Sie diese Entscheidung an der Aufrufstelle sichtbar.

### 8. Eigene Ressourcen bereinigen {#8-resource-management}

Registrieren Sie eine Bereinigung, sobald Sie eine Ressource anfordern. Schließen Sie eine eigene Engine, nachdem deren Befehle abgeschlossen sind. Überlassen Sie eine gemeinsam genutzte Engine ihrem Eigentümer.

### 9. Das öffentliche Interface wiederverwenden {#9-extensibility}

Nutzen Sie [Kit](../kit/index.md) für eine Terminal-Auswahl und [Ops](../ops/pipeline.md) für abhängige Schritte. Belassen Sie projektspezifische Entscheidungen im Projekt.

### 10. Vor dem Parallelisieren messen {#10-performance-consciousness}

Messen Sie die Laufzeit der einzelnen Prüfungen. Führen Sie unabhängige Prüfungen nur dann gemeinsam aus, wenn sie über genügend Arbeitsspeicher und getrennte Ausgabepfade verfügen.

## Der Xec-Ansatz {#the-xec-way}

### Die ausführbare Datei wählen {#think-in-commands-not-apis}

Die [erste Automatisierung](../guides/automation/first-automation.md) nutzt einen Task. Wenn eine bestehende Node-Anwendung denselben Test ausführen muss, kann sie Core direkt aufrufen. Dieses eigenständige Beispiel läuft vom Projektstamm aus mit installiertem `@xec-sh/core`.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Jeweils eine Operation zusammensetzen {#compose-dont-complicate}

Das Beispiel verwendet das aktuelle Node-Executable und dieselbe Testdatei. Die Geschäftsregel hat eine einzige Implementierung.

### Die Standardwerte kennen {#trust-the-defaults}

Ein Exit-Code ungleich null lehnt den Befehl standardmäßig ab. Lassen Sie diese Ablehnung propagieren, wenn der Aufrufer einen Erfolg voraussetzt.

### Erwartete Exit-Codes behandeln {#handle-errors-explicitly}

Wenn ein Werkzeug einen Status ungleich null als erwartete Antwort dokumentiert, verwenden Sie `.nothrow()` und werten das Ergebnis aus. Behandeln Sie andere Fehlschläge getrennt. Siehe [Fehlerbehandlung](../core/execution-engine/features/error-handling.md).

### Typen und Verhalten prüfen {#leverage-type-safety}

TypeScript kann die Optionen prüfen, die Sie an Core übergeben. Führen Sie den Befehl gegen einen bekannten Fehlerfall aus, um die von Ihnen definierte Richtlinie zu testen.

## Häufige Fehler {#anti-patterns-to-avoid}

### Zwei Werkzeugen dieselbe Aufgabe geben {#dont-fight-the-abstraction}

Wenn die CI die Befehle eines Tasks wiederholt, kann eine lokale Korrektur die CI zurücklassen. Lassen Sie die CI direkt den Task aufrufen.

### Einen Fehlschlag verlieren {#dont-ignore-errors}

Ein `catch`-Block, der lediglich protokolliert und zurückkehrt, kann dazu führen, dass eine Veröffentlichung nach einer fehlgeschlagenen Prüfung fortgesetzt wird. Bewahren Sie den Fehlschlag auf, wenn Sie Kontext hinzufügen.

### Bereinigung zu früh starten {#dont-assume-synchronous-behavior}

Ein abgelehntes Promise kann andere Aufgaben noch laufend zurücklassen. Warten Sie, bis alle schreibenden Prozesse abgeschlossen sind, bevor Sie deren Arbeitsbereich löschen.

### Beliebigen Eingaben vertrauen {#dont-bypass-security-features}

Ein Programm kann einen Dateinamen, der mit `-` beginnt, selbst dann als Option behandeln, wenn keine Shell läuft. Validieren Sie Eingaben und verwenden Sie einen Ende-der-Optionen-Marker, sofern das Programm einen unterstützt.

## Fazit {#conclusion}

Beginnen Sie mit einer [funktionierenden Prüfung](../guides/automation/first-automation.md). Nutzen Sie den [Workflow-Leitfaden](../guides/automation/workflow-design.md), um zu entscheiden, wann Sie ein Ziel, einen Build-Graphen oder einen Bereitstellungsschritt hinzufügen.
