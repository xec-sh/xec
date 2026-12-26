---
title: "Befehlsstruktur"
description: "Wie integrierte CLI-Befehle strukturiert sind und aufgerufen werden"
slug: "/de/docs/commands/custom/command-structure"
locale: "de"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Befehlsstruktur {#command-structure}

Wie die integrierten Befehle der CLI aufgebaut sind und wie ein Aufruf sie
erreicht. Dies ist eine Dokumentation der internen Architektur — für eigene
Befehle ist nichts davon erforderlich; lesen Sie dazu
[Befehle erstellen](./creating-commands.md).

## Quelldatei-Layout {#source-layout}

- `apps/xec/src/main.ts` — Programm-Setup und Aufruf-Routing
- `apps/xec/src/utils/command-manifest.ts` — Namen, Beschreibungen und Aliase
  der integrierten Befehle
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  Optionsverdrahtung
- `apps/xec/src/commands/*.ts` — ein Modul pro integriertem Befehl
- `apps/xec/src/utils/cli-command-manager.ts` — Erkennung und Laden von
  dynamischen Befehlen aus `.xec/commands/`

## Das Befehls-Manifest {#the-command-manifest}

`xec --help` benötigt pro Befehl einen Namen und eine einzeilige Beschreibung —
nicht die Implementierungen. Ein Manifest enthält die für die Hilfe nötigen
Metadaten, ohne jede Implementierung samt ihrer Abhängigkeiten sofort zu
importieren. Das Modul eines Befehls wird erst dann importiert, wenn dieser
Befehl tatsächlich aufgerufen wird:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Abweichungen zwischen dem Manifest und den tatsächlichen Modulen werden von
`apps/xec/test/command-manifest.test.ts` erkannt, das jedes Modul lädt und
fehlschlägt, wenn beide nicht übereinstimmen.

Beim Start importiert `registerBuiltInCommands()` (in `main.ts`) das eine
Modul, auf das sich das aufgelöste Befehlswort bezieht (`findCommand()` löst
Namen und Aliase auf — `xec cfg` lädt das Modul `config`). Jeder andere Befehl
wird als Stub nur mit Namen, Beschreibung und Aliasen aus dem Manifest
registriert. Der Root-Parser unterscheidet Optionswerte vom Befehlswort:
`xec --cwd /x config get` wählt `config`, nicht `/x`. Wird ein beschriebener
Stub aufgerufen, registriert seine Aktion das eigentliche native Schema und
parst den Aufruf.

Dynamische Befehle werden genauso behandelt: Ihr Name, ihre Beschreibung und
literale `.alias()`-Strings werden aus dem Quelltext gelesen, ohne die Datei
zu importieren, und das Modul wird erst beim Aufruf importiert. Deshalb
erscheinen Beschreibung und Aliase eines dynamischen Befehls in `--help`,
ohne dass die Datei jemals ausgeführt wird.

## BaseCommand {#basecommand}

Jeder integrierte Befehl ist eine Klasse, die `BaseCommand`
(`apps/xec/src/utils/command-base.ts`) erweitert. Der Konstruktor erwartet eine
deklarative Konfiguration; `create()` wandelt diese in einen Commander-`Command`
um:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` fügt jedem Befehl drei Optionen hinzu — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` und `--dry-run` — sowie die
deklarierten Argumente, Aliase und benutzerdefinierten Optionen. Die
Kurzformen `-v` und `-q` gehören zum Root-Befehl; die Langformen `--verbose`
und `--quiet` werden ebenfalls auf dem Befehl registriert. Ein deklariertes
Flag ist kein Nachweis dafür, dass jeder Befehl jedes Ausgabeformat oder jede
Vorschau unterstützt: Die zuständige Aktion validiert diese Kombinationen vor
Auswirkungen. Deklarierte Beispiele werden an die Ausgabe von `--help`
angehängt.

### Von argv zu execute() {#from-argv-to-execute}

Der von `create()` installierte Action-Handler entpackt Commanders Aufrufform
`(...positionals, options, command)`, führt die Befehlsoptionen mit
`verbose`/`quiet` des Root-Programms zusammen, behält die
Commander-Optionsherkunft bei, führt den `validateOptions`-Hook aus (falls
deklariert), konfiguriert den Ausgabeformatierer und ruft schließlich auf:

`this.execute([...positionalArgs, this.options])`. Dies ist eine interne
Aufrufform, kein eigenständiges Skript.

Innerhalb von `execute()` ist das zusammengeführte Optionsobjekt also das
**letzte** Element, und Positionsargumente stehen davor — das Muster, dem
jeder Befehl folgt:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Alles, was aus `execute()` geworfen wird, wird vom Action-Handler abgefangen
und an `handleError()` aus `@xec-sh/ops` weitergeleitet, das den erweiterten
Fehler ausgibt und mit dem Code aus seiner `getExitCode()`-Zuordnung beendet —
die Tabelle befindet sich in der
[CLI-Referenz](../cli-reference.md#exit-codes).

### Registrierung {#registration}

Ein Befehlsmodul exportiert standardmäßig eine Funktion, die es registriert:

Die integrierte Registrierungsfunktion instanziiert die Befehlsklasse und
übergibt `cmd.create()` an `program.addCommand(...)`. Projektbefehle verwenden
die öffentliche Registrierung `command(program)`, die in
[Befehle erstellen](./creating-commands.md) gezeigt wird, und importieren nicht
das interne `RunCommand` oder `BaseCommand`.

### Konfigurationsbewusste Hilfsmethoden {#configuration-aware-helpers}

`BaseCommand` stellt die Infrastruktur bereit, die ein Befehl für die Arbeit
mit der Projektkonfiguration benötigt; sie wird bei Bedarf vollständig durch
`initializeConfig()` initialisiert:

- `initializeConfig(options)` — erstellt einen `ConfigurationManager` (unter
  Berücksichtigung von `--config` und Profil), einen `TargetResolver` und einen
  `TaskManager`.
- `getCommandDefaults()` — die eigenen Standardwerte des Befehls aus dem
  Abschnitt `commands.<name>` der Konfiguration; `applyDefaults()` führt sie
  erst nach Validierung gegen das tatsächliche native Schema zusammen. Explizite
  Werte haben Vorrang vor konfigurierten Werten, und die Konfiguration
  überschreibt Parser-Standardwerte. Nur Befehle, die Unterstützung für
  Konfigurationsstandardwerte deklarieren, nehmen daran teil.
- `resolveTarget(spec)` / `findTargets(pattern)` — Suche nach konfigurierten
  Zielen (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — ordnet ein aufgelöstes Ziel einer
  Ausführungs-Engine zu: `local` gibt das globale `$` zurück,
  `ssh`/`docker`/`kubernetes` geben `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)`
  zurück, erstellt aus der Konfiguration des Ziels (einschließlich
  SSH-Host-Key-Richtlinie und zielspezifischem `env`).

### Ausgabe- und Interaktionshilfsmethoden {#output-and-interaction-helpers}

Eine einheitliche UX entsteht durch die Basisklasse statt durch jeden einzelnen
Befehl: `output()`/`table()` laufen über den `OutputFormatter` und beachten
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` und `log()` beachten
den Quiet-Modus; interaktive Aktionen nutzen `@xec-sh/kit` und müssen Abbrüche
explizit behandeln; `isDryRun()`/`isVerbose()`/`isQuiet()` lesen die
zusammengeführten Optionen.

### SubcommandBase {#subcommandbase}

Befehle, die Gruppen von Unterbefehlen sind (`docker` ist einer davon),
erweitern `SubcommandBase`, implementieren `setupSubcommands(command)` und
erben ein `execute()`, das die Hilfe ausgibt, wenn kein Unterbefehl angegeben
wird.

`ConfigAwareCommand` ist ein Abwärtskompatibilitäts-Alias für `BaseCommand` —
einige Module importieren es weiterhin unter diesem Namen.

## Aufruf-Routing {#invocation-routing}

`run()` in `main.ts` routet den aktuellen Quelltext in dieser Reihenfolge. Die
explizite lokale `argv`-Grenze und der korrigierte Optionsgeltungsbereich sind
neuer als npm 0.12.0:

1. Ein alleiniges `--version`/`-V` gibt die Version aus und beendet sich — kein
   Laden von Befehlen, kein Lesen der Konfiguration.
2. Root-Optionen auflösen und `--cwd` anwenden. Explizites
   `-- <executable> [args]` führt lokales `argv` aus, ohne Projektbefehle,
   Konfiguration oder Ziele zu laden.
3. Den ausgewählten nativen Befehl ermitteln. Root-`-e` / `--eval` und
   `--repl` werden über den `run`-Befehl geleitet; dieselben Schreibweisen nach
   einem Befehlswort gehören zu diesem Befehl oder Skript.
4. Ein Befehlswort, das ein Skriptpfad ist, läuft über die Skript-Laufzeit.
5. Ein konfigurierter Task-Name, der keinem Befehl gehört, läuft über den
   `TaskManager` mit derselben benannten Parameter-Grammatik wie
   `xec run <task>`.
6. Andere ausführbare Namen laufen lokal mit wörtlichem `argv`. Es gibt keine
   zielpräfigierten direkten Formen; `on`, `in` und Task-Definitionen sind für
   die Zielauswahl zuständig. Ein wahrscheinlicher Tippfehler eines integrierten
   Befehls, der nicht in `PATH` liegt, erhält einen Vorschlag und beendet sich
   mit `127`.
7. Das native Commander-Dispatch behandelt integrierte und Projektbefehle nach
   Name oder Alias. Ohne Argumente wird die Hilfe angezeigt; ungültige
   Optionen/Argumente sind Parser-Fehler.

## Verwandte Themen {#related-topics}

- [Befehle erstellen](./creating-commands.md) — dynamische Befehle in
  `.xec/commands/` schreiben
- [Befehlstests](./command-testing.md) — Teststrategien
- [CLI-Referenz](../cli-reference.md) — Flags, Umgebungsvariablen, Exit-Codes
