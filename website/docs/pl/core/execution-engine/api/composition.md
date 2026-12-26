---
title: "Kompozycja"
description: "Budowanie przepływów pracy przez komponowanie prymitywów wykonywania poleceń"
slug: "/pl/docs/core/execution-engine/api/composition"
locale: "pl"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Kompozycja {#composition}

Kompozycja pozwala budować złożone przepływy pracy poprzez łączenie prostych, wielokrotnego użytku komponentów w zaawansowane wzorce automatyzacji.

## Przegląd {#overview}

Komponuj typowane konteksty celów, leniwe polecenia, potoki oraz ograniczone partie równoległe. Wykorzystuj ponownie zadania Xec w przepływach pracy z zależnościami. Każdy z poniższych przykładów definiuje własne wymagane dane wejściowe.

## Kompozycja funkcji {#function-composition}

### Podstawowa kompozycja {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Fabryki poleceń {#command-factories}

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

## Kompozycja potoków {#pipeline-composition}

### Potoki liniowe {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Potoki rozgałęzione {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Kompozycja równoległa {#parallel-composition}

### Wykonywanie współbieżne {#concurrent-execution}

```typescript
import { $, parallel } from '@xec-sh/core';

const servers = ['web-1.example.com', 'web-2.example.com'];
const probes = servers.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow());
const outcomes = await parallel(probes, { maxConcurrent: 3 });
outcomes.results.forEach((result, index) => console.log(servers[index], result));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Service checks failed');
```

### Fan-out/Fan-in {#fan-outfan-in}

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

## Kompozycja sekwencyjna {#sequential-composition}

### Operacje uporządkowane {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Operacje zależne {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Kompozycja warunkowa {#conditional-composition}

### Rozgałęzianie w czasie wykonania {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Wzorzec strategii {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Kompozycje wyższego rzędu {#higher-order-compositions}

### Dekoratory poleceń {#command-decorators}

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

### Kompozycja monadyczna {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Metoda wyjściowa zwraca obietnicę (promise), którą można komponować za pomocą `then`, `catch` oraz `finally`. Typ generyczny JSON opisuje oczekiwany kształt danych. Przed użyciem danych pochodzących z niezaufanych źródeł należy je zwalidować.

## Kompozycja przepływów pracy {#workflow-composition}

### Złożone przepływy pracy {#complex-workflows}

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

## Dobre praktyki {#best-practices}

### Zalecenia ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Czego unikać ❌ {#donts-}

Kolejność zależności utrzymuj w zadaniach Xec, a transformacje danych w małych, typowanych funkcjach. Zachowuj błędy poleceń i identyfikuj operację, która zakończyła się niepowodzeniem. Powtórzenie wdrożenia po nieznanym wyniku transportu wymaga sprawdzenia jego rzeczywistego stanu.

## Szczegóły implementacji {#implementation-details}

Konfiguracja poleceń, wykonywanie potoków i obsługa wyników są zaimplementowane w głównym silniku. Planowanie zależności należy do zadań Xec. Uruchom powyższy graf zadań za pomocą `xec run check`.

## Zobacz też {#see-also}

- [API wykonywania](/pl/docs/core/execution-engine/api/execution-api)
- [Łączenie łańcuchowe](/pl/docs/core/execution-engine/api/chaining)
- [Wykonywanie równoległe](/pl/docs/core/execution-engine/performance/parallel-execution)
- [Obsługa błędów](/pl/docs/core/execution-engine/features/error-handling)
