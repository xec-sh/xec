---
title: "Обробка помилок"
description: "Типи помилок, пояснення кодів виходу та класифікація збоїв"
slug: "/uk/docs/core/execution-engine/features/error-handling"
locale: "uk"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Обробка помилок {#error-handling}

Використовуйте завершені результати команд для рішень на основі кодів виходу та класифіковані
помилки для збоїв, що завадили отримати надійний результат. Повторний запуск операції — це
окреме рішення: втрачена відповідь не доводить, що віддалений побічний ефект не відбувся.

## Огляд {#overview}

Обробка помилок (`packages/core/src/core/error.ts`) надає:

- **Шаблон Result** для явної обробки помилок
- **Стабільну класифікацію збоїв** (`kind`) для програмного розгалуження, незалежно від формулювання повідомлення
- **Логіку автоматичних повторів** з експоненційною затримкою (backoff)
- **Збереження контексту помилки** між адаптерами
- **Стратегії плавної деградації** (graceful degradation)
- **Логування на основі подій** та відновлення

## Шаблон Result {#result-pattern}

### Базове використання {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Визначення типу Result {#result-type-definition}

Імпортуйте `ExecutionResult` із `@xec-sh/core`. Його поля `ok`, `exitCode`, `signal` та `cause` описують завершення. `stdout`, `stderr`, `stdall` і `buffer()` надають захоплений вивід. Метадані містять `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` та `container`. `throwIfFailed()` перетворює неуспішний завершений результат на `CommandError`.

У Xec 0.13.0 `.nothrow()` змінює лише обробку завершеного неуспішного результату.
Помилки розв'язання вхідних даних, автентифікації, запуску процесу, скасування та
невідомого результату залишаються відхиленнями (rejections), зокрема під час викликів
`.text()` і `.cache()`. Відхилені або невизначені спроби не кешуються як завершені
результати; завершені ненульові результати можуть кешуватися, коли `.nothrow()` вказано явно.
Адаптер може повідомити підтверджене завершення після скасування як результат із його
сигналом або свідченням `aborted`. Він має встановити цей термінальний стан, а не виводити
його з перехопленої помилки.

Опублікована версія 0.12.0 містить дефект, який може перетворювати такі збої на
синтетичний код виходу 1 під `.nothrow()`. Не вважайте це синтетичне значення доказом
віддаленого завершення або підставою для повтору; використовуйте шлях із викиданням винятків,
доки не перейдете на виправлений реліз.

## Класи помилок {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` та `MaxBufferExceededError` розширюють `ExecutionError`. Поле `code` ідентифікує тип помилки, `kind` класифікує збій, а `details` містить специфічний для адаптера контекст.

`RetryError` розширює `Error` і записує результати виконаних спроб. Використовуйте публічні класи для перевірок `instanceof`.

### Обробка конкретних помилок {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Чому стався збій {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

Можливі класифікації: `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` та `unknown`. Поле `recoverable` визначає збої з'єднання, для яких новий транспорт може спрацювати. Застосунки повинні окремо встановити, чи безпечно повторювати операцію.

## Логіка повторів {#retry-logic}

### Автоматичні повтори {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Вичерпання всіх спроб викидає `RetryError`, який містить `attempts`, `lastResult` та всі проміжні результати `results`:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

Ті самі параметри доступні у вигляді ланцюжкового методу, що застосовується до кожної команди,
запущеної через похідний рушій — корисно, коли не хочеться обгортати кожен виклик у
`retry(() => ...)` окремо:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Умовні повтори {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Цей приклад повторює лише перевірку стану (read-only health probe) для вибраних збоїв з'єднання curl. Транспортна помилка поза `CommandError` поширюється негайно.

### Затримка перед повтором {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` задає сталу затримку. `maxRetries` не враховує початкову спробу. Ті самі базові параметри доступні через `$.retry(options)`.

## Контекст помилки {#error-context}

### Зчитування контексту з результату або помилки {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Усе, що `ExecutionError` знає про збій, міститься в `.details` — його структура залежить від класу. `CommandError.details` містить `exitCode`, `signal`, `stdout`, `stderr`, `duration` та `callSite`; `ConnectionError.details` містить `host` та `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Додавання власного контексту {#adding-custom-context}

Немає вбудованого способу прикріпити довільний власний контекст (наприклад, назву розгортання чи версію сервісу) до викинутої помилки. Натомість використовуйте стандартний ланцюжок `cause`:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Відновлення після помилок {#error-recovery}

### Резервні ланцюжки {#fallback-chains}

Визначайте альтернативні цілі лише для операцій читання, узгодженість даних яких допускає підміну. Невдале розгортання або міграція потребують перевірки вихідної цілі. Зберігайте початкову помилку під час повідомлення про недоступність операції. Xec надає класифікацію збою, щоб застосунок міг ухвалити це рішення.

### Шаблон Circuit Breaker {#circuit-breaker-pattern}

Circuit breaker належить до сервісної політики коду, що викликає операцію. Явно визначте поріг збоїв, період охолодження (cooldown), перевірку відновлення лише для читання та спільний стан, коли робочому процесу це потрібно. Xec надає класифіковані збої та події виконання для такої політики. Його пул SSH-з'єднань керує повторним використанням транспорту незалежно.

## Обробка тайм-аутів {#timeout-handling}

### Тайм-аути команд {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` приймає тривалість і необов'язковий сигнал — окремого параметра пільгового періоду (grace period) для примусового завершення після того, як цей сигнал не зміг зупинити процес, немає.

Підтверджений локальний тайм-аут може спричинити `TimeoutError`. Після віддаленого відправлення дедлайн може натомість спричинити `ExecutionOutcomeUnknownError`, оскільки жодного підтвердження завершення не надійшло. Обробляйте і `timeout`, і `outcome-unknown` відповідно до їхніх свідчень; перевірка лише `timeout` пропускає невизначені віддалені операції. Сам по собі тайм-аут або закриття каналу не доводить віддаленого завершення.

### Каскадні тайм-аути {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Валідація та твердження {#validation-and-assertions}

### Валідація вхідних даних {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Перевіряйте операцію та її аргументи перед виконанням. Інтерполяція шаблонів екранує значення аргументів. Перевірка рядка команди на кілька заборонених підрядків не може гарантувати безпеку всієї програми оболонки.

### Твердження щодо виводу {#output-assertions}

На `ProcessPromise` немає вбудованого методу `.assert()` — перевіряйте результат безпосередньо:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Агрегація помилок {#error-aggregation}

### Паралельна обробка помилок {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Зведення помилок {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Логування та налагодження {#logging-and-debugging}

### Логування помилок {#error-logging}

Подія `command:complete` повідомляє про результати, повернені адаптером. Отже, завершений ненульовий вихід із `.nothrow()` потрапляє до цієї події. За політики викидання винятків за замовчуванням той самий вихід стає `CommandError` і потрапляє до `command:error` разом із транспортними помилками та помилками виконання. Узгоджуйте спостерігачів результатів і відхилень із політикою, яку використовує команда:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Телеметрія помилок {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Найкращі практики {#best-practices}

### Варто робити ✅ {#dos-}

Класифікуйте фактичний збій, зберігайте причину, обмежуйте повтори та дедлайни й перевіряйте стан після невідомого віддаленого результату. Розрізняйте помилки автентифікації, збої авторизації та завершені ненульові виходи в діагностиці.

### Не варто робити ❌ {#donts-}

Уникайте повторення побічних ефектів лише тому, що з'єднання є відновлюваним, приховування неуспішних результатів або зміни цілей після невизначеної мутації. Повідомляйте операцію та ціль разом із початковою помилкою.

## Деталі реалізації {#implementation-details}

Обробку помилок реалізовано в:
- `packages/core/src/types/result.ts` — визначення типу `ExecutionResult`
- `packages/core/src/core/result.ts` — реалізація `ExecutionResult`
- `packages/core/src/core/error.ts` — класи помилок та `explainExitCode`
- `packages/core/src/core/failure-kind.ts` — класифікація `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` — реалізація логіки повторів

## Дивіться також {#see-also}

- [API виконання](/uk/docs/core/execution-engine/api/execution-api)
- [Пулінг з'єднань](/uk/docs/core/execution-engine/features/connection-pooling)
- [Оптимізація продуктивності](/uk/docs/core/execution-engine/performance/optimization)
- [Посібник із налагодження](/uk/docs/guides/development/debugging)
