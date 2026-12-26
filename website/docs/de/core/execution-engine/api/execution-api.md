---
title: "Execution-API"
description: "Die zentrale Schnittstelle zur Ausführung von Befehlen"
slug: "/de/docs/core/execution-engine/api/execution-api"
locale: "de"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# Execution-API {#execution-api}

Die zentrale Execution-API bietet die grundlegende Schnittstelle zum Ausführen von Befehlen in allen Umgebungen mit einer konsistenten, leistungsfähigen Syntax.

## Überblick {#overview}

Die Execution-API (`packages/core/src/core/execution-engine.ts`) bietet:

- **Template-Literal-Syntax** für eine natürliche Befehlsausführung
- **Methodenverkettung** für zusammensetzbare Operationen
- **Umgebungswechsel** zwischen Adaptern
- **Konfigurationszusammenführung** mit Standardwerten
- **Event-Ausgabe** für das Monitoring
- **Ergebnisverarbeitung** mit Typsicherheit

## Kern-API {#core-api}

### Template-Literal-Ausführung {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Die Klasse ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

`shell` legt hier zwei Dinge gleichzeitig fest: welche Shell den Befehl ausführt und für welchen Dialekt interpolierte Werte maskiert (escaped) werden. Wird unter Linux `cmd.exe` oder unter Windows `bash` angegeben, erfolgt das Escaping passend zu der Shell, die den Befehl parst – beide dürfen niemals voneinander abweichen.

:::caution Geändert in 0.11.0
Ein an den Konstruktor übergebenes `shell` konfigurierte zuvor nichts: nur `$.defaults({ shell })` und das befehlsbezogene `.shell(...)` griffen. Falls Sie es bei der Instanziierung gesetzt und an anderer Stelle umgangen haben, entfernen Sie den Workaround.
:::

### Adapterauswahl {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Befehlsaufbau {#command-building}

### String-Interpolation {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Es gibt keine automatische Umwandlung von Objekten in Flags – das Interpolieren eines Objekts serialisiert es als JSON, was selten erwünscht ist. Erstellen Sie die Flag-Liste selbst:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Befehlsoptionen {#command-options}

Es gibt keinen einzelnen `.options()`-Aufruf – jede Option ist eine eigene verkettbare Methode auf `ProcessPromise` oder, für Optionen, die nicht als Methode bereitgestellt werden (wie `maxBuffer`), ein Feld, das vor dem Ausführen des Template-Tags an `.with()` auf der Engine übergeben wird:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Umgebungskonfiguration {#environment-configuration}

### Arbeitsverzeichnis {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` ist eine eigenständige Funktion, keine Engine-Methode – es gibt kein `$.within`. Sie akzeptiert auch ein vollständiges Konfigurationsobjekt anstelle eines bloßen `cwd`-Strings (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`) sowie ein synchrones Gegenstück, `withinSync`, für nicht-asynchrone Callbacks.

### Umgebungsvariablen {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` führt Werte lediglich in die geerbte Umgebung zusammen – es erwartet ein einzelnes `Record<string, string>`-Argument, ohne zweites Options-Argument und ohne Möglichkeit, die Umgebung vollständig zu ersetzen oder zu leeren.

### Shell-Konfiguration {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` akzeptiert nur einen String (einen Shell-Pfad oder -Namen) oder einen Boolean – es gibt keine Objektform zum Übergeben zusätzlicher Shell-Flags. Schreiben Sie diese stattdessen direkt in den Befehl: `` await $`set -eo pipefail; complex-script` ``.

## Prozesssteuerung {#process-control}

### Signale und Beendigung {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Abort Controller {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Ein-/Ausgabesteuerung {#inputoutput-control}

### Standardeingabe {#standard-input}

`stdin` ist eine Eigenschaft – ein aktiver, beschreibbarer Stream – und keine Methode. Es gibt zwei Möglichkeiten, einem Befehl Eingaben zuzuführen, je nachdem, ob die Daten bereits vorliegen oder gestreamt werden sollen.

Übergeben Sie die Eingabe als Teil der Befehlskonfiguration, bevor das Template-Tag ausgeführt wird, wenn die Daten bereits vorliegen:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Oder schreiben Sie direkt in `.stdin` – Schreibvorgänge werden gepuffert und weitergeleitet, sobald der Befehl startet, sodass kein separater Startschritt erforderlich ist:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Standardausgabe {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Standardfehlerausgabe {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` akzeptieren `'pipe' | 'ignore' | 'inherit'` oder einen `Writable` – keine Callback-Funktion pro Zeile. Um `stdout` und `stderr` getrennt zeilenweise beim Eintreffen zu verarbeiten, lesen Sie die Live-Streams direkt vom laufenden Prozess-Handle:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Für `stdout` allein ist der asynchrone Iterator die einfachere Option: `for await (const line of $\`test-command\`)` – er streamt Zeilen bei ihrem Eintreffen, deckt allerdings nur `stdout` ab.

## Ergebnisverarbeitung {#result-handling}

### Ergebnisobjekt {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Es gibt kein `killed`-Feld – ein durch ein Signal beendeter Prozess lässt sich anhand von `signal` und `ok` erkennen (`ok` ist immer `false`, sobald ein Signal ausgelöst wurde, selbst wenn `exitCode` zufällig `0` lautet).

### Fehlerbehandlung {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Event-System {#event-system}

### Befehls-Events {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Es gibt kein `command:output`-Event, und `command:start` enthält keine `id` – lediglich `command`, `args`, `cwd`, `shell` und `envKeys` (nur die *Namen* der Umgebungsvariablen, niemals deren Werte) zusätzlich zu `timestamp`/`adapter`, die jedes Event mitführt.

### Benutzerdefinierte Events {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Hilfsmethoden {#utility-methods}

### Textverarbeitung {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Boolesche Prüfungen {#boolean-checks}

Es gibt kein `.succeeds()`/`.fails()` – verwenden Sie `.nothrow()` und prüfen Sie `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Performance-Optionen {#performance-options}

### Timeout-Verwaltung {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` erwartet eine Dauer (Millisekunden oder einen String wie `'30s'`) sowie ein optionales Signal – es gibt keine Objektform. Dieselben Zeitangaben als String funktionieren auch als einfaches `timeout`-Feld überall dort, wo eine `Command`-Konfiguration akzeptiert wird, nicht nur über `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Pufferlimits {#buffer-limits}

`maxBuffer` ist ein Feld der `Command`-Konfiguration und keine `ProcessPromise`-Methode – setzen Sie es über `.with()`, bevor das Template-Tag ausgeführt wird. Bei Überschreitung wird `MaxBufferExceededError` ausgelöst, statt die Ausgabe stillschweigend abzuschneiden.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Parallele Ausführung {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Bewährte Praktiken {#best-practices}

### Empfohlen (Do's) ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### Zu vermeiden (Don'ts) ❌ {#donts-}

Interpolieren Sie Werte über das Template-Tag, behalten Sie Befehls-Promises bis zum Abschluss und begrenzen Sie gepufferte Ausgaben mit `maxBuffer`. Schließen Sie Ressourcen in `finally` und bewahren Sie die Fehlerursache (`cause`), wenn Sie eine fehlgeschlagene Operation melden.

## Implementierungsdetails {#implementation-details}

Die Execution-API ist implementiert in:
- `packages/core/src/core/execution-engine.ts` - Haupt-Engine, Adapterauswahl, Verkettungsmethoden
- `packages/core/src/core/process-context.ts` - Konstruktion von `ProcessPromise` und dessen verkettbaren Methoden
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Template-Literal-Interpolation und Escaping

## Siehe auch {#see-also}

- [Template-Literale](/de/docs/core/execution-engine/template-literals)
- [Verkettung](/de/docs/core/execution-engine/api/chaining)
- [Komposition](/de/docs/core/execution-engine/api/composition)
- [Fehlerbehandlung](/de/docs/core/execution-engine/features/error-handling)
