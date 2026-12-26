---
sidebar_label: "Einfache Tasks"
title: "Befehls- und Skript-Tasks"
description: "Einen einzelnen Befehl oder ein Skript mit expliziten Parametern, Zielen und Ausführungsstandards konfigurieren"
slug: "/de/docs/configuration/tasks/simple-tasks"
locale: "de"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Einfache Tasks {#simple-tasks}

Ein einfacher Task benennt einen Shell-Befehl oder eine Skriptdatei. Beginnen Sie mit einem Befehl, wenn das Tool bereits über das gewünschte Verhalten verfügt; verwenden Sie ein Skript, wenn die Operation typisierte Daten, Verzweigungen oder eine explizite Wiederherstellung erfordert.

Die hier beschriebenen Sicherheits- und Vererbungskorrekturen sind in **Xec 0.13.0** enthalten. Lesen Sie die [veröffentlichte 0.12.0-Abgrenzung](./overview.md#version-boundary), bevor Sie Parameter oder Dry-Run in einem installierten Release verwenden.

## Befehls-Tasks {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` ist vertrauenswürdiger Shell-Quelltext. Operatoren wie Pipes und Umleitungen gehören zu diesem Quelltext; ein Parameter mit `|`, `;` oder `$()` erlangt im gehärteten Executor nicht dieselbe Autorität. Für beliebige Programmargumente können Skripte die `shell: false`-API von Core verwenden.

## Task-Eigenschaften {#task-properties}

| Eigenschaft | Vertrag |
| --- | --- |
| `description` | Hilfetext, der bei der Task-Inspektion angezeigt wird |
| `command` oder `script` | Genau eine ausführbare Form |
| `target` | Eine konfigurierte oder auflösbare Zielreferenz |
| `targets` | Eindeutige Zielreferenzen, nur für einen Befehls-Task |
| `maxConcurrent` | Positive Ganzzahl zur Begrenzung des Befehls-Fan-outs; Standard ist 8 |
| `workdir` | Arbeitsverzeichnis von Befehlen auf ihrem Ausführungsziel |
| `env` | Explizite Umgebung, die an dieses Ziel weitergeleitet wird |
| `timeout` | Millisekunden pro Befehl oder Zeichenkette mit `ms`/`s`/`m`/`h`; null deaktiviert das Zeitlimit |
| `params` | Benannte Parameterdefinitionen und -validierung |
| `private` | In der normalen Auflistung ausblenden; schränkt die Ausführung nicht ein |

Das Fallback-Zeitlimit für Befehle beträgt 60 Sekunden, sofern kein Aufrufer, Task, Ziel oder Executor-Standard ein anderes vorgibt. Eine einheitenlose numerische Zeichenkette steht in einer Task-Definition für Millisekunden; explizite Einheiten erleichtern die Prüfung der Konfiguration.

## Zielangabe {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

Die Referenz wählt aus, wo der Befehl ausgeführt wird. Sie kopiert weder den lokalen Checkout auf diese Maschine, noch installiert sie Abhängigkeiten oder gewährt Zugriff. SSH verwendet seine deklarierte Host-Key- und Authentifizierungsrichtlinie.

Für mehrere Maschinen ist `targets` eine Liste expliziter Referenzen und keine Platzhalter-Zeichenkette:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Beide referenzierten Hosts müssen in der Projektkonfiguration vorhanden sein. Alle Ziele werden vor Beginn der Ausführung aufgelöst. Gestartete Operationen werden auch dann abgewartet, wenn eine fehlschlägt; ein teilweiser Fan-out wird als Fehlschlag gemeldet. Verwenden Sie separate Tasks für eine zielspezifische Wiederherstellung.

## Umgebungsvariablen {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

Die Rangfolge ist Ziel, Task, Schritt und anschließend die explizite Aufrufer-Umgebung. Das lokale `process.env` steht für die Auflösung von `${env.NAME}` zur Verfügung, wird aber nicht automatisch auf einen SSH-Host, in einen Container oder in einen Pod kopiert. Übergeben Sie nur die Werte, die die Remote-Operation benötigt. Zugangsdaten sollten nicht in Befehlsargumenten oder Beispielen erscheinen.

## Parameter {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` ist das Berichtsprogramm des Projekts; Xec liefert es nicht mit.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

Die Validierung unterstützt `string`, `number`, `boolean`, `array` und `enum` mit String-Mustern, Zahlengrenzen, Grenzen für Array-Elemente und -Anzahl, Pflichtparametern sowie Standardwerten. Task-Parameter sind benannt. CLI-Namen mit Punkten sind literale Schlüssel und kein Objekt-Builder; übergeben Sie einen JSON-Wert, wenn das Programm strukturierte Eingaben benötigt.

## Skript-Tasks {#script-tasks}

Ein `script`-Wert verweist auf eine Datei. Er enthält kein Inline-JavaScript:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

Die Datei wird im lokalen Xec-Prozess über den Skript-Loader ausgeführt. In einem Task-Skript stellt `$target` das ausgewählte Ziel und die Befehlsstandards bereit. Das einfache `$` bleibt die normale Core-Engine. JavaScript-Dateisystemaufrufe und HTTP-Anfragen laufen weiterhin lokal.

`workdir`, `env` und `timeout` konfigurieren Befehle über `$target`; sie sind keine prozessweiten Mutationen und kein Zeitlimit für die eigene CPU-Nutzung, Timer oder Netzwerkaufrufe des Skripts. Lagern Sie ein Programm, das ein hartes Prozess-Zeitlimit benötigt, hinter einen Befehls-Task aus.

## Fehlerbehandlung {#error-handling}

Ein Exit-Code ungleich null lässt den Task fehlschlagen und bewahrt dessen Exit-Code. `onError.command` auf Task-Ebene kann einen expliziten Bereinigungsbefehl ausführen; `onError.emit` sendet ein lokales Executor-Ereignis für API-Abonnenten. Es handelt sich dabei nicht um einen externen Event-Broker. Dieselben Felder unter `onSuccess` laufen im gehärteten `main`-Zweig nach einem Erfolg.

Der ursprüngliche Fehler bleibt sichtbar. Schlägt auch der Fehler-Handler fehl, bleiben beide Ursachen erhalten. Konfigurationsfehler lösen keine Fehler-Handler aus. Verwenden Sie einen generischen Bereinigungsbefehl nicht als Beweis dafür, dass ein teilweise abgeschlossenes Deployment zurückgerollt wurde.

## Siehe auch {#see-also}

- [Task-Vertrag und Release-Abgrenzung](./overview.md)
- [Mehrstufige Tasks](./multi-step-tasks.md)
- [Konfigurationsinterpolation](../variables/overview.md)
- [Core-Template-Literals](../../core/execution-engine/template-literals.md)
