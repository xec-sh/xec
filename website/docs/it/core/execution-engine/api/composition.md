---
title: "Composizione"
description: "Costruzione di flussi di lavoro componendo primitive di esecuzione"
slug: "/it/docs/core/execution-engine/api/composition"
locale: "it"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Composizione {#composition}

La composizione consente di costruire flussi di lavoro di esecuzione complessi combinando componenti semplici e riutilizzabili in pattern di automazione sofisticati.

## Panoramica {#overview}

Componi contesti di target tipizzati, comandi lazy, pipe e batch paralleli limitati. Riutilizza i task di Xec per i flussi di lavoro con dipendenze. Ciascun esempio seguente definisce gli input necessari.

## Composizione di funzioni {#function-composition}

### Composizione di base {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Factory di comandi {#command-factories}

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

## Composizione di pipeline {#pipeline-composition}

### Pipeline lineari {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Pipeline ramificate {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Composizione parallela {#parallel-composition}

### Esecuzione simultanea {#concurrent-execution}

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

## Composizione sequenziale {#sequential-composition}

### Operazioni ordinate {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Operazioni dipendenti {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Composizione condizionale {#conditional-composition}

### Ramificazione a runtime {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Pattern Strategy {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Composizioni di ordine superiore {#higher-order-compositions}

### Decoratori di comandi {#command-decorators}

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

### Composizione monadica {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

Il metodo `output` restituisce una promise che si compone con `then`, `catch` e `finally`. Un tipo JSON generico descrive la struttura attesa. Valida i dati provenienti da fonti non attendibili prima di utilizzarli.

## Composizione di flussi di lavoro {#workflow-composition}

### Flussi di lavoro complessi {#complex-workflows}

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

## Best practice {#best-practices}

### Cosa fare ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### Cosa evitare ❌ {#donts-}

Mantieni l'ordinamento delle dipendenze nei task di Xec e le trasformazioni dei dati in piccole funzioni tipizzate. Preserva i fallimenti dei comandi e identifica l'operazione fallita. Ripetere un deployment dopo un esito di trasporto sconosciuto richiede di verificarne lo stato effettivo.

## Dettagli di implementazione {#implementation-details}

La configurazione dei comandi, l'esecuzione delle pipeline e la gestione dei risultati sono implementate dal motore core. La pianificazione delle dipendenze spetta ai task di Xec. Esegui il grafo dei task precedente con `xec run check`.

## Vedi anche {#see-also}

- [API di esecuzione](/it/docs/core/execution-engine/api/execution-api)
- [Concatenamento](/it/docs/core/execution-engine/api/chaining)
- [Esecuzione parallela](/it/docs/core/execution-engine/performance/parallel-execution)
- [Gestione degli errori](/it/docs/core/execution-engine/features/error-handling)
