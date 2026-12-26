---
title: "Methodenverkettung"
description: "Flüssige Methodenverkettung in der Ausführungs-Engine"
slug: "/de/docs/core/execution-engine/api/chaining"
locale: "de"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Methodenverkettung {#chaining}

Methodenverkettung ermöglicht eine flüssige, gut lesbare Komposition von Befehlen, indem mehrere Operationen in einem einzigen Ausdruck miteinander verbunden werden.

## Überblick {#overview}

Die Unterstützung für Methodenverkettung (`packages/core/src/core/process-context.ts`) bietet:

- **Flüssige Schnittstelle (Fluent Interface)** für gut lesbaren Code
- **Unveränderliche Operationen** zur Vermeidung von Seiteneffekten
- **Typsichere Verkettung** mit IntelliSense
- **Bedingte Verkettung** basierend auf Laufzeitwerten
- **Pipeline-Komposition** für komplexe Abläufe
- **Fehlerweitergabe** durch die gesamte Kette

## Grundlegende Verkettung {#basic-chaining}

### Methodenverkettung {#method-chaining}

```typescript
import { $ } from '@xec-sh/core';

// Chain multiple methods
await $`command`
  .cwd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(10000)
  .quiet();

// Each method returns a new instance
const base = $`npm install`;
const production = base.env({ NODE_ENV: 'production' });
const development = base.env({ NODE_ENV: 'development' });
```

Auf `ProcessPromise` gibt es kein `.retry()` — die Wiederholungslogik konfiguriert die Engine und nicht einen bereits erstellten Befehl, da sie `execute()` umschließen muss, um den gesamten Durchlauf zu wiederholen. Wenden Sie sie vor dem Template-Tag an: `` $.retry({ maxRetries: 3 })`command` ``.

### Konfigurationsverkettung {#configuration-chaining}

```typescript
// Build complex configurations. maxBuffer isn't a ProcessPromise method —
// set it on the engine with .with() before the template tag runs. There is
// no process-priority control (no .nice()).
const result = await $.with({ maxBuffer: 50 * 1024 * 1024 })`build.sh`
  .cwd('/project')
  .env({
    NODE_ENV: 'production',
    API_URL: 'https://api.example.com'
  })
  .timeout(60000)
  .shell('/bin/bash')
  .nothrow();
```

## Pipe-Verkettung {#pipe-chaining}

### Befehls-Pipes {#command-pipes}

```typescript
// Pipe commands together
await $`cat data.json`
  .pipe($`jq '.items[]'`)
  .pipe($`grep "active"`)
  .pipe($`sort`)
  .pipe($`uniq -c`);

// Store intermediate results
const filtered = $`cat large-file.txt`
  .pipe($`grep ERROR`);

const sorted = filtered
  .pipe($`sort -k2`);

const result = await sorted
  .pipe($`head -100`);
```

### Umgebungsübergreifende Pipes {#cross-environment-pipes}

```typescript
// Pipe across different adapters
await $.ssh('server')`cat remote-file.txt`
  .pipe($.docker({ container: 'processor' })`python process.py`)
  .pipe($`gzip > output.gz`);

// Complex pipeline
await $.k8s('pod')`kubectl logs -f`
  .pipe($`grep ERROR`)
  .pipe($.ssh('log-server')`cat >> /var/log/errors.log`);
```

## Stream-Verkettung {#stream-chaining}

### Ausgabe-Stream-Ketten {#output-stream-chains}

`.stdout(stream)` nimmt einen einzelnen `Writable`-Stream entgegen — ein mehrfacher Aufruf baut keine Pipeline auf, sondern ersetzt lediglich das vorherige Ziel, sodass die früheren Streams nichts mehr erhalten. Um Ausgaben durch mehrere Transformationen zu leiten, verketten Sie die Node-Streams zuerst selbst und übergeben Sie dann den Anfang dieser Kette an einen einzigen `.stdout()`-Aufruf:

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

const addTimestamp = new Transform({
  transform(chunk, encoding, callback) {
    const timestamp = new Date().toISOString();
    callback(null, `[${timestamp}] ${chunk}`);
  }
});

uppercase.pipe(addTimestamp).pipe(process.stdout);
await $`tail -f app.log`.stdout(uppercase);
```

### Beide Streams verarbeiten {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Diese Callbacks empfangen Chunks. Verwenden Sie `.pipe((line: string) => ...)` für `stdout`-Zeilen oder das Prozess-Handle, wenn ein Node-Stream-Consumer erforderlich ist.

## Bedingte Verkettung {#conditional-chaining}

### Laufzeitbedingungen {#runtime-conditions}

```typescript
// Conditional method application
const isProduction = process.env.NODE_ENV === 'production';
const command = $`deploy.sh`;

const configured = isProduction
  ? command.env({ NODE_ENV: 'production' }).timeout(300000)
  : command.env({ NODE_ENV: 'development' }).timeout(60000);

await configured;

// Chain with conditionals
function buildCommand(options: any) {
  let cmd = $`build`;
  
  if (options.verbose) cmd = cmd.env({ VERBOSE: '1' });
  if (options.debug) cmd = cmd.env({ DEBUG: '1' });
  if (options.timeout) cmd = cmd.timeout(options.timeout);
  
  return cmd;
}
```

### Dynamische Verkettung {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Fehlerbehandlung in Ketten {#error-chain-handling}

### Fehlerwiederherstellungs-Ketten {#error-recovery-chains}

```typescript
// Chain error handlers
await $`primary-command`
  .catch(() => $`fallback-command`)
  .catch(() => $`emergency-command`)
  .catch(() => {
    console.error('All commands failed');
    process.exit(1);
  });

// With specific error handling — retry configures the engine, so it's
// applied before the template tag rather than chained after it
await $.retry({ maxRetries: 3 })`risky-operation`
  .timeout(5000)
  .nothrow()
  .then(result => {
    if (!result.ok) {
      return $`recovery-operation`;
    }
    return result;
  });
```

### Try-Chain-Muster {#try-chain-pattern}

```typescript
// Try multiple approaches
async function executeWithFallbacks(target: string) {
  const attempts = [
    () => $.ssh(target)`command`,
    () => $.docker({ container: target })`command`,
    () => $`command`
  ];
  
  for (const attempt of attempts) {
    const result = await attempt().nothrow();
    if (result.ok) return result;
  }
  
  throw new Error('All attempts failed');
}
```

## Transformationsketten {#transformation-chains}

### Ausgabetransformationen {#output-transformations}

```typescript
import { $ } from '@xec-sh/core';

type Item = { name: string; active: boolean };
const names = await $`cat data.json`
  .json<{ items: Item[] }>()
  .then(data => data.items.filter(item => item.active).map(item => item.name));
console.log(names);

const lines = await $`cat file.txt`.text()
  .then(text => text.split('\n').map(line => line.trim()).filter(Boolean));
console.log(lines);
```

### Datenverarbeitungsketten {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Kompositionsmuster {#composition-patterns}

### Builder-Muster {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Pipeline-Builder {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Asynchrone Kettenoperationen {#async-chain-operations}

### Promise-Ketten {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Sequentielle Ausführung {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Fortgeschrittene Verkettung {#advanced-chaining}

### Middleware-Muster {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Decorator-Muster {#decorator-pattern}

Auf `ProcessPromise` gibt es kein `.on()` — ein Befehl besitzt keine instanzspezifischen Event-Hooks. Dekorieren Sie stattdessen den Ausführungsvorgang selbst, indem Sie einen Thunk anstelle des `ProcessPromise` umschließen:

```typescript
// Decorate commands with additional behavior
async function withLogging<T>(run: () => Promise<T>): Promise<T> {
  console.log('Starting...');
  const result = await run();
  console.log('Complete');
  return result;
}

function withTiming<T>(run: () => Promise<T>): () => Promise<T> {
  return async () => {
    const start = Date.now();
    try {
      return await run();
    } finally {
      console.log(`Took ${Date.now() - start}ms`);
    }
  };
}

// Apply decorators
const decorated = withTiming(() => withLogging(() => $`long-operation`));
await decorated();
```

## Bewährte Praktiken {#best-practices}

### Empfohlen ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Zu vermeiden ❌ {#donts-}

Behalten Sie bei bedingter Konfiguration jeden zurückgegebenen Kettenwert bei. Warten Sie per `await` auf den abschließenden Befehl oder die Ausgabemethode und konfigurieren Sie Wiederholungen nur für Operationen, deren Auswirkungen gefahrlos wiederholt werden können.

## Implementierungsdetails {#implementation-details}

Die Methodenverkettung ist implementiert in:
- `packages/core/src/core/process-context.ts` – Konstruktion von `ProcessPromise` und dessen verkettbare Methoden
- `packages/core/src/core/execution-engine.ts` – Verkettungsmethoden auf Engine-Ebene (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` – `.pipe()`

## Siehe auch {#see-also}

- [Ausführungs-API](/de/docs/core/execution-engine/api/execution-api)
- [Komposition](/de/docs/core/execution-engine/api/composition)
- [Streaming](/de/docs/core/execution-engine/features/streaming)
- [Fehlerbehandlung](/de/docs/core/execution-engine/features/error-handling)
