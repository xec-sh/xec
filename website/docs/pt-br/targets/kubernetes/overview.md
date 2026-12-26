---
sidebar_position: 1
title: "Visão Geral de Alvos Kubernetes"
description: "Execução de comandos dentro de pods Kubernetes via kubectl exec, com direcionamento por pod/namespace/contêiner e contexto multi-cluster"
slug: "/pt-br/docs/targets/kubernetes/overview"
locale: "pt-br"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Visão Geral de Alvos Kubernetes {#kubernetes-target-overview}

## Visão Geral {#overview}

Os alvos Kubernetes executam comandos dentro de pods invocando o `kubectl exec`. O Xec não se comunica diretamente com a API do Kubernetes — ele aciona o binário `kubectl` da mesma forma que você faria a partir de um terminal. O adaptador fica em `packages/core/src/adapters/kubernetes/`.

## Pré-requisitos {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

O adaptador procura o `kubectl` nos locais de instalação comuns (Homebrew, Docker Desktop, caminhos padrão do Linux) e, caso contrário, recorre ao `kubectl` no `PATH`. Defina `kubectlPath` explicitamente se o seu estiver em outro lugar.

## Execução Básica {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)` recebe exatamente um argumento, seja a string abreviada ou um objeto de opções — os dois não podem ser combinados. Não existe `.container(...)` para encadear depois; defina-o na chamada inicial ou no sufixo `:container` da forma abreviada.

## Encadeamento {#chaining}

`$.k8s(...)` retorna um contexto que você pode refinar antes de executar qualquer coisa:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

Cada chamada retorna um novo contexto em vez de mutar o atual, portanto compõe-se como os outros adaptadores. `.env(...)` faz merge com o que já estava definido; o restante substitui.

## A API de Pod {#the-pod-api}

`.pod(name)` retorna um identificador vinculado a um pod, no namespace já definido no contexto, com mais recursos do que um exec simples:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

Tanto `pod.exec` quanto `pod.raw` retornam a mesma `ProcessPromise` que qualquer comando do Xec — `.nothrow()`, `.timeout()`, iteração de linhas com `for await` e `.pipe()` funcionam normalmente. Consulte [Execução em Pod](./pod-execution.md) e [Pods Multi-Contêiner](./multi-container.md) para seleção de contêiner, [Streaming de Logs](./log-streaming.md), [Encaminhamento de Portas](./port-forwarding.md) e [Operações de Arquivo](./file-operations.md) para conhecer cada recurso em detalhes.

## Cluster e Contexto {#cluster-and-context}

Cada chamada pode especificar seu próprio cluster:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

Sem `context`, um alvo executa contra o que `kubectl config current-context` estiver apontando no momento na máquina que o executa — defina-o explicitamente para qualquer operação que precise atingir um cluster específico independentemente do estado local do kubectl do operador.

Para definir padrões para todas as chamadas `$.k8s(...)` em vez de repeti-los, configure o adaptador uma vez antecipadamente:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

Os valores por alvo passados para uma chamada individual `$.k8s(...)` sobrescrevem esses padrões.

## Acesso de Baixo Nível ao Adaptador {#low-level-adapter-access}

Para recursos que a API de pod não cobre — verificar prontidão do pod, resolver um seletor de rótulos, executar um `kubectl` arbitrário — acesse o adaptador diretamente:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)` cria uma instância independente fora do motor, aceitando o mesmo formato de configuração de `configure()` acima. Ela não é gerenciada por `$`, portanto chame seu próprio `.dispose()` quando terminar de usá-la.

## Tratamento de Erros {#error-handling}

`executeKubectl` retorna `{ stdout, stderr, exitCode }` para uma saída comum diferente de zero por padrão. Passe `throwOnNonZeroExit: true` para rejeitá-la. Uma falha ao iniciar o processo (spawn), limite de saída, timeout ou cancelamento ainda rejeita; nunca é convertida em um resultado vazio bem-sucedido. Timeouts e cancelamentos aguardam a limpeza do processo pertencente.

Uma saída rejeitada do kubectl usa `ExecutionError` com `code: 'KUBERNETES_ERROR'` — stdout/stderr ficam em `.details`, não diretamente no erro:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## Relacionados {#related}

- [Execução em Pod](./pod-execution.md)
- [Pods Multi-Contêiner](./multi-container.md)
- [Encaminhamento de Portas](./port-forwarding.md)
- [Streaming de Logs](./log-streaming.md)
- [Operações de Arquivo](./file-operations.md)
- [Alvos Kubernetes em `.xec/config.yaml`](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — Execução de pod via CLI](../../commands/built-in/in.md)
