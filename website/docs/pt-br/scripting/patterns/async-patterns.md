---
title: "Padrões Assíncronos"
description: "Concorrência, cancelamento e agendamento de dependências com o Xec"
slug: "/pt-br/docs/scripting/patterns/async-patterns"
locale: "pt-br"
canonicalId: "scripting/patterns/async-patterns"
canonicalSha256: "2510fa2d4ac9b151"
---

# Padrões Assíncronos para Execução de Comandos {#async-patterns-for-command-execution}

Os comandos do Xec são aguardáveis. Use o motor de execução para gerenciar a propriedade dos processos e as APIs padrão de Promise para coordenar seus resultados.

## Execução Sequencial vs Paralela {#sequential-vs-parallel-execution}

### Execução Sequencial {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm install --frozen-lockfile`;
await $`pnpm build`;
```

### Execução Paralela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm lint', 'pnpm typecheck'], {
  maxConcurrent: 2,
  timeout: 120_000,
});
if (result.failed.length) throw new AggregateError(result.failed, 'Checks failed');
```

### Execução Mista Sequencial e Paralela {#mixed-sequential-and-parallel}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .step('install', { run: 'pnpm install --frozen-lockfile' })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['test', 'lint'] })
  .run({}, { concurrency: 2 });
if (!result.success) process.exitCode = 1;
```

## Padrões de Controle de Promises {#promise-control-patterns}

### Promise.allSettled para Execução Resiliente {#promiseallsettled-for-resilient-execution}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const outcomes = await Promise.allSettled(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`));
for (const [index, outcome] of outcomes.entries()) {
  if (outcome.status === 'fulfilled') console.log(hosts[index], outcome.value.stdout);
  else console.error(hosts[index], outcome.reason);
}
if (outcomes.some(outcome => outcome.status === 'rejected')) process.exitCode = 1;
```

Isso aguarda todas as operações enviadas. Com `.nothrow()`, inspecione também `result.ok`, pois uma promise resolvida pode conter um código de saída de falha.

### Promise.race para Timeouts {#promiserace-for-timeouts}

Defina o prazo do comando por meio de `.timeout()`. Um temporizador colocado em corrida contra um comando apenas resolve a promise externa e deixa o comando em execução.

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm test`.timeout('2m');
```

### Promise.any para Servidores de Fallback {#promiseany-for-fallback-servers}

Uma leitura pode consultar endpoints redundantes. Cancele e aguarde a conclusão das tentativas pendentes após o primeiro resultado bem-sucedido. Use este padrão apenas quando as requisições puderem ser executadas com segurança em paralelo.

```typescript
const endpoints = ['https://a.example.com/health', 'https://b.example.com/health'];
const controller = new AbortController();
const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]);
const requests = endpoints.map(async endpoint => {
  const response = await fetch(endpoint, { signal });
  if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
  return response.text();
});
try {
  console.log(await Promise.any(requests));
} finally {
  controller.abort();
  await Promise.allSettled(requests);
}
```

## Controle de Concorrência {#concurrency-control}

### Paralelismo Limitado {#limited-parallelism}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const commands = hosts.map(host => ({
  command: 'uptime',
  adapter: 'ssh' as const,
  adapterOptions: { type: 'ssh' as const, host, username: 'deploy' },
}));
const result = await $.parallel.settled(commands, { maxConcurrent: 2, timeout: 30_000 });
if (result.failed.length) throw new AggregateError(result.failed, 'Host checks failed');
```

### Processamento em Lote {#batch-processing}

Use `maxConcurrent` para uma fila de trabalho contínua. Uma barreira de lote é útil quando o próximo grupo depende do resultado completo do grupo atual. Aguarde e inspecione esse resultado antes de enviar outro grupo.

## Iteradores e Geradores Assíncronos {#async-iterators-and-generators}

### Gerador Assíncrono para Resultados em Streaming {#async-generator-for-streaming-results}

```typescript
import { $ } from '@xec-sh/core';

async function* inspectHosts(hosts: string[]) {
  for (const host of hosts) {
    const result = await $.ssh(`deploy@${host}`)`uptime`.timeout('30s').nothrow();
    yield { host, result };
  }
}
for await (const { host, result } of inspectHosts(['web1.example.com'])) {
  console.log(host, result.ok);
}
```

### Iterador Assíncrono para Atualizações de Progresso {#async-iterator-for-progress-updates}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`pnpm build`.timeout('5m')) {
  console.log(line);
}
```

O iterador emite linhas de saída completas. Exceções do comando ainda se propagam para o consumidor.

## Padrões Assíncronos Orientados a Eventos {#event-driven-async-patterns}

### Emissor de Eventos para Operações Longas {#event-emitter-for-long-operations}

O Pipeline fornece eventos tipados de início, saída e conclusão. Use seu observador para acompanhar o progresso das tarefas. Se um observador falhar, o Pipeline cancela a execução e a rejeita.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('build')
  .step('build', { run: 'pnpm build', timeout: 300_000 })
  .run({}, {
    onEvent(event) {
      if (event.type === 'step-output') process.stdout.write(event.text);
    },
  });
if (!result.success) process.exitCode = 1;
```

## Gerenciamento de Filas {#queue-management}

### Fila de Prioridade {#priority-queue}

Para uma lista finita de jobs, ordene as descrições de comando por prioridade antes de enviá-las para `$.parallel`. O agendador preserva a ordem de despacho dentro do limite de concorrência. Repriorizar trabalhos que já estão em execução requer agendamento específico da aplicação.

## Padrões de Coordenação Assíncrona {#async-coordination-patterns}

### Semáforo para Limitação de Recursos {#semaphore-for-resource-limiting}

Compartilhe um agendador para trabalhos que disputam o mesmo recurso. Chamadas separadas a `$.parallel` possuem limites independentes. Uma seção crítica entre processos pode usar o utilitário `withFileLock` apoiado pelo kernel em [Ops](../../ops/index.md).

### Sincronização por Barreira {#barrier-synchronization}

Uma etapa de Pipeline com múltiplas entradas em `dependsOn` torna-se elegível após essas dependências serem concluídas com sucesso. Uma falha ignora o trabalho dependente e permanece visível no resultado final.

## Pipelines Assíncronos {#async-pipelines}

### Construtor de Pipeline {#pipeline-builder}

Use [Pipeline](../../ops/pipeline.md) para grafos de comandos e [Workflow](../../ops/workflow.md) para tarefas que passam dados tipados da aplicação. Ambos validam dependências antes da execução. Callbacks de função devem observar seu sinal de cancelamento.

## Processamento Assíncrono de Streams {#async-stream-processing}

### Transform Stream para Saída de Comando {#transform-stream-for-command-output}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';

await $`pnpm build`
  .timeout('5m')
  .stdout(createWriteStream('build.log', { mode: 0o600 }))
  .stderr(process.stderr);
```

O adaptador local observa a contrapressão (backpressure) de escrita e a conclusão. Veja [streaming](./streaming.md) para transformações por linha e cancelamento.

## Exemplo Completo de Fluxo de Trabalho Assíncrono {#complete-async-workflow-example}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('verify')
  .task('revision', async ctx => (await ctx.exec`git rev-parse HEAD`).stdout.trim())
  .task('test', async ctx => {
    ctx.log(`Testing ${String(ctx.taskOutput('revision'))}`);
    return ctx.exec`pnpm test`;
  }, { dependsOn: ['revision'], timeout: 300_000 })
  .run();
if (!result.success) process.exitCode = 1;
```
