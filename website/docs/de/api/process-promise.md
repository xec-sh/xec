---
title: "ProcessPromise-API"
description: "Verkettbares Promise-Interface für die Befehlsausführung"
slug: "/de/docs/api/process-promise"
locale: "de"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# ProcessPromise-API {#processpromise-api}

## Implementierungsreferenz {#implementation-reference}

**Quelldateien:**
- `packages/core/src/core/process-context.ts` – Erstellt jede ProcessPromise-Methode und hängt sie an
- `packages/core/src/core/result.ts` – Das `ExecutionResult`, zu dem ein ProcessPromise aufgelöst wird
- `packages/core/src/types/process.ts` – Typen `ProcessPromise` und `ProcessHandle`

## Klasse: ProcessPromise {#class-processpromise}

Ein verkettbares, verzögert ausgeführtes Promise, das einen Befehl repräsentiert. Nichts wird ausgeführt, bis darauf mit `await` gewartet, mit `for await` darüber iteriert oder auf `.start()`, `.spawned`, `.child` oder `.pid` zugegriffen wird. Es implementiert das Interface `Promise<ExecutionResult>`. Erstellen Sie Befehle mit `` $`cmd` `` oder `$.exec()` und warten Sie mit `await` auf das Ergebnis.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Eigenschaften {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` und `stderr` sind **keine** Stream-Eigenschaften auf `ProcessPromise` — diese Namen sind durch die unten aufgeführten Konfigurationsmethoden belegt. Um Ausgaben direkt beim Eintreffen zu lesen, verwenden Sie `.child.stdout` / `.child.stderr` (verfügbar, sobald `.spawned` aufgelöst wurde) oder iterieren Sie mit `for await` direkt über das Promise.

## Verkettungsmethoden {#chaining-methods}

### pipe() {#pipe}

Leitet die Ausgabe des Befehls an ein anderes Ziel weiter.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parameter:**
- `target` – Eine Befehlszeichenkette, ein weiteres `ProcessPromise`, ein `Command`-Objekt, ein `Transform`-/`Writable`-Stream, eine Zeilenverarbeitungsfunktion `(line: string) => void`, eine bedingte Funktion `(result: ExecutionResult) => Command | string | null` oder ein Template-Literal (Aufruf von `.pipe` selbst als Tag-Funktion)

**Rückgabewert:** Neues `ProcessPromise` für den weitergeleiteten Befehl

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Interpolierte Werte werden für die Ziel-Shell exakt genauso maskiert wie im Haupt-Tag: `pattern` oben erreicht `grep` unabhängig von seinem Inhalt als einzelnes Argument. Verwenden Sie einen einfachen String, wenn Sie der Shell Syntax übergeben möchten, die sie direkt interpretieren soll.

:::caution Geändert in 0.11.0
Vor Version 0.11.0 hat die Tagged-Form ihre Interpolationen **nicht** maskiert — sie hat sie einfach verkettet — sodass ein Wert mit `;` oder `|` als Shell-Syntax interpretiert wurde. Wenn Sie sich darauf verlassen haben, um eine Pipeline aufzubauen, übergeben Sie den Befehl stattdessen als String.
:::

### nothrow() {#nothrow}

Verhindert das Auslösen einer Ausnahme bei Exit-Codes ungleich null.

`nothrow(): ProcessPromise`

**Rückgabewert:** ProcessPromise, das bei einem Fehler keine Ausnahme wirft

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Unterdrückt die Ausgabe von stdout/stderr im Terminal (die Ausgabe wird weiterhin im Ergebnis erfasst).

`quiet(): ProcessPromise`

**Rückgabewert:** ProcessPromise mit unterdrückter Ausgabe

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Es gibt keine `.verbose()`-Verkettungsmethode. Das Äquivalent ist `$.verbose = true` — ein Setter auf dem Top-Level-`$` (gibt jeden Befehl mit maskierten Secrets auf stderr aus, bevor er läuft) — oder `.config.set({ verbose: true })` auf einer beliebigen Engine-Instanz.

### timeout() {#timeout}

Bricht den Befehl nach einer bestimmten Zeitdauer als fehlgeschlagen ab.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parameter:**
- `duration` – Millisekunden oder eine Zeitangabe wie `'30s'`, `'5m'`
- `timeoutSignal` – Signal, das bei Zeitüberschreitung gesendet wird (Standard: `'SIGTERM'`)

**Rückgabewert:** ProcessPromise mit Timeout

Ein Timeout lehnt den Befehl ab. Verzweigen Sie über `ExecutionError.kind`, um die klassifizierte Ursache adapterübergreifend zu behandeln. Der lokale Node-Adapter behält `TimeoutError` bei. Ein Fehlschlag bei der Bestätigung der Prozessbeendigung besitzt einen eigenen Fehler.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Umgebungsmethoden {#environment-methods}

### cwd() {#cwd}

Legt das Arbeitsverzeichnis fest.

`cwd(path: string): ProcessPromise`

**Parameter:**
- `path` – Pfad zum Arbeitsverzeichnis

**Rückgabewert:** ProcessPromise mit gesetztem Arbeitsverzeichnis

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Legt Umgebungsvariablen fest.

`env(variables: Record<string, string>): ProcessPromise`

**Parameter:**
- `variables` – Objekt mit Umgebungsvariablen

**Rückgabewert:** ProcessPromise mit gesetzter Umgebung

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Legt die Shell für die Ausführung fest.

`shell(shell: string | boolean): ProcessPromise`

**Parameter:**
- `shell` – Pfad zur Shell oder `false` für die Ausführung ohne Shell

**Rückgabewert:** ProcessPromise mit Shell-Konfiguration

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Eingabe-/Ausgabemethoden {#inputoutput-methods}

### stdin {#stdin}

Keine Methode, sondern eine beschreibbare Stream-Eigenschaft, die sofort verfügbar ist. Schreibvorgänge werden gepuffert und weitergeleitet, sobald der Prozess tatsächlich gestartet wird, sodass `.start()` nicht zuerst aufgerufen werden muss.

`readonly stdin: NodeJS.WritableStream`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Um die gesamte Eingabe stattdessen vorab bereitzustellen, übergeben Sie sie als Teil des `Command` über `.exec()` / `execute()`, oder schreiben und beenden Sie den Stream wie oben gezeigt; es gibt keine `.stdin(input)`-Verkettungsmethode, die einen Wert als Argument entgegennimmt.

### kill() {#kill}

Beendet den Prozess — sowie alle von ihm gestarteten Prozesse. Bei lokalem System, Docker und Kubernetes signalisiert dies den gesamten Prozessbaum, nicht nur den direkten Kindprozess, sodass `sh -c 'node server.js'` den Server nicht als verwaisten Prozess zurücklässt.

`kill(signal?: NodeJS.Signals): void`

**Parameter:**
- `signal` – Zu sendendes Signal (Standard: `'SIGTERM'`)

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Befehle werden verzögert ausgeführt — nichts läuft, bis auf das Promise gewartet, darüber iteriert oder auf eines dieser Elemente zugegriffen wird.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` beginnt mit der Ausführung, ohne auf das Ergebnis zu warten. `.spawned` wird aufgelöst, sobald der Befehl tatsächlich läuft (das Starten ist asynchron — ein SSH-„Prozess“ benötigt zuerst eine Verbindung). `.child` und `.pid` sind synchrone Lesezugriffe, die implizit `.start()` aufrufen — der Zugriff auf einen von beiden startet die Ausführung also als Nebeneffekt.

`ProcessHandle` (was `.child` darstellt und wozu `.spawned` aufgelöst wird) ist über alle Umgebungen hinweg einheitlich:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Ausgabemethoden {#output-methods}

### lines() {#lines}

Gibt die Ausgabe als Array von Zeilen zurück, sobald der Befehl abgeschlossen ist. Dies ist ein einfaches Promise, kein Async-Iterable — `for await` funktioniert auf dem Rückgabewert nicht direkt.

`lines(): Promise<string[]>`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Eine Zeile endet mit `\n` oder `\r\n`, und das Zeilenendezeichen ist niemals Teil der Zeile: Ein unter Windows ausgeführter Befehl oder ein von überall aus aufgerufenes Windows-Tool liefert dasselbe Array wie sein POSIX-Pendant. Ein einzelnes `\r` bleibt erhalten — es ist das Zeichen, das ein Fortschrittsbalken schreibt, um an den Zeilenanfang zurückzukehren, und kein Zeilenende.

Um Zeilen direkt bei ihrem Eintreffen statt erst nach Abschluss des Befehls zu verarbeiten, iterieren Sie über das `ProcessPromise` selbst — siehe [Asynchrone Iteration](#async-iteration) weiter unten.

### json() {#json}

Parst die getrimmte Ausgabe als JSON.

`json<T = any>(): Promise<T>`

**Typparameter:**
- `T` – Erwarteter JSON-Typ

**Rückgabewert:** Promise, das zum geparsten JSON aufgelöst wird

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Gibt die getrimmte Ausgabe als String zurück.

`text(): Promise<string>`

**Rückgabewert:** Promise, das zum Ausgabetext aufgelöst wird

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Gibt die Ausgabe als `Buffer` zurück. Auf diese Weise aufgerufen — direkt auf dem `ProcessPromise` vor dem `await` — kodiert es den bereits dekodierten `stdout`-String neu und ist daher **nicht** für Binärdaten geeignet.

`buffer(): Promise<Buffer>`

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Speichert das Ergebnis dieses einen Befehls im Cache. Der Schlüssel setzt sich aus Befehl + Arbeitsverzeichnis + Umgebung + Ziel (Host/Container/Pod) zusammen, sodass identische Befehle auf unterschiedlichen Maschinen niemals kollidieren.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parameter:**
- `options.key` – Überschreibt den berechneten Cache-Schlüssel
- `options.ttl` – Gültigkeitsdauer in Millisekunden (Standard: 60000)
- `options.invalidateOn` – Glob-Muster, die mit anderen Cache-Schlüsseln abgeglichen und bei einem erfolgreichen Lauf verworfen werden

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Erweiterte Methoden {#advanced-methods}

### retry {#retry}

Auf `ProcessPromise` gibt es keine `.retry()`-Methode. Stattdessen existieren zwei echte Alternativen, die beide dieselben `RetryOptions` entgegennehmen:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

Der eigenständige Export `retry()` umschließt einen einzelnen Aufruf und wiederholt ihn, solange er einen `CommandError` wirft (ein Fehler, der kein `CommandError` ist, wird als Programmfehler behandelt und sofort weitergegeben). Sind alle Versuche erschöpft, wird ein `RetryError` geworfen, der das Ergebnis jedes Versuchs enthält:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` ist eine Verkettungsmethode auf der **Engine** — sie gibt eine neue Engine zurück, die Wiederholungsversuche auf jeden über sie ausgeführten Befehl anwendet, und ist keine Methode von `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Stellt ein Abbruchsignal bereit.

`signal(signal: AbortSignal): ProcessPromise`

**Parameter:**
- `signal` – `AbortSignal` für den Abbruch

**Beispiel:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Asynchrone Iteration {#async-iteration}

Ein `ProcessPromise` ist selbst asynchron iterierbar und streamt Zeilen direkt bei ihrem Eintreffen, anstatt auf das Ende des Befehls zu warten — genau das macht es für Befehle im Follow-Modus geeignet:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` leitet die Ausgabe an diesen beschreibbaren Stream um. Verwenden Sie einen Callback, wenn Sie Text-Chunks konsumieren, oder `.pipe(writable)`, wenn Sie den Prozess mit einem beschreibbaren Ziel verbinden. Legen Sie das Stream-Verhalten fest, bevor Sie den Befehl starten. Das Befehlsergebnis spiegelt die Erfassungsrichtlinie dieses Ziels wider.

## Ergebniseigenschaften {#result-properties}

### ExecutionResult {#executionresult}

Das Objekt, zu dem ein mit `await` erwartetes `ProcessPromise` aufgelöst wird:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Beispiel:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` ist der öffentliche Vertrag für abgeschlossene Ausgaben. Seine Methode `.buffer()` legt die ursprünglich erfassten Bytes offen, während `.text()`, `.json()` und `.lines()` dekodierte Ansichten bereitstellen.

## Fehlerbehandlung {#error-handling}

### CommandError {#commanderror}

Wird geworfen, wenn ein Befehl mit einem Exit-Code ungleich null endet (sofern nicht `nothrow()` verwendet wird). Es gibt keine Klasse `ProcessError` — der tatsächliche Name lautet `CommandError`, und sie erweitert die Basisklasse `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Beispiel:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Leistungsmerkmale {#performance-characteristics}

Durch die verzögerte Konstruktion kann ein Befehl vor der Ausführung konfiguriert werden. Messen Sie Durchsatz und Speicherverbrauch mit den von Ihrer Arbeitslast verwendeten Adaptern und Erfassungsrichtlinien. Die standardmäßige `maxBuffer`-Grenze ist auf `Command`-Ebene nicht gesetzt (keine Kürzung), sofern nicht anders konfiguriert; wird sie gesetzt und überschritten, wird ein `MaxBufferExceededError` geworfen, statt stillschweigend abzuschneiden.

## Verwendungsmuster {#usage-patterns}

### Sequenzielle Ausführung {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Parallele Ausführung {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Fehlerwiederherstellung {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Stream-Verarbeitung {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Zugehörige Dokumentation {#related-documentation}

- [Execution Engine](./execution-engine.md) – Engine, die ProcessPromise erstellt
- [Typen](./types.md) – TypeScript-Typdefinitionen
- [Fehlerbehandlung](../guides/advanced/error-handling.md) – Muster für die Fehlerbehandlung
- [Stream-Verarbeitung](../scripting/patterns/streaming.md) – Stream-Muster
