---
title: "Паттерны цепочек вызовов"
description: "Компоновка параметров выполнения, конвейеров и преобразований результата с помощью публичных API Xec"
slug: "/ru/docs/scripting/patterns/chaining"
locale: "ru"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Паттерны цепочек методов {#method-chaining-patterns}

Настраивайте команду до её запуска, дожидайтесь результата через `await`, а затем преобразуйте его. Общие движки переносят значения по умолчанию между командами. `Pipeline` и `Workflow` описывают зависимости между шагами.

## Базовые цепочки методов {#basic-method-chaining}

### Методы цепочки ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Каждая команда выполняется один раз. Повторное ожидание одного и того же `ProcessPromise` наблюдает то же самое выполнение. Применяйте модификаторы до `await`, чтения `.spawned` или передачи результата через `pipe`.

### Условные цепочки {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Цепочки паттерна «Строитель» {#builder-pattern-chains}

### Построитель команд {#command-builder}

Движок, настроенный через `.cd()`, `.env()` и `.timeout()`, предоставляет переиспользуемые значения по умолчанию. Модификаторы на уровне отдельной команды могут их переопределять.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Построитель конвейеров {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

`Pipeline` проверяет зависимости перед выполнением. Его результат включает упавшие, пропущенные и отменённые шаги. Вызывающий код обязан проверять `success` при решении о продолжении.

## Функциональные цепочки {#functional-chaining}

### Композиция функций Pipe {#pipe-function-composition}

Преобразуйте завершённый вывод с помощью обычных типизированных функций.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Обёртка с поддержкой цепочек {#chainable-wrapper}

Используйте публичный движок, чтобы один раз привязать директорию приложения. Небольшая доменная функция может возвращать его `ProcessPromise`, сохраняя для вызывающего кода `.timeout()`, `.signal()` и `.nothrow()`.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Сложные паттерны цепочек {#complex-chain-patterns}

### Ветвящиеся цепочки {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Маршрутизатор цепочек {#chain-router}

Проверяйте внешний выбор по списку команд, разрешённых вашим приложением. Держите текст скриптов во владении приложения.

```typescript
import { $ } from '@xec-sh/core';

const commands = new Map([
  ['test', 'pnpm test'],
  ['build', 'pnpm build'],
]);
const command = commands.get(process.argv[2] ?? 'test');
if (!command) throw new Error('Choose test or build');
await $.exec(command).timeout('5m');
```

## Асинхронные паттерны цепочек {#async-chain-patterns}

### Последовательная цепочка {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Поведение команды по умолчанию выбрасывает исключение при сбое выхода. Поэтому неудачная установка предотвращает выполнение следующего оператора.

### Параллельная цепочка {#parallel-chain}

Передавайте описания команд в планировщик, чтобы он сам управлял моментом запуска каждой команды.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Уже запущенный промис потребляет ресурсы ещё до того, как его получит планировщик. Передавайте строки или объекты `Command`, когда запуском должно управлять ограничение параллелизма.

## Цепочки преобразований {#transformation-chains}

### Цепочка преобразования результата {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` преобразует буферизованный вывод команды после завершения. Для обработки вывода в реальном времени используются `.stdout()`, `.stderr()` или асинхронный построчный итератор. См. [потоковую обработку](./streaming.md).

## Полный пример цепочек {#complete-chaining-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('package')
  .env({ CI: 'true' })
  .step('install', { run: 'pnpm install --frozen-lockfile', timeout: 180_000 })
  .step('types', { run: 'pnpm typecheck', dependsOn: ['install'], timeout: 120_000 })
  .step('test', { run: 'pnpm test', dependsOn: ['install'], timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'], timeout: 180_000 })
  .run({}, {
    concurrency: 2,
    onEvent(event) {
      if (event.type === 'step-complete') console.log(event.step, event.result.success);
    },
  });

if (!result.success) process.exitCode = 1;
```
