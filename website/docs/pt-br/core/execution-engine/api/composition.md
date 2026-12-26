---
title: "Composição"
description: "Construindo fluxos de trabalho por meio da composição de primitivas de execução"
slug: "/pt-br/docs/core/execution-engine/api/composition"
locale: "pt-br"
canonicalId: "core/execution-engine/api/composition"
canonicalSha256: "938ff5fc2ee2c370"
---

# Composição {#composition}

A composição permite construir fluxos de trabalho de execução complexos combinando componentes simples e reutilizáveis em padrões de automação sofisticados.

## Visão geral {#overview}

Componha contextos de destino tipados, comandos preguiçosos (*lazy*), pipes e lotes paralelos limitados. Reutilize tarefas do Xec para fluxos de trabalho com dependências. Cada exemplo abaixo define suas próprias entradas obrigatórias.

## Composição de funções {#function-composition}

### Composição básica {#basic-composition}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function production(engine: CallableExecutionEngine) {
  return engine.env({ NODE_ENV: 'production' }).timeout('2m');
}
await production($)`pnpm build`;
```

### Fábricas de comandos {#command-factories}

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

## Composição de pipelines {#pipeline-composition}

### Pipelines lineares {#linear-pipelines}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

async function runPipeline(input: string) {
  let pipeline: ProcessPromise = $.with({ stdin: input })`jq '.items[] | select(.active)'`;
  pipeline = pipeline.pipe($`jq -s length`);
  return pipeline.json<number>();
}

console.log(await runPipeline(JSON.stringify({ items: [{ active: true }] })));
```

### Pipelines com ramificação {#branching-pipelines}

```typescript
import { $ } from '@xec-sh/core';

const input = JSON.stringify({ items: [1, 2, 3] });
const [formatted, count] = await Promise.all([
  $.with({ stdin: input })`jq .`.text(),
  $.with({ stdin: input })`jq '.items | length'`.json<number>(),
]);
console.log(formatted, count);
```

## Composição paralela {#parallel-composition}

### Execução concorrente {#concurrent-execution}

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

## Composição sequencial {#sequential-composition}

### Operações ordenadas {#ordered-operations}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
await $`pnpm test`;
```

### Operações dependentes {#dependent-operations}

```typescript
import { $ } from '@xec-sh/core';

const revision = (await $`git rev-parse HEAD`.text()).trim();
await $`pnpm build`.env({ SOURCE_REVISION: revision });
await $`pnpm test`;
```

## Composição condicional {#conditional-composition}

### Ramificação em tempo de execução {#runtime-branching}

```typescript
import { $ } from '@xec-sh/core';

async function check(options: { build: boolean; integration: boolean }) {
  if (options.build) await $`pnpm build`;
  await $`pnpm test:unit`;
  if (options.integration) await $`pnpm test:integration`;
}
await check({ build: true, integration: process.env.CI === 'true' });
```

### Padrão Strategy {#strategy-pattern}

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type Target = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;
const inspect = (target: Target) => target`node --version`.text();

console.log(await inspect($.local()));
console.log(await inspect($.ssh({ host: 'worker.example.com', username: 'deploy' })));
console.log(await inspect($.docker('worker')));
```

## Composições de ordem superior {#higher-order-compositions}

### Decoradores de comando {#command-decorators}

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

### Composição monádica {#monadic-composition}

```typescript
import { $ } from '@xec-sh/core';

const config = await $`cat config.json`.json<{ database: { host: string } }>();
console.log(config.database.host);
```

O método de saída retorna uma promise que pode ser composta com `then`, `catch` e `finally`. Um tipo JSON genérico descreve o formato esperado. Valide dados provenientes de fontes não confiáveis antes de usá-los.

## Composição de fluxos de trabalho {#workflow-composition}

### Fluxos de trabalho complexos {#complex-workflows}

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

## Boas práticas {#best-practices}

### O que fazer ✅ {#dos-}

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

function configureBuild(engine: CallableExecutionEngine, cwd: string) {
  return engine.cd(cwd).env({ NODE_ENV: 'production' }).timeout('2m');
}

await configureBuild($, '/srv/app')`pnpm build`;
```

### O que evitar ❌ {#donts-}

Mantenha a ordenação de dependências nas tarefas do Xec e as transformações de dados em pequenas funções tipadas. Preserve as falhas de comando e identifique a operação que falhou. Repetir uma implantação após um resultado de transporte desconhecido exige verificar seu estado real.

## Detalhes de implementação {#implementation-details}

A configuração de comandos, a execução de pipelines e o tratamento de resultados são implementados pelo motor principal. O agendamento de dependências pertence às tarefas do Xec. Execute o grafo de tarefas acima com `xec run check`.

## Veja também {#see-also}

- [API de Execução](/pt-br/docs/core/execution-engine/api/execution-api)
- [Encadeamento](/pt-br/docs/core/execution-engine/api/chaining)
- [Execução Paralela](/pt-br/docs/core/execution-engine/performance/parallel-execution)
- [Tratamento de Erros](/pt-br/docs/core/execution-engine/features/error-handling)
