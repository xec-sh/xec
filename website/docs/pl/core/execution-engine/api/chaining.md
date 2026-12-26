---
title: "Łączenie metod"
description: "Płynne łączenie wywołań metod w silniku wykonywania"
slug: "/pl/docs/core/execution-engine/api/chaining"
locale: "pl"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Łączenie metod {#chaining}

Łączenie metod (method chaining) umożliwia płynne i czytelne komponowanie poleceń poprzez powiązanie wielu operacji w jednym wyrażeniu.

## Przegląd {#overview}

Obsługa łączenia metod (`packages/core/src/core/process-context.ts`) zapewnia:

- **Płynny interfejs** poprawiający czytelność kodu
- **Niemutowalne operacje** zapobiegające efektom ubocznym
- **Bezpieczeństwo typów** przy łączeniu z obsługą IntelliSense
- **Warunkowe łączenie** zależne od wartości w czasie wykonania
- **Komponowanie potoków (pipelines)** dla złożonych przepływów
- **Propagację błędów** w całym łańcuchu

## Podstawowe łączenie metod {#basic-chaining}

### Łączenie wywołań metod {#method-chaining}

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

Na obiekcie `ProcessPromise` nie ma metody `.retry()` — ponowne próby konfigurują silnik, a nie już utworzone polecenie, ponieważ mechanizm ten musi opakować metodę `execute()`, aby ponowić całe uruchomienie. Zastosuj ją przed literałem szablonowym: `` $.retry({ maxRetries: 3 })`command` ``.

### Łączenie konfiguracji {#configuration-chaining}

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

## Łączenie potoków {#pipe-chaining}

### Potoki poleceń {#command-pipes}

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

### Potoki między środowiskami {#cross-environment-pipes}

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

## Łączenie strumieni {#stream-chaining}

### Łańcuchy strumieni wyjściowych {#output-stream-chains}

Metoda `.stdout(stream)` przyjmuje pojedynczy strumień `Writable` — jej wielokrotne wywołanie nie tworzy potoku, lecz po prostu zastępuje poprzedni cel, przez co wcześniejsze strumienie nic nie otrzymają. Aby przekierować wyjście przez kilka transformacji, najpierw połącz strumienie Node samodzielnie za pomocą `pipe`, a następnie przekaż początek tego łańcucha do pojedynczego wywołania `.stdout()`:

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

### Obsługa obu strumieni {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Te wywołania zwrotne otrzymują fragmenty danych (chunks). Użyj `.pipe((line: string) => ...)` dla wierszy ze standardowego wyjścia lub uchwytu procesu, gdy wymagany jest konsument strumieni Node.

## Warunkowe łączenie {#conditional-chaining}

### Warunki w czasie wykonania {#runtime-conditions}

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

### Dynamiczne łączenie {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Obsługa błędów w łańcuchach {#error-chain-handling}

### Łańcuchy odzyskiwania po błędach {#error-recovery-chains}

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

### Wzorzec Try-Chain {#try-chain-pattern}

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

## Łańcuchy transformacji {#transformation-chains}

### Transformacje wyjścia {#output-transformations}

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

### Łańcuchy przetwarzania danych {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Wzorce kompozycji {#composition-patterns}

### Wzorzec budowniczego (Builder) {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Konstruktor potoków (Pipeline Builder) {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Asynchroniczne operacje łańcuchowe {#async-chain-operations}

### Łańcuchy Promise {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Wykonywanie sekwencyjne {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Zaawansowane łączenie {#advanced-chaining}

### Wzorzec Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Wzorzec dekoratora {#decorator-pattern}

Na `ProcessPromise` nie ma metody `.on()` — polecenie nie posiada haków zdarzeń na poziomie instancji. Zamiast tego udekoruj samą czynność jego uruchomienia, opakowując funkcję opóźniającą (thunk), a nie sam obiekt `ProcessPromise`:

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

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Czego unikać ❌ {#donts-}

Zachowuj każdą zwracaną wartość łańcucha przy warunkowym nakładaniu konfiguracji. Oczekuj (`await`) na końcowe polecenie lub metodę wyjściową i konfiguruj ponowne próby wyłącznie dla operacji, których efekty można bezpiecznie powtarzać.

## Szczegóły implementacji {#implementation-details}

Łączenie metod jest zaimplementowane w:
- `packages/core/src/core/process-context.ts` – konstrukcja `ProcessPromise` i jego metody umożliwiające łączenie
- `packages/core/src/core/execution-engine.ts` – metody łączenia na poziomie silnika (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` – `.pipe()`

## Zobacz także {#see-also}

- [API wykonywania](/pl/docs/core/execution-engine/api/execution-api)
- [Kompozycja](/pl/docs/core/execution-engine/api/composition)
- [Strumieniowanie](/pl/docs/core/execution-engine/features/streaming)
- [Obsługa błędów](/pl/docs/core/execution-engine/features/error-handling)
