---
title: "Tasks – Übersicht"
description: "Benannte Befehle und begrenzte Pipelines mit expliziten Ausführungs- und Fehlerverträgen"
slug: "/de/docs/configuration/tasks/overview"
locale: "de"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Tasks – Übersicht {#tasks-overview}

Verwenden Sie einen Task, wenn ein Vorgang einen stabilen Projektbefehl erhalten soll: `xec run check`, `xec run build` oder `xec run report --format json`. Ein Task benennt vorhandene Werkzeuge und koordiniert deren Ausführung. Er ersetzt weder deren Build-Graphen, Cache, Regeln zur Schemamigration noch deren Service-Lebenszyklus.

Beispielsweise verwaltet Xec dieses Repository über `.xec`-Befehle und -Tasks; Turbo bleibt weiterhin Eigentümer des Build-/Test-Graphen und des Caches für die Pakete. Omnitron verwaltet die von ihm betriebenen Anwendungen. Behalten Sie diese Aufgabenteilung beim Schreiben eigener Automatisierungen bei.

## Versionsgrenze {#version-boundary}

Die veröffentlichte CLI **0.12.0** unterstützt Tasks, doch ihr Executor weist gravierende Mängel auf: YAML-Befehlswerte werden als unverarbeiteter Shell-Text eingefügt, Skript-Tasks ignorieren Dry-Run, Fail-Fast kann `alwaysRun` überspringen und Pipeline-Standards können verloren gehen. Verwenden Sie diese Version nicht, um nicht vertrauenswürdige Task-Parameter anzunehmen oder eine Operation mit Seiteneffekten vorab zu prüfen. Ein TypeScript-Programm mit expliziten Core-Argument-Arrays ist in diesem Release die geeignete Grenze für nicht vertrauenswürdige Eingaben.

Der nachfolgende Vertrag steht in **Xec 0.13.0** zur Verfügung. Aktualisieren Sie ältere Installationen, bevor Sie sich auf diese Parameter-, Vorschau- und Bereinigungsgarantien verlassen.

## Grundlegende Task-Struktur {#basic-task-structure}

Legen Sie Tasks in `.xec/config.yaml` ab:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Diese Befehle setzen voraus, dass die CLI fest in den Projektabhängigkeiten verankert ist und das Paket `typecheck`- und `test`-Skripte bereitstellt. Ein bloßer Task-Name ist ebenfalls über den CLI-Dispatcher verfügbar; `xec run <name>` ist eindeutig, wenn ein Task-Name mit einem integrierten oder Projektbefehl kollidieren könnte.

## Task-Typen {#task-types}

Ein Task definiert genau eine Ausführungsform:

| Form | Bedeutung |
| --- | --- |
| `command: string` | Vertrauenswürdiges Shell-Programm, bei dem konfigurierte Werte über die Maskierungsgrenze von Core übergeben werden |
| `script: path` | Lokale JavaScript-/TypeScript-Datei, geladen über Xec; der Wert ist ein Dateipfad, kein Inline-Code |
| `steps: [...]` | Eine geordnete oder begrenzt parallele Pipeline aus Befehlen, verschachtelten Tasks und Skriptdateien |

Verwenden Sie ein TypeScript-Skript für Verzweigungen, typisierte Datenverarbeitung, externe APIs oder Vorgänge, deren Zustand nach einer Unterbrechung abgeglichen werden muss. Verwenden Sie einen dynamischen [Projektbefehl](../../commands/custom/creating-commands.md) für eine dedizierte CLI mit eigenen Optionen und eigener Hilfe. YAML-Tasks sind bewusst schmaler gehalten als diese APIs.

## Parameter und Daten {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

Im gehärteten Executor bleiben Parameter, Umgebungswerte, Geheimnisse, Befehlsausgaben und registrierte Schrittausgaben reine Daten. Ein Wert, der `${cmd:...}` enthält, wird nicht erneut ausgeführt. Nur in der Konfiguration verfasste Variablenvorlagen dürfen rekursiv auf andere deklarierte Variablen verweisen. Dies macht eine nicht vertrauenswürdige Konfiguration nicht sicher: Ihre wörtlichen Befehle und Skripte sind ausführbarer Code.

Umgebungsüberschreibungen wie `XEC_VARS_NAME` bleiben auch über Variablenreferenzen sowie Speichern und Neuladen hinweg wörtliche Daten. Sie können keine Task-, Profil- oder Erweiterungsdefinitionen einführen. Eine separate Profil-YAML-Datei unterliegt demselben Vertrauens-Gate für Befehlsersetzungen wie die Hauptkonfiguration. Diese Schutzmechanismen sind in 0.13.0 enthalten.

Arrays expandieren zu separaten Argumenten und müssen außerhalb wörtlicher Anführungszeichen stehen. Übliche POSIX-/PowerShell-Skalarwerte in Anführungszeichen werden unterstützt. Komplexe Shell-Expansionen, Here-Documents und maskierte Interpolationspositionen schlagen explizit fehl; verlagern Sie diese Logik in ein Skript und verwenden Sie ein explizites Argument-Array.

## Ausführungsumfang {#execution-scope}

Eine Pipeline gibt ihre Werte für `target`, `workdir`, `env` und das Befehls-`timeout` an ihre Schritte und verschachtelten Tasks weiter. Ein explizites Schrittziel überschreibt das geerbte Ziel; Optionen des Aufrufers überschreiben Task-Standards. Die Umgebungsweiterleitung umfasst nur explizite Ziel-, Task-, Schritt- und Aufruferkonfigurationen. Lokale Befehle erben im lokalen Adapter weiterhin die lokale Prozessumgebung.

Ein Befehls-Task kann für einen Fan-out verschiedene `targets` angeben. Jedes Ziel wird aufgelöst, bevor Befehle starten; das Standard-Parallelitätslimit liegt bei 8. Setzen Sie `maxConcurrent`, wenn ein kleinerer oder größerer begrenzter Fan-out angemessen ist. `target` und `targets` schließen sich gegenseitig aus. Mehrere Ziele bei Skript- oder Pipeline-Definitionen werden abgelehnt; rufen Sie stattdessen explizite Tasks je Ziel auf.

Ein Skript läuft lokal. Geerbte Befehlsstandards konfigurieren dessen Handle `$target`; sie ändern weder `process.cwd()`, noch mutieren sie `process.env`, verschieben JavaScript nicht auf den entfernten Host oder erzwingen eine Frist für beliebiges JavaScript. In-Process-Skriptschritte, einschließlich verschachtelter Skript-Tasks, können nicht in einer parallelen Pipeline ausgeführt werden.

## Abschluss und Fehler {#completion-and-failure}

Die CLI beendet sich bei einem fehlgeschlagenen Task mit einem Exit-Code ungleich null. Die `TaskManager`-API gibt ein `TaskResult` zurück; Aufrufer müssen `success` prüfen, statt anzunehmen, dass ein aufgelöstes Promise Erfolg beweist.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Pipeline-Ergebnisse behalten die Quellreihenfolge und Indizes bei, selbst wenn sich Namen wiederholen oder Schritte gleichzeitig abgeschlossen werden. Übersprungene Schritte enthalten eine Begründung. `alwaysRun` führt nach einem Fehler eine Bereinigung durch; in einer parallelen Pipeline wartet es auf jeden bereits gestarteten Schritt. Eine erfolgreiche Bereinigung macht aus dem fehlgeschlagenen Vorgang keinen Erfolg.

`failFast` stoppt eingereihte Arbeiten; es bricht keine bereits laufenden Arbeiten ab. Automatische Wiederholungen sind auf einen einzelnen Befehl mit bestätigtem Exit-Code ungleich null beschränkt. Ein Timeout oder eine verlorene Antwort ist kein Beweis dafür, dass kein Effekt eingetreten ist. Die Wiederherstellung kritischer Vorgänge erfordert einen vorgangsspezifischen Zustands-/Eigentumsvertrag; eine generische Task-Pipeline bietet weder dauerhafte Transaktionen noch automatisches Rollback.

## Vorschau {#preview}

In Xec 0.13.0 validiert `xec run <task> --dry-run` die Struktur des Tasks und zeigt definierte Operationen an, ohne Skripte zu laden, Ziele aufzulösen, Bedingungen auszuwerten oder ausführbare Wert-Provider aufzurufen. Werte, die während des Ladens der Konfiguration die Auswertung eines Befehls- oder Geheimnis-Providers erfordern, führen zu einer expliziten Ablehnung. Sie sind unbekannt und werden nicht durch erfundene Werte ersetzt.

Ein Erfolg der Vorschau bedeutet, dass eine Vorschau abgeschlossen wurde. Sie ist weder eine Ausführungsquittung noch ein Nachweis dafür, dass ein Ziel erreichbar ist. Verwenden Sie 0.13.0 oder neuer für diesen Vorschauvertrag.

## Bewusste Grenzen {#deliberate-limits}

Der Task-Executor implementiert keine `hooks`, `emits`, Ereignis-Abonnements über `on`, `cache`, `schedule`, `template` oder `dependsOn`. Xec 0.13.0 lehnt diese Schlüssel ab, statt sie stillschweigend zu ignorieren, und der öffentliche Typ `TaskDefinition` weist sie nicht aus (`@xec-sh/ops/config/types`). `TaskStep.parallel` wird ebenfalls abgelehnt; Nebenläufigkeit gehört zum umschließenden Task. Die implementierten Handler `register`, Schritt-`onSuccess` sowie Task-`onSuccess`/`onError` bleiben verfügbar. Verwenden Sie gegebenenfalls explizite Schritte, die zuständige Operations-API, einen externen Scheduler und den Cache des Build-Werkzeugs.

`private` blendet einen Task in der normalen Auflistung aus. Es handelt sich nicht um eine Autorisierung: Ein Aufrufer, der den Namen kennt, kann ihn weiterhin ausführen.

## Siehe auch {#see-also}

- [Befehls- und Skript-Tasks](./simple-tasks.md)
- [Pipeline-Ausführung und Wiederherstellung](./multi-step-tasks.md)
- [`run`-Befehl](../../commands/built-in/run.md)
- [Auswahl zwischen CLI, Skripten, Tasks oder Bibliotheks-APIs](../../introduction/when-to-use.md)
