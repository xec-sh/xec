---
title: "inspect"
description: "Tasks, Ziele, Variablen, Skripte, Befehle und die lokale Laufzeitumgebung untersuchen"
slug: "/de/docs/commands/built-in/inspect"
locale: "de"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` liest Projektdefinitionen über die regulären Konfigurations- und Task-Manager aus. Es zeigt die ausgewählten Ressourcen, aufgelösten Werte und Ausführungspläne an.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Ressourcentypen {#resource-types}

| Typ | Inhalt | Optionaler Name |
| --- | --- | --- |
| `tasks` | Task-Definitionen und Metadaten | Task-Name |
| `targets` | Konfigurierte Hosts, Container, Pods und lokale Ziele | Qualifizierter oder einfacher Zielname |
| `vars` | Konfigurationsvariablen | Variablenname |
| `scripts` | Dateien unter `.xec/scripts` | Skriptname |
| `commands` | Integrierte und erkannte benutzerdefinierte Befehle | Befehlsname |
| `system` | Beobachtungen zur lokalen Laufzeit und Umgebung | Systemkategorie |
| `cache` | Statistiken zum Modul-Cache | `stats` oder `clear` |
| `all` | Projektressourcen und Systembeobachtungen | Ressourcenname-Filter |

Der Aufruf von `xec inspect` ohne Argumente öffnet ein Kit-Menü. Dies erfordert ein interaktives Terminal. Ein Abbruch beendet die aktuelle Inspektion. Für Pipes und CI wählen Sie explizit einen Ressourcentyp aus.

## Tasks und Ausführungspläne {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` fragt den Task-Manager nach dem Ausführungsplan des benannten Tasks und nimmt ihn in die Ergebnis-Metadaten auf. `--resolve` fügt interpolierte Werte oder einen Auflösungsfehler zusätzlich zur ursprünglichen Definition hinzu.

## Ziele {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Ein qualifizierter Bezeichner wählt den zugehörigen konfigurierten Bereich aus. Ein einfacher Name kann Einträge aus mehreren Zielgruppen anzeigen. Für das benannte Ziel löst `--validate` die Definition auf und meldet eventuelle Auflösungsfehler. Verwenden Sie einen Ausführungs- oder Integritätsbefehl, um die Remote-Konnektivität zu prüfen.

## Variablen {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Variablenergebnisse enthalten den gespeicherten Wert, seinen Typ und ob er eine Interpolation enthält. `--resolve` ergänzt den aufgelösten Wert oder dessen Fehler in den Metadaten.

## Skripte und Befehle {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

Die Skript-Inspektion meldet Pfade und Metadaten aus `.xec/scripts`. Die Befehls-Inspektion nutzt die Befehlserkennung der CLI und meldet sowohl integrierte als auch benutzerdefinierte Definitionen einschließlich eventueller Erkennungsfehler.

## Lokales System {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Die Systemkategorien sind `runtime`, `os`, `hardware`, `environment`, `network`, `tools` und `project`. Werkzeugversionen stammen direkt aus ihren tatsächlichen lokalen Versionsbefehlen. Fehlende Werkzeuge werden als nicht verfügbar gemeldet. Derselbe Inspektionspfad läuft unter den Umgebungseinstellungen für Entwicklung, Test und Produktion.

`--explain` gibt im Textmodus detaillierte Systeminformationen aus. Die maschinenlesbare Ausgabe behält das strukturierte Ergebnis bei.

## Modul-Cache {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` meldet Arbeitsspeichereinträge, Dateisystemeinträge, die Größe sowie das Cache-Verzeichnis. `clear` entfernt zwischengespeicherte Module explizit über den Modul-Loader.

## Filterung und Ausgabe {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` wendet einen regulären JavaScript-Ausdruck ohne Berücksichtigung der Groß- und Kleinschreibung auf jeden Ressourcennamen und seine Daten an. `--format` wählt `table`, `tree`, `json` oder `yaml`. Das gemeinsame Flag `--output` wählt `text`, `json`, `yaml` oder `csv` für die Automatisierung. JSON- und YAML-Ausgaben enthalten die vollständigen Ressourcendatensätze einschließlich der Metadaten.

| Option | Wirkung |
| --- | --- |
| `-c, --config <path>` | Die angegebene Konfigurationsdatei laden |
| `-p, --profile <name>` | Ein Konfigurationsprofil auswählen |
| `-f, --filter <pattern>` | Namen und Daten filtern |
| `-r, --resolve` | Interpolationsergebnisse einbeziehen |
| `-e, --explain` | Plan eines benannten Tasks oder detaillierte Systemansicht einbeziehen |
| `--validate` | Benannte Zieldefinitionen validieren |
| `-v, --verbose` | Zusätzliche Textdiagnosen einbeziehen |

## Weiterführende Anleitungen {#related-guides}

- [Config](./config.md)
- [Task-Konfiguration](../../configuration/tasks/overview.md)
- [Benutzerdefinierte Befehle](../custom/creating-commands.md)
