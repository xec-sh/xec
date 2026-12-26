---
sidebar_position: 1
title: "Übersicht Lokales Ziel"
description: "Lokale Befehlsausführung und Verwaltung der Shell-Umgebung"
slug: "/de/docs/targets/local/overview"
locale: "de"
canonicalId: "targets/local/overview"
canonicalSha256: "5dce1d8c754fe0a2"
---

# Übersicht Lokales Ziel {#local-target-overview}

Lokale Ziele führen Befehle direkt auf der Maschine aus, auf der das Skript läuft, über die von Node, Bun und Deno unterstützte `node:child_process`-API. Es ist das Standardziel – für seine Nutzung ist keine Konfiguration erforderlich.

```typescript
import { $ } from '@xec-sh/core';

const greeting = await $`echo "Hello, World!"`.text();
console.log(greeting); // "Hello, World!"
```

## Zielkonfiguration {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash   # optional: path to a shell binary, or false to skip the shell
    env:
      NODE_ENV: development
    cwd: /project
```

Alle Felder sind optional; `local` akzeptiert außerdem `timeout`, `encoding`, `maxBuffer` und `throwOnNonZeroExit`. `shell` nimmt einen booleschen Wert oder den Pfad zu einer einzelnen ausführbaren Datei entgegen – zusätzliche Argumente darf es nicht enthalten (siehe [Shell-Konfiguration](./shell-config.md)).

## Ausführungsmodell {#execution-model}

`LocalAdapter` verwendet eine einheitliche Prozessimplementierung über Node, Bun und Deno hinweg. Wählen Sie die Laufzeitumgebung, indem Sie das Skript mit der jeweiligen ausführbaren Datei starten. Xec 0.12 entfernt `preferBun` und `forceImplementation`; der separate Bun-Pfad erfüllte nicht den vollständigen Abbruch- und Ausgabevertrag.

Optionen auf Betriebssystemebene werden bei der Erstellung der Engine konfiguriert:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,
      gid: 1000,
      killSignal: 'SIGTERM',
      forceKillAfterDelay: 1000,
    },
  },
});
```

`uid` und `gid` gelten unter Unix. Abbruch, Beendigung des Prozessbaums, Ausgabebegrenzungen und Abschluss nutzen in jeder unterstützten Laufzeitumgebung denselben Lebenszyklus. Ein abgeschlossener lokaler Abbruch meldet `aborted: true`, unabhängig vom nativen Exit-Code oder Signal.

## Umgebungsvariablen {#environment-variables}

Befehle erben `process.env`; alles, was über `env` übergeben wird, wird schlüsselweise darübergelegt – es gibt keine Möglichkeit, einen Befehl mit einer vollständig leeren Umgebung auszuführen.

```typescript
await $`echo $HOME`; // current HOME

await $.env({ NODE_ENV: 'production' })`npm run build`; // persists on the returned engine

await $.with({ env: { DEBUG: 'app:*' } })`node app.js`; // this command only
```

## Arbeitsverzeichnis {#working-directory}

```typescript
$.pwd();                       // directory the engine currently uses
const proj = $.cd('/project'); // returns a new engine rooted there
await proj`npm install`;

await $`pwd`.cwd('/tmp'); // override for a single command -> /tmp

import { within } from '@xec-sh/core';
await within('/project', async () => {
  await $`npm install`;
  await $`npm test`;
}); // reverts afterward
```

## Ausgabe lesen {#reading-output}

```typescript
const result = await $`ls -la`;
result.stdout;  // string
result.stderr;  // string
result.stdall;  // stdout and stderr merged in the order they arrived
result.exitCode;
result.ok;      // exitCode === 0 && no signal
```

Komfort-Lesemethoden, direkt auf dem ausstehenden Befehl verfügbar:

```typescript
await $`echo hi`.text();          // trimmed stdout
await $`echo '{"a":1}'`.json();
await $`printf 'a\nb\n'`.lines(); // ['a', 'b']
```

Binäre Ausgaben erfordern `.buffer()` auf dem awaited-Ergebnis, das die exakt geschriebenen Bytes statt eines erneut kodierten Strings zurückgibt:

```typescript
const image = await $`cat photo.png`;
const bytes = image.buffer();
```

Streamen Sie einen lang laufenden Befehl zeilenweise während der Ausführung:

```typescript
for await (const line of $`tail -f app.log`) {
  console.log(line);
}
```

An einen anderen Befehl oder an einen Stream weiterleiten (pipen):

```typescript
await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`npm install`.pipe(process.stdout);

import { createWriteStream } from 'node:fs';
await $`echo content`.pipe(createWriteStream('output.txt'));
```

Eingabe bereitstellen:

```typescript
await $.with({ stdin: 'hello\n' })`cat`;

import { createReadStream } from 'node:fs';
await $.with({ stdin: createReadStream('input.txt') })`wc -l`;
```

## Live-Prozesszugriff {#live-process-access}

`` $`cmd` `` ist verzögert (lazy) – nichts wird ausgeführt, bis es awaited, gestartet oder einer der folgenden Live-Zugriffe gelesen wird.

```typescript
const p = $`sleep 100`;
p.start(); // begins running, without awaiting

const handle = await p.spawned; // resolves once the process exists
p.pid;     // process id (starts the command if it hasn't already)
p.child;   // ProcessHandle: pid, stdin, stdout, stderr, kill()

p.stdin.write('input\n'); // writable immediately; buffered until the process exists
p.stdin.end();

p.kill('SIGTERM'); // signals the whole process tree, not just the direct child
await p.nothrow();
```

Unter POSIX läuft ein Befehl standardmäßig in seiner eigenen Prozessgruppe (`detached: true`, sofern nicht überschrieben), und `.kill()` signalisiert diese Gruppe sowie jeden Nachkommen, der ihr entkommen ist – ein Shell-Wrapper wie `sh -c 'node server.js'` kann das Gestartete nicht verwaisen lassen.

## Timeouts {#timeouts}

```typescript
await $`npm install`.timeout(60000);
await $`npm install`.timeout('60s');
```

Befehle laufen standardmäßig nach 30 Sekunden in ein Timeout. Ein Timeout lehnt mit `TimeoutError` ab und beendet den Prozessbaum mithilfe des `killSignal` des Adapters (standardmäßig `SIGTERM`, wie oben gezeigt bei der Konstruktion gesetzt).

## Fehler {#errors}

Ein Exit-Code ungleich null wirft standardmäßig einen `CommandError` (`exitCode`, `signal`, `stdout`, `stderr`, `command`, `duration`). Deaktivieren Sie dies pro Befehl mit `.nothrow()`:

```typescript
const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

Siehe [Fehlerbehebung](./troubleshooting.md) für die Bedeutung von Exit-Codes und häufige Fehlerursachen.

## Verwandte Dokumentation {#related-documentation}

- [Shell-Konfiguration](./shell-config.md) – Shell-Auswahl, Quoting, Dialekte
- [Lokale Fehlerbehebung](./troubleshooting.md) – häufige Probleme und Lösungen
- [Execution Engine](../../core/execution-engine/overview.md) – Architektur der zentralen Ausführung
- [Local Adapter API](../../core/execution-engine/adapters/local-adapter.md) – API-Referenz
