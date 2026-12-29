---
sidebar_position: 3
sidebar_label: "Конвейер (Pipeline)"
title: "Движок CI/CD-конвейеров"
description: "Последовательное и параллельное выполнение шагов с помощью класса Pipeline"
slug: "/ru/docs/ops/pipeline"
locale: "ru"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Движок конвейеров {#pipeline-engine}

Описывайте многошаговые CI/CD-конвейеры с DAG-зависимостями, матричными сборками, условным выполнением и повторными попытками.

## Базовый конвейер {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Возможности {#features}

### Зависимости {#dependencies}
Шаги запускаются только после завершения их зависимостей:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Матричные сборки {#matrix-builds}
Запускайте один и тот же шаг для каждой комбинации параметров. Значения матрицы становятся переменными окружения. Явно выбирайте соответствующую среду выполнения или удалённую цель в команде, когда варианту требуется другая версия Node или операционная система.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Окружение команды {#command-environment}

По умолчанию команды получают переменные, объявленные в конвейере, запуске, варианте матрицы, шаге и команде — именно в таком порядке. Используйте `env` шага, чтобы передать значение на SSH-цель. Локальные команды также наследуют окружение локального процесса. Условия и шаги-функции выполняются локально и могут читать переменные хоста через `ctx.env`.

**API версии 0.13.0** добавляет опцию `envMode: 'replace'` в локальный объект `Command`. Дочернему процессу передаётся только `env` этой команды; опущенное поле `env` означает пустой словарь. Переменные конвейера, запуска, матрицы и шага, настройки движка по умолчанию, внешние переменные среды и добавления в `PATH` от `preferLocal` исключаются. Явно передавайте `PATH`, если исполняемые файлы разрешаются по имени. Оболочка или запускаемый инструмент могут создавать собственные переменные; эта опция управляет входными данными процесса, а не песочницей ОС. Удалённые адаптеры отклоняют режим замены вместо того, чтобы имитировать очистку окружения SSH-сессии, контейнера или пода. Это опция команды в библиотеке, а не поле YAML-задачи. Поведение слияния по умолчанию не изменилось.

### Условное выполнение {#conditional-execution}
Пропускайте шаги на основе условий времени выполнения:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Повторные попытки {#retry}

В текущем исходном коде все шаги проходят проверку до начала выполнения. Число попыток должно быть положительным целым из безопасного диапазона JavaScript, тайм-аут шага — положительным целым числом миллисекунд, а задержка перед повтором — неотрицательной. Параметр команды `run.timeout` имеет приоритет над тайм-аутом шага и принимает значения длительности в формате Core, например `'1.5s'`. Ноль отключает ограничение времени для команды. Тайм-аут и задержка не могут превышать 2 147 483 647 мс каждый.

Повторяйте только те шаги, эффекты которых безопасно повторять. Эта политика заново запускает упавший шаг; она не согласовывает неопределённый результат предыдущей удалённой операции:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Продолжение при ошибке {#continue-on-error}
Используйте `continueOnError` только тогда, когда сбой допустим. Шаг с этой опцией может выполняться после сбоя зависимости. Если его собственные попытки завершаются неудачей, конвейер записывает `continued: true` вместе с ошибкой и считает шаг успешным при проверке зависимостей. Отмена по-прежнему останавливает выполнение.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Шаги-функции {#function-steps}
Используйте функции TypeScript вместо команд оболочки:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Контекст {#context}

Контекст конвейера доступен в условиях и шагах-функциях:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Наблюдаемое и отменяемое выполнение {#observable-cancellable-execution}

Команды используют асинхронный движок Xec. Явно задавайте `concurrency`, чтобы выполнять независимые группы шагов параллельно; значение по умолчанию — единица. Варианты матрицы разделяют слот своей группы и выполняются последовательно. Весь граф валидируется перед запуском: дублирующиеся имена, неизвестные зависимости и циклы приводят к ошибке.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Каждый шаг сохраняет ограниченный UTF-8 хвост вывода для каждого потока; флаг `outputTruncated` показывает, было ли содержимое обрезано. Наблюдатели потоков получают все фрагменты с учётом противодавления (backpressure). Многословная команда не падает лишь из-за того, что её буфер сохраняемого журнала заполнен. Сохраняйте или редактируйте (маскируйте) вывод на хосте согласно его собственной политике.

**В текущем исходном коде** сбой шага распространяет пропуск на зависимые шаги, даже если они объявлены до него. Сохранённый хвост содержит только полные символы и может оказаться пустым, если последний символ превышает лимит байтов. Два потока вывода могут уведомлять наблюдателей одновременно. Завершение шага ожидает оба потока и все их незавершённые обратные вызовы, даже если один поток закрывается раньше. Первая ошибка наблюдателя отклоняет запуск.

При завершении шага наблюдатель получает снимок. Изменения в нём не влияют на сохранённый вывод и проверку зависимостей. Если во время ожидания ответа наблюдателя `step-start` поступит отмена через контекст или параметры запуска, эта попытка не начнётся.

Строковые команды используют оболочку. Объект `Command` по умолчанию использует прямое выполнение, поэтому применяйте `{ command: process.execPath, args: ['script.mjs', userInput] }`, когда значения должны оставаться данными. Параметр `execute` позволяет передать существующий движок Xec хоста.

Если хост возвращает полный результат Core, текущая реализация проверяет код выхода и поля `ok`, `signal` и `aborted`. Шаг сохраняет сигнал завершения, даже если поток вывода закрылся раньше времени. Команда, сообщившая об отмене, не повторяется и не засчитывается как успешный шаг. Собственный `signal` объекта `Command` действует до запуска, во время выполнения и в паузах между попытками. Отмена через этот сигнал останавливает шаг. Независимые шаги по-прежнему могут выполняться.

Отмена прекращает приём новых шагов и ожидает завершения активных исполнителей. Шаги-функции должны кооперативно проверять `ctx.signal`; функцию JavaScript невозможно безопасно завершить принудительно внутри хост-процесса. Для скриптов, написанных пользователями, используйте API отдельного процесса, описанный ниже. Удалённая отмена посылает сигнал SSH-каналу; она не может гарантировать остановку удалённой задачи, которая ушла в демон или игнорирует сигналы. Проверьте её состояние перед повтором эффектов. Повторные попытки требуют идемпотентных шагов. Поле `cache` остаётся зарезервированным и не кэширует выполнение.

## Скрипты TypeScript в отдельном процессе {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` компилирует TypeScript через существующий загрузчик и возвращает команду для Xec без выполнения исходного кода в вызывающем процессе. Скрипты получают `$`, `$target`, `params`, `args`, `argv`, `__filename` и `__dirname`. `$` обращается к локальному хосту. При `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }` объект `$target` обращается к этому SSH-хосту, тогда как оркестрация скрипта и файловые операции JavaScript остаются локальными.

Исходный код хранится во временном приватном каталоге внутри `cwd`, что обеспечивает стандартное разрешение модулей проекта. Зависимости уже должны быть установлены. Всегда вызывайте `dispose()` после завершения команды, включая отмену; аварийное завершение хоста может оставить временный каталог для очистки администратором. Параметры и SSH-учётные данные передаются через stdin, а не через аргументы команды. Файл с учётными данными не создаётся. Это изоляция на уровне процесса, **а не песочница безопасности**: скрипт обладает правами запускающего пользователя ОС. Недоверенный код или код, написанный агентом, требует внешней песочницы и отдельно авторизованной границы выполнения.
