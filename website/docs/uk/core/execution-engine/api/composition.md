---
title: "Композиція"
description: "Побудова робочих процесів шляхом компонування примітивів виконання"
slug: "/uk/docs/core/execution-engine/api/composition"
locale: "uk"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Композиція {#composition}

Композиція дає змогу будувати складні робочі процеси виконання, об'єднуючи прості багаторазові компоненти в розвинені патерни автоматизації.

## Огляд {#overview}

Компонуйте типізовані контексти цілей, ліниві команди, конвеєри (pipes) і обмежені паралельні пакети. Використовуйте завдання Xec повторно для робочих процесів із залежностями. Кожен приклад нижче визначає власні обов'язкові вхідні дані.

## Композиція функцій {#function-composition}

### Базова композиція {#basic-composition}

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

## Композиція конвеєрів {#pipeline-composition}

### Лінійні конвеєри {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Розгалужені конвеєри {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Паралельна композиція {#parallel-composition}

### Конкурентне виконання {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Розподіл і збирання (Fan-out/Fan-in) {#fan-outfan-in}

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

## Послідовна композиція {#sequential-composition}

### Упорядковані операції {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Залежні операції {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Умовна композиція {#conditional-composition}

### Розгалуження під час виконання {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Патерн «Стратегія» {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Композиції вищого порядку {#higher-order-compositions}

### Декоратори команд {#command-decorators}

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

### Монадична композиція {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Метод виведення повертає проміс, який компонується з `then`, `catch` і `finally`. Узагальнений JSON-тип описує очікувану структуру. Перед використанням перевіряйте дані з ненадійних джерел.

## Композиція робочих процесів {#workflow-composition}

### Складні робочі процеси {#complex-workflows}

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

## Найкращі практики {#best-practices}

### Що варто робити ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Чого варто уникати ❌ {#donts-}

Тримайте порядок залежностей у завданнях Xec, а перетворення даних — у невеликих типізованих функціях. Зберігайте помилки команд і визначайте операцію, яка завершилася збоєм. Повторне розгортання після невідомого результату транспорту вимагає перевірки фактичного стану.

## Деталі реалізації {#implementation-details}

Конфігурацію команд, виконання конвеєрів і обробку результатів реалізує базовий рушій. Планування залежностей належить до завдань Xec. Запустіть наведений вище граф завдань за допомогою `xec run check`.

## Дивіться також {#see-also}

- [API виконання](/uk/docs/core/execution-engine/api/execution-api)
- [Побудова ланцюжків](/uk/docs/core/execution-engine/api/chaining)
- [Паралельне виконання](/uk/docs/core/execution-engine/performance/parallel-execution)
- [Обробка помилок](/uk/docs/core/execution-engine/features/error-handling)
