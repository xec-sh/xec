---
title: "Ланцюжкові виклики"
description: "Гнучкі ланцюжкові виклики методів у рушії виконання"
slug: "/uk/docs/core/execution-engine/api/chaining"
locale: "uk"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Ланцюжкові виклики {#chaining}

Ланцюжкові виклики методів (method chaining) дозволяють зручно й читабельно складати команди, об'єднуючи кілька операцій в одному виразі.

## Огляд {#overview}

Підтримка ланцюжкових викликів (`packages/core/src/core/process-context.ts`) надає:

- **Плинний інтерфейс (fluent interface)** для читабельного коду
- **Незмінні (immutable) операції**, що запобігають побічним ефектам
- **Типобезпечні ланцюжки** з підтримкою IntelliSense
- **Умовне об'єднання в ланцюжки** на основі значень часу виконання
- **Композицію конвеєрів** для складних потоків
- **Поширення помилок** крізь увесь ланцюжок

## Базові ланцюжки {#basic-chaining}

### Ланцюжкові виклики методів {#method-chaining}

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

На `ProcessPromise` немає методу `.retry()` — повторні спроби налаштовуються на рівні рушія,
а не вже створеної команди, оскільки цей механізм має обгортати `execute()`, щоб повторити
весь запуск. Застосовуйте його перед тегом шаблону: `` $.retry({ maxRetries: 3 })`command` ``.

### Ланцюжки конфігурації {#configuration-chaining}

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

## Ланцюжки конвеєрів {#pipe-chaining}

### Конвеєри команд {#command-pipes}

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

### Міжсередовищні конвеєри {#cross-environment-pipes}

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

## Ланцюжки потоків {#stream-chaining}

### Ланцюжки потоків виводу {#output-stream-chains}

`.stdout(stream)` приймає один потік `Writable` — повторний виклик цього методу
не створює конвеєр, а просто замінює попередній потік призначення, і попередні
потоки нічого не отримають. Щоб спрямувати вивід через кілька перетворень,
спочатку з'єднайте потоки Node між собою самостійно, а потім передайте початок
цього ланцюжка одному виклику `.stdout()`:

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

### Обробка обох потоків {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Ці функції зворотного виклику отримують фрагменти даних (chunks). Використовуйте `.pipe((line: string) => ...)` для рядків stdout або дескриптор процесу, коли потрібен споживач потоку Node.

## Умовні ланцюжки {#conditional-chaining}

### Умови часу виконання {#runtime-conditions}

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

### Динамічні ланцюжки {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Обробка помилок у ланцюжках {#error-chain-handling}

### Ланцюжки відновлення після помилок {#error-recovery-chains}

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

### Шаблон Try-Chain {#try-chain-pattern}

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

## Ланцюжки перетворень {#transformation-chains}

### Перетворення виводу {#output-transformations}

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

### Ланцюжки обробки даних {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Шаблони композиції {#composition-patterns}

### Шаблон Builder {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Будівник конвеєрів {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Асинхронні операції в ланцюжках {#async-chain-operations}

### Ланцюжки Promise {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Послідовне виконання {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Просунуті ланцюжки {#advanced-chaining}

### Шаблон Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Шаблон Decorator {#decorator-pattern}

На `ProcessPromise` немає методу `.on()` — команда не має хуків подій для окремого
екземпляра. Натомість декоруйте сам факт її запуску, обгортаючи функцію-обгортку (thunk),
а не сам `ProcessPromise`:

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

## Найкращі практики {#best-practices}

### Варто робити ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Не варто робити ❌ {#donts-}

Зберігайте кожне повернене значення ланцюжка, коли застосовуєте конфігурацію умовно. Очікуйте виконання фінальної команди або методу отримання виводу й налаштовуйте повторні спроби лише для операцій, побічні ефекти яких можна безпечно повторювати.

## Деталі реалізації {#implementation-details}

Ланцюжкові виклики реалізовано в:
- `packages/core/src/core/process-context.ts` — побудова `ProcessPromise` та його ланцюжкові методи
- `packages/core/src/core/execution-engine.ts` — методи ланцюжкових викликів рівня рушія (`.with()`, `.retry()`, `.env()`, ...)
- `packages/core/src/core/pipe-implementation.ts` — `.pipe()`

## Дивіться також {#see-also}

- [API виконання](/uk/docs/core/execution-engine/api/execution-api)
- [Композиція](/uk/docs/core/execution-engine/api/composition)
- [Потокове передавання](/uk/docs/core/execution-engine/features/streaming)
- [Обробка помилок](/uk/docs/core/execution-engine/features/error-handling)
