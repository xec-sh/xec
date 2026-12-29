---
title: "watch"
description: "Eingegrenzte Verzeichnisse überwachen und Befehle, Aufgaben oder Skripte ausführen"
slug: "/de/docs/commands/built-in/watch"
locale: "de"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Überwachen Sie Dateien auf einem lokalen, SSH-, Docker- oder Kubernetes-Ziel und führen Sie eine Aktion aus, sobald Änderungen erkannt werden. Verwenden Sie ein kleines Quellverzeichnis statt eines gesamten Checkouts, wenn generierte Dateien und Abhängigkeiten nicht relevant sind.

## Aufruf {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argumente {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` oder `pods.name`.
- `[paths...]`: zu überwachende Verzeichnisse; standardmäßig das aktuelle Verzeichnis.

## Optionen {#options}

| Option | Bedeutung |
| --- | --- |
| `--command <command>` | Einen Shell-Befehl auf dem ausgewählten Ziel ausführen. |
| `--task <task>` | Eine konfigurierte Xec-Aufgabe ausführen. |
| `--script <script>` | Ein JavaScript- oder TypeScript-Skript über Xec ausführen. |
| `--pattern <pattern>` | Ein Dateinamen-Muster (Basename) einschließen; kann wiederholt werden. |
| `--exclude <pattern>` | Pfade ausschließen; die Semantik hängt vom jeweiligen Ziel ab (siehe unten). |
| `-d, --debounce <ms>` | Die Aktion nach einer Änderungsserie verzögern; Standard `300`. |
| `--initial` | Einmalig ausführen, sobald der Watcher bereit ist. |
| `--poll` | Dateisystem-Polling für ein **lokales** Ziel verwenden. |
| `--interval <ms>` | Lokales Poll-Intervall oder Remote-Fallback-Intervall; Standard `1000`. |
| `-p, --profile <profile>` | Ein Konfigurationsprofil auswählen. |
| `-i, --interactive` | Ziel, Pfade und Aktion interaktiv abfragen. |
| `-c, --config <path>` | Eine Konfigurationsdatei auswählen. |
| `--dry-run` | Ausgewähltes Ziel, Pfade und Aktion ausgeben, ohne sie zu starten. |
| `--quiet`, `--verbose` | Diagnoseausgabe steuern. |

Geben Sie genau eine Aktion an: `--command`, `--task` oder `--script`.

## Beispiele {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Muster-Syntax {#pattern-syntax}

`--pattern` prüft gegen einen **Basename** (Dateinamen ohne Pfad), nicht gegen einen vollständigen relativen Pfad. Verwenden Sie einfache `*`- und `?`-Muster, zum Beispiel `*.ts` oder `config?.json`. Wiederholen Sie die Option für mehrere Dateitypen. Klammer-Expansion (Brace Expansion) und rekursive Pfad-Globs werden im Matcher-Vertrag nicht unterstützt.

Im aktuellen Quellcode gelten alle Satzzeichen außer `*` und `?` wörtlich. Das Muster `*.ts` erfasst zum Beispiel `report.ts` und überspringt `reports`.

Ein lokaler Positions-Pfad wie `src/**/*.ts` wählt `src` als Überwachungs-Stammverzeichnis und gleicht sein letztes Basename-Segment rekursiv ab. Bevorzugen Sie eine explizite Wurzel und `--pattern '*.ts'`; das macht auch den gescannten Bereich klarer.

## Ausschlussmuster {#exclude-patterns}

Bei der lokalen Überwachung sind Ausschlüsse wörtliche Pfadfragmente. Verwenden Sie `node_modules`, `.git`, `dist` oder `.test.`; `**/*.test.*` ist kein lokaler Ausschluss-Glob.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Auf Remote-Zielen werden Ausschlüsse an `inotifywait --exclude` übergeben, dessen Matcher ein regulärer Ausdruck ist. Der stat-basierte Remote-Fallback liefert keine dateibezogenen Ausschlussereignisse.

## Aktionstypen {#action-types}

Befehle laufen auf dem ausgewählten Ziel. Skripte nutzen den Skript-Loader von Xec mit dem ausgewählten Ziel und der Execution Engine in ihrem Kontext. Aufgaben verwenden die im Projekt konfigurierte Aufgabendefinition. Eine fehlgeschlagene Aktion wird gemeldet und die Überwachung läuft weiter.

## Entprellung (Debouncing) {#debouncing}

Änderungen innerhalb des Ruheintervalls werden zu einer geplanten Aktion zusammengefasst. Ein längeres Intervall reduziert die Arbeit beim Speichern mehrerer Dateien:

```bash
xec watch local src --task build --debounce 1000
```

Debouncing ist kein Build-Scheduler: Eine spätere Änderung kann eine Aktion starten, während eine vorherige noch läuft. Workflows, die Builds serialisieren oder koordinieren müssen, sollten diese Richtlinie über die [Ops-Workflow-API](../../ops/workflow.md) steuern.

## Polling vs. native Watcher {#polling-vs-native-watchers}

Die native lokale Überwachung nutzt `fs.watch` von Node und hängt von Benachrichtigungen des Betriebssystems ab. Wählen Sie `--poll` für ein Dateisystem, auf dem diese Benachrichtigungen unzuverlässig sind. Polling scannt die ausgewählten Wurzeln in jedem Intervall und beobachtet Dateiidentität, Größe und Änderungs-Metadaten; es erkennt auch atomare Ersetzungen, selbst wenn ein Schreibvorgang den Änderungszeitstempel beibehält.

Polling verursacht Dateisystemaufwand proportional zur Anzahl der ausgewählten Dateien. Änderungen, die zwischen zwei Scans erstellt und wieder entfernt werden, werden nicht beobachtet. Keiner der Modi ist ein dauerhaftes Ereignisjournal.

## Implementierung der Remote-Überwachung {#remote-watching-implementation}

SSH-, Docker- und Kubernetes-Ziele führen `inotifywait` über die Befehlsausführung des jeweiligen Ziels aus. Ist dieses Werkzeug nicht verfügbar, fällt die Remote-Shell auf den Vergleich des maximalen Datei-Änderungszeitpunkts zurück. `--interval` wird auf ganze Sekunden gerundet, mit einem Minimum von einer Sekunde. GNU- und BSD-`stat` werden unterstützt.

Dieser Fallback meldet Änderungen auf Verzeichnisebene, keine verlustfreie Abfolge von Dateierstellungen und -löschungen; eine Änderung, die den maximalen Änderungszeitpunkt unverändert lässt, wird möglicherweise nicht erkannt. `--poll` wählt das lokale FileWatcher-Backend aus und erzwingt keinen anderen Remote-Transport. Es gibt keine automatische Wiederverbindungszusage, wenn ein Remote-Überwachungsprozess oder eine Verbindung fehlschlägt.

## Fehlerbehandlung {#error-handling}

Der lokale Watcher ist erst dann bereit, wenn alle Stammverzeichnisse zugelassen wurden. Fehlende oder nicht lesbare Stammverzeichnisse schlagen vor der Bereitschaftsmeldung oder der initialen Aktion fehl. Ein späterer Watcher-Fehler oder ein unerwartetes Schließen lässt den Vordergrundbefehl fehlschlagen und gibt die Überwachungsressourcen frei. Aktionsfehler sind davon getrennt: Sie werden protokolliert, während der Watcher weiter beobachtet.

## Signalbehandlung {#signal-handling}

Das erste `SIGINT` oder `SIGTERM` bricht den Befehl ab und wartet auf die Bereinigung der zugehörigen Aktionen und des Watchers. Xec meldet die verstrichene Bereinigungszeit. Ein zweites Beendigungssignal erzwingt explizit den Abbruch; dabei kann die Bereinigung unvollständig bleiben. Es gibt keinen `SIGUSR1`-Handler zum Neuladen der Konfiguration.

## Exit-Codes {#exit-codes}

Der Exit-Status beträgt `130` nach `SIGINT` und `143` nach `SIGTERM`. Ein erfolgreicher Probelauf gibt `0` zurück; Fehler bei der Einrichtung oder Laufzeit des Watchers verwenden die gemeinsamen [CLI-Exit-Codes](../cli-reference.md#exit-codes), einschließlich `10` für einen fehlenden Pfad und `11` für verweigerte Berechtigungen.

## Konfiguration {#configuration}

Befehlsstandards gehören unter `commands.watch` in `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Programmatische Überwachung {#programmatic-watching}

Der gemeinsame Watcher ist über `@xec-sh/loader/watch` verfügbar. Seine Standardwerte unterscheiden sich von denen der CLI: `200` ms Debounce, nur Skript-Erweiterungen sowie Ausschlüsse für `node_modules`, `.git`, `dist`, `coverage` und `.turbo`. Setzen Sie `extensions: []`, um jeden Dateityp zu beobachten. `ignore` enthält wörtliche Pfadfragmente.

Im aktuellen Quellcode prüfen sowohl die native Überwachung als auch das Polling diese Fragmente relativ zum jeweiligen Stammverzeichnis. Wenn Sie `dist/src` ausdrücklich auswählen, erfassen die Standardfilter `dist/src/index.ts` und schließen `dist/src/dist/generated.ts` weiterhin aus.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Registrieren Sie Listener vor `start()`. `ready` bedeutet, dass jedes ausgewählte Stammverzeichnis überwacht wird; `error` schließt den Watcher und `close` meldet diesen Lebenszyklus-Abschluss. Ereignisse enthalten einen absoluten `path` und einen `relativePath` relativ zum Überwachungs-Stammverzeichnis. `persistent` ist standardmäßig `true`; verwenden Sie `false` nur für einen Hintergrund-Watcher, der den Prozess nicht am Leben halten soll. `close()` ist idempotent. Das Starten eines bereits gestarteten Watchers erzeugt kein doppeltes Abonnement; ein geschlossener Watcher kann nicht neu gestartet werden.

Für einen initialen Build ist der Aufrufer selbst verantwortlich. Der Watcher synthetisiert keine anfängliche Dateiänderung und serialisiert auch keine asynchronen Ereignis-Handler.

## Verwandte Befehle {#related-commands}

- [run](run.md): Skripte und Aufgaben ausführen.
- [on](on.md): Befehle auf SSH-Hosts ausführen.
- [in](in.md): Befehle in Containern oder Pods ausführen.
- [logs](logs.md): Ziel-Logs einsehen.
