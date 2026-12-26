---
title: "Adaptador Kubernetes"
description: "Execução de comandos em pods Kubernetes via kubectl"
slug: "/pt-br/docs/core/execution-engine/adapters/k8s-adapter"
locale: "pt-br"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Adaptador Kubernetes {#kubernetes-adapter}

O adaptador Kubernetes permite executar comandos em pods Kubernetes existentes, com encaminhamento de portas, acesso a logs e cópia de arquivos implementados sobre o `kubectl`.

## Visão Geral {#overview}

O adaptador Kubernetes (`packages/core/src/adapters/kubernetes/index.ts`) invoca o `kubectl` e oferece:

- **Execução de comandos em pods**, incluindo um contêiner específico em um pod multi-contêiner
- **Encaminhamento de portas** para um pod
- **Recuperação e streaming de logs**
- **Cópia de arquivos** para/de um pod (via `kubectl cp`)
- **Direcionamento por namespace e contexto**

Ele não cria, atualiza (patch) nem exclui recursos do cluster — nada de pods, Jobs, ConfigMaps, Secrets ou Namespaces. Tudo aqui tem como alvo um pod que já existe; criar um está fora do escopo, da mesma forma que o adaptador SSH não provisiona o host ao qual se conecta.

## Uso Básico {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)` retorna um `K8sExecutionContext` com a mesma API fluente que todos os outros alvos possuem (`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer`, e assim por diante) — uma etapa escrita para um alvo K8s funciona da mesma maneira que funcionaria contra SSH, Docker ou local.

## Configuração do Pod {#pod-configuration}

### Trabalhando com Pods Existentes {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions` também aceita `context` (qual contexto de cluster usar — sem ele, usa o que `kubectl config current-context` estiver apontando) e `kubeconfig` (caminho para um arquivo kubeconfig específico):

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## Namespace e Contexto {#namespace-and-context}

Não há API de gerenciamento de namespaces (`createNamespace`, `deleteNamespace` e similares não existem) — `namespace` em um alvo apenas seleciona em qual namespace o `kubectl` procura pelo pod que você indicar:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### Movendo Dados Entre Pods {#moving-data-between-pods}

Não há um método dedicado de cópia entre namespaces; capture a saída e interpole-a no próximo comando, da mesma forma que faria localmente:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## Encaminhamento de Portas {#port-forwarding}

O encaminhamento de portas é um método em um **pod**, acessado via `.pod(name)` — não existe `$.k8s.portForward(...)`; `k8s` é um método, não um namespace, e o encaminhamento não fica exposto diretamente no contexto:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward` possui `.localPort`, `.remotePort`, `.isOpen` e `.close()`. Para mais de uma porta no mesmo pod, abra mais de um encaminhamento — não há formato em lote ou multi-porta.

## Logs {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### Streaming de Logs {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### Logs em Vários Pods {#logs-across-several-pods}

Não há chamada de agregação baseada em rótulos (labels). Liste os pods correspondentes diretamente com o `kubectl` e leia cada um:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` e `.isPodReady(pod, namespace?)` também existem e fazem uma versão para um único pod disso (primeira correspondência para um seletor de rótulos e uma verificação de prontidão), acessíveis via `($.getAdapter('kubernetes'))` com um cast para `KubernetesAdapter`, mas para qualquer coisa além de um pod, `kubectl get pods` é mais simples.

## Operações de Arquivo {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

Não há opção de compactação — `copyTo`/`copyFrom` executam o `kubectl cp` exatamente como ele se comporta na linha de comando. Essas são as chamadas nativas de pod; a interface uniforme entre alvos acessa o mesmo `kubectl cp` por meio de `$.k8s(pod).transfer.upload(local, remote)` e `.download(remote, local)`, que carregam o namespace, o contêiner e o contexto de cluster do alvo. Apenas a gramática de URL de `$.transfer.copy()` não tem suporte a Kubernetes — ela lida com caminhos locais/SSH/Docker.

## Pods Multi-Contêiner {#multi-container-pods}

Um contêiner sidecar — um proxy de malha de serviços como o do Istio, um agente de logs ou qualquer coisa executando ao lado do contêiner principal no mesmo pod — é acessado da mesma forma que qualquer outro contêiner: informando seu nome explicitamente.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

Não há uma chamada dedicada para "listar contêineres neste pod" — leia diretamente com `kubectl get pod`: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## Tratamento de Erros {#error-handling}

Falhas lançam `KubernetesError` ou `CommandError`, ambos estendendo `ExecutionError` com um campo `kind` para ramificar a lógica em vez de um código de erro específico:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## Detalhes de Implementação {#implementation-details}

O adaptador Kubernetes está implementado em:
- `packages/core/src/adapters/kubernetes/index.ts` — adaptador principal, invocação do `kubectl`, encaminhamento de portas, streaming de logs e cópia de arquivos
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — `K8sExecutionContext`/`K8sPod`, a API fluente mostrada ao longo desta página
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — análise de alvos e utilitários

## Veja Também {#see-also}

- [Adaptador SSH](/pt-br/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador Docker](/pt-br/docs/core/execution-engine/adapters/docker-adapter)
- [Streaming](/pt-br/docs/core/execution-engine/features/streaming)
