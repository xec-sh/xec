---
title: "Execução Paralela"
description: "Executando comandos simultaneamente em múltiplos ambientes"
slug: "/pt-br/docs/core/execution-engine/performance/parallel-execution"
locale: "pt-br"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# Execução Paralela {#parallel-execution}

Execute comandos simultaneamente em múltiplos ambientes, maximizando a vazão e reduzindo o tempo total de execução.

## Visão Geral {#overview}

A execução paralela (`packages/core/src/utils/parallel.ts`) oferece:

- **Execução simultânea de comandos** em vários ambientes
- **Limitação de concorrência** para evitar exaustão de recursos
- **Agregação de resultados** com tratamento de erros
- **Acompanhamento de progresso** para operações de longa duração

## A API Real {#the-real-api}

`parallel(commands, options)` executa comandos preguiçosos (lazy) com um limite de concorrência e retorna `results`, `succeeded`, `failed` ordenados e o tempo decorrido `duration`. Um resultado encerrado por sinal ou com código diferente de zero entra em `failed`, inclusive quando `.nothrow()` está habilitado. Um comando rejeitado entra em `failed` como um erro.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel` oferece `all`, `settled`, `race`, `map`, `filter`, `some` e `every`. Os callbacks de `map` e `filter` retornam um comando. `$.batch` aceita `concurrency` e `onProgress`.

## Execução Paralela Básica {#basic-parallel-execution}

### Padrão Promise.all {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise` é um thenable preguiçoso (lazy) aceito por combinadores nativos de Promise. `Promise.all` rejeita quando uma entrada é rejeitada, enquanto os outros comandos podem continuar em execução.

### Promise.allSettled para Resiliência {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

`parallel()` e `$.parallel.settled()` acima entregam essa mesma separação entre `succeeded` e `failed` sem a etapa de desempacotamento de `Promise.allSettled`.

## Controle de Concorrência {#concurrency-control}

### Limitando o Paralelismo {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent` deve ser um inteiro seguro positivo ou `Infinity`; um limite inválido rejeita antes da execução. `maxConcurrency` é um alias. O mesmo agendador e limite se aplicam a `filter` e `some`; ambos aguardam o trabalho iniciado antes de retornar.

`timeout` é um prazo limite por comando em milissegundos (`0` desabilita). Ele se combina com o sinal de cancelamento existente do comando e com o escopo `within()` ao redor. Mantenha as entradas `ProcessPromise` preguiçosas (lazy) para que o agendador possa aplicar seu limite e prazo antes da execução. Um comando iniciado explicitamente em outro ponto já é dono de seu tempo de vida em execução.

## Padrão Map-Reduce {#map-reduce-pattern}

### Map Paralelo {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### Reduce com Paralelismo {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## Acompanhamento de Progresso {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## Tratamento de Erros em Paralelo {#error-handling-in-parallel}

### Tratamento de Falha Parcial {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### Fast-Fail vs Fail-Safe {#fast-fail-vs-fail-safe}

Com concorrência finita, `stopOnError: true` interrompe o agendamento de novos trabalhos após uma falha observada. Comandos já iniciados são concluídos. `stopOnError: false` é o padrão e coleta todos os desfechos. A concorrência ilimitada envia todos os comandos antes de observar os resultados; portanto, use um limite finito quando interromper trabalhos futuros for importante.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## Melhores Práticas {#best-practices}

### O que fazer ✅ {#dos-}

Mantenha os comandos preguiçosos (lazy) até que o limitador os agende. Selecione um limite apropriado para os recursos do alvo, preserve a identidade entrada-para-resultado e relate todas as falhas observadas. Use dependências de tarefas para operações que exijam ordenação.

### O que evitar ❌ {#donts-}

Evite iniciar todos os comandos antes de passá-los ao limitador. Uma promise que falha não cancela operações irmãs. Inspecione o estado de mutações já iniciadas antes de tentar novamente um lote.

## Detalhes de Implementação {#implementation-details}

A execução paralela é implementada em:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - a exportação autônoma `parallel()` vinculada ao `$` padrão
- `packages/core/src/utils/retry-adapter.ts` - a exportação autônoma `retry()` e `RetryError`

## Veja Também {#see-also}

- [Otimização de Desempenho](/pt-br/docs/core/execution-engine/performance/optimization)
- [Reutilização de Conexão](/pt-br/docs/core/execution-engine/performance/connection-reuse)
- [Tratamento de Erros](/pt-br/docs/core/execution-engine/features/error-handling)
- [Composição](/pt-br/docs/core/execution-engine/api/composition)
