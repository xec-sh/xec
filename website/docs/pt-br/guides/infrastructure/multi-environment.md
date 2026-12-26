---
sidebar_position: 3
title: "Trabalhando entre ambientes"
description: "Compartilhe etapas tipadas entre alvos locais, SSH, Docker e Kubernetes"
slug: "/pt-br/docs/guides/infrastructure/multi-environment"
locale: "pt-br"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Trabalhando entre ambientes {#working-across-environments}

O Xec usa uma única interface de comando em processos locais, hosts SSH, contêineres
Docker e pods Kubernetes. Compartilhe a etapa de comando e selecione seu alvo
no ponto de chamada. Os exemplos pressupõem que os hosts, contêineres e pods
nomeados já existam e que o chamador tenha acesso a eles.

## Uma etapa é uma função que recebe um motor {#a-step-is-a-function-that-takes-an-engine}

Uma etapa compartilhada precisa apenas da interface chamável de comando. Contextos de alvo expõem
operações adicionais, como transferências SSH ou logs do Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Executando uma etapa em muitos alvos {#running-one-step-against-many-targets}

`parallel` inicia comandos preguiçosos (lazy) com o limite de concorrência declarado e aguarda
seus resultados. Uma sonda somente leitura na frota pode inspecionar todos os alvos em uma única execução.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

O padrão `stopOnError: false` coleta tanto comandos rejeitados quanto resultados
retornados diferentes de zero. `.nothrow()` preserva o resultado de um comando que falhou para inspeção.

### Nomeando qual alvo falhou {#naming-which-target-failed}

`results` preserva a ordem de entrada. Uma falha pode conter um resultado de execução ou
um erro lançado antes que o comando pudesse ser concluído.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Parando no primeiro alvo com defeito {#stopping-at-the-first-bad-target}

Use `stopOnError` com concorrência um para uma implantação sequencial. Comandos que
já foram iniciados têm permissão para concluir. Mantenha os comandos de entrada preguiçosos para que o
limite controle quando eles iniciam.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Repetindo uma etapa instável {#retrying-a-flaky-step}

`retry` classifica os resultados de comando usando `isRetryable`. Este exemplo repete uma
requisição de prontidão somente leitura para falhas selecionadas de curl. Uma perda de conexão SSH
com resultado remoto desconhecido se propaga ao chamador para inspeção.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Para operações que alteram estado, determine o resultado da tentativa anterior e
seu contrato de idempotência antes de decidir se deve executar novamente.

## Estágios que dependem uns dos outros {#stages-that-depend-on-each-other}

Para um script curto, `await` torna a ordem explícita. Os métodos públicos de transferência
do SSH compartilham sua configuração de alvo e tratamento de conexão.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Para grafos de build reutilizáveis, use tarefas do Xec com `dependsOn`, concorrência, matriz
e configuração de cache. Para implantação de aplicações, use as operações compartilhadas de
implantação e defina os procedimentos de integridade e rollback da aplicação. [Configuração de
tarefas](../../configuration/tasks/overview.md), [Operações de
implantação](../../ops/deploy.md)

## Compartilhando configuração entre alvos {#sharing-configuration-between-targets}

Crie um alvo configurado uma vez e passe-o para as etapas que precisam dele.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` limita o escopo da configuração a uma operação assíncrona, incluindo suas
tarefas concorrentes.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## O que isso não oferece a você {#what-this-does-not-give-you}

A recuperação específica da aplicação ainda exige um procedimento declarado e uma verificação de
integridade. Um comando concluído comprova seu próprio código de saída. Verifique a versão
implantada e o estado do serviço antes de registrar uma implantação como aceita. Controladores
persistentes podem se basear nessas APIs de comando, tarefa e implantação enquanto mantêm
a propriedade de seu registro de aplicações e política de recuperação.
