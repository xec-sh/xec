---
title: "config"
description: "Projektkonfiguration, Ziele, Variablen und Aufgaben prüfen und bearbeiten"
slug: "/de/docs/commands/built-in/config"
locale: "de"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` bearbeitet die Projektkonfiguration über denselben Loader, dasselbe Schema und dieselben Zieldefinitionen, die auch bei der Ausführung verwendet werden. Änderungen bewahren Kommentare und nicht betroffene Einstellungen in der Projektdatei.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Konfiguration lesen {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` liest die aufgelöste Konfiguration. `--path` wählt einen verschachtelten Teilbaum aus. `--json` wird von `list` ebenfalls akzeptiert. `get` wählt einen einzelnen Wert in Punktnotation aus. `view --defaults` hebt geerbte Standardwerte in der menschenlesbaren Ansicht hervor.

## Werte bearbeiten {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Werte bleiben Zeichenketten, sofern `--json` keinen JSON-Wert parst. `set` und `unset` akzeptieren `--dry-run`, um die vorgeschlagene Änderung anzuzeigen, ohne die Datei zu verändern. Eine Bearbeitung ändert das Projektdokument und belässt geerbte Konfigurationen in ihrer ursprünglichen Quelle.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Interaktive Bearbeitung {#interactive-editing}

Führen Sie `xec config` in einem Terminal aus, um Ziele, Variablen, Aufgaben, Standardwerte und benutzerdefinierte Einstellungen zu durchsuchen. Der interaktive Editor verwendet Kit-Eingabeaufforderungen. Ein Abbruch beendet die aktuelle Bearbeitung, bevor sie übernommen wird.

Interaktive Befehle erfordern sowohl Terminaleingabe als auch -ausgabe. CI, umgeleitete Eingaben, `--quiet` und Modi für maschinenlesbare Ausgaben erfordern explizite Argumente für Operationen, die diese unterstützen.

## Ziele {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` fragt nach einem SSH-Host, Docker-Container oder Kubernetes-Pod sowie dessen Verbindungseinstellungen. `edit` öffnet die benannte Definition. Ein qualifizierter Bezeichner wählt genau den entsprechenden Eintrag aus, z. B. `hosts.staging` oder `containers.worker`. Ein einfacher Name wird akzeptiert, wenn er genau eine Definition eindeutig identifiziert.

`delete` bittet um Bestätigung. `--force` bestätigt das Löschen der benannten Definition explizit für die Automatisierung. `add`, `edit` und `delete` unterstützen `--dry-run`.

## Variablen {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Wenn Sie `vars set` einen Wert übergeben, wird dieser direkt geschrieben, einschließlich einer leeren Zeichenkette. Wird der Wert weggelassen, öffnet sich eine Eingabeaufforderung. Variablennamen verwenden Großbuchstaben, Ziffern und Unterstriche und beginnen mit einem Buchstaben oder Unterstrich.

`import` liest Zuweisungen aus der angegebenen `.env`-Datei. `export` schreibt die aktuellen Variablen in die angegebene Datei. Gespeicherte `$secret:`-Referenzen werden als Kommentare ausgegeben, die auf `xec secrets get` verweisen.

`vars delete` fragt im Terminal nach einer Bestätigung, sofern `--force` nicht angegeben ist. `set`, `delete` und `import` akzeptieren `--dry-run`.

## Aufgaben {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` zeigt die benannte Aufgabe an. `create` öffnet einen interaktiven Definitionseditor. `validate` prüft Aufgabenformen, die vom Executor unterstützt werden. `delete` bestätigt die exakt benannte Aufgabe, mit `--force` für die Automatisierung. `create` und `delete` akzeptieren `--dry-run`.

## Standardwerte {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Die vier Editoren schreiben Ziel- oder Befehlsstandards erst, nachdem der gesamte Eingabeablauf erfolgreich abgeschlossen wurde. Jeder akzeptiert `--dry-run`. Reguläre Dateien können Standardwerte implizit belassen. Verwenden Sie `config set` für eine explizite, unbeaufsichtigte Änderung.

Der aktuelle Quellcode leitet den Editor für Befehlsstandards aus registrierten nativen Befehlsoptionen und Unterbefehlen ab. Er bietet keine nicht existierenden `exec`-, `sync`- oder reinen Alias-`cp`-Schemata mehr an. Unbekannte Schlüssel und reine Aufrufsteuerungen werden abgelehnt. Diese Änderung ist neuer als das veröffentlichte Release 0.12.0.

## Validierung und Doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` lädt die Konfiguration und meldet Probleme bei Schema, Zielen und Aufgabendefinitionen. Validierungsfehler führen zu einem Exit-Status ungleich null. `validate --output json` liefert ein Dokument mit `valid`, `errors` und `warnings`. `doctor --output json` fasst seine Änderungen und das Validierungsergebnis in einem Dokument zusammen.

`doctor` normalisiert die Konfigurationsversion und schlägt fehlende Projekt-Metadaten vor. Im aktuellen Quellcode validiert es den vollständigen vorgeschlagenen Kandidaten, bevor Korrekturen geschrieben werden; ungültige native Befehlsoptionen blockieren ebenfalls den Schreibvorgang. `--dry-run` validiert diesen Kandidaten und zeigt eine Vorschau an, ohne ihn zu speichern. `--defaults` fügt die gemeinsame Basis (`version: '1.0'` und das lokale Ziel) hinzu, kein zweites Verzeichnis sämtlicher CLI- oder Adapter-Standards.

Diese Korrekturen an Validierung und Standardwerten sind neuer als npm 0.12.0. Prüfen Sie bei jener Version die vorgeschlagenen Änderungen und führen Sie nach der Bearbeitung eine explizite Validierung aus. Metadaten sind optional, und ein Kubernetes-Ziel darf Pods legitimerweise über ein Label ohne expliziten Pod-Namen auswählen.

## Konfigurationsvertrauen {#configuration-trust}

Eine Konfiguration mit Befehlsersetzung kann während des Ladens Code ausführen. Die Freigabe ist an den geprüften Dateiinhalt gebunden.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` sucht nach der nächstgelegenen `.xec/config.yaml` oder `.xec/config.yml`, ohne deren Befehle zu laden, und fordert dann zur Freigabe auf. `--list` zeigt bestehende Freigaben an. `--revoke` widerruft die Freigabe für die ausgewählte Projektkonfiguration.

## Weiterführende Anleitungen {#related-guides}

- [Konfigurationsdateien](../../configuration/config-file.md)
- [Konfigurationsvalidierung](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
