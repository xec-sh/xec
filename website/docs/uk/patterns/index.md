---
title: "Поширені патерни та найкращі практики"
description: "Патерни проєктування та найкращі практики для автоматизації з Xec"
slug: "/uk/docs/patterns"
locale: "uk"
canonicalId: "patterns/index"
canonicalSha256: "137b490295cc5fa4"
---

# Поширені патерни та найкращі практики {#common-patterns--best-practices}

## Огляд {#overview}

У цьому розділі розглянуто поширені патерни, найкращі практики та підходи до проєктування для побудови надійної автоматизації з Xec.

## Категорії патернів {#pattern-categories}

### Патерни виконання {#execution-patterns}
- [Обробка помилок](../guides/advanced/error-handling.md) - Надійне керування помилками
- [Паралельне виконання](../core/execution-engine/performance/parallel-execution.md) - Конкурентне виконання команд
- [Асинхронні патерни](../scripting/patterns/async-patterns.md) - Використання async/await

### Патерни цільових середовищ {#target-patterns}
- [Виконання на багатьох цільових середовищах](../guides/infrastructure/multi-environment.md#running-one-step-against-many-targets) - Запуск одного кроку на кількох вузлах
- [Обробка збоїв цільових середовищ](../guides/infrastructure/multi-environment.md#naming-which-target-failed) - Чесна інтерпретація збоїв і завчасна зупинка розгортання
- [Багатоетапні конвеєри](../guides/infrastructure/multi-environment.md#stages-that-depend-on-each-other) - Етапи, що залежать один від одного

### Патерни роботи з даними {#data-patterns}
- [Потокова обробка](../scripting/patterns/streaming.md) - Обробка даних у реальному часі
- [Файлові операції](../core/execution-engine/features/file-operations.md) - Керування файлами між різними середовищами
- [Керування секретами](../commands/built-in/secrets.md) - Безпечна робота з обліковими даними

### Патерни робочих процесів {#workflow-patterns}
- [Ланцюжки команд](../scripting/patterns/chaining.md) - Патерни послідовного виклику методів
- [Обробка помилок](../scripting/patterns/error-handling.md) - Патерни try/catch
- [Автоматизація завдань](../guides/automation/first-automation.md) - Побудова автоматизованих робочих процесів

### Патерни інтеграції {#integration-patterns}
- [Інтеграція з CI/CD](../guides/automation/ci-cd-pipelines.md) - Автоматизація конвеєрів
- [Операції з базами даних](../recipes/development/database-setup.md) - Автоматизація роботи з базами даних
- [Оркестрація контейнерів](../guides/infrastructure/container-orchestration.md) - Патерни Docker/K8s
- [Автоматизація розгортання](../guides/automation/deployment.md) - Патерни розгортання

## Швидкі приклади {#quick-examples}

### Патерн обробки помилок {#error-handling-pattern}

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

### Патерн паралельного виконання {#parallel-execution-pattern}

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

### Патерн конвеєра {#pipeline-pattern}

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

### Патерн керування станом {#state-management-pattern}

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

### Патерн потокової обробки {#stream-processing-pattern}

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

## Найкращі практики {#best-practices}

### 1. Обробка помилок {#1-error-handling}

Обробляйте очікувані збої та зберігайте інформацію про неочікувані:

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

### 2. Керування ресурсами {#2-resource-management}

Завжди очищуйте ресурси:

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

### 3. Налаштування таймаутів {#3-timeout-configuration}

Встановлюйте доцільні таймаути:

```typescript
import { config } from '@xec-sh/ops';

await config.load();
const timeout = config.get<number>('vars.backupTimeoutMs') ?? 600_000;
if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('Invalid backupTimeoutMs');
await $`npm run backup`.timeout(timeout);
```

### 4. Журналювання та моніторинг {#4-logging-and-monitoring}

Додавайте вичерпне журналювання:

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

### 5. Керування конфігурацією {#5-configuration-management}

Виносьте конфігурацію за межі коду:

```typescript
import { targets } from '@xec-sh/ops';

// Resolve the exact configured target. An absent target is an error.
await targets.exec('hosts.production', 'cd /srv/app && npm run deploy');
```

## Антипатерни, яких варто уникати {#anti-patterns-to-avoid}

### 1. Ігнорування кодів завершення {#1-ignoring-exit-codes}

```typescript
// Ordinary execution already stops on failure.
await $`npm test`;
await $`npm run deploy`;

// If nothrow is necessary, test the returned result explicitly.
const result = await $`npm test`.nothrow();
if (!result.ok) throw new Error(`Tests failed: exit ${result.exitCode}`);
```

### 2. Відсутність таймауту для тривалих операцій {#2-no-timeout-on-long-operations}

```typescript
// ❌ Bad - No timeout
await $`long-running-task`;

// ✅ Good - Set timeout
await $`long-running-task`.timeout(300000);
```

### 3. Змішування відповідальностей {#3-mixing-concerns}

```typescript
async function build() { await $`npm run build`; }
async function test() { await $`npm test`; }
async function deploy() { await $`npm run deploy`; }
await test();
await build();
await deploy();
```

## Патерни продуктивності {#performance-patterns}

### Повторне використання з'єднань {#connection-reuse}

```typescript
// Derive both commands from the same SSH engine; the root manages the pool.
const server = $.ssh({ host: 'server.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
// The Xec CLI owns final disposal of its global engine.
```

### Пакетні операції {#batch-operations}

```typescript
async function inspectHosts(servers: string[]) {
  return $.parallel.map(servers,
    host => $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000),
    { maxConcurrency: 4 }
  );
}
```

## Патерни безпеки {#security-patterns}

### Керування секретами {#secret-management}

```typescript
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
// An environment variable keeps the value out of command arguments.
await $`npm run deploy`.env({ API_KEY: apiKey });
```

### Валідація вхідних даних {#input-validation}

```typescript
async function inspectHost(host: string) {
  if (!/^[a-zA-Z0-9.-]+$/.test(host)) throw new Error('Invalid hostname');
  // A fixed command is safer than accepting arbitrary shell text from a request.
  await $.ssh({ host, username: 'deploy' })`node --version`.timeout(5000);
}
```

## Патерни тестування {#testing-patterns}

### Модульне тестування команд {#unit-testing-commands}

```typescript
import { it, expect } from 'vitest';
import { $ } from '@xec-sh/core';

it('preserves arguments containing shell metacharacters', async () => {
  const value = 'a b; literal';
  const result = await $`${process.execPath} -e ${'console.log(process.argv[1])'} ${value}`;
  expect(result.stdout.trim()).toBe(value);
});
```

### Інтеграційне тестування {#integration-testing}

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

## Пов'язана документація {#related-documentation}

- [Обробка помилок](../guides/advanced/error-handling.md) - Докладні патерни обробки помилок
- [Паралельне виконання](../core/execution-engine/performance/parallel-execution.md) - Стратегії конкурентного виконання
- [Потокова обробка](../scripting/patterns/streaming.md) - Обробка даних у реальному часі
- [Довідник API](../api/index.md) - Документація базового API
- [Приклади](../recipes/index.md) - Практичні приклади
