---
title: "Шаблони ланцюжкових викликів"
description: "Компонуйте параметри виконання, конвеєри та перетворення результатів за допомогою публічних API Xec"
slug: "/uk/docs/scripting/patterns/chaining"
locale: "uk"
canonicalId: "scripting/patterns/chaining"
canonicalSha256: "6c9c56e2267498e4"
---

# Шаблони ланцюжкових викликів методів {#method-chaining-patterns}

Налаштуйте команду перед її запуском, дочекайтеся її результату, а потім перетворіть цей результат. Спільні рушії переносять параметри за замовчуванням між командами. `Pipeline` та `Workflow` описують залежності між кроками.

## Базові ланцюжкові виклики методів {#basic-method-chaining}

### Методи ланцюжка ProcessPromise {#processpromise-chain-methods}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`pnpm test`
  .cwd('./app')
  .env({ CI: 'true' })
  .timeout('2m')
  .quiet();
console.log(result.exitCode);
```

Кожна команда виконується один раз. Повторне очікування того самого `ProcessPromise` спостерігає за тим самим виконанням. Застосовуйте модифікатори перед очікуванням, читанням `.spawned` або передаванням результату в `.pipe()`.

### Умовне з'єднання в ланцюжок {#conditional-chaining}

```typescript
import { $ } from '@xec-sh/core';

const command = $`pnpm test`.timeout(process.env.CI ? '5m' : '2m');
if (process.env.CI) command.env({ CI: 'true' });
await command;
```

## Ланцюжки шаблону Builder {#builder-pattern-chains}

### Конструктор команд {#command-builder}

Рушій, налаштований за допомогою `.cd()`, `.env()` та `.timeout()`, надає багаторазові значення за замовчуванням. Модифікатори на рівні команди можуть перевизначати їх.

```typescript
import { $ } from '@xec-sh/core';

const app = $.cd('./app').env({ NODE_ENV: 'test' }).timeout('2m');
await app`pnpm lint`;
await app`pnpm test`.timeout('5m');
```

### Конструктор конвеєра {#pipeline-builder}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('test', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'test'] })
  .run({}, { concurrency: 2 });

if (!result.success) throw new Error('Verification failed');
```

`Pipeline` перевіряє залежності перед виконанням. Його результат містить невдалі, пропущені та скасовані кроки. Викликач повинен перевіряти `success`, ухвалюючи рішення про продовження.

## Функціональні ланцюжки {#functional-chaining}

### Композиція функції Pipe {#pipe-function-composition}

Перетворюйте завершене виведення звичайними типізованими функціями.

```typescript
import { $ } from '@xec-sh/core';

const branches = (await $`git branch --format=${'%(refname:short)'}`.lines())
  .map(branch => branch.trim())
  .filter(Boolean)
  .sort();
console.log(branches);
```

### Обгортка з підтримкою ланцюжкових викликів {#chainable-wrapper}

Використовуйте публічний рушій, щоб один раз прив'язати каталог застосунку. Невелика доменна функція може повертати його `ProcessPromise`, зберігаючи `.timeout()`, `.signal()` і `.nothrow()` для викликачів.

```typescript
import { $ } from '@xec-sh/core';

function checkProject(directory: string) {
  return $.cd(directory)`pnpm typecheck`;
}
await checkProject('./app').timeout('2m');
```

## Складні шаблони ланцюжків {#complex-chain-patterns}

### Розгалужені ланцюжки {#branching-chains}

```typescript
import { $ } from '@xec-sh/core';

const branch = await $`git branch --show-current`.text();
if (branch.trim() === 'main') {
  await $`pnpm test`;
} else {
  await $`pnpm typecheck`;
}
```

### Маршрутизатор ланцюжків {#chain-router}

Перевіряйте зовнішній вибір за списком команд, які дозволяє ваш застосунок. Зберігайте текст скрипта у власності застосунку.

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

## Асинхронні шаблони ланцюжків {#async-chain-patterns}

### Послідовний ланцюжок {#sequential-chain}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

Поведінка команди за замовчуванням викидає помилку при невдалому завершенні. Таким чином, збій встановлення запобігає виконанню наступного виразу.

### Паралельний ланцюжок {#parallel-chain}

Передавайте описи команд планувальнику, щоб він контролював момент запуску кожної команди.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(
  ['pnpm typecheck', 'pnpm lint', 'pnpm test'],
  { maxConcurrent: 2, timeout: 300_000 },
);
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

Проміс, який уже запущено, споживає ресурси ще до того, як його отримає планувальник. Передавайте рядки або об'єкти `Command`, коли обмеження конкурентності має керувати запуском.

## Ланцюжки перетворень {#transformation-chains}

### Ланцюжок перетворення результатів {#result-transformer-chain}

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git status --porcelain`.quiet();
const paths = result.stdout.split(/\r?\n/).filter(Boolean).map(line => line.slice(3));
console.log({ changedFiles: paths.length, paths });
```

`ProcessPromise.pipe()` перетворює буферизоване виведення команди після її завершення. Живе виведення використовує `.stdout()`, `.stderr()` або асинхронний ітератор рядків. Див. [обробку потоків](./streaming.md).

## Повний приклад ланцюжкового виклику {#complete-chaining-example}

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
