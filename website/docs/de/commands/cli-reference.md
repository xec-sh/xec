---
title: "CLI-Referenz"
description: "Installierte Befehlssyntax, Optionsbereich, Umgebung und Fehlerverträge"
slug: "/de/docs/commands/cli-reference"
locale: "de"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# CLI-Referenz {#cli-reference}

Verwenden Sie die im Projekt gepinnte CLI, zum Beispiel `pnpm exec xec`. Die folgenden Beispiele setzen diese Installation voraus. Integrierte Befehlsnamen und Aliase sind in `apps/xec/src/utils/command-manifest.ts` deklariert; jeder Befehl besitzt sein eigenes natives Optionsschema.

## Aufruf {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Eine Aufgaben-Kurzform (`xec check`) ist nur verfügbar, wenn kein registrierter Befehl diesen Namen belegt. `deploy`, `build` und `test` sind Projektdefinitionen, keine integrierten Workflows. Prüfen Sie vor der Verwendung deren Hilfe oder Aufgabendefinition im Projekt.

## Globale Optionen {#global-options}

| Option | Bedeutung |
| --- | --- |
| `-h, --help` | Hilfe für das Wurzelkommando oder den ausgewählten Befehl anzeigen |
| `-V, --version` | Installierte CLI-Version anzeigen |
| `--cwd <path>` | Arbeitsverzeichnis vor Erkennung und Ausführung festlegen |
| `-v, --verbose` | Ausführliche Diagnosen aktivieren |
| `-q, --quiet` | Nicht wesentliche Darstellungen von Xec unterdrücken |
| `--no-color` | Farbige Darstellung deaktivieren |
| `-e, --eval <code>` | Code in der Skript-Laufzeitumgebung von Xec auswerten |
| `--repl` | Interaktive Skript-Laufzeitumgebung öffnen |

### Geltungsbereich von Optionen {#output-control}

Platzieren Sie globale Optionen vor dem Befehlswort. Kurz-Flags können innerhalb eines Befehls eine andere Bedeutung haben: globales `-v` bedeutet verbose; `logs -v` invertiert den Filter. Der Quiet-Modus kann beliebige Ausgaben von Projektcode nicht unterdrücken.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Für eine explizite lokale Ausführung bewahrt `xec -- <executable> [arguments]` jedes Argument unverändert als Daten. Leerzeichen, Anführungszeichen, Dollarzeichen und Shell-Operatoren werden nicht neu interpretiert. Fordern Sie eine Shell explizit an, wenn dies beabsichtigt ist, zum Beispiel `xec -- sh -c 'printf "%s\\n" hello | wc -l'` unter POSIX.
Der aktuelle Quellcode umgeht bei dieser Form die Erkennung von Projektbefehlen und -konfiguration und rät niemals einen Host, Container oder Pod. Verwenden Sie `on` oder `in` für Remote-Ausführungen. Diese Argv- und Erkennungskorrekturen sind neuer als npm 0.12.0.

## Befehlsoptionen {#command-options}

Verwenden Sie `xec <command> --help` und die Unterbefehlshilfe für das installierte Schema. `--config`, `--profile`, `--dry-run` und `--output` sind keine globalen Flags. Ihre Unterstützung und ihr Geltungsbereich gehören zur jeweils ausgewählten Operation.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Nebenläufigkeit {#parallel-execution}

`copy` akzeptiert genau zwei Endpunkte und hat keine `--timeout`-Option. `on` läuft sequenziell, sofern nicht `--parallel` angegeben wird; die Nebenläufigkeitsgrenze beträgt standardmäßig 10. `copy` verwendet bei angefordertem parallelen Kopieren eine Grenze von 4. Grenzwerte beschreiben gleichzeitige Arbeit, keine Zusage einer linearen Beschleunigung.

### Skripte {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Aufgabenparameter {#3-task-execution}

Die Aufgabenbeispiele erfordern eine deklarierte `hello`-Aufgabe mit einem `message`-Parameter. Unbekannte Skriptargumente werden weitergeleitet; Aufgabenparameter müssen benannt werden und werden gegen die Aufgabendefinition validiert. Ein Aufgabenparameter namens `profile` ist kein Profil-Selektor. Wählen Sie die Aufgabenkonfiguration über `XEC_PROFILE`.

Eine `.ts`-, `.js`- oder `.mjs`-Datei kann auch direkt aufgerufen werden. Das Skript wird lokal mit `args`, `argv`, `$` und den dokumentierten Skript-Hilfsfunktionen ausgeführt. Seine Execution Engine bestimmt, wo Shell-Befehle laufen. Die TypeScript-Transformation nutzt den Loader von Xec; ein separates Bootstrap über `tsx` oder `ts-node` ist nicht erforderlich.

### Dynamische Befehle {#5-dynamic-commands}

Das Projekt verwaltet eigene Befehle in `.xec/commands/`. Ihre exportierte Registrierungsfunktion erhält das native Commander-Programm. Legen Sie Validierung und Hilfe in diesem Schema fest und rufen Sie in der Aktion öffentliche Core-/Ops-APIs auf. Ein dynamischer Befehl ist vertrauenswürdiger Programmcode und kann bereits beim Laden des Moduls Nebenwirkungen entfalten; `--help` oder ein eigenes `--dry-run`-Flag ist keine allgemeine Sandbox.

## Konfigurationsrangfolge {#configuration-precedence}

Die Konfigurationsebenen von niedrig nach hoch sind: integrierte Basis, globale Datei, Projektdatei, zusätzliche `XEC_CONFIG`-Datei, `XEC_*`-Werte, aktives Profil. Explizite Befehlsoptionen werden anschließend vom jeweiligen CLI-Befehl angewendet. Aufgabenparameter bilden einen eigenen Aufruf-Namensraum.

### CLI- und Befehlsstandards {#1-command-line-options}

Der aktuelle Quellcode löst Befehlsstandards aus dem tatsächlichen Schema des jeweiligen Befehls auf: Explizite CLI-Werte gewinnen vor der Konfiguration, die wiederum vor Parser-Standards gewinnt. Explizite `false`-, `0`- und leere Zeichenketten bleiben erhalten und unbekannte Schlüssel werden abgelehnt. Diese Korrekturen sind in npm 0.12.0 nicht enthalten; übergeben Sie kritische Werte bei jener Version explizit. Siehe [Konfigurationsfelder](../configuration/config-file.md#commands-section).

## Umgebungsvariablen {#environment-variables}

| Variable | Bedeutung |
| --- | --- |
| `XEC_HOME_DIR` | Globales Konfigurationsverzeichnis anstelle von `~/.xec` |
| `XEC_CONFIG` | Zusätzliche Konfigurationsdatei oberhalb der Projektdatei |
| `XEC_PROFILE` | Aktives Konfigurationsprofil |
| `XEC_COMMANDS_PATH` | Zusätzliche Verzeichnisse für dynamische Befehle |
| `XEC_DEBUG` | Zusätzliche Diagnosen im jeweiligen Subsystem |
| `XEC_NO_INTERACTIVE` | Gerüst-Eingabeaufforderungen deaktivieren; ohne Terminal sind ebenfalls keine Eingaben möglich |
| `NO_COLOR`, `FORCE_COLOR=0` | Standard-Farbsteuerungen |

Pfad-Überschreibungen werden kleingeschrieben und ersetzen jeden Unterstrich durch einen Punkt: `XEC_VARS_APP_NAME=web` bedeutet `vars.app.name = 'web'`. Werte bleiben Zeichenketten. Es gibt keine universellen Ausführungssteuerungen namens `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` oder `XEC_VERBOSE`. Verwenden Sie die echten Optionen des Befehls oder Ziel-/Aufgabeneinstellungen.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Diese Zuweisungen verwenden POSIX-Shell-Syntax. Setzen Sie Prozess-Umgebungsvariablen unter Windows in der Syntax der aufrufenden Shell; Xec schreibt die Host-Shell nicht um.

## Vorschau und maschinenlesbare Ausgabe {#preview-and-machine-output}

Ein unterstützter Probelauf muss identifizieren, was bekannt ist, ohne den Effekt auszuführen. Der aktuelle Quellcode lehnt Befehlsersetzungen in der Konfiguration während eines Probelaufs ab; Skript-/Eval-Vorschauen werten das Programm nicht aus und können dessen Effekte daher nicht aufzählen. `new` lehnt nicht unterstützte Vorschauen explizit ab, statt hinter einem `--dry-run`-Flag Dateien zu schreiben. Diese Schutzmaßnahmen sind neuer als npm 0.12.0.

Verwenden Sie strukturierte Ausgaben nur dort, wo der Befehl ein strukturiertes Ergebnis definiert. `xec config --output json validate` gibt `valid`, `errors` und `warnings` zurück. Parsen Sie keinen farbigen Text als Deployment-Quittung und gehen Sie nicht davon aus, dass ein generisches Output-Flag alles serialisiert, was ein Projektskript ausgibt.

### Workspace-Release {#workspace-release}

Führen Sie nach der [Registrierung des Befehls](../ops/release.md#use-the-library-in-another-workspace) `pnpm exec xec release --help` aus. Wählen Sie genau eine Operation pro Aufruf.

| Operation | Wirkung bei Bestätigung |
| --- | --- |
| `--list-packages` | Das öffentliche Inventar in Abhängigkeitsreihenfolge ausgeben. Keine Version oder Bestätigung nötig. |
| `--prepare` | Versionen committen, bauen, Archive verifizieren und den lokalen Tag erstellen. `--offline` für gecachte Abhängigkeiten hinzufügen. |
| `--push` | Den konfigurierten Branch und den exakten Tag atomar pushen. |
| `--ship` oder `--resume` | Die konfigurierte Push-CI voraussetzen, Registry-Uploads abgleichen und GitHub verifizieren. `--managed-registry` nur für Omnitron-Veröffentlichung hinzufügen. |
| `--github-only` | Alle vorhandenen Uploads verifizieren und GitHub wiederherstellen. Nur diese Operation akzeptiert `--workspace <path>`. |

Geben Sie eine exakte Version ohne vorangestelltes `v` an. Nutzen Sie `--dry-run` für einen lokalen Plan und `--yes`, um die ausgewählte Operation auszuführen. Der Plan fragt keine Remote-Dienste ab. Behalten Sie bei Versand- und Wiederherstellungsversuchen dieselbe [Hinweis-Baseline](../ops/release.md#changelog-and-release-notes) bei.

## Exit-Codes {#exit-codes}

Der gemeinsame Error-Handler bildet erkannte Fehler wie folgt ab. Native Parser-Fehler, einfach geworfene Fehler und explizite Exit-Codes des Projekts können eine andere Herkunft haben; der Code `1` allein klassifiziert kein Remote-Ergebnis einer Operation.

| Code | Bedeutung |
| --- | --- |
| 0 | Befehl erfolgreich abgeschlossen |
| 1 | Allgemeiner oder nicht klassifizierter Fehler |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Abbruch durch `SIGINT` / `SIGTERM` |

Ein abgeschlossener Kindbefehl behält seinen Exit-Code ungleich null bei, auch im Quiet-Modus. Bei einem erfolgreichen direkten Befehl behalten stdout und stderr ihren Stream und ihre Leerzeichen; der Quiet-Modus unterdrückt beide erfassten Streams. Fehlgeschlagene Befehle nutzen stderr für Diagnosen. Der aktuelle Quellcode enthält eine geschwärzte Vorschau jedes erfassten Streams, begrenzt auf 16 KiB, und kennzeichnet Kürzungen explizit. JSON-/YAML-Fehler behalten `exitCode`, `signal`, `stdout`, `stderr` und `outputTruncated`, sofern verfügbar; der Debug-Modus fügt keinen Text um dieses Dokument herum hinzu. Verschachtelte Befehlsursachen nutzen dieselbe Vorschau. Dies behebt fehlende Ausgaben/Statuswerte in npm 0.12.0. Das Limit gilt für die Diagnoseanzeige, nicht für den Ergebnis-Erfassungsvertrag von Core.

### Abbruch {#cancellation}

Der aktuelle Quellcode bricht den besitzenden Ausführungsbereich beim ersten Beendigungssignal ab und wartet auf dessen Bereinigung. Die eigenen Fristen der Operation gelten weiterhin. Ein zweites Signal erzwingt den Abbruch und meldet eine unvollständige Bereinigung. Dieser koordinierte Abbruchpfad ist neuer als das veröffentlichte 0.12.0.

Geben Sie in einem Skript lieber ein Ergebnis zurück oder werfen Sie einen Fehler, statt `process.exit()` aufzurufen, was die abgewartete Bereinigung umgeht. Ein lokaler Abbruch oder Transportverlust beweist nicht, dass eine Remote-Änderung zurückgerollt wurde. Gleichen Sie den Zielzustand vor einem erneuten Versuch ab.

## Fehlerbehebung {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Ersetzen Sie `<command>` durch den Befehl, den Sie diagnostizieren. Vergleichen Sie die installierte Version und ihre Hilfe mit dem Projekt-Lockfile. Löschen Sie keinen gemeinsamen Cache und starten Sie keine Dienste nur zur Diagnose der Befehlsanalyse neu.

### Leistung messen {#performance-profiling}

Erfassen Sie für einen Latenzbericht den Befehl, die installierte Version, Laufzeitumgebung, Plattform, den kalten/warmen Cache-Zustand und wiederholte Zeitmessungen. Es gibt keine universelle Millisekunden- oder Speichergarantie für SSH-Handshakes, Modulkompilierung oder Projekterkennung.

## Siehe auch {#see-also}

- [Auswahl einer Befehlsschnittstelle](./overview.md)
- [Konfigurationsdateien](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Benutzerdefinierte Befehle](./custom/creating-commands.md)
- [Portable Skripte](../introduction/portable-scripts.md)
