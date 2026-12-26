---
title: "Mehrstufige Tasks"
description: "Tasks mit vorhersagbarer Reihenfolge, begrenzter Parallelität, expliziter Bereinigung und Fehlerergebnissen zusammenstellen"
slug: "/de/docs/configuration/tasks/multi-step-tasks"
locale: "de"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Mehrstufige Tasks {#multi-step-tasks}

Eine Pipeline koordiniert Befehle, die zu einer Operation gehören. Sie kann anstehende
Arbeit nach einem Fehler stoppen und eine explizite Bereinigung ausführen. Sie bietet keine dauerhafte
Transaktion, kein automatisches Service-Rollback und keine Exactly-once-Zustellung.

Der unten beschriebene korrigierte Ausführungsvertrag ist in **Xec 0.13.0** enthalten. Die veröffentlichte
Version 0.12.0 verliert einige geerbte Standardwerte und kann `alwaysRun` nach einem Fail-Fast überspringen;
siehe die [Versionsgrenze](./overview.md#version-boundary).

## Grundlegende mehrstufige Struktur {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Schritte laufen standardmäßig sequenziell ab. Der nächste Befehl startet erst, nachdem der vorherige
Befehl abgeschlossen ist. `timeout` gilt für jeden einzelnen Befehl, nicht für die gesamte Pipeline.

## Schritt-Typen {#step-types}

Ein Schritt wählt genau eines von `command`, `task` oder `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

Die Berichtsdatei ist ein projekteigenes Skript. Verschachtelte Tasks erben Parameter und wenden dann
ihre eigenen Standardwerte auf fehlende Werte an. Fehlende Pflichtparameter, Zyklen
und eine Verschachtelung über zehn Tasks hinaus schlagen explizit fehl. Skriptargumente sind Zeichenketten, die über
den Skriptkontext von Xec übergeben werden; ein verschachtelter Task erhält Parameter, nicht `args`.

## Ausführungskontext {#execution-scope}

Target, Umgebung, Arbeitsverzeichnis und Befehls-Timeout des umschließenden Tasks
fließen in Schritte und verschachtelte Tasks ein. `step.target` wählt ein anderes Target für
diesen Schritt; `step.env` überschreibt die Task-Umgebung, und die Umgebung des Aufrufers hat
höchste Priorität. Ein Schritt definiert kein eigenes `workdir` oder `timeout`. Geerbte
Aufruferoptionen haben ebenfalls Vorrang vor den Standardwerten eines verschachtelten Tasks. Verwenden Sie einen separaten
Top-Level-Task oder ein explizites TypeScript-Ausführungs-Handle, wenn ein eigener Gültigkeitsbereich
benötigt wird.

`step.targets` unterstützt begrenztes Befehls-Fan-out. Es kann nicht mit einem
einzelnen Target, einem Skript-/verschachtelten Task-Schritt oder Objekt-Wiederherstellungs-Handlern kombiniert werden. Stellen Sie
separate Tasks pro Target zusammen, wenn die Wiederherstellung von der fehlgeschlagenen Maschine abhängt.

## Bedingte Ausführung {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Eine Bedingung kann ein Boolean, eine Zahl oder ein Ausdrucks-String sein; die numerische Null ist falsch.
Eine falsche Bedingung protokolliert einen übersprungenen Schritt. Ein fehlerhafter Ausdruck oder unaufgelöster
Wert ist ein Fehler, kein erfolgreiches Überspringen. Bedingungen verwenden den
Ausdrucksauswerter der Konfiguration; sie führen kein beliebiges JavaScript und keine Shell-Befehle aus.

## Registrierte Ausgabe {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` speichert getrimmtes stdout in `vars` für spätere sequenzielle Schritte. Es ist weder ein
JSON-Parser noch ein persistentes Artefakt. Leere Ausgaben können registriert werden. Fehlgeschlagene oder
übersprungene Schritte liefern keinen neuen Wert. Der gespeicherte Text bleibt Datenmaterial, selbst wenn
er `${cmd:...}` enthält. Parallele Schritte können keine voneinander abhängigen Ausgaben registrieren.

## Fehler und Bereinigung {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Das Projekt muss `report` und `fixture:release` bereitstellen. Die Bereinigung darf nur
Ressourcen betreffen, die dieser Operation gehören, und muss auch dann sicher sein, wenn das Setup nicht abgeschlossen wurde.

| Einstellung | Wirkung |
| --- | --- |
| `failFast: true` (Standard) | Nach einem unbehandelten Fehler keine weiteren regulären Schritte mehr starten |
| `failFast: false` | Reguläre Schritte fortsetzen, Fehlerstatus aber beibehalten |
| `onFailure: continue` oder `ignore` | Diesen fehlgeschlagenen Schritt explizit für die Fortsetzung der Pipeline und den Gesamterfolg akzeptieren; der Schritt bleibt in den Ergebnissen als fehlgeschlagen markiert |
| `onFailure: abort` | Anstehende reguläre Schritte auch dann stoppen, wenn Fail-Fast deaktiviert ist |
| `onSuccess: abort` | Reguläre Arbeit nach diesem erfolgreichen Schritt beenden |
| `alwaysRun: true` | Diesen Schritt auch ausführen, wenn die reguläre Arbeit gestoppt wurde |

Ein Fehler bei der Bedingungsauswertung kann von einem Fehler-Handler nicht als erfolgreiche Bedingung akzeptiert werden.
Ein Fehler bei der Bereinigung lässt ebenfalls die Pipeline fehlschlagen. Ergebnisse bleiben in der Quellreihenfolge
mit stabilen Indizes und Überspringungsgründen erhalten, sodass doppelte Anzeigenamen die
Fehlerklassifizierung nicht verändern.

## Wiederholung und Wiederherstellung {#retry-and-recovery}

Ein Objekt `onFailure` kann `retry` und `delay` für einen **einzelnen Befehl auf einem
Target** angeben. Nur ein bestätigter Exit-Code ungleich null wird wiederholt. Eine Zeitüberschreitung, ein abgebrochener
Transport oder ein unbekanntes Ergebnis wird nicht blind wiederholt. Der Task-Autor muss dennoch
sicherstellen, dass das Wiederholen eines abgeschlossenen fehlgeschlagenen Befehls sicher ist.

Nachdem alle Wiederholungsversuche ausgeschöpft sind, kann `onFailure.command` oder `onFailure.task` eine
explizite Wiederherstellungsaktion ausführen. Wählen Sie eine der beiden Optionen. Ihr Ergebnis wird separat als
`recovery` erfasst; selbst eine erfolgreiche Bereinigung wandelt die ursprünglich fehlgeschlagene Aktion nicht
in einen Erfolg um. Schlägt auch die Wiederherstellung fehl, bleiben beide Fehler verfügbar.

Prüfen Sie bei einem Deployment den tatsächlichen Operationszustand, bevor Sie sich für eine Wiederholung entscheiden.
Verwenden Sie die [Pipeline-API](../../ops/pipeline.md) oder den nativen Deployment-Eigentümer des Systems,
wenn dessen Zustands-/Rollback-Vertrag erforderlich ist; YAML-Scheduling allein stellt
diesen Vertrag nicht bereit.

## Parallele Ausführung {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Verwenden Sie dies nur für unabhängige Operationen. Das Standardlimit für Parallelität ist 8.
Fail-Fast stoppt eingereihte Schritte, wartet aber bereits gestartete ab. `alwaysRun`-Schritte
bilden eine geordnete Bereinigungsphase, nachdem alle gestarteten regulären Arbeiten abgeschlossen sind, und verhindern so,
dass die Bereinigung mit einem noch laufenden Worker in Konflikt gerät.

In-Process-Skripte können nicht in einer parallelen Pipeline ausgeführt werden, auch nicht über einen verschachtelten
Task. Ihre Prozess- und globalen Seiteneffekte lassen sich nicht durch ein Promise isolieren. Verwenden Sie Befehls-
Schritte für isolierte Programmprozesse oder lassen Sie ein TypeScript-Programm seine
Nebenläufigkeit explizit selbst verwalten.

## Siehe auch {#see-also}

- [Task-Vertrag und Release-Grenze](./overview.md)
- [Befehls- und Skript-Tasks](./simple-tasks.md)
- [Parameter und Konfiguration](../variables/overview.md)
- [Pipeline-API](../../ops/pipeline.md)
