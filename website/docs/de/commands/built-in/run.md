---
title: "run"
description: "Einen Projekttask, ein lokales JavaScript- oder TypeScript-Programm oder eine interaktive Auswertung ausführen"
slug: "/de/docs/commands/built-in/run"
locale: "de"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` wählt einen benannten Task aus oder lädt eine lokale JavaScript-/TypeScript-Datei. Verwenden Sie einen
[Projektbefehl](../custom/creating-commands.md), wenn ein Vorgang eigene Optionen,
eine Hilfeseite und eine wiederverwendbare CLI-Schnittstelle benötigt.

## Syntax {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Verwenden Sie `pnpm exec xec` für eine auf das aktuelle Projekt festgelegte CLI. `run` wird in
der Laufzeitumgebung ausgeführt, die Xec gestartet hat; es wählt Node, Bun oder Deno nicht über ein
befehlsspezifisches Laufzeit-Flag aus.

## Datei oder Task auswählen {#choosing-a-file-or-task}

Ein Name, der `.`, `/` oder `\` enthält, wird als Dateipfad behandelt. Andernfalls sucht Xec nach
einem konfigurierten Task und anschließend nach einer vorhandenen Datei ohne Erweiterung. Verwenden Sie `./script`, um
eine Datei explizit auszuwählen. JavaScript- und TypeScript-Dateien durchlaufen den Script-Loader;
dies ist kein allgemeiner Shebang- oder beliebiger Binärdatei-Executor.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Ein Feld `script:` in der Task-Konfiguration ist ebenfalls ein Dateipfad und kein Inline-Quelltext.

## Optionen {#options}

| Option | Verhalten |
| --- | --- |
| `-e, --eval <code>` | Lokales JavaScript im Skriptkontext von Xec auswerten |
| `--typescript` | TypeScript-Transformation für Inline-Auswertung/REPL aktivieren; `.ts`-Dateien werden vom Loader verarbeitet |
| `--repl` | Interaktiven Evaluator starten |
| `--watch` | Eine Skriptdatei überwachen und bei Änderungen in einem neuen Prozess erneut ausführen |
| `-p, --param <key=value>` | Benannter Task-Parameter; für mehrere Parameter wiederholen |
| `-c, --config <path>` | Explizite Task-Konfigurationsdatei statt Projektdatei-Erkennung auswählen |
| `--dry-run` | Abgesichertes `main`: Vorschau ohne Laden/Auswerten von Programmen oder ausführbaren Konfigurationswerten |
| `--verbose`, `--quiet` | Befehlsdiagnosen steuern |

Der Watch-Modus gilt für die Dateiausführung, nicht für benannte Tasks oder `--eval`. Er führt das
Programm erneut aus; er bietet keine Anwendungsverwaltung, Integritätsprüfungen und kein Rollback.
Verwenden Sie die zuständige Laufzeitverwaltung der Anwendung, wenn diese Garantien erforderlich sind.

Allgemeine Ausgabeformat-Flags wandeln beliebige `console.log`-Ausgaben eines Skripts nicht
in strukturiertes JSON um. Ein für die Automatisierung vorgesehenes Programm sollte sein eigenes
stabiles maschinenlesbares Ergebnis ausgeben und bei Fehlschlag einen Exit-Code ungleich null verwenden oder einen Fehler auslösen.

## Skriptargumente {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

Das Trennzeichen `--` verhindert, dass skriptspezifische Flags von Xec verarbeitet werden. Das
Skript erhält die verbleibenden Zeichenketten über `args` und seinen Skriptkontext;
Xec leitet kein Anwendungs-Argumentenschema ab.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Skripte laufen lokal, selbst wenn sie ein SSH-/Container-/Pod-Befehlsziel auswählen.
Nur Befehle, die über dieses Ziel aufgerufen werden, laufen dort. Beliebige Dateisystem- und
HTTP-Operationen verbleiben im lokalen JavaScript-Prozess.

## Task-Parameter {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Werte erkennen Booleans, Zahlen und gültiges JSON. Shell-Quoting gilt weiterhin;
JSON-Strings benötigen doppelte Anführungszeichen innerhalb des Shell-gequoteten Arguments. Namen mit Punkten
bleiben wörtliche Schlüssel, anstatt verschachtelte Objekte zu erzeugen. Explizite `-p`-Paare haben
Vorrang vor Parametern, die aus nachgestellten Task-Tokens geparst werden. Unbenannte Task-Argumente
werden abgelehnt.

Die Parameterdefinition des Tasks steuert Pflichtwerte, Standardwerte, Typen und
Grenzen. Ein übergebener Parameter berechtigt nicht dazu, seinen Inhalt als Shell-Quellcode zu behandeln.
Siehe [Task-Parameter](../../configuration/tasks/simple-tasks.md#parameters).

## Vorschau- und Release-Abgrenzung {#preview-and-release-boundary}

Das veröffentlichte Release **0.12.0** berücksichtigt `--dry-run` bei der Skript-/Eval-Ausführung nicht und weist eine unsichere
Interpolation roher YAML-Befehle auf. Verwenden Sie den Dry-Run dieser Version nicht als Garantie für
Auswirkungslosigkeit und übergeben Sie keine nicht vertrauenswürdigen Eingaben an ihre YAML-Befehle.

In **Xec 0.13.0** lädt `--dry-run` keine Skripte, wertet keinen Inline-Code aus,
startet keine REPL, löst keine Task-Ziele auf, führt keine Bedingungen aus und initialisiert keine Secret-Provider.
Wenn eine Konfiguration `${cmd:...}` oder einen Wert aus einem Secret-Provider benötigt, schlägt die Vorschau mit
einer expliziten Begründung über unbekannte Werte fehl, selbst wenn diese Konfiguration zuvor als vertrauenswürdig galt.
Task-Vorschauen zeigen definierte Operationen mit unausgewerteten Werten an. Sie sind keine
Ausführungsbelege, keine Prüfungen der Zielbereitschaft und kein simuliertes Rollback.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Vergewissern Sie sich, dass das Release mit diesen Korrekturen installiert ist, bevor Sie sich
auf das neue Verhalten verlassen.

## Fehler und Ergebnisse {#errors-and-results}

Ein fehlgeschlagener Task lässt die CLI fehlschlagen. Der Exit-Code ungleich null eines abgeschlossenen Befehls bleibt
erhalten. Ein Abbruch oder eine verlorene Bestätigung kann einen unbekannten Ausgang hinterlassen;
untersuchen Sie den zugrunde liegenden Vorgang, bevor Sie einen Nebeneffekt erneut ausführen.

Bibliotheksaufrufer nutzen `TaskManager.run()` und prüfen `TaskResult.success`. Ein Task-Fehlschlag
kann als Ergebnis zurückgegeben werden, statt als Promise abgelehnt zu werden. Ein Skript,
das einen Fehler abfängt und normal beendet wird, signalisiert seinem Aufrufer Erfolg.

`run` wird von `RunCommand`, `TaskManager`, `TaskExecutor` und dem gemeinsamen
Adapter `ScriptLoader` implementiert. Konfiguration und Tasks befinden sich in `@xec-sh/ops`; es gibt keinen
separaten `ScriptRunner` und keine CLI-spezifische doppelte Konfigurations-Engine.

## Siehe auch {#see-also}

- [Tasks](../../configuration/tasks/overview.md)
- [CLI, Skripte und Bibliotheks-APIs](../../introduction/when-to-use.md)
- [Projektbefehle](../custom/creating-commands.md)
- [Befehlsreferenz](../cli-reference.md)
