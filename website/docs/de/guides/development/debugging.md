---
sidebar_position: 4
title: "Debugging-Techniken"
description: "Erweiterte Debugging-Techniken für Xec-Skripte und Automatisierung"
slug: "/de/docs/guides/development/debugging"
locale: "de"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Debugging-Techniken {#debugging-techniques}

## Problem {#problem}

Das Debuggen verteilter Skripte über mehrere Umgebungen hinweg (lokal, SSH, Docker, Kubernetes) ist anspruchsvoll. Herkömmliche Debugger funktionieren bei entfernter Ausführung nicht gut, und um zu verstehen, was schiefgelaufen ist, braucht es Einblick in Befehlsausführung, Umgebungszustand und Fehlerfortpflanzung.

## Voraussetzungen {#prerequisites}

- Installierte Xec-CLI mit Entwicklungsabhängigkeiten
- Node.js-Debugging-Werkzeuge (`node --inspect`)
- Verständnis des Xec-Ausführungsmodells
- Chrome DevTools oder VS Code für das Debugging

## Lösung {#solution}

### Schritt 1: Debug-Modus aktivieren {#step-1-enable-debug-mode}

Aktivieren Sie die ausführliche Diagnose der CLI für das Skript, das Sie untersuchen.

```bash
xec --verbose run scripts/check.ts
```

Für eine befehlsbezogene Ausgabe innerhalb eines Skripts setzen Sie `$.verbose = true`. Um den Node-Prozess zu debuggen, der Xec ausführt, verwenden Sie den Node-Inspector auf dem installierten CLI-Einstiegspunkt.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Verbinden Sie den Debugger mit dem Loopback-Endpunkt des Inspectors und setzen Sie Haltepunkte im Skript. Verwenden Sie einen SSH-Tunnel, wenn Sie auf einen entfernten Inspector zugreifen.

### Schritt 2: Debugging auf Befehlsebene {#step-2-command-level-debugging}

Debuggen Sie einzelne Befehle mit ausführlicher Ausgabe:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Schritt 3: Entferntes Debugging {#step-3-remote-debugging}

Debuggen Sie Skripte, die auf entfernten Zielen laufen:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Schritt 4: Interaktives Debugging {#step-4-interactive-debugging}

Bei einem Projekt, in dem `tsx` als Entwicklungsabhängigkeit installiert ist, kann VS Code ein eigenständiges Skript starten, das die öffentlichen Xec-Pakete importiert. Verwenden Sie den oben gezeigten CLI-Inspector-Befehl für Skripte, die zusätzlich injizierte CLI-Globals benötigen.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Debuggen Sie das Skript mit Haltepunkten:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Schritt 5: Protokollierung und Tracing {#step-5-logging-and-tracing}

Abonnieren Sie die strukturierten Ereignisse der Engine. Dies bewahrt die aufrufbare und verkettbare API und nutzt deren bestehende Maskierung von Diagnosedaten.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Schritt 6: Fehleranalyse {#step-6-error-analysis}

Bewahren Sie einen klassifizierten Fehler sowie einen kompakten Operationskontext auf. Der übergeordnete Aufrufer kann diesen Datensatz an seinen bestehenden Logger weiterleiten und den Exit-Status setzen.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Best Practices {#best-practices}

1. **Strukturierte Protokollierung verwenden**
   - JSON-Format für maschinelles Parsen
   - Konsistente Log-Level
   - Kontextinformationen

2. **Schrittweise debuggen**
   - Mit ausführlicher Ausgabe beginnen
   - Gezieltes Debugging ergänzen
   - Interaktiven Debugger zuletzt einsetzen

3. **Debug-Informationen aufbewahren**
   - Befehlsausgaben speichern
   - Umgebungszustand erfassen
   - Zeitinformationen protokollieren

4. **Debug-Skripte testen**
   - Eigene Testfälle für Debug-Pfade anlegen
   - Fehlerbehandlung verifizieren
   - Format der Log-Ausgabe prüfen

5. **Debug-Flags dokumentieren**
   - Alle Debug-Optionen auflisten
   - Beispiele bereitstellen
   - Ausgabeformat erläutern

## Häufige Fallstricke {#common-pitfalls}

1. **Debugging in der Produktion**
   - ❌ Debug-Modus aktiviert lassen
   - ✅ Umgebungsspezifische Debug-Einstellungen verwenden

2. **Sensible Daten in Logs**
   - ❌ Passwörter oder Tokens protokollieren
   - ✅ Sensible Informationen bereinigen

3. **Auswirkungen auf die Leistung**
   - ❌ Übermäßiges Logging in Schleifen
   - ✅ Bedingtes Logging verwenden

4. **Verlorene Debug-Ausgaben**
   - ❌ stderr nicht erfassen
   - ✅ Alle Streams geeignet umleiten

## Fehlerbehebung {#troubleshooting}

### Problem: Debugger verbindet sich nicht {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Problem: Fehlende Stack-Traces {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Problem: Asynchrone Fehler werden nicht abgefangen {#issue-async-errors-not-caught}
Warten Sie mit `await` auf den Einstiegspunkt des Skripts, damit dessen Fehler einen zentralen Handler erreichen.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problem: Hängende oder außer Kontrolle geratene Befehle {#issue-hung-or-runaway-commands}

Setzen Sie ein Zeitlimit für den Befehl und werten Sie den klassifizierten Fehlschlag aus. Ein Exit-Code ungleich null und ein Timeout sind unterschiedliche Ergebnisse.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Problem: Entfernte Debug-Verbindung fehlgeschlagen {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Zugehörige Anleitungen {#related-guides}

- [Entwicklungsumgebungen](./dev-environments.md) – Einrichtung der Entwicklung
- [Fehlerbehandlung](../advanced/error-handling.md) – Robuste Fehlerbehandlung
- [Testen](../automation/testing.md) – Testen von Xec-Skripten
