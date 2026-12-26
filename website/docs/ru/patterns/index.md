---
title: "Типовые паттерны и лучшие практики"
description: "Паттерны проектирования и лучшие практики для автоматизации в Xec"
slug: "/ru/docs/patterns"
locale: "ru"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Типовые паттерны и лучшие практики {#common-patterns--best-practices}

## Обзор {#overview}

В этом разделе рассмотрены типовые паттерны, лучшие практики и подходы к проектированию для создания надёжной автоматизации на базе Xec.

## Категории паттернов {#pattern-categories}

### Паттерны выполнения {#execution-patterns}
- [Обработка ошибок](../guides/advanced/error-handling.md) — надёжное управление ошибками
- [Параллельное выполнение](../core/execution-engine/performance/parallel-execution.md) — конкурентное выполнение команд
- [Асинхронные паттерны](../scripting/patterns/async-patterns.md) — использование async/await

### Паттерны работы с целями {#target-patterns}
- [Выполнение на нескольких целях](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) — запуск одного шага на множестве хостов
- [Обработка сбоев целей](../guides/infrastructure/multi-environment.md#naming-which-target-failed) — корректная интерпретация сбоев и ранняя остановка раскатки
- [Многоэтапные конвейеры](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) — этапы, зависящие друг от друга

### Паттерны работы с данными {#data-patterns}
- [Потоковая обработка](../scripting/patterns/streaming.md) — обработка данных в реальном времени
- [Файловые операции](../core/execution-engine/features/file-operations.md) — управление файлами в разных окружениях
- [Управление секретами](../commands/built-in/secrets.md) — безопасная работа с учётными данными

### Паттерны рабочих процессов {#workflow-patterns}
- [Цепочки команд](../scripting/patterns/chaining.md) — паттерны объединения методов в цепочки
- [Обработка ошибок](../scripting/patterns/error-handling.md) — паттерны с try/catch
- [Автоматизация задач](../guides/automation/first-automation.md) — построение рабочих процессов автоматизации

### Паттерны интеграции {#integration-patterns}
- [Интеграция с CI/CD](../guides/automation/ci-cd-pipelines.md) — автоматизация конвейеров (pipelines)
- [Операции с базами данных](../recipes/development/database-setup.md) — автоматизация работы с БД
- [Оркестрация контейнеров](../guides/infrastructure/container-orchestration.md) — паттерны для Docker/K8s
- [Автоматизация развёртывания](../guides/automation/deployment.md) — паттерны развёртывания

## Краткие примеры {#quick-examples}

### Паттерн обработки ошибок {#error-handling-pattern}

```typescript
import { retry } from '@xec-sh/ops';

// Retry a read-only probe. A deployment retry needs its own idempotency contract.
async function probeWithRetry(host: string) {
  return retry(() => $.ssh({ host, username: 'deploy' })
    `curl --fail --silent http://localhost:3000/health`.timeout(5000), {
      maxAttempts: 3,
      initialDelay: 1000
    });
}
```

### Паттерн параллельного выполнения {#parallel-execution-pattern}

```typescript
// Execute commands across multiple targets in parallel
async function healthCheckAll(targets: string[]) {
  const results = await Promise.allSettled(
    targets.map(async target => {
      const result = await $.ssh(target)`
        echo "=== System Health ===" &&
        uptime &&
        df -h / &&
        free -m &&
        systemctl status app
      `.nothrow();

      return {
        target,
        healthy: result.exitCode === 0,
        output: result.stdout,
        error: result.stderr
      };
    })
  );

  // Process results
  const summary = results.map((result, i) => {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        target: targets[i],
        healthy: false,
        error: result.reason
      };
    }
  });

  return summary;
}
```

### Паттерн конвейера {#pipeline-pattern}

```typescript
// Build a data processing pipeline
async function processLogs(logFile: string) {
  const lines = await $`
    cat ${logFile} |
    grep ERROR |
    awk '{print $1, $2, $NF}' |
    sort |
    uniq -c |
    sort -rn |
    head -20
  `.lines();

  return lines.map(line => {
    const [count, date, time, error] = line.trim().split(/\s+/);
    return { count: parseInt(count), date, time, error };
  });
}
```

### Паттерн управления состоянием {#state-management-pattern}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('validate')
  .step('types', { run: 'npm run typecheck' })
  .step('tests', { run: 'npm test', dependsOn: ['types'] })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .run();
console.log(result.steps.map(({ name, success, duration }) => ({ name, success, duration })));
if (!result.success) throw new Error('Validation failed');
// This result is an in-memory report, not durable deployment or rollback state.
```

### Паттерн потоковой обработки {#stream-processing-pattern}

```typescript
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';

async function inspectLogs(file: string) {
  const input = createReadStream(file, { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      const entry: unknown = JSON.parse(line);
      if (typeof entry !== 'object' || entry === null || !('level' in entry)) {
        throw new Error('Invalid log entry');
      }
      if (entry.level === 'error') console.error(entry);
    }
  } finally {
    lines.close();
    input.destroy();
  }
}
```

## Лучшие практики {#best-practices}

### 1. Обработка ошибок {#1-error-handling}

Обрабатывайте ожидаемые сбои и сохраняйте неожиданные ошибки:

```typescript
// Ordinary execution throws on a nonzero exit; preserve that failure.
try {
  await $`npm run deploy`;
} catch (error) {
  console.error('Deployment failed:', error instanceof Error ? error.message : String(error));
  // Invoke recovery only when its application-specific preconditions are known.
  throw error;
}

// Use nothrow only when the exit code is an expected decision input.
const test = await $`npm test`.nothrow();
if (!test.ok) throw new Error(`Tests exited ${test.exitCode}`);
```

### 2. Управление ресурсами {#2-resource-management}

Всегда освобождайте ресурсы:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Dispose an engine that this function owns, not a derivative of shared global $.
const engine = new ExecutionEngine();
try {
  await engine.execute({ command: 'node --version' });
} finally {
  await engine.dispose();
}
```

### 3. Настройка таймаутов {#3-timeout-configuration}

Устанавливайте подходящие таймауты:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Логирование и мониторинг {#4-logging-and-monitoring}

Добавляйте подробное логирование:

```typescript
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select an environment');
const startTime = Date.now();
try {
  await $`npm run ${`deploy:${environment}`}`;
  log.success(`Deployment completed in ${Date.now() - startTime} ms`);
} catch (error) {
  log.error(`Deployment failed after ${Date.now() - startTime} ms`);
  throw error;
}
```

### 5. Управление конфигурацией {#5-configuration-management}

Выносите конфигурацию во внешние источники:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Антипаттерны, которых следует избегать {#anti-patterns-to-avoid}

### 1. Игнорирование кодов завершения {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Отсутствие таймаута для долгих операций {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Смешение зон ответственности {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Паттерны производительности {#performance-patterns}

### Повторное использование соединений {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Пакетные операции {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Паттерны безопасности {#security-patterns}

### Управление секретами {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Валидация входных данных {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Паттерны тестирования {#testing-patterns}

### Модульное тестирование команд {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Интеграционное тестирование {#integration-testing}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';
import { isDockerAvailable } from '@xec-sh/testing';

// Requires Docker and the alpine:3.22 image; this test owns its disposable container.
it.skipIf(!isDockerAvailable())('executes inside the test image', async () => {
  const result = await $.docker({ image: 'alpine:3.22', autoRemove: true })`echo test`;
  expect(result.stdout.trim()).toBe('test');
});
```

## Связанная документация {#related-documentation}

- [Обработка ошибок](../guides/advanced/error-handling.md) — подробные паттерны обработки ошибок
- [Параллельное выполнение](../core/execution-engine/performance/parallel-execution.md) — стратегии конкурентного выполнения
- [Потоковая обработка](../scripting/patterns/streaming.md) — обработка данных в реальном времени
- [Справочник API](../api/index.md) — документация по базовому API
- [Примеры](../recipes/index.md) — практические примеры
