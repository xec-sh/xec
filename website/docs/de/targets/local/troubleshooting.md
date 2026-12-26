---
sidebar_position: 3
title: "Fehlerbehebung für lokale Ziele"
description: "Häufige Probleme und Lösungen für die lokale Befehlsausführung"
slug: "/de/docs/targets/local/troubleshooting"
locale: "de"
canonicalId: "targets/local/troubleshooting"
canonicalSha256: "be030a803a13e634"
---

# Fehlerbehebung für lokale Ziele {#local-target-troubleshooting}

## Befehl nicht gefunden {#command-not-found}

Mit der Standard-Shell (`shell: true`) ist ein fehlender Befehl keine JavaScript-Ausnahme — die Shell läuft los, findet den Befehl nicht und beendet sich mit 127:

```typescript
import { CommandError } from '@xec-sh/core';

try {
  await $`does-not-exist`;
} catch (error) {
  if (error instanceof CommandError) {
    error.exitCode; // 127
    error.stderr;   // "...: does-not-exist: command not found" (wording varies by shell)
    error.message;  // already includes "127 (command not found)"
  }
}
```

`CommandError` schlägt gängige Exit-Codes nach und hängt deren Bedeutung an die Meldung an, sodass Sie für die häufigen Fälle (127, 126, 137, 139, ...; die vollständige Liste steht [unten](#exit-codes)) keine eigene Nachschlagetabelle benötigen.

```typescript
const path = await $.which('command-name');       // null if not found
await $.env({ PATH: `/usr/local/bin:${process.env.PATH}` })`command-name`;
await $`/usr/local/bin/command-name`;              // full path
```

Unter macOS sind Homebrew-Binärdateien unter `/opt/homebrew/bin` ein typischer Fall desselben Problems, falls dieses Verzeichnis noch nicht in `PATH` enthalten ist. Bei einem heruntergeladenen Skript muss möglicherweise auch das Quarantäne-Attribut entfernt werden, bevor es ausgeführt werden kann: `` await $`xattr -d com.apple.quarantine ./script.sh` ``.

## Berechtigung verweigert {#permission-denied}

Exit-Code 126 bedeutet, dass die Datei existiert, aber nicht ausführbar ist:

```typescript
await $`chmod +x ./script.sh`;
await $`./script.sh`;

// Or invoke the interpreter directly, which doesn't need +x
await $`bash script.sh`;
```

## Arbeitsverzeichnis existiert nicht {#working-directory-does-not-exist}

```typescript
import { existsSync, mkdirSync } from 'node:fs';

if (!existsSync('/project')) mkdirSync('/project', { recursive: true });
await $.cd('/project')`npm install`;
```

Ein nicht existierendes `cwd` schlägt erst beim Starten (Spawning) des Prozesses fehl, nicht vorher — der Fehler tritt als fehlgeschlagener Spawn auf statt als dedizierter Fehler „ungültiges Verzeichnis“.

## Shell-Syntaxfehler {#shell-syntax-errors}

Reine Bash-Syntax (`[[ ]]`, Arrays) schlägt unter `/bin/sh` fehl. Siehe [Portabilität](./shell-config.md#portability) für die POSIX-sicheren Entsprechungen.

## Umgebungsvariablen {#environment-variables}

Befehle erben immer `process.env`; `env` legt zusätzliche Schlüssel darüber — es gibt keine Möglichkeit, einen Befehl mit einer vollständig leeren Umgebung zu starten.

```typescript
await $`echo $HOME`;                            // inherited
await $.env({ MY_VAR: 'value' })`echo $MY_VAR`;  // added
```

Wenn eine erwartete Variable nicht gesetzt ist, prüfen Sie, ob sie den Shell-Start übersteht — siehe [Startdateien](./shell-config.md#startup-files).

## Puffer und Kodierung {#buffer-and-encoding}

Setzen Sie `maxBuffer` prozessweit oder auf einer abgeleiteten Engine für Befehle, die ein anderes Limit benötigen:

```typescript
import { $, configure } from '@xec-sh/core';

configure({ maxBuffer: 100 * 1024 * 1024 });   // every command after this

const generous = $.with({ maxBuffer: 500 * 1024 * 1024 });
await generous`pg_dump mydb`;                   // only this one
```

`encoding` bleibt auf Engine-Ebene: Setzen Sie es über `configure()`.

Das Überschreiten von `maxBuffer` (Standard 10 MB) beendet den Prozess und lehnt mit `MaxBufferExceededError` ab, wobei alle bis zum Abbruch gesammelten Daten mitgeführt werden:

```typescript
import { MaxBufferExceededError } from '@xec-sh/core';

try {
  await $`cat huge-file`;
} catch (error) {
  if (error instanceof MaxBufferExceededError) {
    error.limit;          // bytes
    error.partialStdout;  // output collected before the kill
  }
}
```

`result.stdout` ist immer dekodierter Text, was bei beliebigen Bytes verlustbehaftet ist. Für Binärausgaben lesen Sie stattdessen `.buffer()` auf dem abgewarteten Ergebnis — es liefert exakt die geschriebenen Bytes zurück:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

## Timeouts {#timeouts}

Befehle laufen standardmäßig nach 30 Sekunden in ein Timeout:

```typescript
await $`slow-command`.timeout(0);      // disable
await $`slow-command`.timeout('5m');   // duration string
await $`slow-command`.timeout(300000); // same, in milliseconds

import { TimeoutError } from '@xec-sh/core';

try {
  await $`potentially-slow-command`.timeout(5000);
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
}
```

Ein Timeout beendet den gesamten Prozessbaum (siehe unten) mithilfe des `killSignal` des Adapters — einmalig bei der Erstellung der Engine konfiguriert (Standard `SIGTERM`), nicht über das zweite Argument von `.timeout(duration, signal)`, das die lokale Ausführung nicht berücksichtigt.

## Einen Befehl und seine Kindprozesse beenden {#killing-a-command-and-its-children}

Lokale Befehle laufen standardmäßig in ihrer eigenen Prozessgruppe. `.kill()` — ob direkt, durch ein Timeout oder durch einen `maxBuffer`-Überlauf ausgelöst — signalisiert dieser gesamten Gruppe sowie jedem Nachkommen, der ihr entkommen ist, sodass ein Shell-Wrapper (`sh -c 'node server.js'`) seine gestarteten Prozesse nicht verwaist zurücklassen kann:

```typescript
const p = $`long-running-build`;
process.on('SIGINT', () => p.kill('SIGTERM'));
```

## Exit-Codes {#exit-codes}

`CommandError.exitCode` ist der unveränderte Exit-Code; die Fehlermeldung erläutert die gängigen bereits:

| Code | Bedeutung |
|------|-----------|
| 2 | Fehlgebrauch von Shell-Builtins |
| 126 | Gefunden, aber nicht ausführbar |
| 127 | Befehl nicht gefunden |
| 130 | SIGINT (Strg-C) |
| 134 | SIGABRT |
| 137 | SIGKILL, häufig ein OOM-Kill |
| 139 | Speicherzugriffsfehler (Segmentation Fault) |
| 141 | SIGPIPE, Leser vorzeitig geschlossen |
| 143 | SIGTERM |

## Fehlertypen {#error-types}

| Klasse | Geworfen, wenn |
|-------|----------------|
| `CommandError` | Exit-Code ungleich null — besitzt `.exitCode`, `.signal`, `.stdout`, `.stderr`, `.command`, `.duration` |
| `TimeoutError` | `.timeout()` abgelaufen |
| `MaxBufferExceededError` | stdout/stderr hat `maxBuffer` überschritten |
| `AdapterError` | Der Prozess konnte überhaupt nicht gestartet werden (ungültiges `cwd`, ungültiger Shell-Pfad, ...) |

Alle erweitern `ExecutionError`, das ein stabiles `.kind` (z. B. `'command-failed'`, `'timeout'`) für Verzweigungen trägt, die nicht vom Wortlaut der Meldung abhängen, sowie ein `.recoverable`-Flag.

```typescript
import { CommandError, TimeoutError } from '@xec-sh/core';

try {
  await $`deploy.sh`;
} catch (error) {
  if (error instanceof TimeoutError) { /* ... */ }
  else if (error instanceof CommandError) { /* ... */ }
  else throw error;
}
```

Überspringen Sie Ausnahmen vollständig mit `.nothrow()`:

```typescript
const result = await $`deploy.sh`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Einen Befehl debuggen {#debugging-a-command}

Jeden Befehl während der Ausführung ausgeben:

```typescript
$.verbose = true; // writes "$ <command>" to stderr, credentials masked
```

`result.stdall` liefert stdout und stderr zusammengeführt in der Reihenfolge, in der sie tatsächlich eingetroffen sind — nützlich, wenn es darauf ankommt, welcher Schritt eine bestimmte Zeile protokolliert hat, was getrennte `stdout`-/`stderr`-Zeichenketten verlieren:

```typescript
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

Auf Befehls-Lebenszyklusereignisse lauschen, z. B. um alles zu protokollieren, was ein Skript ausführt:

```typescript
$.on('command:start', ({ command, cwd }) => console.log('>', command, cwd));
$.on('command:complete', ({ command, exitCode, duration }) =>
  console.log('<', command, exitCode, `${duration}ms`));
$.on('command:error', ({ command, error }) => console.error('!', command, error));
```

Die Fehlermeldung eines fehlgeschlagenen Befehls nennt bereits die Aufrufstelle (`at file.ts:42`), sodass Sie keine eigene Call-Stack-Verfolgung bauen müssen.

Für einen Befehl, den Sie während der Laufzeit beobachten müssen statt erst nach Abschluss, siehe [Live-Prozesszugriff](./overview.md#live-process-access) — `.spawned`, `.child` und `.pid` liefern echte stdout-/stderr-Streams und eine PID, ohne auf den Abschluss zu warten.

## Verwandte Dokumentation {#related-documentation}

- [Lokale Übersicht](./overview.md) – Grundlagen der lokalen Ausführung
- [Shell-Konfiguration](./shell-config.md) – Shell-Einrichtung und Quoting
- [Fehlerbehandlung](../../scripting/patterns/error-handling.md) – Muster zur Fehlerbehandlung
- [Debugging-Leitfaden](../../guides/development/debugging.md) – Erweitertes Debugging
