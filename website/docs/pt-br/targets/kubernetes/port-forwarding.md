---
sidebar_position: 4
title: "Encaminhamento de Portas"
description: "Encaminhamento de portas no Kubernetes para acesso local a serviços de pods"
slug: "/pt-br/docs/targets/kubernetes/port-forwarding"
locale: "pt-br"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# Encaminhamento de Portas {#port-forwarding}

O encaminhamento de portas executa `kubectl port-forward` como um processo filho e vincula uma porta local a uma porta de pod. Ele tem como alvo o namespace de rede compartilhado do pod, não um contêiner individual — consulte [Pods Multi-Contêiner](./multi-container.md).

## Porta Local Fixa {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## Porta Local Dinâmica {#dynamic-local-port}

Deixe o kubectl solicitar uma porta local ao sistema operacional. A `localPort` retornada é o listener real informado pelo kubectl, não um candidato aleatório escolhido antecipadamente:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## Estado do Encaminhamento {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

Sempre feche os encaminhamentos abertos — cada um é um subprocesso `kubectl` ativo:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## Prazos, Cancelamento e Propriedade {#deadlines-cancellation-and-ownership}

Ambos os métodos do pod aceitam `{ timeout, signal, maxBuffer }` como argumento final.
`timeout` limita a prontidão em milissegundos (`0` desabilita esse prazo). O
sinal permanece anexado após a prontidão, de modo que o cancelamento também fecha
um encaminhamento aberto. O contexto e o kubeconfig do destino do pod se aplicam à
operação.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

A promise é rejeitada se o kubectl sair antes de reportar prontidão, mesmo com código
de saída zero. `close()` aguarda o encerramento nativo; o descarte do adaptador
também aguarda seus encaminhamentos abertos ou em inicialização. Um encaminhamento
pronto pode parar mais tarde: `isOpen` reflete esse estado, e a conectividade no
nível da aplicação ainda precisa ser verificada.

## Múltiplos Encaminhamentos {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## Forma de Adaptador de Baixo Nível {#low-level-adapter-form}

Sem um handle de pod, o `portForward` do próprio adaptador exige um `.open()` explícito — diferentemente da API do pod, ele não abre automaticamente:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## Tratamento de Erros {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## Boas Práticas {#best-practices}

- Prefira portas dinâmicas (`portForwardDynamic`) para evitar conflitos de portas locais.
- Aguarde `close()` em um bloco `finally` e passe o signal da operação proprietária. Scripts CLI do Xec usam seu escopo de cancelamento em vez de manipuladores de sinal de processo concorrentes.
- `kubectl port-forward` vincula-se apenas a localhost por padrão; os encaminhamentos não ficam acessíveis de outras máquinas sem configuração adicional.
- Teste a conectividade antes de depender de um encaminhamento: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
