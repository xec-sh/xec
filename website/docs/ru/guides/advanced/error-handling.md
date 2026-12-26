---
sidebar_position: 2
title: "Обработка ошибок"
description: "Классификация сбоев команд, сохранение результатов и проверка восстановления"
slug: "/ru/docs/guides/advanced/error-handling"
locale: "ru"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Обработка ошибок {#error-handling}

## Проблема {#problem}

Команда может завершиться сбоем ещё до запуска, выйти с кодом ошибки,
превысить тайм-аут или потерять соединение уже после изменения удалённого
состояния. Фиксируйте наблюдаемый результат и позволяйте приложению решать,
какие операции можно безопасно повторить.

Диагностика CLI сохраняет вложенные пояснения `Error.cause` и параллельные
сбои из `AggregateError`. Текстовый вывод показывает их без необходимости
включать подробный режим; форматы JSON и YAML включают массив `causes`. Оба
формата используют одинаковое маскирование учётных данных. Циклические ссылки
устраняются; при пропуске последующих записей явно сообщается о лимите в 32
причины.

## Предварительные требования {#prerequisites}

- Xec CLI и его публичные пакеты
- Промисы JavaScript и `async`/`await`
- Специфичная для приложения проверка работоспособности и процедура
  восстановления при развёртывании

## Решение {#solution}

### Шаг 1: Базовая обработка ошибок {#step-1-basic-error-handling}

По умолчанию Xec отклоняет ненулевые коды выхода. `CommandError` предоставляет
доступ к результату завершившейся сбоем команды. `ExecutionError.kind` также
классифицирует сбои транспорта и жизненного цикла.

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

Если ненулевой код выхода ожидаем, проверяйте результат явно. `.nothrow()`
по-прежнему позволяет транспортным сбоям вызывать отклонение промиса.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Шаг 2: Контекст и обогащение ошибок {#step-2-error-context-and-enrichment}

Прикрепляйте исходную ошибку в поле `cause`. Ограничивайте структурированный
контекст только полями, необходимыми оператору, такими как идентификатор
операции и цели.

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

Поле `cause` сохраняет тип ошибки Xec и классифицированный результат.
Избегайте сериализации всей конфигурации или окружения, так как они могут
содержать учётные данные.

### Шаг 3: Обработка ошибок при удалённом выполнении {#step-3-remote-execution-error-handling}

Используйте собственный тайм-аут команды и общий вспомогательный метод
`parallel`. Результаты сохраняют исходный порядок, включая ошибки,
возвращённые до того, как команда смогла завершиться.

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

Сбой с типом `outcome-unknown` требует чтения долговременного состояния
удалённого приложения перед повторной попыткой мутации. Сама по себе ошибка
соединения не позволяет установить, возымела ли удалённая операция действие.

### Шаг 4: Восстановление после ошибок в транзакционном стиле {#step-4-transaction-style-error-recovery}

Для операций, поддерживающих транзакции базы данных, используйте её
встроенный транзакционный механизм. Следующие файлы миграций PostgreSQL должны
содержать совместимый с транзакциями SQL. Параметр `ON_ERROR_STOP` заставляет
команду завершиться с ошибкой при сбое SQL, а `--single-transaction` выполняет
оба файла в одной транзакции.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Межсервисные операции требуют явного восстановления. Определите предыдущую
версию, процедуру её возврата и шаг проверки в контракте развёртывания
приложения. Сохраняйте сбои как от самой операции, так и от процедуры
восстановления. Эта обёртка принимает соответствующие процедуры от вызывающей
стороны.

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

Используйте эту обёртку только тогда, когда приложение может определить исход
неудавшейся операции и поддерживает объявленное восстановление. Сохраняйте
долговременную запись о развёртывании и все резервные копии, требуемые этой
процедурой. Для многоцелевых стратегий используйте общий API развёртывания.
[Операции развёртывания](../../ops/deploy.md)

### Шаг 5: Агрегация и отчётность об ошибках {#step-5-error-aggregation-and-reporting}

Движок уже порождает структурированные события команд. Подпишитесь один раз
и пересылайте только те поля, которые нужны вашей системе логирования.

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

## Лучшие практики {#best-practices}

- Ожидайте завершения каждой операции и её очистки до завершения скрипта.
- Используйте коды выхода, сигналы и `FailureKind` при выборе стратегии
  восстановления.
- Повторяйте только команды чтения или идемпотентные команды в рамках
  ограниченной политики повторов.
- Проверяйте восстановленное состояние перед тем, как зафиксировать завершение
  восстановления.
- Не помещайте секреты в поля контекста и используйте общую границу
  маскирования.

## Типичные ошибки {#common-pitfalls}

Строка команды, хранящаяся в переменной, должна передаваться в
`$.exec(command)`. Теговая интерполяция представляет собой аргумент.
Формируйте динамические команды из доверенного исполняемого файла и
разделяйте аргументы везде, где это возможно.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Устранение неполадок {#troubleshooting}

### Проблема: Повтор того, что уже указано в ошибке {#issue-restating-what-the-error-already-says}

Сообщение об ошибке уже содержит информацию о сбое команды и месте вызова.
Анализируйте отдельные поля для принятия решений и выводите сообщение для
диагностики.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Проблема: Самописная конкурентность для простого разветвления {#issue-hand-rolled-concurrency-for-simple-fan-out}

Функция `parallel()` ограничивает параллелизм и собирает успешные и неудачные
результаты.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Проблема: Ошибки без контекста {#issue-errors-without-context}

Перехватывайте ошибки в ожидаемой точке входа. Отклонённая операция верхнего
уровня должна завершать процесс с ненулевым кодом выхода после ожидаемой
очистки ресурсов.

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

### Проблема: Потеря деталей ошибки {#issue-lost-error-details}

Используйте стандартное поле `cause` при добавлении сообщения уровня
операции.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Проблема: Обработка тайм-аутов {#issue-timeout-handling}

Привязывайте ограничение по времени к самой команде, чтобы адаптер управлял
завершением процесса и его подтверждением. Тайм-аут в несвязанном промисе
оставляет процесс работать.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Проблема: Утечки ресурсов {#issue-resource-leaks}

Освобождайте принадлежащий вам движок в блоке `finally`. Закрывайте ресурсы,
полученные через API цели, например туннели, в той области видимости, где они
были созданы.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Связанные руководства {#related-guides}

- [Отладка](../development/debugging.md)
- [Тестирование](../automation/testing.md)
- [Безопасность](./security.md)
