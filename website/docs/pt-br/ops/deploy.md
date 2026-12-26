---
sidebar_position: 2
sidebar_label: "Deploy"
title: "Motor de Implantação"
description: "Hooks explícitos de implantação, concorrência entre targets, verificação e recuperação"
slug: "/pt-br/docs/ops/deploy"
locale: "pt-br"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Motor de Implantação {#deployment-engine}

`Deployer` coordena hooks para uma lista de identificadores de target. Os hooks executam a implantação e qualquer troca de tráfego. Apenas o nome de um target não seleciona uma conexão SSH: `ctx.exec` executa localmente, a menos que seu `Command` nomeie explicitamente um adaptador.

## Uso Básico {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` neste exemplo é o comando de implantação da própria aplicação. O Xec é responsável pelo transporte, cancelamento e resultados de execução; a aplicação define como uma versão se torna ativa.

## Estratégias {#strategies}

| Estratégia | Agendamento |
| --- | --- |
| `rolling` | No máximo `maxConcurrent` targets; o limite padrão é um. |
| `canary` | Primeiro target uma vez, verifica-o e depois avança pelos targets restantes. |
| `all-at-once` | Inicia todos os targets concorrentemente. |
| `blue-green` | Mesmo agendamento concorrente de hooks; o provisionamento e a troca de tráfego continuam sendo responsabilidades explícitas dos hooks. |

`strategy` é obrigatório. Com `abortOnFirstFailure`, o agendamento rolling para de admitir novos targets após uma falha, mas aguarda todos os targets já em andamento. Targets não tentados são registrados com `skipped: true` e `success: false`.

## Health Checks {#health-checks}

Um health check configurado é executado após o hook de deploy, a menos que um hook `verify` personalizado o substitua. Se tanto a URL quanto o comando forem fornecidos, ambos devem passar. `retries` conta as tentativas; `interval` é o atraso entre tentativas com falha.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` é código-fonte de shell local confiável. Um placeholder `{{target}}` sem aspas é substituído por um argumento devidamente escapado para shell. Não envolva esse placeholder com aspas de shell adicionais. Prefira `verify` e um template `ctx.exec` comum ou vetor literal de argumentos para verificações mais complexas.

## Hooks {#hooks}

| Hook | Quando |
| --- | --- |
| `beforeDeploy` | Antes da implantação do target. |
| `deploy` | Ação de implantação obrigatória. |
| `verify` | Verificação opcional; retornar false faz o target falhar. |
| `afterDeploy` | Após a verificação bem-sucedida. |
| `rollback` | Recuperação explícita após a falha de um target. |
| `onError` | Tratamento de erro após a conclusão da recuperação. |

O contexto contém `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` e `log()`. Templates escapam dados substituídos. Comandos em string continuam suportados como código-fonte de shell confiável. Ambas as formas retornam uma promise do `ExecutionResult` do core e rejeitam em saídas inesperadas com código diferente de zero.

Todos os comandos `ctx.exec` iniciados são aguardados até concluírem antes de a operação do hook terminar. Use um `Command` com `throwOnNonZeroExit: false` para um resultado diferente de zero esperado. `env` e `cwd` na configuração de implantação se aplicam a comandos locais de hooks.

## Rollback {#rollback}

A falha de um target invoca seu hook de rollback configurado somente depois que a operação original tiver se estabilizado. A recuperação recebe um novo escopo de cancelamento limitado. `rolledBack: true` significa que esse hook foi concluído com sucesso; `rollbackError` e `handlerError` expõem falhas de recuperação ou do handler de erro.

O método explícito `deployer.rollback()` reimplanta a última versão sabidamente funcional por meio dos hooks de implantação. Após uma implantação bem-sucedida, essa é a versão bem-sucedida anterior; após uma implantação com falha, é a última versão bem-sucedida. O histórico de versões fica em memória, e uma primeira implantação com falha não tem nenhuma versão sabidamente funcional para restaurar.

## Resultado {#result}

`success` exige resultados bem-sucedidos para cada target. `targets` preserva a ordem configurada e inclui os campos de erro, duração e recuperação. `summary` contabiliza o total de targets, targets bem-sucedidos, falhas e hooks de rollback bem-sucedidos.

## Cancelamento {#cancellation}

`deploy(version, { signal })` e `rollback({ signal })` aceitam um `AbortSignal`. Comandos do Core herdam o cancelamento e um prazo por target (`timeout`, padrão de cinco minutos). Hooks personalizados devem repassar `ctx.signal` para o trabalho assíncrono. A operação aguarda a limpeza do hook e a conclusão do comando nativo; ela não retorna sucesso enquanto eles ainda estiverem em execução.
