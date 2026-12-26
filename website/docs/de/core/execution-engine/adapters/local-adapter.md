---
sidebar_label: "Lokaler Adapter"
title: "LocalAdapter"
description: "Befehlsausführung auf dem lokalen System über child_process"
slug: "/de/docs/core/execution-engine/adapters/local-adapter"
locale: "de"
canonicalId: "core/execution-engine/adapters/local-adapter"
canonicalSha256: "500839bc9c6f2698"
---

# LocalAdapter – Lokale Ausführung {#localadapter---local-execution}

`LocalAdapter` ermöglicht die Befehlsausführung auf dem lokalen System über die `child_process`-API von Node.js. Dies ist der grundlegende und performanteste Adapter.

## Kernfunktionen {#core-features}

- ✅ Direkte Ausführung über spawn/spawnSync
- ✅ Unterstützung für die Bun-Laufzeitumgebung
- ✅ Synchrone und asynchrone Ausführung
- ✅ Verarbeitung von Stream-Ausgaben
- ✅ Volle Prozesskontrolle
- ✅ Minimaler Overhead

## Verwendung {#usage}

### Grundlegende Ausführung {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// LocalAdapter is used by default
await $`ls -la`;

// Explicit specification
const local = $.local();
await local`pwd`;
```

### Konfiguration {#configuration}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      uid: 1000,                // Unix user ID
      gid: 1000,                // Unix group ID
      killSignal: 'SIGTERM',    // Signal for termination
      defaultShell: '/bin/bash' // Default shell
    }
  }
});
```

## Ausführungsmodi {#execution-modes}

### Shell-Modus {#shell-mode}

```typescript
// Automatic shell (true)
await $`echo $HOME && ls *.txt`;

// Specific shell
await $`echo $0`.shell('/bin/zsh');

// Without shell (false) - safer
await $`ls`.shell(false);
```

### Synchrone Ausführung {#synchronous-execution}

```typescript
import { LocalAdapter } from '@xec-sh/core';

const adapter = new LocalAdapter();
const result = adapter.executeSync({ command: 'node', args: ['--version'], shell: false });
console.log(result.stdout);
```

## Prozessverwaltung {#process-management}

### Signale und Beendigung {#signals-and-termination}

```typescript
// Graceful shutdown with timeout
const server = $`node server.js`;

setTimeout(() => {
  server.kill('SIGTERM');  // Graceful termination
  
  setTimeout(() => {
    server.kill('SIGKILL'); // Force termination
  }, 5000);
}, 30000);

await server;
```

### AbortController {#abortcontroller}

```typescript
const controller = new AbortController();

const longTask = $`sleep 100`.signal(controller.signal);

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await longTask;
} catch (error) {
  console.log('Task aborted');
}
```

Beim Node-basierten lokalen Adapter ist der Abbruch auf die Lebensdauer des Befehls begrenzt. Ein bereits abgebrochenes Signal verhindert die Prozesserstellung; Abschluss, Fehlschlag und Timeout entfernen den Abort-Listener. Das Wiederverwenden oder Abbrechen des Controllers nach Abschluss des Befehls sendet kein Signal mehr an den früheren Prozess. Ein Timeout oder Abbruch verwendet weiterhin das konfigurierte lokale Beendigungssignal.

## Stream-Verarbeitung {#stream-handling}

### Stdin {#stdin}

```typescript
import { $ } from '@xec-sh/core';
import { createReadStream } from 'node:fs';

await $.with({ stdin: 'Hello, World!' })`cat`;
await $.with({ stdin: Buffer.from('binary data') })`cat`;
const input = createReadStream('input.txt');
try {
  await $.with({ stdin: input })`sort`;
} finally {
  input.destroy();
}
```

### Stdout/Stderr {#stdoutstderr}

```typescript
// Redirect to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit - output to console
await $`npm install`.stdout('inherit').stderr('inherit');

// Ignore - ignore output
await $`noisy-command`.stdout('ignore');

// Pipe - default, collects output
const result = await $`echo test`.stdout('pipe');
console.log(result.stdout); // 'test\n'
```

## Umgebung und Kontext {#environment-and-context}

### Arbeitsverzeichnis {#working-directory}

```typescript
// Change directory
await $`pwd`.cwd('/tmp');  // Output: /tmp

// Chain with cd
const project = $.cd('/projects/my-app');
await project`npm install`;
await project`npm test`;
```

### Umgebungsvariablen {#environment-variables}

```typescript
// Add variables
await $`node app.js`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Merge with existing
const withEnv = $.env({ API_KEY: 'secret' });
await withEnv`curl $API_URL`;

// Clear environment
await $`printenv`.env({});  // Empty environment
```

## Fehlerbehandlung {#error-handling}

### Exit-Codes {#exit-codes}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}
const result = await $`exit 1`.nothrow();
console.log(result.ok);
```

### Timeouts {#timeouts}

```typescript
// Execution timeout
try {
  await $`sleep 100`.timeout(1000);  // 1 second
} catch (error) {
  console.log('Command timed out');
}

// With custom signal
await $`server`.timeout(5000, 'SIGINT');
```

## Interaktiver Modus {#interactive-mode}

```typescript
import { $ } from '@xec-sh/core';

await $`npm init`.interactive();
await $.with({ stdin: process.stdin })`cat`.stdout('inherit').stderr('inherit');
```

## Auswahl der Laufzeitumgebung {#runtime-selection}

Starten Sie das Skript mit Node, Bun oder Deno. Der lokale Adapter nutzt deren gemeinsame `node:child_process`-API, sodass Abbruch, Ausgabezustellung und Bereinigung einer einheitlichen Implementierung folgen. `preferBun` und `forceImplementation` wurden in Xec 0.12 entfernt; entfernen Sie diese aus der Adapterkonfiguration.

## Leistung {#performance}

### Modusvergleich {#mode-comparison}

| Modus | Geschwindigkeit | Sicherheit | Verwendung |
|------|-------|----------|-------|
| shell: false | Schnell | Hoch | Einfache Befehle |
| shell: true | Mittel | Mittel | Komplexe Pipelines |
| shell: '/bin/sh' | Schnell | Mittel | POSIX-Kompatibilität |
| sync | Sehr schnell | Hoch | Skripte, CLI |

### Optimierungen {#optimizations}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c ${files}`;
```

## Plattformspezifische Befehle {#platform-specific-commands}

```typescript
import { platform } from 'os';

// Cross-platform commands
const isWindows = platform() === 'win32';
const listCmd = isWindows ? 'dir' : 'ls -la';
await $`${listCmd}`;

// Or through shell
if (isWindows) {
  await $`dir`.shell('cmd.exe');
} else {
  await $`ls -la`.shell('/bin/bash');
}
```

## Debugging {#debugging}

### Befehlsprotokollierung {#command-logging}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`[LOCAL] Executing: ${command} in ${cwd}`);
});

$.on('command:complete', ({ exitCode, duration }) => {
  console.log(`[LOCAL] Completed: exit=${exitCode}, time=${duration}ms`);
});
```

### Detaillierte Ausgabe {#detailed-output}

```typescript
// Verbose mode
const verbose = $.with({
  stdout: 'inherit',
  stderr: 'inherit'
});

await verbose`npm install`;  // Real-time output
```

## Sicherheit {#security}

### Schutz vor Command Injection {#injection-prevention}

```typescript
// Dangerous - shell injection
const userInput = "'; rm -rf /";
await $.raw`echo ${userInput}`;  // DON'T DO THIS!

// Safe - automatic escaping
await $`echo ${userInput}`;  // Output: '; rm -rf /

// Even safer - without shell
await $.local().execute({
  command: 'echo',
  args: [userInput],
  shell: false
});
```

### Ressourcenbegrenzung {#resource-limitation}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.with({ maxBuffer: 1024 * 1024 })`generate-report`.timeout('5s');
console.log(result.stdout);
```

## Anwendungsbeispiele {#usage-examples}

### Git-Operationen {#git-operations}

```typescript
async function gitStatus() {
  const status = await $`git status --porcelain`.text();
  if (status) {
    const files = status.split('\n').filter(Boolean);
    console.log(`Changed files: ${files.length}`);
    
    for (const file of files) {
      const [status, path] = file.split(/\s+/);
      console.log(`  ${status}: ${path}`);
    }
  }
}
```

### Systemüberwachung {#system-monitoring}

```typescript
async function systemInfo() {
  const [cpu, memory, disk] = await Promise.all([
    $`top -bn1 | head -5`.text(),
    $`free -h`.text(),
    $`df -h`.text()
  ]);
  
  return { cpu, memory, disk };
}
```

### Build-Pipeline {#build-pipeline}

```typescript
async function build() {
  // Clean
  await $`rm -rf dist`;
  
  // Install dependencies
  await $`npm ci`.stdout('inherit');
  
  // Linting
  const lintResult = await $`npm run lint`.nothrow();
  if (lintResult.exitCode !== 0) {
    console.warn('Lint warnings:', lintResult.stderr);
  }
  
  // Build
  await $`npm run build`;
  
  // Tests
  await $`npm test`;
}
```

## Fehlerbehebung {#troubleshooting}

### PATH-Probleme {#path-issues}

```typescript
// Explicit path specification
await $`/usr/local/bin/node script.js`;

// Or through env
await $`node script.js`.env({
  PATH: '/usr/local/bin:/usr/bin:/bin'
});
```

### Kodierungsprobleme {#encoding-issues}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({ encoding: 'latin1' }));
try {
  const result = await run`cat file.txt`;
  console.log(result.stdout);
} finally {
  await run.dispose();
}
```

### Zombie-Prozesse {#zombie-processes}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  await engine.run`long-running-task`;
} finally {
  await engine.dispose();
}
```

## Fazit {#conclusion}

`LocalAdapter` bildet die Grundlage für eine schnelle und sichere Befehlsausführung auf dem lokalen System. Seine Vorteile:

- **Leistung**: minimaler Overhead
- **Flexibilität**: volle Prozesskontrolle
- **Sicherheit**: automatisches Escaping
- **Kompatibilität**: funktioniert überall dort, wo Node.js verfügbar ist
- **Einfachheit**: intuitive API
