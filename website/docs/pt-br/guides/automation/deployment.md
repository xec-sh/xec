---
sidebar_position: 3
title: "Automação de implantação"
description: "Ensaie um canary do Xec localmente, verifique o artefato e teste o rollback antes de conectar um alvo de implantação."
slug: "/pt-br/docs/guides/automation/deployment"
locale: "pt-br"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Automação de implantação {#deployment-automation}

Comece com uma [verificação de CI reproduzível](./ci-cd-pipelines.md) e um artefato
imutável. Use um comando do projeto para decidir quais alvos podem mudar, como
verificar o resultado e quando parar. Ensaie o caminho de falha antes de dar
ao comando acesso a um ambiente compartilhado.

## Visão geral {#overview}

Uma tarefa em `.xec/config.yaml` pode invocar diretamente uma ferramenta de implantação existente.
Quando o projeto precisar de opções e recuperação por alvo, coloque a implementação
em `.xec/commands/` e use [`Deployer`](../../ops/deploy.md) de
`@xec-sh/ops/deploy`. Chame o comando diretamente pelo CI e pelo terminal.

`Deployer` agenda os alvos e executa seus hooks. Um alvo é uma string passada
para esses hooks. Nomear um servidor não abre uma conexão com ele. Os hooks
escolhem o transporte, verificam a identidade do alvo e aplicam a alteração.

## Padrões básicos de implantação {#basic-deployment-patterns}

### Implantação simples baseada em arquivos {#simple-file-based-deployment}

Experimente isso com um `dist/index.html` não vazio de um build local. O exemplo
precisa de `@xec-sh/cli`, `@xec-sh/ops` e `commander` no seu projeto. Salve-o
como `.xec/commands/rehearse.ts`. Ambos os alvos são arquivos em um novo diretório
temporário. O comando nunca altera seu build nem contata um servidor.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Execute cada caso a partir da raiz do projeto. A segunda invocação falha deliberadamente.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Caso | Primeiro alvo | Segundo alvo | Processo |
| --- | --- | --- | --- |
| Build válido | Digest corresponde | Digest corresponde | Encerra com sucesso |
| Primeira cópia danificada | Verificação falha, `rolledBack: true` | `skipped: true` | Encerra com erro |

O recibo contabiliza alvos ignorados em `summary.failed`. Inspecione `targets` para
distinguir uma verificação que falhou de um alvo que nunca foi tocado. O comando
do projeto converte um resultado com falha em uma saída de erro do processo para o CI.

### Implantação baseada em Git {#git-based-deployment}

Registre o commit de origem junto com o digest do build. Para produção, compare
os bytes com o digest do build aprovado antes de qualquer gravação. O ensaio
local calcula seu próprio digest e só consegue detectar erros de cópia.
Para lançamentos de pacotes, use a [API de release](../../ops/release.md).

## Implantações sem tempo de inatividade {#zero-downtime-deployments}

Mantenha a versão atual disponível até que uma candidata passe por uma sonda real de
prontidão. Verifique capacidade, compatibilidade de banco de dados e drenagem de conexões antes de
rotear o tráfego. Meça erros e latência também de fora do alvo.

### Implantação Blue-Green {#blue-green-deployment}

`blue-green` e `all-at-once` iniciam os alvos simultaneamente. A aplicação
ainda precisa preparar o ambiente inativo, verificá-lo e alternar o
roteador somente se a revisão ativa for a esperada. Mantenha a rota anterior
e seus ativos até que a janela de rollback se feche.

### Implantação Rolling {#rolling-deployment}

Use `rolling` com `maxConcurrent: 1` e `abortOnFirstFailure: true` quando
apenas uma réplica puder ficar indisponível. Um limite maior permite que trabalhos já em
andamento terminem depois que outro alvo falhar.

## Implantações em contêineres {#container-deployments}

Use um digest de imagem no registro de implantação. Deixe a plataforma gerenciar o
agendamento dentro de um serviço e use o Xec para sequenciar ambientes independentes.

### Implantação com Docker {#docker-deployment}

Verifique a identidade da imagem e a integridade do contêiner em execução. Confira os volumes
persistentes antes de substituir qualquer contêiner que possua estado.

### Implantação com Docker Compose {#docker-compose-deployment}

Revise o projeto resolvido e os serviços afetados. Mantenha volumes de banco de dados e
redes compartilhadas fora de um rollback rotineiro da aplicação.

### Implantação no Kubernetes {#kubernetes-deployment}

Aguarde até que a geração de workload pretendida fique pronta. Um pod saudável de
uma revisão anterior não garante que a candidata esteja atendendo requisições.

## Implantações em plataformas em nuvem {#cloud-platform-deployments}

Passe o ID da revisão do provedor obtido na operação de implantação para a verificação.
Se uma resposta for perdida, consulte essa operação antes de tentar outra gravação.

### Implantação no AWS ECS {#aws-ecs-deployment}

Identifique a task definition candidata e verifique suas tarefas saudáveis em atendimento
separadamente da implantação anterior.

### Implantação no Google Cloud Run {#google-cloud-run-deployment}

Verifique a revisão candidata e registre as alocações de tráfego antes de
alterá-las. Restaure a alocação registrada se a nova rota falhar.

### Implantação no Azure App Service {#azure-app-service-deployment}

Verifique o slot de staging e suas configurações específicas de slot antes de uma troca. Teste
o endpoint público depois e confirme qual build ele está servindo.

## Estratégias de implantação {#deployment-strategies}

### Implantação Canary {#canary-deployment}

`canary` executa apenas a primeira entrada de `targets` isoladamente. Somente um resultado
bem-sucedido inicia uma implantação rolling do restante. Escolha a primeira entrada deliberadamente.
Se precisar de uma porcentagem de tráfego ou de uma janela de observação, implemente essa
política em seus hooks de roteamento e verificação.

### Implantação com Feature Flag {#feature-flag-deployment}

Acompanhe o lançamento e o estado da flag separadamente. Teste se restaurar o
valor anterior da flag é seguro para os dados já gravados pelo novo código.

## Estratégias de rollback {#rollback-strategies}

### Rollback automatizado {#automated-rollback}

Se o hook de um alvo falhar, o Xec invoca seu `rollback` configurado e depois
`onError` com escopos de recuperação separados. O rollback pode ser executado após uma falha
em `beforeDeploy`, portanto verifique se algo foi alterado. Nunca desfaça uma implantação
posterior feita por outro operador. Um alvo com falha não reverte automaticamente
sucessos anteriores em outros alvos.

`deployer.rollback()` reimplanta uma versão sabidamente boa pela mesma
instância e exige um hook de rollback. Seu histórico de versões fica em memória.
Para um job posterior de CI, persista a versão anterior, as identidades dos alvos e o resultado da
implantação em um armazenamento com controle de acesso. Exercite a restauração com verificações reais de
compatibilidade de dados antes de habilitar o rollback automático.

## Configuração de implantação {#deployment-configuration}

### Configuração baseada em ambiente {#environment-based-config}

Resolva um nome de ambiente revisado para uma lista permitida de alvos. Mantenha segredos
no ambiente de implantação. Defina um `timeout` por alvo em milissegundos
e passe o `signal` do hook para operações que suportam cancelamento.

## Melhores práticas {#best-practices}

### 1. Verificações pré-implantação {#1-pre-deployment-checks}

Verifique a identidade pretendida, o digest do artefato, a revisão atual, a capacidade
e o caminho de recuperação antes da primeira alteração. Falhe diante de um alvo desconhecido.

### 2. Notificações de implantação {#2-deployment-notifications}

Notifique o responsável usando o resultado registrado. Relate falha de implantação,
falha de rollback e falha de notificação separadamente.

### 3. Registro de implantação {#3-deployment-logging}

Retenha a versão, o alvo, a duração e o resultado. O ensaio imprime o
resultado local completo. Para produção, remova erros sensíveis e credenciais antes de
publicar qualquer relatório.

## Solução de problemas {#troubleshooting}

### Problemas comuns {#common-issues}

| Observação | Verificação |
| --- | --- |
| Todos os alvos passam imediatamente | Sem `verify` ou `healthCheck`, a verificação de integridade padrão é bem-sucedida. |
| A sonda configurada nunca é executada | Um `verify` personalizado substitui a verificação integrada. Chame `await ctx.healthCheck()` nesse hook para incluí-la. |
| Uma distribuição falhou parcialmente | Inspecione cada alvo, incluindo `skipped`, `rollbackError` e `handlerError`. Reconcilie o estado ativo antes de tentar novamente. |
| Uma requisição com tempo limite excedido pode ter alterado o alvo | Leia a revisão ativa e o status da operação. Evite novas tentativas cegas. |

## Próximos passos {#next-steps}

Consulte [comandos personalizados](../../commands/custom/creating-commands.md) para registro
de comandos e [automação de testes](./testing.md) para testar caminhos de falha.

## Resumo {#summary}

Use o mesmo comando para ensaiar tanto o sucesso quanto a falha. Antes da produção,
substitua as operações de arquivo temporário por um mecanismo de implantação verificado
e comprove que uma candidata com falha mantém uma versão funcional disponível.
