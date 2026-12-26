---
title: "Обработка ошибок"
description: "Типы ошибок, расшифровка кодов завершения и классификация сбоев"
slug: "/ru/docs/core/execution-engine/features/error-handling"
locale: "ru"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Обработка ошибок {#error-handling}

Для решений, зависящих от кода завершения, опирайтесь на завершённый результат команды, а для сбоев, помешавших получить достоверный результат, — на классифицированные ошибки. Повторная попытка — это отдельное решение: потеря ответа не доказывает, что операция не выполнилась на удалённой стороне.

## Обзор {#overview}

Система обработки ошибок (`packages/core/src/core/error.ts`) предоставляет:

- **Паттерн Result** для явной обработки ошибок;
- **Стабильную классификацию сбоев** (`kind`) для программного ветвления независимо от формулировок сообщений;
- **Автоматические повторные попытки** с экспоненциальной задержкой;
- **Сохранение контекста ошибок** во всех адаптерах;
- **Стратегии плавной деградации** (graceful degradation);
- **Событийное логирование** и восстановление.

## Паттерн Result {#result-pattern}

### Базовое использование {#basic-usage}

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

### Определение типа результата {#result-type-definition}

Импортируйте `ExecutionResult` из `@xec-sh/core`. Поля `ok`, `exitCode`, `signal` и `cause` описывают завершение процесса. Свойства `stdout`, `stderr`, `stdall` и метод `buffer()` предоставляют захваченный вывод. Метаданные включают `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` и `container`. Метод `throwIfFailed()` преобразует неуспешный завершённый результат в исключение `CommandError`.

В Xec 0.13.0 модификатор `.nothrow()` меняет только обработку завершённого неуспешного результата. Ошибки разрешения входных параметров, аутентификации, запуска процесса, отмены и неизвестного исхода по-прежнему отклоняют промис, в том числе при вызове `.text()` и `.cache()`. Отклонённые или неопределённые попытки не кэшируются как завершённые результаты; завершённые результаты с ненулевым кодом могут кэшироваться при явном использовании `.nothrow()`. Адаптер может вернуть подтверждённое завершение после отмены в виде результата с указанием сигнала или признака `aborted` — это терминальное состояние должно быть достоверно установлено, а не выведено из перехваченной ошибки.

В опубликованной версии 0.12.0 присутствует дефект, из-за которого подобные сбои при использовании `.nothrow()` могут преобразовываться в синтетический код завершения `1`. Не воспринимайте такое синтетическое значение как доказательство завершения на удалённой стороне или как основание для повтора; используйте режим с выбросом исключений до перехода на исправленный релиз.

## Классы ошибок {#error-classes}

Классы `CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` и `MaxBufferExceededError` наследуются от `ExecutionError`. Свойство `code` определяет тип ошибки, `kind` классифицирует сбой, а `details` содержит специфичный для адаптера контекст.

Класс `RetryError` наследуется от `Error` и сохраняет результаты всех предпринятых попыток. Для проверок через `instanceof` используйте публичные классы.

### Обработка конкретных ошибок {#handling-specific-errors}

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

### Причина сбоя {#why-a-failure-failed}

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

Возможные классы сбоев (`FailureKind`): `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` и `unknown`. Признак `recoverable` отмечает ошибки соединения, при которых новый транспорт может сработать. Приложение должно самостоятельно убедиться, что повторное выполнение операции безопасно.

## Логика повторных попыток {#retry-logic}

### Автоматические повторы {#automatic-retries}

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

Если все попытки исчерпаны, выбрасывается `RetryError`, содержащее поля `attempts`, `lastResult` и массив всех промежуточных результатов `results`:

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

Те же параметры доступны и в виде метода цепочки, применяемого ко всем командам производного движка — это удобно, когда не хочется оборачивать каждый вызов в `retry(() => ...)` вручную:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Условные повторы {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Этот пример повторяет безопасную проверку доступности (read-only health probe) при выбранных ошибках соединения `curl`. Транспортная ошибка, не являющаяся `CommandError`, пробрасывается немедленно.

### Задержка перед повтором (Backoff) {#backoff}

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

Значение `backoffMultiplier: 1` задаёт постоянную задержку. Параметр `maxRetries` не включает первоначальную попытку. Те же базовые опции доступны через `$.retry(options)`.

## Контекст ошибки {#error-context}

### Чтение контекста из результата или ошибки {#reading-context-from-a-result-or-error}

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

Всё, что `ExecutionError` знает о сбое, находится в `.details` — структура этого поля зависит от класса ошибки. `CommandError.details` содержит `exitCode`, `signal`, `stdout`, `stderr`, `duration` и `callSite`; `ConnectionError.details` содержит `host` и `originalError`.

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

### Добавление пользовательского контекста {#adding-custom-context}

Встроенного способа прикрепить произвольный пользовательский контекст (например, имя деплоя или версию сервиса) к выбрасываемой ошибке нет. Используйте вместо этого стандартную цепочку `cause`:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Восстановление после ошибок {#error-recovery}

### Резервные цепочки (Fallback) {#fallback-chains}

Определяйте резервные цели только для операций чтения, чья согласованность данных допускает подмену. Сбой развёртывания или миграции требует проверки исходной цели. При сообщении о недоступности операции сохраняйте исходную ошибку. Xec предоставляет классификацию сбоя, чтобы приложение могло принять это решение.

### Шаблон «Автоматический выключатель» (Circuit Breaker) {#circuit-breaker-pattern}

Автоматический выключатель относится к сервисной политике вызывающего кода. Когда рабочему процессу требуется такой механизм, явно задайте порог сбоев, период охлаждения (cooldown), read-only проверку восстановления и разделяемое состояние. Xec предоставляет для этой политики классифицированные сбои и события выполнения, а пул SSH-соединений управляет переиспользованием транспорта независимо.

## Обработка таймаутов {#timeout-handling}

### Таймауты команд {#command-timeouts}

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

Метод `.timeout()` принимает длительность и необязательный сигнал — отдельной опции льготного периода (grace period) для принудительного завершения процесса после неудачи этого сигнала нет.

Подтверждённый локальный таймаут может породить `TimeoutError`. После удалённой отправки команды истечение дедлайна может вместо этого привести к `ExecutionOutcomeUnknownError`, поскольку подтверждение завершения получено не было. Обрабатывайте оба вида (`timeout` и `outcome-unknown`) согласно имеющимся данным: проверка только `timeout` приведёт к пропуску удалённых операций с неизвестным исходом. Сам по себе таймаут или закрытие канала не доказывают, что удалённый процесс завершился.

### Каскадные таймауты {#cascading-timeouts}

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

## Валидация и проверки {#validation-and-assertions}

### Проверка входных данных {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Проверяйте допустимость операции и её аргументов до запуска. Интерполяция в теговом шаблоне экранирует значения аргументов, но поиск нескольких запрещённых подстрок в строке команды не гарантирует безопасность всей программы оболочки.

### Проверка вывода {#output-assertions}

У `ProcessPromise` нет встроенного метода `.assert()` — проверяйте результат напрямую:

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

## Агрегация ошибок {#error-aggregation}

### Параллельная обработка ошибок {#parallel-error-handling}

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

### Сводки по ошибкам {#error-summaries}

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

## Логирование и отладка {#logging-and-debugging}

### Логирование ошибок {#error-logging}

Событие `command:complete` передаёт результаты, возвращённые адаптером. Поэтому завершение с ненулевым кодом при использовании `.nothrow()` попадает именно в это событие. При политике выброса исключений по умолчанию тот же код завершения превращается в `CommandError` и попадает в `command:error` наряду с транспортными ошибками и ошибками выполнения. Следите, чтобы обработчики результатов и отклонений соответствовали политике, выбранной для команды:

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

### Телеметрия ошибок {#error-telemetry}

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

## Лучшие практики {#best-practices}

### Рекомендуется ✅ {#dos-}

Классифицируйте фактический сбой, сохраняйте `cause`, ограничивайте число повторов и дедлайны, а при неизвестном удалённом исходе проверяйте состояние системы. В диагностике чётко разделяйте ошибки аутентификации, отказы авторизации и завершённые команды с ненулевым кодом выхода.

### Не рекомендуется ❌ {#donts-}

Не повторяйте операции с побочными эффектами только потому, что соединение допускает восстановление; не подавляйте неуспешные результаты и не переключайте цель после мутации с неизвестным исходом. Всегда указывайте операцию и цель вместе с исходной ошибкой.

## Детали реализации {#implementation-details}

Обработка ошибок реализована в следующих файлах:
- `packages/core/src/types/result.ts` — определение типа `ExecutionResult`;
- `packages/core/src/core/result.ts` — реализация `ExecutionResult`;
- `packages/core/src/core/error.ts` — классы ошибок и `explainExitCode`;
- `packages/core/src/core/failure-kind.ts` — классификация `FailureKind`;
- `packages/core/src/utils/retry-adapter.ts` — логика повторных попыток.

## См. также {#see-also}

- [API выполнения](/ru/docs/core/execution-engine/api/execution-api)
- [Пулинг соединений](/ru/docs/core/execution-engine/features/connection-pooling)
- [Оптимизация производительности](/ru/docs/core/execution-engine/performance/optimization)
- [Руководство по отладке](/ru/docs/guides/development/debugging)
