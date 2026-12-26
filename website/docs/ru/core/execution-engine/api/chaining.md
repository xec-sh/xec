---
title: "Цепочки вызовов"
description: "Построение цепочек методов (method chaining) в движке выполнения"
slug: "/ru/docs/core/execution-engine/api/chaining"
locale: "ru"
canonicalId: "core/execution-engine/api/chaining"
canonicalSha256: "93d82661ce44b847"
---

# Цепочки вызовов {#chaining}

Цепочки вызовов (method chaining) позволяют лаконично и читаемо объединять несколько операций в одном выражении.

## Обзор {#overview}

Механизм цепочек вызовов (`packages/core/src/core/process-context.ts`) обеспечивает:

- **Текучий интерфейс (fluent interface)** для выразительного и читаемого кода;
- **Иммутабельность операций**, исключающую непреднамеренные побочные эффекты;
- **Типобезопасные цепочки** с автодополнением IntelliSense;
- **Условное построение цепочек** на основе значений времени выполнения;
- **Композицию конвейеров (pipeline)** для сложных сценариев;
- **Распространение ошибок** по всей цепочке.

## Базовые цепочки вызовов {#basic-chaining}

### Цепочки методов {#method-chaining}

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

У `ProcessPromise` нет метода `.retry()` — повторные попытки настраиваются на уровне движка, а не уже созданной команды, поскольку механизм повторов должен оборачивать `execute()` целиком для перезапуска всего выполнения. Вызывайте этот метод до тегового шаблона: `` $.retry({ maxRetries: 3 })`command` ``.

### Цепочки конфигурации {#configuration-chaining}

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

## Цепочки конвейеров {#pipe-chaining}

### Конвейеры команд {#command-pipes}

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

### Кросс-платформенные конвейеры {#cross-environment-pipes}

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

## Потоковые цепочки {#stream-chaining}

### Цепочки потоков вывода {#output-stream-chains}

Метод `.stdout(stream)` принимает один поток `Writable` — повторный вызов не выстраивает конвейер, а просто заменяет предыдущий приёмник, поэтому более ранние потоки ничего не получат. Чтобы пропустить вывод через несколько преобразователей, сначала свяжите Node-потоки между собой с помощью `.pipe()`, а затем передайте начало этой цепочки в один вызов `.stdout()`:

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

### Обработка обоих потоков {#handling-both-streams}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`
  .stdout(chunk => { process.stdout.write(chunk); })
  .stderr(chunk => { process.stderr.write(chunk); });
```

Эти колбэки получают фрагменты данных (chunks). Для построчной обработки `stdout` используйте `.pipe((line: string) => ...)`, а если требуется потребитель потоков Node.js — обращайтесь напрямую к дескриптору процесса.

## Условные цепочки {#conditional-chaining}

### Условия времени выполнения {#runtime-conditions}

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

### Динамическое построение цепочек {#dynamic-chaining}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

let command: ProcessPromise = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.USE_CACHE === '1') command = command.env({ USE_CACHE: '1' });
if (process.env.VERBOSE === '1') command = command.env({ VERBOSE: '1' });
await command.timeout(60_000);
```

## Обработка ошибок в цепочках {#error-chain-handling}

### Цепочки восстановления после ошибок {#error-recovery-chains}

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

## Цепочки преобразования данных {#transformation-chains}

### Преобразования вывода {#output-transformations}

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

### Цепочки обработки данных {#data-processing-chains}

```typescript
import { $ } from '@xec-sh/core';

type RecordData = { name: string; active: boolean };
const records = await $`generate-csv`.pipe($`csvtojson`).json<RecordData[]>();
const names = records.filter(record => record.active).map(record => record.name.trim());
await $.writeFile('output.json', JSON.stringify(names, null, 2));
```

## Шаблоны композиции {#composition-patterns}

### Шаблон «Строитель» (Builder) {#builder-pattern}

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd('/app').env({ NODE_ENV: 'production' }).timeout('2m');
await build`pnpm build`;
```

### Конструктор конвейеров {#pipeline-builder}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(commands: ProcessPromise[]) {
  const [first, ...rest] = commands;
  if (!first) throw new Error('A pipeline needs an input command');
  return rest.reduce((pipeline, command) => pipeline.pipe(command), first);
}

await runPipeline([$`cat data.txt`, $`sort`, $`uniq`]);
```

## Асинхронные операции в цепочках {#async-chain-operations}

### Цепочки промисов {#promise-chains}

```typescript
import { $ } from '@xec-sh/core';

await $`git log -5 --oneline`
  .then(result => $.writeFile('recent-commits.txt', result.stdout))
  .finally(() => console.log('History export finished'));
```

### Последовательное выполнение {#sequential-execution}

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const commands = ['pnpm install --frozen-lockfile', 'pnpm build', 'pnpm test'];
const results: ExecutionResult[] = [];
for (const command of commands) results.push(await $.exec(command));
console.log(results.map(result => result.exitCode));
```

## Продвинутые техники {#advanced-chaining}

### Шаблон Middleware {#middleware-pattern}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configure(engine: CallableExecutionEngine) {
  return engine.timeout('10s').env({ LOG_LEVEL: 'debug' });
}
await configure($)`node --version`;
```

### Шаблон «Декоратор» (Decorator) {#decorator-pattern}

У `ProcessPromise` нет метода `.on()` — у команды отсутствуют обработчики событий на уровне отдельного экземпляра. Вместо этого декорируйте сам запуск команды, оборачивая функцию-обёртку (thunk), а не сам `ProcessPromise`:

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

## Лучшие практики {#best-practices}

### Рекомендуется ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';

let command = $`pnpm build`.env({ NODE_ENV: 'production' });
if (process.env.CI) command = command.timeout('2m');
await command;
```

### Не рекомендуется ❌ {#donts-}

При условном применении конфигурации обязательно сохраняйте возвращённое значение цепочки. Ожидайте завершения (`await`) итоговой команды или метода получения вывода и настраивайте повторные попытки только для тех операций, эффект которых безопасно повторять.

## Детали реализации {#implementation-details}

Механизм цепочек вызовов реализован в следующих файлах:
- `packages/core/src/core/process-context.ts` — конструирование `ProcessPromise` и его методы для построения цепочек;
- `packages/core/src/core/execution-engine.ts` — методы уровня движка (`.with()`, `.retry()`, `.env()` и т. д.);
- `packages/core/src/core/pipe-implementation.ts` — реализация `.pipe()`.

## См. также {#see-also}

- [API выполнения](/ru/docs/core/execution-engine/api/execution-api)
- [Композиция](/ru/docs/core/execution-engine/api/composition)
- [Потоковая передача](/ru/docs/core/execution-engine/features/streaming)
- [Обработка ошибок](/ru/docs/core/execution-engine/features/error-handling)
