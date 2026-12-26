---
sidebar_position: 4
sidebar_label: "Fluxo de Trabalho"
title: "Motor de Workflow DAG"
description: "Tarefas assíncronas com dependências validadas, passagem de dados e cancelamento"
slug: "/pt-br/docs/ops/workflow"
locale: "pt-br"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Motor de Workflow {#workflow-engine}

`Workflow` executa tarefas assíncronas, repassa seus valores de retorno aos dependentes e relata o resultado de cada tarefa. Ele valida nomes duplicados, dependências desconhecidas, ciclos, timeouts e políticas de nova tentativa antes de invocar qualquer tarefa.

## Workflow Básico {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` usa o motor de execução principal. Um template escapa os valores substituídos; uma string é código-fonte de shell confiável. Ambos são assíncronos. Uma saída diferente de zero falha a tarefa. Na versão 0.12.0, substitua leituras síncronas como `ctx.exec(command).stdout` por `(await ctx.exec(command)).stdout`.

Para inspecionar uma saída diferente de zero esperada, passe um `Command` normal do Core com `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Todos os comandos iniciados com `ctx.exec` pertencem à tentativa da tarefa. A conclusão aguarda por eles, incluindo um comando cuja promise não tenha sido aguardada com `await` por acidente. Uma falha de comando inesperada invalida essa tentativa; use um comando explícito que não lance exceção quando a falha for um resultado esperado.

## Passagem de Dados {#data-passing}

`ctx.taskOutput(name)` retorna o valor de uma tarefa bem-sucedida como `unknown`. Faça o estreitamento de tipo para o contrato compartilhado por essas tarefas. `ctx.vars` é o estado compartilhado da aplicação na execução; `ctx.env` expõe o ambiente e as sobrescritas declaradas. Isso não substitui as declarações de dependência.

Uma tarefa com falha bloqueia seus descendentes. Um ramo independente ainda pode ser concluído. Uma condição `when` falsa produz uma tarefa pulada sem tratá-la como falha.

## Execução Paralela {#parallel-execution}

Tarefas prontas com `parallel: true` executam concorrentemente; outras tarefas prontas executam sequencialmente. Declarar uma dependência impede que uma tarefa comece antes que suas entradas estejam estabilizadas.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Execução Condicional {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Tratamento de Erros {#error-handling}

### Manipulador Global de Falhas {#global-failure-handler}

Um manipulador `onFailure` configurado é executado uma vez após a estabilização das tarefas. Ele possui um escopo de limpeza limitado e novo, de modo que o cancelamento da execução original não impeça a limpeza solicitada. Uma falha desse manipulador é registrada como `failureHandlerError`; ela não substitui o erro original da tarefa.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Continuar em Caso de Erro {#continue-on-error}

`continueOnError: true` permite que dependentes prossigam após uma tarefa com falha. Seu resultado permanece `status: 'failed'` com `continued: true`; o resumo ainda contabiliza a falha. Uma execução pode ser bem-sucedida com essas falhas explicitamente toleradas. O cancelamento nunca é tratado como uma falha tolerada.

### Nova Tentativa {#retry}

`retry` é o número máximo de tentativas, incluindo a primeira. Uma nova tentativa só começa após a conclusão do callback anterior e de seus comandos. Defina-o apenas para operações que sejam seguras para repetir.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Cancelamento {#cancellation}

Passe `signal` para `run`. Comandos do Core o herdam juntamente com o prazo da tentativa. Tarefas de função devem passar `ctx.signal` para o seu próprio trabalho assíncrono e concluir sua limpeza antes de retornar. Um timeout não faz código JavaScript inacabado desaparecer: o executor aguarda o callback e não inicia uma nova tentativa enquanto ele ainda estiver em execução.
