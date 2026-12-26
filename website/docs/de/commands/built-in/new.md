---
title: "new"
description: "Lauffähige Starter für Projekte, Skripte, Befehle, Tasks und Profile erstellen"
slug: "/de/docs/commands/built-in/new"
locale: "de"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` erstellt ein kleines Grundgerüst, das Sie selbst besitzen und prüfen. Es stellt keine Anwendung bereit und registriert keine Erweiterungs-Laufzeitumgebung.

:::note Scaffolding in Xec 0.13.0
Die Beispiele verwenden Xec 0.13.10. Version 0.12.0 enthält ältere Projekt-, Task- und Profilvorlagen, einen wirkungslosen Erweiterungsgenerator sowie Optionen, die ihr beworbenes Verhalten nicht umsetzen. Der aktuelle Quellcode korrigiert diese Starter, weist nicht unterstützte Vorschauen zurück und entfernt `--from` sowie die wirkungslose Option `new --profile`. Verwenden Sie unter 0.12.0 eine explizite, geprüfte Konfiguration.
:::

## Syntax {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argumente {#arguments}

Unterstützte Typen sind `project`, `script`, `command`, `task` und `profile`.
In einem interaktiven Terminal fragt der Befehl fehlende Angaben ab. In einer Pipe oder CI geben Sie Typ und Namen explizit an; `new project` kann das aktuelle Verzeichnis initialisieren.

## Optionen {#options}

| Option | Geltungsbereich |
| --- | --- |
| `-d, --desc <text>` | Beschreibung des Artefakts |
| `-f, --force` | Benanntes bestehendes Artefakt explizit ersetzen |
| `-m, --minimal` | Projekt ohne Beispielskript und Dokumentation |
| `--skip-git` | Git für ein Projekt nicht initialisieren |
| `--advanced` | Erweitertes Skript bzw. erweiterter Befehl oder mehrstufiger Task bzw. Profil mit lokalem Ziel |
| `--js` | JavaScript statt TypeScript für ein Skript oder einen Befehl generieren |
| `-c, --config <path>` | Explizite Datei, die durch `new task` oder `new profile` bearbeitet wird |

Es gibt keinen Vorlagen-Download und keinen Vorgang zur Profilaktivierung. Der aktuelle Quellcode lehnt `--dry-run` und ein nicht-textbasiertes `--output` ab, bevor etwas geschrieben wird: Er kann keine originalgetreue allgemeine Grundgerüst-Vorschau und keinen strukturierten Beleg erzeugen. Generieren Sie in einem isolierten Verzeichnis, um einen Starter vor der Übernahme zu prüfen.

## Projekt initialisieren {#project-creation}

Konfigurieren Sie vor `pnpm add` die [pnpm-12-Registry](../../introduction/installation.md#project-installation) im generierten Projekt.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

In einem bestehenden Node-Projekt verwendet der Befehl das aktuelle Projektverzeichnis und dessen Metadaten. Überprüfen Sie das erkannte Verzeichnis; die Angabe eines Namens erzwingt kein verschachteltes Projekt, wenn bereits eine `package.json` vorhanden ist. `--force` autorisiert das Ersetzen der Xec-Konfiguration dieses Projekts.

Das Standard-Grundgerüst enthält einen ausführbaren Task `hello` und eine Sequenz `check`, die Node prüft und `hello` aufruft. Der Minimalmodus behält nur die kleine Konfiguration. Der Befehl installiert keine Abhängigkeiten für Sie.

:::filetree{title="Standardprojekt"}
- `.xec/`
  - `config.yaml` — Ausführbare Task-Definitionen
  - `.gitignore` — Generierte Ausschlüsse für lokale Artefakte
  - `scripts/`
    - `example.ts` — Lokales Skriptbeispiel
  - `commands/` — Native Projektbefehle
- `package.json` — Metadaten und Befehlstypen des neuen Projekts
- `README.md` — Nutzungshinweise; bestehender README-Inhalt bleibt erhalten
:::

### Git-Initialisierung {#git-integration}

In einem interaktiven Terminal wird eine Git-Initialisierung angeboten, sofern `--skip-git` nicht angegeben wurde. Bei nicht-interaktivem Scaffolding wird Git nicht initialisiert. Der aktuelle Quellcode führt erst nach Bestätigung `git init` aus; er stagt weder den Arbeitsbaum noch erstellt er einen Commit. Prüfen Sie die generierten Inhalte und committen Sie sie selbst.

## Skripte {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Skriptdateien {#file-permissions}

Skripte werden unter `.xec/scripts/` abgelegt und als ausführbar markiert. Der einfache Starter führt lokale Beobachtungen durch. Der erweiterte Starter parst seine eigenen Argumente `--env`, `--dry-run` und `--verbose`. Development wählt lokal aus; Staging/Production erfordern das entsprechend konfigurierte SSH-Ziel und fallen niemals auf lokale Ausführung zurück. Ein Wiederholungsversuch deckt nur die idempotente Laufzeitprüfung ab.

Im aktuellen Quellcode verbietet die Vorschau eine Befehlsauswertung in der Konfiguration und führt die Laufzeitprüfung nicht aus. Es handelt sich weiterhin um ein gewöhnliches Programm, das Sie prüfen müssen, bevor Sie Nebeneffekte oder weiteres Wiederholungsverhalten hinzufügen.

## Native Befehle {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Befehle werden unter `.xec/commands/` abgelegt und über Commander registriert. Das erweiterte Beispiel demonstriert Unterbefehle und explizite Bestätigung. Die beispielhaften Create-/Delete-Aktionen dienen nur der Demonstration; sie persistieren keinen Bestand. Ersetzen Sie sie durch die eigentliche besitzende Operation, bevor Sie den Befehl als Anwendungs-API bereitstellen.

Es sind weder ein Erweiterungsmanifest noch eine private CLI-Basisklasse oder ein zweiter weiterleitender Parser erforderlich. Siehe [Entwicklung nativer Befehle](../custom/creating-commands.md).

## Tasks und Profile {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Tasks und Profile werden der Projektdatei oder der explizit ausgewählten `--config`-Datei hinzugefügt. Vorhandene benannte Einträge erfordern `--force` zum Ersetzen. Die generierte Konfiguration wird vor dem Speichern validiert, und Beschreibungen bleiben literale YAML-Daten, auch wenn sie Satzzeichen oder Zeilenumbrüche enthalten.

Der erweiterte Task besitzt einen deklarierten String-Parameter, eine Task-Umgebungszuordnung und zwei lokale Befehlsschritte. Er erfindet weder Zeitplanung noch Event-Hooks, automatisches Deployment oder Rollback.

### Profile {#profile-creation}

Das erweiterte Profil fügt `NODE_ENV` für das lokale Ziel hinzu; es verweist nicht auf ein nicht vorhandenes Basisprofil oder einen entfernten Server. Das letzte Beispiel verwendet die POSIX-Syntax für Umgebungszuweisungen.

## Nicht unterstützte Erweiterungen {#extension-creation}

`new extension` schlägt jetzt fehl, bevor Dateien erstellt werden, da Xec keinen Erweiterungs-Loader hat. Ein alter Konfigurationsschlüssel `extensions` wird ebenfalls vor der Provider-Initialisierung oder Befehlssubstitution zurückgewiesen. Verwenden Sie stattdessen native Befehle, explizite Tasks oder regulär importierte Pakete.

## Validierung und Fehler {#validation}

Namen dürfen keine Pfadtrennzeichen enthalten. Projektnamen verwenden Buchstaben, Ziffern, Bindestriche und Unterstriche; Skriptnamen erlauben zusätzlich Punkte; Befehls-, Task- und Profilnamen erlauben zusätzlich Doppelpunkte. Das aktuelle Verzeichnis ist ein expliziter Fall der Projektinitialisierung, kein beliebiger Pfadausbruch.

### Fehlerfälle {#error-handling}

In einem nicht-interaktiven Prozess wird keine Eingabeaufforderung als bestätigt vorausgesetzt. Ungültige Eingaben, nicht unterstützte Funktionen und verweigerte Überschreibungen führen zu einem Fehlerstatus. Siehe den [gemeinsamen Exit-Code-Vertrag](../cli-reference.md#exit-codes); artefaktspezifische numerische Codes werden nicht zugesichert.

## Siehe auch {#see-also}

- [Run](./run.md)
- [Konfigurationsbearbeitung](./config.md)
- [Entwicklung nativer Befehle](../custom/creating-commands.md)
- [Installation](../../introduction/installation.md)
