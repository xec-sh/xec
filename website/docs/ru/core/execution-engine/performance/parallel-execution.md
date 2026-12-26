---
title: "Параллельное выполнение"
description: "Конкурентное выполнение команд в нескольких средах"
slug: "/ru/docs/core/execution-engine/performance/parallel-execution"
locale: "ru"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Параллельное выполнение {#parallel-execution}

Выполняйте команды конкурентно в нескольких средах, увеличивая пропускную способность и сокращая общее время выполнения.

## Обзор {#overview}

Параллельное выполнение (`packages/core/src/utils/parallel.ts`) предоставляет:

- **Конкурентное выполнение команд** в различных средах
- **Ограничение параллелизма** для предотвращения исчерпания ресурсов
- **Агрегацию результатов** с обработкой ошибок
- **Отслеживание прогресса** для длительных операций

## Реальный API {#the-real-api}

Функция `parallel(commands, options)` запускает ленивые команды с ограничением параллелизма и возвращает упорядоченные поля `results`, `succeeded`, `failed` и затраченное время `duration`. Результат, завершившийся по сигналу или с ненулевым кодом возврата, попадает в `failed`, даже если включён `.nothrow()`. Отклонённая команда попадает в `failed` как ошибка.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` предоставляет методы `all`, `settled`, `race`, `map`, `filter`, `some` и `every`. Колбэки `map` и `filter` возвращают команду. `$.batch` принимает параметры `concurrency` и `onProgress`.

## Базовое параллельное выполнение {#basic-parallel-execution}

### Паттерн Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` — это ленивый thenable-объект, совместимый со стандартными комбинаторами промисов. `Promise.all` отклоняется при сбое любого входного промиса, при этом остальные команды могут продолжать выполняться.

### Promise.allSettled для отказоустойчивости {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

Описанные выше `parallel()` и `$.parallel.settled()` дают точно такое же разделение на успешные и неуспешные результаты без ручного разворачивания `Promise.allSettled`.

## Управление параллелизмом {#concurrency-control}

### Ограничение степени параллелизма {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` должен быть положительным безопасным целым числом или `Infinity`; при недопустимом лимите вызов отклоняется ещё до начала выполнения. `maxConcurrency` является псевдонимом. Тот же планировщик и лимит применяются к `filter` и `some`; оба метода дожидаются завершения уже запущенной работы перед возвратом результата.

`timeout` задаёт лимит времени на одну команду в миллисекундах (`0` отключает ограничение). Он комбинируется с уже существующим сигналом отмены команды и окружающей областью `within()`. Оставляйте входные `ProcessPromise` ленивыми, чтобы планировщик мог применить лимит параллелизма и таймаут до запуска. Команда, явно запущенная в другом месте, уже сама управляет временем своего выполнения.

## Паттерн Map-Reduce {#map-reduce-pattern}

### Параллельный Map {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce с параллелизмом {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Отслеживание прогресса {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Обработка ошибок при параллельном выполнении {#error-handling-in-parallel}

### Обработка частичных сбоев {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Быстрый отказ и отказоустойчивость {#fast-fail-vs-fail-safe}

При конечном лимите параллелизма `stopOnError: true` прекращает планирование новых задач после первого зафиксированного сбоя. Уже запущенные команды при этом завершаются. Значение по умолчанию — `stopOnError: false`, при котором собираются все результаты. Без ограничений параллелизма все команды отправляются на выполнение ещё до получения первых результатов, поэтому задавайте конечный лимит, если остановка дальнейшей работы критична.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Лучшие практики {#best-practices}

### Что стоит делать ✅ {#dos-}

Оставляйте команды ленивыми до тех пор, пока их не запустит ограничитель. Выбирайте лимит с учётом ресурсов целевых систем, сохраняйте соответствие между входными элементами и результатами и отчитывайтесь обо всех зафиксированных сбоях. Для операций, требующих строгого порядка, используйте зависимости задач.

### Чего следует избегать ❌ {#donts-}

Не запускайте все команды заранее до передачи их в ограничитель. Отклонённый промис не отменяет соседние операции. Перед повторным запуском пакета проверяйте состояние тех мутаций, которые уже успели стартовать.

## Детали реализации {#implementation-details}

Параллельное выполнение реализовано в:
- `packages/core/src/utils/parallel.ts` — `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` — самостоятельный экспорт `parallel()`, привязанный к `$` по умолчанию
- `packages/core/src/utils/retry-adapter.ts` — самостоятельный экспорт `retry()` и `RetryError`

## См. также {#see-also}

- [Оптимизация производительности](/ru/docs/core/execution-engine/performance/optimization)
- [Повторное использование соединений](/ru/docs/core/execution-engine/performance/connection-reuse)
- [Обработка ошибок](/ru/docs/core/execution-engine/features/error-handling)
- [Композиция](/ru/docs/core/execution-engine/api/composition)
