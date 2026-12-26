---
title: "Композиция"
description: "Построение рабочих процессов путём композиции примитивов выполнения"
slug: "/ru/docs/core/execution-engine/api/composition"
locale: "ru"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Композиция {#composition}

Композиция позволяет строить сложные рабочие процессы выполнения, объединяя простые переиспользуемые компоненты в развитые паттерны автоматизации.

## Обзор {#overview}

Комбинируйте типизированные целевые контексты, ленивые команды, конвейеры и ограниченные параллельные пакеты. Переиспользуйте задачи Xec для рабочих процессов с зависимостями. Каждый приведённый ниже пример определяет собственные необходимые входные данные.

## Композиция функций {#function-composition}

### Базовая композиция {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Фабрики команд {#command-factories}

```typescript
// Create reusable command factories
function createBuildCommand(env: string) {
  return $`npm run build`
    .env({ NODE_ENV: env })
    .timeout(60000)
    .cwd('/app');
}

// Use factories
await createBuildCommand('production');
await createBuildCommand('staging');

// Parameterized factories
function createDeployCommand(options: {
  environment: string;
  region: string;
  version: string;
}) {
  return $`deploy.sh`
    .env({
      ENVIRONMENT: options.environment,
      AWS_REGION: options.region,
      VERSION: options.version
    })
    .timeout(300000);
}
```

## Композиция конвейеров {#pipeline-composition}

### Линейные конвейеры {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Разветвляющиеся конвейеры {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Параллельная композиция {#parallel-composition}

### Конкурентное выполнение {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Разветвление и объединение (Fan-out/Fan-in) {#fan-outfan-in}

```typescript
import { $, parallel, type ProcessPromise } from '@xec-sh/core';

async function sumBatches(values: number[]) {
  const batches: ProcessPromise[] = [];
  for (let offset = 0; offset < values.length; offset += 10) {
    batches.push($.with({ stdin: JSON.stringify(values.slice(offset, offset + 10)) })`jq add`);
  }
  const outcomes = await parallel(batches, { maxConcurrent: 4 });
  if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Batch failed');
  return outcomes.succeeded.reduce((total, result) => total + result.json<number>(), 0);
}

console.log(await sumBatches([1, 2, 3]));
```

## Последовательная композиция {#sequential-composition}

### Упорядоченные операции {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Зависимые операции {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Условная композиция {#conditional-composition}

### Ветвление во время выполнения {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Паттерн «Стратегия» {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Композиции высшего порядка {#higher-order-compositions}

### Декораторы команд {#command-decorators}

```typescript
import { $ } from '@xec-sh/core';

async function measure<T>(name: string, command: PromiseLike<T>): Promise<T> {
  const started = performance.now();
  try {
    return await command;
  } finally {
    console.log(name, performance.now() - started);
  }
}
await measure('build', $`pnpm build`);
```

### Монадическая композиция {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Метод вывода возвращает промис, который комбинируется с `then`, `catch` и `finally`. Обобщённый JSON-тип описывает ожидаемую структуру. Проверяйте данные из недоверенных источников перед их использованием.

## Композиция рабочих процессов {#workflow-composition}

### Сложные рабочие процессы {#complex-workflows}

```yaml
tasks:
  install:
    command: pnpm install --frozen-lockfile
  build:
    dependsOn: [install]
    command: pnpm build
  test:
    dependsOn: [build]
    command: pnpm test
  check:
    dependsOn: [test]
    command: pnpm lint
```

## Рекомендации {#best-practices}

### Что делать ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Чего избегать ❌ {#donts-}

Храните порядок зависимостей в задачах Xec, а преобразования данных — в небольших типизированных функциях. Сохраняйте сведения о сбоях команд и идентифицируйте сбойную операцию. Повторное выполнение развёртывания после неизвестного результата транспорта требует предварительной проверки фактического состояния.

## Детали реализации {#implementation-details}

Конфигурация команд, выполнение конвейеров и обработка результатов реализованы в основном движке. Планирование зависимостей относится к задачам Xec. Запустите приведённый выше граф задач с помощью `xec run check`.

## Смотрите также {#see-also}

- [Execution API](/ru/docs/core/execution-engine/api/execution-api)
- [Цепочки вызовов](/ru/docs/core/execution-engine/api/chaining)
- [Параллельное выполнение](/ru/docs/core/execution-engine/performance/parallel-execution)
- [Обработка ошибок](/ru/docs/core/execution-engine/features/error-handling)
