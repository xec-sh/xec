---
title: "Потоковая передача вывода"
description: "Потоковая передача вывода команд по мере его поступления"
slug: "/ru/docs/core/execution-engine/features/streaming"
locale: "ru"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Потоковая передача вывода {#streaming}

Движок выполнения Xec передаёт вывод команды по мере его поступления, а не буферизует его до завершения, и позволяет направлять этот вывод в другую команду, функцию построчной обработки или поток Node.js.

## Обзор {#overview}

Поддержка потоковой передачи (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) обеспечивает:

- **Построчную итерацию в реальном времени** с помощью `for await`
- **Операции конвейера (`pipe`)** в другую команду, построчную функцию, `Transform` или `Writable`
- **Объединённый вывод** (`stdall`), сохраняющий порядок поступления stdout и stderr
- **Доступ к живому процессу** (`.spawned`/`.child`) для построения пользовательского конвейера потоков

## Базовая потоковая передача {#basic-streaming}

### Построчная итерация {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Этот способ выполняет итерацию только по stdout.

### Обратные вызовы для строк {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` и `.stderr((line) => ...)` так **не** работают —
`.stdout()` и `.stderr()` принимают целевой поток, режим потока или функцию обратного вызова для фрагментов данных (chunks). `.pipe(fn)` группирует stdout по строкам.

### Потоковая запись в файл {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Операции конвейера (Pipe) {#pipe-operations}

### Объединение команд в конвейер {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Целью конвейера может быть отложенный `ProcessPromise`, строка команды, объект команды или тегированный шаблон. Настройте каждую команду до выполнения конвейера. Завершённые результаты содержат вывод и метаданные.

### Межсредовые конвейеры {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

Цель сохраняет свой адаптер и параметры. Для больших или бинарных файлов используйте API передачи файлов. Конвейеры команд могут буферизовать вывод в зависимости от реализации адаптера и конвейера.

## Потоки преобразования {#transform-streams}

### Преобразование данных {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`pipeUtils`, также экспортируемый из `@xec-sh/core`, содержит несколько готовых
преобразований для этой задачи: `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` и `pipeUtils.tee(...destinations)`
(записывает каждый фрагмент во все указанные получатели и передаёт его дальше).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Построчная обработка {#line-processing}

Для построчной обработки метод `.pipe(fn)` (показанный выше) проще, чем
написанный вручную `Transform`, и уже корректно выполняет построчную буферизацию — обработчик `transform()` низкоуровневого `Transform` получает произвольные фрагменты данных, поэтому разбиение по `\n` внутри него может разорвать одну строку на два вызова. У `.pipe(fn)` такой проблемы нет:

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Управление несколькими потоками {#multi-stream-management}

### Раздельная обработка потоков {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Чтобы по-разному реагировать на stdout и stderr по мере их поступления, читайте их напрямую из дескриптора живого процесса:

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Объединённый вывод {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Потоковая передача логов {#log-streaming}

### Логи в реальном времени {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Агрегация логов из нескольких источников {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Создание пользовательского конвейера {#building-a-custom-pipeline}

`.spawned` разрешается в живой объект `ProcessHandle` сразу после запуска команды
с настоящими потоками Node.js `stdout`/`stderr`/`stdin` — это способ обратиться напрямую
к собственным потоковым API Node.js (`pause()`/`resume()`, `pipeline()`, настраиваемый
`highWaterMark` и т. д.) для всего, что не покрывается напрямую методами `.pipe()`/`.stdout()`:

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Обработка ошибок в потоках {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Лучшие практики {#best-practices}

### Что стоит делать ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### Чего избегать ❌ {#donts-}

Выбирайте назначение вывода до ожидания выполнения. Отслеживайте завершение и ошибки получателей, освобождайте принадлежащие вам потоки в блоке `finally` и задавайте ограничения на вывод с учётом поведения буферизации адаптера. Возвращаемый `ExecutionResult` представляет завершённую команду.

## Детали реализации {#implementation-details}

Потоковая передача реализована в следующих модулях:
- `packages/core/src/core/process-context.ts` — построчная итерация (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` — `.pipe()` и `pipeUtils`
- `packages/core/src/types/process-handle.ts` — унифицированный дескриптор живого процесса

## Смотрите также {#see-also}

- [Execution API](/ru/docs/core/execution-engine/api/execution-api)
- [Операции конвейера](/ru/docs/core/execution-engine/api/chaining)
- [Операции с файлами](/ru/docs/core/execution-engine/features/file-operations)
- [Оптимизация производительности](/ru/docs/core/execution-engine/performance/optimization)
