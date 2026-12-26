---
title: "API ProcessPromise"
description: "Interfaccia Promise concatenabile per l'esecuzione dei comandi"
slug: "/it/docs/api/process-promise"
locale: "it"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Riferimenti di implementazione {#implementation-reference}

**File sorgente:**
- `packages/core/src/core/process-context.ts` - Costruisce e collega ogni metodo di ProcessPromise
- `packages/core/src/core/result.ts` - Il tipo `ExecutionResult` in cui si risolve una ProcessPromise
- `packages/core/src/types/process.ts` - Tipi `ProcessPromise` e `ProcessHandle`

## Classe: ProcessPromise {#class-processpromise}

Una promise concatenabile e lazy che rappresenta un comando. Nulla viene eseguito finché
non viene attesa con `await`, iterata con `for await`, oppure finché non si accede a
`.start()`, `.spawned`, `.child` o `.pid`. Implementa l'interfaccia `Promise<ExecutionResult>`. Crea i comandi con `` $`cmd` `` o `$.exec()` e attendi il risultato.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Proprietà {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` e `stderr` **non** sono proprietà di stream su `ProcessPromise` —
questi nomi sono utilizzati dai metodi di configurazione descritti di seguito. Per leggere
l'output man mano che arriva, usa `.child.stdout` / `.child.stderr` (disponibili una volta
che `.spawned` si è risolta) oppure itera direttamente sulla promise con `for await`.

## Metodi di concatenamento {#chaining-methods}

### pipe() {#pipe}

Reindirizza l'output del comando verso un'altra destinazione.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parametri:**
- `target` - Una stringa di comando, un'altra `ProcessPromise`, un oggetto `Command`, uno stream `Transform`/`Writable`, una funzione di elaborazione riga per riga `(line: string) => void`, una funzione condizionale `(result: ExecutionResult) => Command | string | null` oppure un template literal (chiamando `.pipe` stesso come tag)

**Restituisce:** Una nuova `ProcessPromise` per il comando in pipe

**Esempio:**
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

I valori interpolati vengono sottoposti a escaping per la shell di destinazione, esattamente come nel
tag principale: `pattern` sopra raggiunge `grep` come un unico argomento indipendentemente dal suo
contenuto. Usa una stringa semplice quando vuoi passare sintassi che la shell
debba interpretare.

:::caution Modificato nella versione 0.11.0
Prima della versione 0.11.0 la forma con template tag **non** effettuava l'escaping delle interpolazioni — le
concatenava — quindi un valore contenente `;` o `|` veniva letto come sintassi della
shell. Se facevi affidamento su questo comportamento per costruire una pipeline, passa invece il comando come
stringa.
:::

### nothrow() {#nothrow}

Evita il lancio di un'eccezione in caso di codici di uscita diversi da zero.

`nothrow(): ProcessPromise`

**Restituisce:** Una ProcessPromise che non lancia eccezioni in caso di errore

**Esempio:**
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

Sopprime l'output su stdout/stderr verso il terminale (l'output viene comunque acquisito
nel risultato).

`quiet(): ProcessPromise`

**Restituisce:** Una ProcessPromise con output soppresso

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Non esiste un metodo concatenabile `.verbose()`. L'equivalente è `$.verbose = true`
— un setter sul `$` di primo livello (stampa ogni comando, con i segreti mascherati, su
stderr prima dell'esecuzione) — oppure `.config.set({ verbose: true })` su qualsiasi istanza
dell'engine.

### timeout() {#timeout}

Fa fallire il comando dopo una determinata durata.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parametri:**
- `duration` - Millisecondi oppure una stringa di durata come `'30s'`, `'5m'`
- `timeoutSignal` - Segnale da inviare allo scadere del timeout (predefinito: `'SIGTERM'`)

**Restituisce:** Una ProcessPromise con timeout

Un timeout rifiuta il comando. Effettua un controllo su `ExecutionError.kind` per gestire
la causa classificata tra i diversi adapter. L'adapter locale Node preserva
`TimeoutError`. L'impossibilità di confermare la terminazione del processo ha un proprio errore specifico.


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

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Metodi di ambiente {#environment-methods}

### cwd() {#cwd}

Imposta la directory di lavoro.

`cwd(path: string): ProcessPromise`

**Parametri:**
- `path` - Percorso della directory di lavoro

**Restituisce:** Una ProcessPromise con la directory di lavoro configurata

**Esempio:**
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

Imposta le variabili d'ambiente.

`env(variables: Record<string, string>): ProcessPromise`

**Parametri:**
- `variables` - Oggetto con le variabili d'ambiente

**Restituisce:** Una ProcessPromise con le variabili d'ambiente configurate

**Esempio:**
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

Imposta la shell per l'esecuzione.

`shell(shell: string | boolean): ProcessPromise`

**Parametri:**
- `shell` - Percorso della shell, oppure `false` per eseguire senza shell

**Restituisce:** Una ProcessPromise con la configurazione della shell

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Metodi di Input/Output {#inputoutput-methods}

### stdin {#stdin}

Non è un metodo — è una proprietà di stream scrivibile, disponibile immediatamente. Le scritture
vengono bufferizzate e inoltrate non appena il processo viene avviato effettivamente, quindi non
serve chiamare prima `.start()`.

`readonly stdin: NodeJS.WritableStream`

**Esempio:**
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

Per fornire invece l'intero input in anticipo, passalo come parte del
`Command` tramite `.exec()` / `execute()`, oppure scrivi e chiudi lo stream come sopra; non
esiste un metodo concatenabile `.stdin(input)` che accetti un valore come argomento.

### kill() {#kill}

Termina il processo — e tutto ciò che ha avviato. Per gli ambienti locali, Docker e
Kubernetes, questo invia il segnale all'intero albero dei processi, non solo al figlio
immediato, evitando che `sh -c 'node server.js'` lasci orfano il server.

`kill(signal?: NodeJS.Signals): void`

**Parametri:**
- `signal` - Segnale da inviare (predefinito: `'SIGTERM'`)

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

I comandi sono lazy — nulla viene eseguito finché la promise non viene attesa, iterata o
finché non si accede a uno di questi membri.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` avvia l'esecuzione senza attendere il risultato. `.spawned` si risolve
una volta che il comando è effettivamente in esecuzione (lo spawning è asincrono — un
"processo" SSH richiede prima una connessione). `.child` e `.pid` sono letture sincrone
che chiamano implicitamente `.start()` — quindi accedervi avvia
l'esecuzione come effetto collaterale.

`ProcessHandle` (il tipo di `.child` e ciò in cui si risolve `.spawned`) è
uniforme tra tutti gli ambienti:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Metodi di output {#output-methods}

### lines() {#lines}

Ottiene l'output come array di righe al termine del comando. Questa è una normale
promise, non un iterable asincrono — `for await` non funziona direttamente sul suo
valore di ritorno.

`lines(): Promise<string[]>`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Una riga termina con `\n` o `\r\n`, e il terminatore non fa mai parte della
riga: un comando eseguito su Windows, o uno strumento Windows invocato da qualsiasi sistema,
restituisce lo stesso array del suo equivalente POSIX. Un `\r` isolato viene lasciato intatto —
è ciò che scrive una barra di avanzamento per tornare all'inizio della riga, non un
fine riga.

Per elaborare le righe man mano che arrivano anziché al termine del comando,
itera sulla `ProcessPromise` stessa — vedi [Iterazione asincrona](#async-iteration) più sotto.

### json() {#json}

Analizza l'output con spazi iniziali e finali rimossi (trim) come JSON.

`json<T = any>(): Promise<T>`

**Parametri di tipo:**
- `T` - Tipo JSON atteso

**Restituisce:** Una Promise che si risolve nel JSON analizzato

**Esempio:**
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

Ottiene l'output con spazi iniziali e finali rimossi (trim) come stringa.

`text(): Promise<string>`

**Restituisce:** Una Promise che si risolve nel testo dell'output

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Ottiene l'output come `Buffer`. Chiamato in questo modo — direttamente sulla `ProcessPromise`,
prima dell'`await` — ricodifica la stringa `stdout` già decodificata, quindi **non** è
sicuro per dati binari.

`buffer(): Promise<Buffer>`

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Memorizza nella cache il risultato di questo singolo comando. La chiave si basa su comando + directory di lavoro +
ambiente + target (host/container/pod), quindi comandi identici eseguiti su
macchine diverse non entrano mai in collisione.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parametri:**
- `options.key` - Sovrascrive la chiave di cache calcolata
- `options.ttl` - Durata di validità (TTL) in millisecondi (predefinito: 60000)
- `options.invalidateOn` - Pattern in stile glob confrontati con altre chiavi di cache, invalidati in caso di esecuzione riuscita

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Metodi avanzati {#advanced-methods}

### retry {#retry}

Non esiste un metodo `.retry()` su `ProcessPromise`. Esistono invece due alternative
reali, entrambe basate sulle stesse `RetryOptions`:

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

La funzione esportata autonoma `retry()` avvolge una singola chiamata e la riprova finché
lancia un `CommandError` (un errore che non è `CommandError` viene trattato come un bug e
si propaga immediatamente). L'esaurimento dei tentativi lancia `RetryError`, che contiene il
risultato di ogni tentativo:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` è un metodo di concatenamento dell'**engine** — restituisce un nuovo
engine che applica i tentativi automatici a ogni comando eseguito tramite esso, non è un
metodo di `ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Fornisce un segnale di annullamento (`AbortSignal`).

`signal(signal: AbortSignal): ProcessPromise`

**Parametri:**
- `signal` - AbortSignal per l'annullamento

**Esempio:**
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

## Iterazione asincrona {#async-iteration}

Una `ProcessPromise` è essa stessa iterabile in modo asincrono, trasmettendo le righe man mano che arrivano
anziché attendere la fine del comando — è ciò che la rende adatta per
comandi in modalità follow:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` indirizza l'output verso quello stream scrivibile. Usa una
callback per consumare chunk di testo, oppure `.pipe(writable)` per collegare
il processo a una destinazione scrivibile. Imposta il comportamento dello stream prima di
avviare il comando. Il risultato del comando riflette la policy di acquisizione di
quella destinazione.

## Proprietà del risultato {#result-properties}

### ExecutionResult {#executionresult}

L'oggetto in cui si risolve una `ProcessPromise` attesa con `await`:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Esempio:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` è il contratto pubblico per l'output completato. Il suo metodo `.buffer()`
espone i byte originali acquisiti, mentre `.text()`, `.json()` e
`.lines()` forniscono viste decodificate.

## Gestione degli errori {#error-handling}

### CommandError {#commanderror}

Lanciato quando un comando termina con codice diverso da zero (a meno che non si usi `nothrow()`). Non
esiste alcuna classe `ProcessError` — il nome reale è `CommandError` ed estende
la classe base `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Esempio:**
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

## Caratteristiche prestazionali {#performance-characteristics}

La costruzione lazy permette di configurare un comando prima dell'esecuzione.
Misura il throughput e la memoria con gli adapter e la policy di acquisizione usati
dal tuo carico di lavoro. Il limite predefinito `maxBuffer` non è impostato a livello di `Command` (nessun troncamento)
a meno che non venga configurato; quando impostato, il suo superamento lancia `MaxBufferExceededError`
invece di troncare silenziosamente.

## Pattern di utilizzo {#usage-patterns}

### Esecuzione sequenziale {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Esecuzione parallela {#parallel-execution}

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

### Ripristino dagli errori {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Elaborazione degli stream {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Documentazione correlata {#related-documentation}

- [Execution Engine](./execution-engine.md) - L'engine che crea ProcessPromise
- [Tipi](./types.md) - Definizioni di tipo TypeScript
- [Gestione degli errori](../guides/advanced/error-handling.md) - Pattern per la gestione degli errori
- [Elaborazione degli stream](../scripting/patterns/streaming.md) - Pattern per gli stream
