---
title: "Паттерны обработки ошибок"
description: "Паттерны обработки ошибок для продакшен-скриптов"
slug: "/ru/docs/scripting/patterns/error-handling"
locale: "ru"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Паттерны обработки ошибок {#error-handling-patterns}

Надёжная обработка ошибок критически важна для продакшен-скриптов. В этом руководстве собраны комплексные паттерны обработки ошибок для скриптов Xec — от базового `try-catch` до продвинутых стратегий восстановления.

## Базовая обработка ошибок {#basic-error-handling}

### Паттерн Try-Catch {#try-catch-pattern}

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

### Команды без выбрасывания исключений {#non-throwing-commands}

Используйте `.nothrow()`, чтобы отменить выбрасывание исключений и обрабатывать ошибки вручную:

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

`result.ok` равно `true` только тогда, когда команда завершилась с нулевым
кодом возврата и не была убита сигналом; когда оно равно `false`, свойство
`result.cause` содержит краткую причину (`exitCode: 1` или `signal: SIGTERM`).

## Паттерны восстановления после ошибок {#error-recovery-patterns}

### Повтор с экспоненциальной задержкой {#retry-with-exponential-backoff}

Создавайте новый экземпляр команды внутри каждой попытки. Повторяйте только
те операции, эффекты которых безопасно выполнять повторно.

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

Транспортный сбой после операции изменения состояния может оставить исход
неизвестным. Прежде чем повторять такую операцию, проверьте итоговое
состояние.

### Паттерн предохранителя (Circuit Breaker) {#circuit-breaker-pattern}

Долгоживущий вызывающий код может приостановить приём работы после серии
сбоев и проверять восстановление по истечении паузы. Храните это состояние
во владеющем сервисе и фиксируйте затронутую цель. Xec обеспечивает
выполнение и отмену принятых команд. Короткоживущий скрипт может просто
остановиться на первом невыполненном предусловии.

### Стратегия резервного варианта (Fallback) {#fallback-strategy}

Альтернативная конечная точка должна удовлетворять тому же контракту чтения.
Сохраняйте обе причины сбоя, если ни один источник не ответил успешно.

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

## Структурированные типы ошибок {#structured-error-types}

### Пользовательские классы ошибок {#custom-error-classes}

Добавляйте предметный контекст, сохраняя исходную причину (`cause`).

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Контекст ошибок и логирование {#error-context-and-logging}

### Контекстная обёртка ошибок {#contextual-error-wrapping}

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

### Структурированное логирование {#structured-logging}

При записи ошибок в диагностику используйте общий санитайзер (очистку секретов).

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

## Плавная деградация {#graceful-degradation}

### Флаги возможностей (Feature Flags) {#feature-flags}

Проверяйте необязательные предусловия перед запуском. Фиксируйте в результате
намеренно пропущенные возможности. Невыполнение обязательного предусловия
должно приводить к ошибке операции.

### Обработка частичного успеха {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Очистка и управление ресурсами {#cleanup-and-resource-management}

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

### Пул ресурсов с восстановлением после ошибок {#resource-pool-with-error-recovery}

SSH-адаптер владеет собственным пулом соединений. Переиспользуйте движок и
стабильные параметры цели, а по завершении владеющего приложения дождитесь его
освобождения. Результат команды представляет собой данные выполнения и не
имеет метода освобождения ресурсов.

## Агрегация ошибок {#error-aggregation}

### Сбор нескольких ошибок {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Полный пример обработки ошибок {#complete-error-handling-example}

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
