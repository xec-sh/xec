---
sidebar_position: 2
title: "Orquestração de Contêineres"
description: "Gerencie serviços Docker e workloads Kubernetes através do Xec"
slug: "/pt-br/docs/guides/infrastructure/container-orchestration"
locale: "pt-br"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Orquestração de Contêineres {#container-orchestration}

## Problema {#problem}

Uma implantação em contêiner combina seleção de artefatos, ciclo de vida do serviço e
prontidão da aplicação. O Xec fornece APIs compartilhadas de comando e de serviço Docker para que
os scripts possam manter essas operações explícitas e verificar seus resultados.

## Pré-requisitos {#prerequisites}

- Xec CLI e seus pacotes públicos
- Um daemon Docker em execução para os exemplos de Docker
- kubectl e um kubeconfig autorizado para os exemplos de Kubernetes
- Imagens de aplicação, manifestos e verificações de integridade correspondentes aos exemplos

## Solução {#solution}

### Passo 1: Gerenciamento de contêineres Docker {#step-1-docker-container-management}

Declare o candidato com a API fluente pública. Dê a ele um nome distinto e
uma verificação de integridade da aplicação antes de iniciá-lo. Este exemplo pressupõe que a imagem
sirva HTTP na porta 3000 e inclua Node.js com suporte a `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Mantenha o serviço ativo até que o candidato passe na verificação de prontidão e a troca
declarada de tráfego seja bem-sucedida. Use `$.docker().container(name)` para inspecionar ou controlar
um serviço existente por meio da mesma interface de ciclo de vida.

### Passo 2: Fluxos de trabalho com Docker Compose {#step-2-docker-compose-workflows}

Um arquivo Compose é dono das dependências de serviço, volumes e verificações de integridade. Selecione
um único nome de projeto de forma consistente durante o build, inicialização, execução de comandos e logs.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

O comando de prontidão testa o próprio serviço. Um nome aparecendo em `compose
ps` não comprova prontidão nem a versão implantada da aplicação. Para
implantação blue-green, dê a cada lado seu próprio projeto Compose, verifique o
candidato e direcione o tráfego por meio do roteador configurado da aplicação.

### Passo 3: Deployments no Kubernetes {#step-3-kubernetes-deployments}

Execute operações de cluster por meio do motor de comando compartilhado com contexto
e namespace explícitos. `$.k8s()` fornece execução em pods, transferência de arquivos, logs e encaminhamento
de portas.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Sondas de prontidão (readiness) e atividade (liveness) pertencem ao manifesto versionado. Um rollout também deve
passar pelas verificações de aceitação da aplicação antes da desativação da versão
anterior.

### Passo 4: Orquestração híbrida {#step-4-hybrid-orchestration}

Uma sonda compartilhada pode operar em alvos locais do Docker e do Kubernetes. Mantenha a identidade do
alvo no resultado para que o operador possa localizar uma carga de trabalho com falha.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Use tarefas do Xec para o grafo de build ao redor e hooks de implantação para
ativação e rollback específicos da aplicação. [Tarefas](../../configuration/tasks/overview.md),
[Operações de implantação](../../ops/deploy.md)

### Passo 5: Gerenciamento de registro de contêineres {#step-5-container-registry-management}

Use uma credencial de registro com escopo limitado por meio da entrada padrão. Verifique a imagem antes
de publicar e retenha seu digest junto ao registro de lançamento.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Configure a retenção do registro em relação às referências ativas e de rollback. Desativar
imagens é uma operação separada de publicar uma nova.

## Boas práticas {#best-practices}

- Fixe versões de imagem e registre digests do registry.
- Declare limites de recursos e verificações de prontidão em cada carga de trabalho.
- Vincule portas de teste locais ao loopback quando o acesso externo for desnecessário.
- Mantenha o contexto e o namespace do Kubernetes explícitos.
- Preserve o lançamento anterior até que a aceitação seja concluída.
- Inspecione falhas de comando e resultados parciais antes de repetir mutações.

## Armadilhas comuns {#common-pitfalls}

Um estado `unhealthy` contém o texto `healthy`. Compare valores estruturados de integridade
exatamente ou use os métodos `status()` e `waitForReady()` do serviço fluente.
Mantenha a prontidão da aplicação separada da existência do processo.

## Solução de problemas {#troubleshooting}

### Problema: Contêiner falha ao iniciar {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Problema: Pod preso em Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Problema: Erros ao baixar imagem {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Inspecione os eventos do pod e a referência configurada do segredo de pull de imagem. Mantenha
o conteúdo das credenciais fora da saída de diagnóstico.

### Problema: Descoberta de serviço falhando {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Guias relacionados {#related-guides}

- [Gerenciamento de servidores](./server-management.md)
- [Trabalhando entre ambientes](./multi-environment.md)
- [Tratamento de erros](../advanced/error-handling.md)
