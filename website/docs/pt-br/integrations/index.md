---
title: "Integrações"
description: "Guias de integração para CI/CD, provedores de nuvem e ferramentas de terceiros"
slug: "/pt-br/docs/integrations"
locale: "pt-br"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Integrações {#integrations}

## Visão Geral {#overview}

Comece com uma [tarefa de verificação](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
que rode na máquina de desenvolvimento. O provedor provisiona o runner, faz checkout
da revisão e instala as dependências travadas pelo lockfile. Execute essa mesma tarefa lá
antes de adicionar ambientes ou credenciais de entrega.

## Plataformas de CI/CD {#cicd-platforms}

### Integrações Disponíveis {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Workflows do GitHub Actions com Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) - Pipelines do GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) - Integração com pipelines do Jenkins
- [Integração com AWS](../recipes/integration/aws-integration.md) - Integração com serviços da AWS

Para orientações gerais de CI/CD:
- [Guia de Pipelines de CI/CD](../guides/automation/ci-cd-pipelines.md) - Construindo pipelines de CI/CD com Xec

## Plataformas de Contêiner e Orquestração {#container--orchestration-platforms}

### Docker {#docker}
- [Targets Docker](../targets/docker/overview.md) - Configuração de targets Docker
- [Docker Compose](../targets/docker/compose-integration.md) - Integração com Docker Compose
- [Ciclo de Vida de Contêineres](../targets/docker/container-lifecycle.md) - Gerenciamento de contêineres
- [Redes no Docker](../targets/docker/networking.md) - Configuração de rede
- [Volumes no Docker](../targets/docker/volume-management.md) - Gerenciamento de volumes

### Kubernetes {#kubernetes}
- [Targets Kubernetes](../targets/kubernetes/overview.md) - Configuração de targets K8s
- [Execução em Pods](../targets/kubernetes/pod-execution.md) - Execução em pods
- [Encaminhamento de Portas](../targets/kubernetes/port-forwarding.md) - Encaminhamento de serviços
- [Streaming de Logs](../targets/kubernetes/log-streaming.md) - Logs em tempo real
- [Pods Multicontêiner](../targets/kubernetes/multi-container.md) - Configurações complexas de pods

## Fluxos de Trabalho de Desenvolvimento {#development-workflows}

### Receitas de Deploy {#deployment-recipes}
- [Deploy de Node.js](../recipes/deployment/node-app-deploy.md) - Deploy de aplicações Node.js
- [Deploy de Sites Estáticos](../recipes/deployment/static-site-deploy.md) - Deploy de sites estáticos
- [Deploy com Docker](../recipes/deployment/docker-deploy.md) - Deploy de contêineres
- [Deploy no Kubernetes](../recipes/deployment/k8s-deploy.md) - Automação de deploy em K8s

### Gerenciamento de Infraestrutura {#infrastructure-management}
- [Gerenciamento de Servidores](../guides/infrastructure/server-management.md) - Gerenciamento de múltiplos servidores
- [Orquestração de Contêineres](../guides/infrastructure/container-orchestration.md) - Fluxos de trabalho com Docker/K8s

## Exemplos Rápidos de Integração {#quick-integration-examples}

### GitHub Actions {#github-actions}

Use o [workflow completo](../recipes/integration/github-actions.md#complete-cicd-workflow)
para configurar o Node e o binário fixado do pnpm. Após a instalação congelada, uma única
etapa executa as verificações.

```yaml
- run: pnpm exec xec run ci
```

### Integração com Docker {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### Integração com AWS {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Deploy no Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Integração com GitLab CI {#gitlab-ci-integration}

A [receita do GitLab](../recipes/integration/gitlab-ci.md) usa npm. Execute
`npm ci` seguido de `npx --no-install xec run ci` no job de verificação.
Mantenha as credenciais de ambiente em um job protegido separado.

### Pipeline do Jenkins {#jenkins-pipeline}

Ambos os [estilos de pipeline do Jenkins](../recipes/integration/jenkins.md) executam a mesma
tarefa após o checkout e a instalação. Use rótulos de agente para selecionar um runtime.
Capture o código de saída da tarefa antes de processar os relatórios.

## Padrões de Integração {#integration-patterns}

### Manipuladores de Webhook {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### Integrações de API {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Notificações no Slack {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Automação Orientada a Eventos {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Considerações de Segurança {#security-considerations}

### Gerenciamento de Segredos {#secret-management}

1. **Nunca faça commit de segredos** no controle de versão
2. **Use variáveis de ambiente** ou serviços de gerenciamento de segredos
3. **Faça rotação de credenciais** regularmente
4. **Limite o escopo dos segredos** às permissões mínimas necessárias
5. **Audite o acesso a segredos** por meio de logs

Para manipulação segura de credenciais, consulte:
- [Comando Secrets](../commands/built-in/secrets.md) - Gerenciando segredos com Xec

### Segurança de Rede {#network-security}

1. **Use chaves SSH** em vez de senhas
2. **Implemente listas de permissão de IP** sempre que possível
3. **Use VPN ou bastion hosts** para acesso à produção
4. **Habilite logs de auditoria** para todas as operações
5. **Use TLS/SSL** para todas as comunicações

## Otimização de Performance {#performance-optimization}

### Pool de Conexões {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Para saber mais sobre pool de conexões:
- [Pool de Conexões](../core/execution-engine/features/connection-pooling.md) - Gerenciamento de conexões SSH

### Estratégias de Cache {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

1. **Falhas de autenticação** - Verifique credenciais e permissões
2. **Timeouts de rede** - Ajuste os valores de timeout e verifique a conectividade
3. **Limitação de taxa (rate limiting)** - Implemente backoff e lógica de retentativa
4. **Mudanças na API** - Mantenha SDKs e integrações atualizados
5. **Limites de recursos** - Monitore e escale adequadamente

### Técnicas de Depuração {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## Documentação Relacionada {#related-documentation}

- [Pipelines de CI/CD](../guides/automation/ci-cd-pipelines.md) - Boas práticas de CI/CD
- [Referência da API](../api/index.md) - Documentação da API principal
- [Configuração](../configuration/overview.md) - Guia de configuração
- [Receitas](../recipes/index.md) - Exemplos de integração
- [Padrões](../patterns/index.md) - Padrões comuns e boas práticas
