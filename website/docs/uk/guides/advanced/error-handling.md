---
sidebar_position: 2
title: "Обробка помилок"
description: "Класифікація збоїв команд, збереження результатів і перевірка відновлення"
slug: "/uk/docs/guides/advanced/error-handling"
locale: "uk"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Обробка помилок {#error-handling}

## Проблема {#problem}

Команда може завершитися збоєм ще до запуску, повернути ненульовий код виходу, перевищити час очікування або втратити з'єднання вже після зміни віддаленого стану. Фіксуйте спостережений результат і дозволяйте застосунку вирішувати, які операції можна безпечно повторити.

Діагностика CLI зберігає вкладені пояснення `Error.cause` і паралельні збої з `AggregateError`. Текстове виведення показує їх без необхідності вмикати детальний режим; JSON і YAML містять масив `causes`. Обидва формати використовують однакове маскування облікових даних. Циклічні посилання дедуплікуються; у разі пропуску подальших записів явно повідомляється про обмеження в 32 причини.

## Передумови {#prerequisites}

- Xec CLI та його публічні пакети
- JavaScript-проміси та `async`/`await`
- Специфічні для застосунку перевірка працездатності та процедура відновлення для розгортань

## Рішення {#solution}

### Крок 1: Базова обробка помилок {#step-1-basic-error-handling}

За замовчуванням Xec відхиляє команди з ненульовим кодом виходу. `CommandError` надає результат невдалої команди. `ExecutionError.kind` також класифікує транспортні збої та збої життєвого циклу.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Для очікуваного ненульового коду виходу перевіряйте результат явно. `.nothrow()` все одно дозволяє транспортним помилкам відхиляти проміс.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Крок 2: Контекст і збагачення помилки {#step-2-error-context-and-enrichment}

Додавайте вихідну помилку як `cause`. Обмежуйте структурований контекст лише тими полями, які потрібні оператору, як-от ідентифікатор операції та цілі.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

Причина зберігає тип помилки Xec і класифікований результат. Уникайте серіалізації всієї конфігурації або середовища, адже вони можуть містити облікові дані.

### Крок 3: Обробка помилок віддаленого виконання {#step-3-remote-execution-error-handling}

Використовуйте власний таймаут команди та спільний помічник `parallel`. Результати зберігають порядок вхідних даних, включно з помилками, повернутими до завершення команди.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Збій типу `outcome-unknown` вимагає зчитати довговічний стан віддаленого застосунку перед повторним виконанням мутації. Сама по собі помилка з'єднання не дає змоги встановити, чи відбулася віддалена операція.

### Крок 4: Транзакційне відновлення після помилок {#step-4-transaction-style-error-recovery}

Використовуйте механізм транзакцій бази даних для операцій, що його підтримують. Наведені файли міграції PostgreSQL повинні містити SQL, сумісний із транзакціями. `ON_ERROR_STOP` призводить до збою команди в разі SQL-помилки, а `--single-transaction` об'єднує обидва файли в одну транзакцію.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Міжсервісні операції потребують явного відновлення. Визначте попередню версію, процедуру її відновлення та крок перевірки в контракті розгортання застосунку. Зберігайте помилки як від спроби операції, так і від відновлення. Ця обгортка приймає відповідні процедури від сторони, що викликає.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Використовуйте цю обгортку лише тоді, коли застосунок може визначити результат невдалої операції та підтримує оголошене відновлення. Зберігайте довговічний запис про розгортання та будь-які резервні копії, необхідні для цієї процедури. Для багатоцільових стратегій використовуйте спільний API розгортання. [Операції розгортання](../../ops/deploy.md)

### Крок 5: Агрегація помилок і звітування {#step-5-error-aggregation-and-reporting}

Рушій уже випромінює структуровані події команд. Підпишіться один раз і передавайте лише ті поля, які потрібні вашому бекенду журналювання.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Найкращі практики {#best-practices}

- Очікуйте завершення кожної операції та її очищення перед завершенням скрипту.
- Використовуйте коди виходу, сигнали та `FailureKind` під час вибору способу відновлення.
- Повторюйте команди лише для читання або ідемпотентні команди з обмеженою політикою повторів.
- Перевіряйте відновлений стан перед тим, як зафіксувати відновлення як завершене.
- Не додавайте секрети до полів контексту та використовуйте спільну межу маскування.

## Поширені помилки {#common-pitfalls}

Рядок команди, що зберігається у змінній, має передаватися в `$.exec(command)`. Тегована інтерполяція представляє аргумент. За можливості формуйте динамічні команди з довіреного виконуваного файлу та окремих аргументів.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Усунення несправностей {#troubleshooting}

### Проблема: Повтор того, що вже сказано в помилці {#issue-restating-what-the-error-already-says}

Повідомлення про помилку вже містить інформацію про збій команди та місце виклику. Перевіряйте окремі поля для ухвалення рішень і виводьте повідомлення для діагностики.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Проблема: Саморобна конкурентність для простого розгалуження {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` обмежує конкурентність і збирає результати успішного виконання та помилки.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Проблема: Помилки без контексту {#issue-errors-without-context}

Перехоплюйте помилки в очікуваній точці входу. Відхилена операція верхнього рівня має завершуватися з кодом помилки після очікуваного очищення.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Проблема: Втрачені деталі помилки {#issue-lost-error-details}

Використовуйте стандартне поле cause, коли додаєте повідомлення на рівні операції.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Проблема: Обробка таймаутів {#issue-timeout-handling}

Прив'язуйте обмеження часу до самої команди, щоб адаптер відповідав за її завершення та підтвердження. Таймаут у непов'язаному промісі залишає процес працювати.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Проблема: Витоки ресурсів {#issue-resource-leaks}

Звільняйте належний вам рушій у блоці `finally`. Закривайте ресурси, отримані з API його цілей, наприклад тунелі, у тій самій області видимості, де вони були створені.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Пов'язані посібники {#related-guides}

- [Налагодження](../development/debugging.md)
- [Тестування](../automation/testing.md)
- [Безпека](./security.md)
