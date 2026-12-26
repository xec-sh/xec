---
title: "Implantação de contêineres Docker"
description: "Implante imagens de contêiner imutáveis com prontidão explícita e recuperação"
slug: "/pt-br/docs/recipes/deployment/docker-deploy"
locale: "pt-br"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Implantação de contêineres Docker {#docker-container-deployment}

## Problema {#problem}

Implantar uma imagem de contêiner exata preservando dados persistentes e mantendo uma imagem de recuperação utilizável.

## Solução {#solution}

Deixe o Docker Compose gerenciar a declaração do serviço e o Xec gerenciar a execução de comandos e a aceitação. Use um digest de imagem registrado, um projeto Compose nomeado e um healthcheck real da aplicação. Um contêiner em execução não está automaticamente saudável.

## Exemplo rápido {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

O projeto fornece `verify:container-release`, que verifica a identidade e o comportamento da aplicação em execução. A [opção wait do Compose](https://docs.docker.com/reference/cli/docker/compose/up/) usa o contrato de saúde declarado pelo serviço.

## Receitas completas de implantação Docker {#complete-docker-deployment-recipes}

### Configuração {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Adicione volumes revisados, limites e segredos da aplicação à declaração do projeto. Não coloque uma senha de banco de dados ou uma imagem `latest` mutável em um exemplo reutilizável.

### Build e implantação Docker em múltiplos estágios {#multi-stage-docker-build-and-deploy}

Construa uma vez com o Dockerfile multi-estágio da aplicação e depois publique esse artefato. O commit de origem é usado como tag para descoberta; resolva e registre o digest do registro antes da implantação.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

O Dockerfile e o lockfile controlam a instalação de dependências e as entradas de build. O Xec não gera um segundo processo de build para a aplicação.

### Implantação Blue-Green {#blue-green-deployment}

Blue-green exige dois slots de serviço independentes, uma troca de tráfego revisada e drenagem (draining). Mantenha essas definições no orquestrador da aplicação. Os hooks do Deployer a seguir coordenam um protocolo de slots existente; o nome da estratégia no Xec por si só não cria um balanceador de carga.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Os scripts nomeados do pacote devem implementar identidade durável de slot, prontidão, roteamento, drenagem e recuperação. Mantenha o slot anterior até que a aceitação da aplicação seja bem-sucedida.

### Gerenciamento de registro Docker {#docker-registry-management}

Autentique-se usando o mecanismo de credenciais do executor de CI e, em seguida, use a referência de repositório fixada. Não imprima senhas com echo nem as incorpore em um comando shell. A aposentadoria de imagens é uma política de retenção separada; não remova todas as imagens do host nem exclua o digest aceito anteriormente como parte da implantação.

### Monitoramento e logs de contêineres {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Use a [receita de health check](../maintenance/health-checks.md) para prontidão explícita e a [receita de logs](../maintenance/log-aggregation.md) para atribuição de origem.

## Exemplos de uso {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Salve o exemplo rápido nesse caminho e substitua o digest ilustrativo pelo digest aceito no registro.

## Melhores práticas {#best-practices}

Mantenha explícitos a identidade da imagem, o nome do projeto Compose e a propriedade dos volumes. Verifique a compatibilidade de esquema antes de substituir a aplicação. Preserve o digest anterior. `up` pode substituir contêineres; não é inerentemente uma operação sem pausa.

## Solução de problemas {#troubleshooting}

### O contêiner não inicia {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Verifique o digest exato da imagem, o comando, o ambiente e o healthcheck declarado antes de alterar a política de reinicialização.

### Alto uso de memória {#high-memory-usage}

Inspecione as métricas do contêiner alvo e os limites configurados. Não encerre contêineres de outro projeto para fazer um teste passar.

### Problemas de rede {#network-issues}

Verifique as redes declaradas, as publicações de loopback e o listener de destino. Uma conexão de rede Docker e uma resposta HTTP de saúde estabelecem condições diferentes.

## Tópicos relacionados {#related-topics}

- [Implantação Node.js](node-app-deploy.md)
- [Implantação Kubernetes](k8s-deploy.md)
- [Backup e restauração](../maintenance/backup-restore.md)
