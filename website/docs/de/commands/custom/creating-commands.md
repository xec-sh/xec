---
title: "Eigene Befehle erstellen"
description: "Projektspezifische Befehle unter .xec/commands hinzufügen"
slug: "/de/docs/commands/custom/creating-commands"
locale: "de"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Eigene Befehle erstellen {#creating-custom-commands}

Verwenden Sie einen Projektbefehl, wenn eine Operation eigene Argumente, eine eigene Validierung und eine eigene Hilfe benötigt. Legen Sie ihn in `.xec/commands/` ab und rufen Sie ihn als `xec <name>` auf. Verwenden Sie einen Task für eine konfigurierte Befehlsfolge oder ein TypeScript-Skript für ein wiederverwendbares Programm; ein eigener Befehl erfordert keinen zweiten CLI-Runner.

## Befehlsstruktur {#command-structure}

Eine Befehlsdatei exportiert eine Funktion, die das [Commander](https://github.com/tj/commander.js)-Programm der CLI erhält und sich dort registriert:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

Der Export kann `command` oder `setup` heißen oder der Default-Export sein – der Loader akzeptiert alle drei Varianten. Der registrierte Name muss mit dem erkannten Dateinamen (oder dessen verschachteltem Namen) übereinstimmen. TypeScript wird bei Bedarf transformiert; der Import eines Befehls darf lediglich sein Schema registrieren. Platzieren Sie Nebeneffekte in seiner Aktion, damit Hilfe und Befehlserkennung sicher bleiben. Installieren Sie `commander` als Entwicklungsabhängigkeit für den in diesen Beispielen verwendeten Typ `Command`.

Der Loader in 0.13.0 behält das ursprüngliche Verzeichnis für verschachtelte TypeScript-Importe bei, einschließlich Importen, die erst später von einer Aktion ausgeführt werden. Dies erfordert die synchronen Modul-Hooks von Node (Node 22.15 oder neuer mit dieser API; die CLI erfordert Node 22.18). npm 0.12.0 verschiebt stattdessen einen transformierten Einstiegspunkt nach `.xec/.tmp/`, sodass relative Importe und `import.meta.url` auf den falschen Ort verweisen können. Diese Korrektur ist ab 0.13.0 verfügbar.

## Was ein Befehl verwenden kann {#what-a-command-can-use}

### Skript-Globale – ohne Importe {#script-globals--no-imports}

Alle globalen Objekte, die für `xec run`-Skripte verfügbar sind, stehen auch innerhalb eines Befehls bereit: `$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml` und die übrigen. Die vollständige Liste finden Sie unter [Ausführungskontext](../../scripting/basics/execution-context.md).

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Typisierte Importe – auch in einem minimalen Projekt {#typed-imports--even-in-a-bare-project}

Für IntelliSense und explizite Abhängigkeiten importieren Sie die Pakete statisch. In der unterstützten Node-CLI sind `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` und `@xec-sh/loader` mitgeführte Abhängigkeiten und werden Ihrem Befehl bereitgestellt, wenn das Projekt sie nicht selbst installiert hat. Ein Projekt, das eines dieser Pakete *selbst* installiert hat – etwa um eine Version festzuschreiben –, behält seine eigene Kopie: Die reguläre Modulauflösung hat immer Vorrang. Installieren Sie die Pakete im Projekt, wenn Sie Editor-Typen oder eine festgeschriebene Laufzeitversion benötigen. Andere Drittanbieter-Importe müssen vom Projekt deklariert und installiert werden.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Ziele {#targets}

Die Engine verantwortet die Remote-Ausführung und deren Transportrichtlinie. Führen Sie eine Vorschau durch, bevor Sie die Engine erstellen oder einen Befehl ausführen; ein Flag allein macht eine Aktion noch nicht vorschausicher. Dieses schreibgeschützte Beispiel erfordert einen unabhängig verifizierten Host-Key-Fingerabdruck und einen SSH-Agenten:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Ein Deployment benötigt zusätzlich die Artefakt-, Eigentümerschafts- und Wiederherstellungsverträge der Anwendung. Das Hochladen eines Verzeichnisses und der Neustart eines Prozesses stellen kein transaktionales Deployment dar. Verwenden Sie die zuständige Deployment-API erneut, anstatt ein separates Release-Protokoll in eine CLI-Aktion einzubetten.

### Projektkonfiguration {#project-configuration}

Die Konfiguration, die auch der Rest der CLI nutzt, ist nur einen Import entfernt:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Erkennung {#discovery}

Xec sucht nach Befehlsdateien in:

1. `.xec/commands/` und `.xec/cli/` im aktuellen Verzeichnis
2. `.xec/commands/` in übergeordneten Verzeichnissen, bis zu drei Ebenen hinauf
3. Verzeichnissen in `XEC_COMMANDS_PATH`, getrennt durch das plattformspezifische Pfadtrennzeichen (`:` unter Unix, `;` unter Windows im aktuellen Quellcode; npm 0.12.0 trennt an `:`)

Dateien mit den Endungen `.js`, `.mjs`, `.ts` und `.tsx` werden registriert; `.test.*`, `.spec.*` und Dotfiles werden übersprungen. Ein dynamischer Befehl mit demselben Namen wie ein eingebauter Befehl ersetzt diesen.

### Verschachtelte Befehle {#nested-commands}

Unterverzeichnisse werden zu durch Doppelpunkte getrennten Namen:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Beschreibungen und Aliase ohne Ausführung {#descriptions-and-aliases-without-execution}

`xec --help` muss eine Zeile pro Befehl ausgeben, ohne jede Befehlsdatei auszuführen – das Laden aller Dateien würde eine TypeScript-Transformation und sämtliche Importe jeder Datei auslösen, nur um einen einzigen Satz auszugeben. Daher *liest* die Erkennung die Datei und verwendet:

1. Das erste literale `.description('...')`-Argument oder eine literale `description: '...'`-Eigenschaft
2. Falls nicht vorhanden, die erste Zeile eines `/** ... */`-Kommentars am Anfang der Datei
3. Falls auch nicht vorhanden, einen `// Description: ...`-Zeilenkommentar

Aliase funktionieren auf dieselbe Weise: Literale `.alias('...')`- und `.aliases([...])`-Zeichenketten werden berücksichtigt, bevor die Datei jemals geladen wird, sodass `xec dep` Ihren `deploy`-Befehl findet. Eine erst zur Laufzeit *berechnete* Beschreibung oder ein berechneter Alias bleibt unsichtbar, bis der Befehl tatsächlich aufgerufen wird – halten Sie beide daher literal.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

Der tatsächlich aufgerufene Befehl wird immer vollständig geladen, sodass seine eigenen Optionen und `--help` real sind.

## Fehler und Exit-Codes {#errors-and-exit-codes}

Wird aus einer Aktion ein Fehler geworfen, wird dies gemeldet und der Prozess mit einem Exit-Code ungleich null beendet – in CI ist das das beobachtbare Ergebnis. Ein fehlgeschlagener Befehl hat möglicherweise bereits Änderungen vorgenommen; bewahren Sie die Fehlerursache auf und prüfen Sie das Ziel vor einem erneuten Versuch:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Befehle testen {#testing-commands}

Eine Befehlsdatei ist ein Modul; testen Sie sie auch wie eines:

Importieren Sie die exportierte `command`-Funktion aus Ihrer tatsächlichen Befehlsdatei in einer Vitest-Suite und registrieren Sie sie anschließend auf einem neuen Commander-`Command`. Prüfen Sie den registrierten Namen, die Optionen sowie die Beschreibung und rufen Sie für das beobachtbare Ausführungsverhalten die echte CLI auf. Der [Leitfaden zum Testen von Befehlen](./command-testing.md#output-capture) enthält einen vollständigen Test gegen die installierte CLI.

End-to-End dient die CLI selbst als Testumgebung:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Fehlerbehebung {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

Im 0.13.0-Loader wird kein verschobener TypeScript-Quelltext geschrieben. `import.meta.url` behält die ursprüngliche Datei-URL mit einem privaten Graph-Query-Parameter; verwenden Sie `fileURLToPath(import.meta.url)` für den Dateipfad oder `new URL('./asset', import.meta.url)` für relative Daten. Jeder Ladevorgang erhält einen unabhängigen lokalen ESM-Zustand; unqualifizierte Paketimporte (Bare Packages) und CommonJS nutzen weiterhin den normalen Node-Cache. Die CLI behält den Graphen während der Aktion und der Bereinigung bei und deregistriert anschließend ihre Hooks. Dies ist vertrauenswürdiger lokaler Code, keine Sandbox.

Bibliotheksautoren können in 0.13.0 `ModuleGraph` aus `@xec-sh/loader` verwenden. Halten Sie die Instanz während verzögerter Callbacks am Leben und geben Sie sie mit `dispose` frei, nachdem diese abgeschlossen sind. Die Freigabe macht weder Nebeneffekte rückgängig noch leert sie die ESM-Registry von Node; verwenden Sie für unbegrenzte Watch-/Reload-Zyklen einen frischen Prozess. npm 0.12.0 schreibt weiterhin den temporären Einstiegspunkt und behält ihn bei, wenn `XEC_DEBUG` aktiviert ist.

## Befehle teilen {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` fügt der Erkennung ein Verzeichnis hinzu
- Das `.xec/commands/`-Verzeichnis eines übergeordneten Verzeichnisses bedient jedes darunterliegende Projekt – ein Monorepo-Stammverzeichnis ist der natürliche Ort für gemeinsam genutzte Befehle
