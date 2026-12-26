---
title: "Асинхронные паттерны"
description: "Конкурентность, отмена операций и планирование зависимостей в Xec"
slug: "/ru/docs/scripting/patterns/async-patterns"
locale: "ru"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Асинхронные паттерны выполнения команд {#async-patterns-for-command-execution}

Команды Xec поддерживают `await`. Используйте движок выполнения для управления владением процессами и стандартные API промисов для координации их результатов.

## Последовательное и параллельное выполнение {#sequential-vs-parallel-execution}

### Последовательное выполнение {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Параллельное выполнение {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Смешанное последовательное и параллельное выполнение {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Паттерны управления промисами {#promise-control-patterns}

### Promise.allSettled для отказоустойчивого выполнения {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Этот вызов ожидает завершения каждой запущенной операции. При использовании `.nothrow()` дополнительно проверяйте `result.ok`, поскольку успешно разрешившийся промис может содержать результат с ненулевым кодом возврата.

### Promise.race для таймаутов {#promiserace-for-timeouts}

Задавайте дедлайн команды через `.timeout()`. Гонка таймера с командой лишь разрешает внешний промис, оставляя саму команду выполняться дальше.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any для резервных серверов {#promiseany-for-fallback-servers}

Операция чтения может опрашивать резервные конечные точки. После получения первого успешного результата отмените и дождитесь завершения оставшихся попыток. Используйте этот паттерн только тогда, когда запросы безопасно выполнять конкурентно.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Управление конкурентностью {#concurrency-control}

### Ограниченный параллелизм {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Пакетная обработка {#batch-processing}

Используйте `maxConcurrent` для скользящей очереди задач. Пакетный барьер полезен, когда следующая группа зависит от полного результата текущей группы. Дождитесь завершения и проверьте этот результат перед запуском следующей группы.

## Асинхронные итераторы и генераторы {#async-iterators-and-generators}

### Асинхронный генератор для потоковой передачи результатов {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Асинхронный итератор для обновлений прогресса {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Итератор выдаёт целые строки вывода. Исключения из команды по-прежнему передаются потребителю.

## Событийно-ориентированные асинхронные паттерны {#event-driven-async-patterns}

### EventEmitter для длительных операций {#event-emitter-for-long-operations}

Pipeline предоставляет типизированные события запуска, вывода и завершения. Используйте его наблюдатель (observer) для отслеживания прогресса задач. Если в наблюдателе возникает ошибка, Pipeline отменяет запуск и отклоняет промис.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Управление очередями {#queue-management}

### Очередь с приоритетами {#priority-queue}

Для конечного списка заданий отсортируйте описания команд по приоритету перед передачей в `$.parallel`. Планировщик сохраняет порядок отправки в пределах лимита конкурентности. Изменение приоритета уже выполняющейся работы требует планирования на уровне приложения.

## Паттерны асинхронной координации {#async-coordination-patterns}

### Семафор для ограничения доступа к ресурсу {#semaphore-for-resource-limiting}

Используйте общий планировщик для задач, конкурирующих за один ресурс. Разные вызовы `$.parallel` имеют независимые лимиты. Для межпроцессной критической секции можно использовать утилиту `withFileLock` на базе блокировок ядра в [Ops](../../ops/index.md).

### Барьерная синхронизация {#barrier-synchronization}

Шаг Pipeline с несколькими записями `dependsOn` становится доступным для выполнения после успешного завершения всех этих зависимостей. Отказ пропускает зависимые шаги и остаётся видимым в итоговом результате.

## Асинхронные конвейеры {#async-pipelines}

### Конструктор Pipeline {#pipeline-builder}

Используйте [Pipeline](../../ops/pipeline.md) для графов команд и [Workflow](../../ops/workflow.md) для задач, передающих типизированные данные приложения. Оба проверяют зависимости до начала выполнения. Функции-коллбэки должны учитывать переданный им сигнал отмены.

## Асинхронная обработка потоков {#async-stream-processing}

### Поток преобразования для вывода команд {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Локальный адаптер учитывает обратное давление (backpressure) потока записи и его завершение. См. [потоковую передачу](./streaming.md) для примеров построчных преобразований и отмены.

## Полный пример асинхронного рабочего процесса {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
