---
title: "Шаблони обробки помилок"
description: "Шаблони обробки помилок для продакшн-скриптів"
slug: "/uk/docs/scripting/patterns/error-handling"
locale: "uk"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Шаблони обробки помилок {#error-handling-patterns}

Надійна обробка помилок є критично важливою для продакшн-скриптів. Цей посібник охоплює комплексні шаблони обробки помилок для скриптів Xec — від базового `try-catch` до просунутих стратегій відновлення.

## Базова обробка помилок {#basic-error-handling}

### Шаблон Try-Catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Команди без викидання винятків {#non-throwing-commands}

Використовуйте `.nothrow()`, щоб запобігти виняткам і обробляти помилки вручну:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` дорівнює `true` лише тоді, коли команда завершилася з нульовим кодом і не була вбита сигналом; коли воно `false`, `result.cause` надає коротку причину (`exitCode: 1` або `signal: SIGTERM`).

## Шаблони відновлення після помилок {#error-recovery-patterns}

### Повторні спроби з експоненційною затримкою {#retry-with-exponential-backoff}

Створюйте нову команду всередині кожної спроби. Повторюйте операції, ефекти яких можна безпечно відтворити повторно.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Збій транспорту після мутації може залишити невідомий результат. Перевірте підсумковий стан, перш ніж повторювати цю мутацію.

### Шаблон запобіжника (Circuit Breaker) {#circuit-breaker-pattern}

Довгоживучий ініціатор виклику може припинити приймати нову роботу після повторюваних збоїв і перевіряти відновлення після періоду охолодження. Зберігайте цей стан у сервісі-власнику та фіксуйте уражену ціль. Xec забезпечує виконання та скасування для прийнятих команд. Короткоживучий скрипт може зупинитися на першій невиконаній передумові.

### Стратегія резервного переходу (Fallback) {#fallback-strategy}

Альтернативна кінцева точка повинна задовольняти той самий контракт читання. Зберігайте обидві причини помилки, якщо жодне джерело не завершилося успішно.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Структуровані типи помилок {#structured-error-types}

### Власні класи помилок {#custom-error-classes}

Додавайте доменний контекст, зберігаючи вихідну причину.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Контекст помилки та журналювання {#error-context-and-logging}

### Контекстне обгортання помилок {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Структуроване журналювання {#structured-logging}

Використовуйте спільний санітизатор під час запису помилок у діагностику.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Плавна деградація {#graceful-degradation}

### Прапорці можливостей {#feature-flags}

Перевіряйте необов'язкові передумови перед відправленням. Фіксуйте навмисно пропущені можливості в результаті. Обов'язкова передумова має призводити до збою операції.

### Обробка часткового успіху {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Очищення та керування ресурсами {#cleanup-and-resource-management}

### Блоки Finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Пул ресурсів із відновленням після помилок {#resource-pool-with-error-recovery}

SSH-адаптер володіє своїм пулом з'єднань. Повторно використовуйте рушій і стабільні параметри цілі, а потім очікуйте утилізацію при завершенні застосунку-власника. Результат команди — це дані виконання, і він не містить методу звільнення ресурсів.

## Агрегація помилок {#error-aggregation}

### Збирання кількох помилок {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Повний приклад обробки помилок {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
