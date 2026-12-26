---
title: "API di esecuzione"
description: "L'interfaccia principale per l'esecuzione dei comandi"
slug: "/it/docs/core/execution-engine/api/execution-api"
locale: "it"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API di esecuzione {#execution-api}

L'API di esecuzione principale fornisce l'interfaccia fondamentale per eseguire comandi in tutti gli ambienti con una sintassi coerente e potente.

## Panoramica {#overview}

L'API di esecuzione (`packages/core/src/core/execution-engine.ts`) offre:

- **Sintassi con template literal** per un'esecuzione naturale dei comandi
- **Concatenamento dei metodi** per operazioni componibili
- **Cambio di ambiente** tra gli adapter
- **Unione delle configurazioni** con i valori predefiniti
- **Emissione di eventi** per il monitoraggio
- **Gestione dei risultati** con type safety

## API principale {#core-api}

### Esecuzione con template literal {#template-literal-execution}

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

### Classe ExecutionEngine {#executionengine-class}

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

Qui `shell` decide due cose contemporaneamente: quale shell esegue il comando e per quale dialetto vengono sottoposti a quoting i valori interpolati. Specificare `cmd.exe` da Linux, o `bash` da Windows, produce un escaping coerente con la shell che eseguirà il parsing: i due aspetti non possono mai essere in disaccordo.

:::caution Modificato nella versione 0.11.0
In precedenza `shell` passato al costruttore non configurava nulla: avevano effetto solo `$.defaults({ shell })` e il metodo per singolo comando `.shell(...)`. Se lo avevi impostato in fase di costruzione e avevi aggirato il problema altrove, rimuovi il workaround.
:::

### Selezione dell'adapter {#adapter-selection}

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

## Costruzione dei comandi {#command-building}

### Interpolazione delle stringhe {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Non esiste una conversione da oggetto a flag: l'interpolazione di un oggetto lo serializza come JSON, il che raramente è ciò che si desidera. Costruisci tu stesso l'elenco dei flag:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Opzioni del comando {#command-options}

Non esiste una singola chiamata `.options()`: ogni opzione ha il proprio metodo concatenabile su `ProcessPromise` oppure, per le opzioni non esposte come metodo (come `maxBuffer`), è un campo passato a `.with()` sull'engine prima dell'esecuzione del template tag:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Configurazione dell'ambiente {#environment-configuration}

### Directory di lavoro {#working-directory}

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

`within` è una funzione autonoma, non un metodo dell'engine: non esiste `$.within`. Accetta inoltre un oggetto di configurazione completo invece di una semplice stringa `cwd` (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), e dispone di una controparte sincrona, `withinSync`, per callback non asincrone.

### Variabili d'ambiente {#environment-variables}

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

`.env()` si limita a effettuare il merge nell'ambiente ereditato: accetta un solo argomento `Record<string, string>`, senza un secondo argomento di opzioni e senza possibilità di sostituirlo o svuotarlo completamente.

### Configurazione della shell {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` accetta solo una stringa (un percorso o un nome di shell) oppure un booleano: non esiste una forma ad oggetto per passare flag aggiuntivi della shell. Inseriscili invece direttamente nel comando: `` await $`set -eo pipefail; complex-script` ``.

## Controllo dei processi {#process-control}

### Segnali e terminazione {#signals-and-termination}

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

## Controllo di Input/Output {#inputoutput-control}

### Standard Input {#standard-input}

`stdin` è una proprietà — uno stream scrivibile attivo — non un metodo. Esistono due modi per fornire input a un comando, a seconda che tu abbia già i dati o voglia inviarli in streaming.

Passalo come parte della configurazione del comando, prima dell'esecuzione del template tag, quando hai già i dati:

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

Oppure scrivi direttamente su `.stdin`: le scritture vengono bufferizzate e inoltrate non appena il comando si avvia, quindi non è necessario un passaggio di avvio separato:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Standard Output {#standard-output}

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

### Standard Error {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` accettano `'pipe' | 'ignore' | 'inherit'` oppure un `Writable`, non una funzione di callback per riga. Per gestire separatamente stdout e stderr man mano che arrivano le righe, leggi gli stream attivi direttamente dall'handle del processo in esecuzione:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Per il solo stdout, l'opzione più semplice è l'iteratore asincrono: `for await (const line of $\`test-command\`)` — trasmette le righe in streaming mano a mano che arrivano, anche se copre esclusivamente stdout.

## Gestione dei risultati {#result-handling}

### Oggetto risultato {#result-object}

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

Non esiste il campo `killed`: un processo terminato da un segnale è distinguibile tramite `signal` e `ok` (`ok` è `false` ogni volta che è stato inviato un segnale, anche se `exitCode` dovesse risultare `0`).

### Gestione degli errori {#error-handling}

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

## Sistema di eventi {#event-system}

### Eventi dei comandi {#command-events}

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

Non esiste alcun evento `command:output` e `command:start` non trasporta alcun `id`, ma solo `command`, `args`, `cwd`, `shell`, `envKeys` (esclusivamente i *nomi* delle variabili d'ambiente, mai i valori), insieme a `timestamp`/`adapter` presenti in ogni evento.

### Eventi personalizzati {#custom-events}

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

## Metodi di utilità {#utility-methods}

### Elaborazione del testo {#text-processing}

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

### Verifiche booleane {#boolean-checks}

Non esistono `.succeeds()`/`.fails()`: usa `.nothrow()` e controlla `.ok`:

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

## Opzioni per le prestazioni {#performance-options}

### Gestione dei timeout {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` accetta una durata (in millisecondi o una stringa come `'30s'`) e un segnale opzionale: non esiste una forma ad oggetto. Le stesse stringhe di durata funzionano come semplice opzione `timeout` ovunque sia accettata una configurazione `Command`, non solo tramite `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Limiti del buffer {#buffer-limits}

`maxBuffer` è un campo di configurazione `Command`, non un metodo di `ProcessPromise`: impostalo tramite `.with()` prima che il template tag venga eseguito. Il superamento del limite solleva `MaxBufferExceededError` invece di troncare silenziosamente l'output.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Esecuzione parallela {#parallel-execution}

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

## Best practice {#best-practices}

### Da fare ✅ {#dos-}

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

### Da evitare ❌ {#donts-}

Interpola i valori attraverso il template tag, conserva le promise dei comandi fino al completamento e limita l'output bufferizzato con `maxBuffer`. Chiudi le risorse nel blocco `finally` e preserva la causa originale quando segnali un'operazione non riuscita.

## Dettagli implementativi {#implementation-details}

L'API di esecuzione è implementata in:
- `packages/core/src/core/execution-engine.ts` - Engine principale, selezione dell'adapter, metodi di concatenamento
- `packages/core/src/core/process-context.ts` - Costruzione di `ProcessPromise` e relativi metodi concatenabili
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Interpolazione dei template literal ed escaping

## Vedi anche {#see-also}

- [Template literal](/it/docs/core/execution-engine/template-literals)
- [Concatenamento](/it/docs/core/execution-engine/api/chaining)
- [Composizione](/it/docs/core/execution-engine/api/composition)
- [Gestione degli errori](/it/docs/core/execution-engine/features/error-handling)
