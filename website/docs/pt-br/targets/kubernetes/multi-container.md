---
sidebar_position: 3
title: "Pods Multicontêiner"
description: "Direcionando comandos para contêineres específicos em pods Kubernetes multicontêiner"
slug: "/pt-br/docs/targets/kubernetes/multi-container"
locale: "pt-br"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# Pods Multicontêiner {#multi-container-pods}

Um pod pode executar vários contêineres — um processo principal junto a sidecars para logging, proxy ou métricas. `kubectl exec` executa em exatamente um contêiner por chamada, portanto a opção `container` do Xec escolhe qual deles usar.

## Direcionando para um Contêiner {#targeting-a-container}

`container` é definido no momento em que o alvo é criado — por meio da forma de objeto ou do sufixo `:container` da notação abreviada — e não por encadeamento:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

Sem `container`, `kubectl exec` usa o padrão do pod (seu primeiro contêiner).

## Descobrindo Contêineres {#discovering-containers}

Não há uma listagem de contêineres no nível do Xec — consulte o `kubectl` diretamente por meio do adaptador:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## Executando um Comando em Todos os Contêineres {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

Cada contêiner recebe seu próprio processo `kubectl exec` — não há execução em lote, portanto isso gera um subprocesso por contêiner por comando.

## Contêineres Compartilham a Rede do Pod {#containers-share-the-pods-network}

Todos os contêineres de um pod compartilham um único namespace de rede e, portanto, um único IP. Um contêiner que escuta na porta 8080 é acessível em `localhost:8080` a partir de qualquer outro contêiner no mesmo pod, e o [encaminhamento de portas](./port-forwarding.md) aponta para o pod, não para um contêiner específico — não existe opção `container` em `portForward`. Escolha o contêiner escolhendo a porta remota certa, e não nomeando o contêiner.

## Relacionados {#related}

- [Execução em Pods](./pod-execution.md) para TTY, stdin, modo shell/raw e tratamento de erros — todos se aplicam da mesma forma por contêiner.
- [Encaminhamento de Portas](./port-forwarding.md)
- [Operações de Arquivo](./file-operations.md)
