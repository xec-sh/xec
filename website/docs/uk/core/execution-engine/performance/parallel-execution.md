---
title: "Паралельне виконання"
description: "Одночасне виконання команд у кількох середовищах"
slug: "/uk/docs/core/execution-engine/performance/parallel-execution"
locale: "uk"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Паралельне виконання {#parallel-execution}

Виконуйте команди одночасно в кількох середовищах, максимізуючи пропускну здатність і скорочуючи загальний час виконання.

## Огляд {#overview}

Паралельне виконання (`packages/core/src/utils/parallel.ts`) забезпечує:

- **Одночасне виконання команд** у різних середовищах
- **Обмеження паралельності** для запобігання вичерпанню ресурсів
- **Агрегацію результатів** з обробкою помилок
- **Відстеження прогресу** для тривалих операцій

## Реальний API {#the-real-api}

`parallel(commands, options)` запускає відкладені (lazy) команди з обмеженням паралельності та повертає впорядковані `results`, `succeeded`, `failed` і витрачений час `duration`. Результат із сигналом завершення або ненульовим кодом виходу потрапляє до `failed`, навіть якщо ввімкнено `.nothrow()`. Відхилена команда потрапляє до `failed` як помилка.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` надає методи `all`, `settled`, `race`, `map`, `filter`, `some` і `every`. Функції зворотного виклику для map і filter повертають команду. `$.batch` приймає параметри `concurrency` та `onProgress`.

## Базове паралельне виконання {#basic-parallel-execution}

### Патерн Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` — це відкладений об'єкт (lazy thenable), який приймають стандартні комбінатори промісів. `Promise.all` відхиляється, щойно відхиляється один із вхідних промісів, тоді як інші команди можуть продовжувати виконання.

### Promise.allSettled для стійкості {#promiseallsettled-for-resilience}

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

Функції `parallel()` та `$.parallel.settled()`, показані вище, одразу дають такий самий поділ на succeeded і failed без кроку розпакування результатів `Promise.allSettled`.

## Керування паралельністю {#concurrency-control}

### Обмеження паралелізму {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` має бути додатним безпечним цілим числом або `Infinity`; некоректне обмеження відхиляється ще до виконання. `maxConcurrency` є синонімом. Той самий планувальник та обмеження застосовуються до `filter` і `some`; обидва методи чекають завершення вже запущеної роботи перед поверненням результату.

`timeout` — це граничний час виконання однієї команди в мілісекундах (`0` вимикає обмеження). Він поєднується з наявним сигналом скасування команди та навколишньою областю дії `within()`. Тримайте вхідні `ProcessPromise` відкладеними, щоб планувальник міг застосувати своє обмеження та дедлайн до запуску. Команда, явно запущена в іншому місці, уже сама керує власним часом виконання.

## Патерн Map-Reduce {#map-reduce-pattern}

### Паралельне відображення (Map) {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Згортання (Reduce) із паралелізмом {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Відстеження прогресу {#progress-tracking}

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

## Обробка помилок при паралельному виконанні {#error-handling-in-parallel}

### Обробка часткових збоїв {#partial-failure-handling}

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

### Швидка зупинка vs відмовостійкість {#fast-fail-vs-fail-safe}

За скінченної паралельності параметр `stopOnError: true` припиняє планування нових завдань після виявленого збою. Уже запущені команди завершуються. `stopOnError: false` є значенням за замовчуванням і збирає всі результати. Необмежена паралельність запускає всі команди ще до отримання результатів, тому використовуйте скінченний ліміт, коли важливо зупинити подальшу роботу.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Найкращі практики {#best-practices}

### Що робити ✅ {#dos-}

Тримайте команди відкладеними, доки планувальник обмежень не запустить їх. Обирайте ліміт відповідно до ресурсів цілі, зберігайте зв'язок між вхідними даними й результатом та повідомляйте про всі виявлені збої. Використовуйте залежності завдань для операцій, які потребують суворого порядку.

### Чого уникати ❌ {#donts-}

Уникайте запуску всіх команд до передачі їх у планувальник обмежень. Відхилений проміс не скасовує сусідні операції. Перевіряйте стан уже запущених змін перед повторним запуском пакета.

## Деталі реалізації {#implementation-details}

Паралельне виконання реалізовано в:
- `packages/core/src/utils/parallel.ts` — `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` — окремий експорт `parallel()`, прив'язаний до стандартного `$`
- `packages/core/src/utils/retry-adapter.ts` — окремий експорт `retry()` та `RetryError`

## Див. також {#see-also}

- [Оптимізація продуктивності](/uk/docs/core/execution-engine/performance/optimization)
- [Повторне використання з'єднань](/uk/docs/core/execution-engine/performance/connection-reuse)
- [Обробка помилок](/uk/docs/core/execution-engine/features/error-handling)
- [Композиція](/uk/docs/core/execution-engine/api/composition)
