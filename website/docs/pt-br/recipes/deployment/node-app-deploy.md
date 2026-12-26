---
title: "Deploy de Aplicação Node.js"
description: "Faça o deploy de serviços Node.js com contratos explícitos de release e aceitação"
slug: "/pt-br/docs/recipes/deployment/node-app-deploy"
locale: "pt-br"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deploy de Aplicação Node.js {#nodejs-application-deployment}

## Problema {#problem}

Uma atualização de código-fonte, instalação de dependências, troca de processo e aplicação saudável são estados diferentes. O deploy deve preservar essa distinção e fornecer um caminho de recuperação conhecido.

## Solução {#solution}

Use o `Deployer` compartilhado para coordenar os targets. A aplicação detém a instalação da release, o gerenciador de processos, a compatibilidade do banco de dados e o registro durável da release anterior. O Xec coordena os hooks e relata o resultado de cada target; ele não infere esse protocolo a partir de um `git pull` ou de um nome de processo.

## Exemplo Rápido {#quick-example}

O target já contém os scripts de pacote revisados `deploy:release` e `verify:release`. Passe um identificador imutável de release em vez de `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Esses dois scripts de pacote precisam de fato instalar/ativar e verificar essa release. O Xec não fornece comandos com esses nomes específicos da aplicação.

## Receita Completa de Deploy {#complete-deployment-recipe}

### Configuração {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Provisione a chave de host esperada e as credenciais antes de executar. O ponto de entrada de deploy da aplicação deve serializar atualizações conflitantes na mesma instalação.

### Script de Deploy {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` verifica o arquivo compactado, a compatibilidade e a release de recuperação disponível sem trocar processos. `deploy:activate` alterna a instalação. `verify:release` verifica tanto a identidade quanto o comportamento. `deploy:restore-reviewed` restaura o estado durável previamente aceito e o verifica; ele deve ser seguro caso a preparação tenha falhado antes da ativação. Defina esses scripts no projeto de destino. O resultado em memória do `Deployer` não é um registro durável de releases.

### Verificações Pré-deploy {#pre-deployment-checks}

Antes da primeira mutação, verifique a identidade do target, o espaço em disco disponível, o digest exato do artefato, a compatibilidade de esquema e o artefato de recuperação. Execute as verificações declaradas do projeto:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Não reinstale dependências de produção no diretório ativo como uma sonda de pré-verificação.

### Validação Pós-deploy {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

Apenas HTTP 200 não consegue distinguir a nova release do processo antigo que ainda está servindo tráfego.

## Deploy sem Tempo de Inatividade {#zero-downtime-deployment}

A disponibilidade depende do contrato de prontidão da aplicação, da capacidade de reserva, da drenagem de conexões e de transições de estado compatíveis. Uma estratégia rolling controla apenas a ordenação dos targets; ela não transforma um único processo ou uma migração incompatível em uma atualização sem tempo de inatividade. Teste a transição real e a recuperação antes de oferecer essa garantia.

## Deploy Baseado em Docker {#docker-based-deployment}

Use a [receita de deploy com Docker](docker-deploy.md) para uma imagem imutável e um projeto Compose explícito. Evite construir em cada host de produção ou reatribuir a tag de uma imagem desconhecida como a release anterior.

## Exemplos de Uso {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

O identificador do exemplo deve ser substituído por uma release real e preparada disponível para o target.

## Boas Práticas {#best-practices}

Mantenha preparação, ativação e aceitação separadas. Retenha o artefato anterior e a política de recuperação de dados. Use um bloqueio por instalação, operações limitadas e verificações explícitas de identidade da aplicação. Não tente novamente uma mutação parcialmente concluída até que seu resultado seja conhecido.

## Padrões Comuns {#common-patterns}

### Configuração Específica por Ambiente {#environment-specific-configuration}

Resolva a configuração declarada em vez de interpretar o nome do ambiente como um hostname:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Um target de produção ausente falha; ele nunca seleciona silenciosamente a máquina local.

### Deploy Paralelo {#parallel-deployment}

Para instalações independentes, configure o `Deployer` com `strategy: 'rolling'` e um limite revisado de `maxConcurrent`. Os hooks devem resolver `ctx.target` para o motor dessa instalação. Evite um segundo `Promise.all` sem limites ao redor de um deploy já gerenciado.

### Deploy Sequencial com Validação {#sequential-deployment-with-validation}

Use `maxConcurrent: 1` e `abortOnFirstFailure: true`. O próximo target só inicia após os hooks e a verificação do target anterior serem concluídos; um target com falha e os targets ignorados permanecem visíveis no resultado.

## Solução de Problemas {#troubleshooting}

### O Deploy Falha {#deployment-fails}

Inspecione o resultado e o target nomeado antes de tentar novamente:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

O `deploy:status` da aplicação deve identificar a release selecionada e qualquer transição incompleta.

### Procedimento de Rollback {#rollback-procedure}

Use a release de recuperação registrada e seu artefato verificado, não uma revisão do Git adivinhada. O hook de rollback tem seu próprio escopo limitado de recuperação e sua falha é relatada separadamente. Restaurar o código não reverte alterações de banco de dados; migrações de dados incompatíveis exigem seu próprio plano de recuperação.

## Tópicos Relacionados {#related-topics}

- [Deploy com Docker](docker-deploy.md)
- [Verificações de Saúde](../maintenance/health-checks.md)
- [Backup e Restauração](../maintenance/backup-restore.md)
- [API de Deploy](../../ops/deploy.md)
