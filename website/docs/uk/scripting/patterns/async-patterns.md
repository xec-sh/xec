---
title: "Асинхронні патерни"
description: "Конкурентність, скасування та планування залежностей через Xec"
slug: "/uk/docs/scripting/patterns/async-patterns"
locale: "uk"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Асинхронні патерни для виконання команд {#async-patterns-for-command-execution}

Команди Xec підтримують `await`. Використовуйте рушій виконання для володіння процесами та стандартні API промісів для координації їхніх результатів.

## Послідовне та паралельне виконання {#sequential-vs-parallel-execution}

### Послідовне виконання {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Паралельне виконання {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Змішане послідовне та паралельне виконання {#mixed-sequential-and-parallel}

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

## Патерни керування промісами {#promise-control-patterns}

### Promise.allSettled для відмовостійкого виконання {#promiseallsettled-for-resilient-execution}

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

Цей підхід очікує на кожну відправлену операцію. Із `.nothrow()` також перевіряйте `result.ok`, оскільки виконаний (`fulfilled`) проміс може містити невдалий код завершення.

### Promise.race для тайм-аутів {#promiserace-for-timeouts}

Задавайте команді її крайній термін через `.timeout()`. Таймер у `Promise.race` із командою лише завершує зовнішній проміс і залишає команду працювати.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any для резервних серверів {#promiseany-for-fallback-servers}

Операція читання може опитувати надлишкові кінцеві точки. Скасуйте та дочекайтеся завершення решти спроб після першого успішного результату. Використовуйте цей патерн лише тоді, коли запити можна безпечно виконувати одночасно.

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

## Керування конкурентністю {#concurrency-control}

### Обмежений паралелізм {#limited-parallelism}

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

### Пакетна обробка {#batch-processing}

Використовуйте `maxConcurrent` для рухомої черги завдань. Пакетний бар'єр доречний, коли наступна група залежить від повного результату поточної групи. Дочекайтеся й перевірте цей результат перед запуском наступної групи.

## Асинхронні ітератори та генератори {#async-iterators-and-generators}

### Асинхронний генератор для потокових результатів {#async-generator-for-streaming-results}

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

### Асинхронний ітератор для оновлень прогресу {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

Ітератор видає завершені рядки виводу. Винятки команди все одно поширюються до споживача.

## Подієво-орієнтовані асинхронні патерни {#event-driven-async-patterns}

### Емітер подій для тривалих операцій {#event-emitter-for-long-operations}

Pipeline надає типізовані події запуску, виводу та завершення. Використовуйте його спостерігач для відстеження прогресу завдань. Якщо спостерігач завершується з помилкою, Pipeline скасовує запуск і відхиляє його.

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

## Керування чергами {#queue-management}

### Черга з пріоритетами {#priority-queue}

Для скінченного списку завдань відсортуйте описи команд за пріоритетом перед передаванням у `$.parallel`. Планувальник зберігає порядок запуску в межах ліміту конкурентності. Зміна пріоритету роботи, що вже виконується, потребує планування на рівні застосунку.

## Патерни асинхронної координації {#async-coordination-patterns}

### Семафор для обмеження ресурсів {#semaphore-for-resource-limiting}

Використовуйте спільний планувальник для робіт, що змагаються за один ресурс. Окремі виклики `$.parallel` мають незалежні ліміти. Для міжпроцесної критичної секції можна використовувати утиліту `withFileLock` на рівні ядра ОС із [Ops](../../ops/index.md).

### Бар'єрна синхронізація {#barrier-synchronization}

Крок Pipeline із кількома записами `dependsOn` стає доступним для запуску після успішного завершення цих залежностей. Збій пропускає залежну роботу та залишається видимим у підсумковому результаті.

## Асинхронні конвеєри {#async-pipelines}

### Конструктор конвеєрів {#pipeline-builder}

Використовуйте [Pipeline](../../ops/pipeline.md) для графів команд і [Workflow](../../ops/workflow.md) для завдань, що передають типізовані дані застосунку. Обидва перевіряють залежності перед виконанням. Зворотні виклики функцій повинні відстежувати переданий їм сигнал скасування.

## Асинхронна обробка потоків {#async-stream-processing}

### Потік перетворення для виводу команд {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

Локальний адаптер враховує протитиск (backpressure) потоку запису та його завершення. Перетворення рядків і скасування описано в розділі [Потокова передача](./streaming.md).

## Повний приклад асинхронного робочого процесу {#complete-async-workflow-example}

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
