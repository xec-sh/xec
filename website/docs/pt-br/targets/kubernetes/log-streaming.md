---
sidebar_position: 5
title: "Streaming de Logs"
description: "Recupere ou acompanhe logs do Kubernetes com buffer limitado e conclusão explícita"
slug: "/pt-br/docs/targets/kubernetes/log-streaming"
locale: "pt-br"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# Streaming de Logs {#log-streaming}

Os identificadores de pod executam `kubectl logs` com o namespace, contexto e kubeconfig selecionados em `$.k8s(...)`. A recuperação única retorna texto; o streaming expõe um identificador com conclusão observável e encerramento aguardado.

## Recuperação Estática {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()` não acompanha em tempo real. Um código de saída diferente de zero do kubectl rejeita com `ExecutionError` e `code: 'KUBERNETES_ERROR'`.

## Streaming em Tempo Real {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

O callback recebe linhas completas, incluindo a quebra de linha original. Linhas vazias, espaços em branco e caracteres UTF-8 divididos entre blocos nativos são preservados. Uma linha final não terminada é entregue uma vez sem adicionar quebra de linha. Remover espaços ou formatar fica a critério do chamador.

`stream.completion` é resolvido após o processo filho e sua saída terminarem. Ele rejeita em caso de saída com falha, erro no callback, cancelamento, prazo (deadline) ou limite de buffer. `await stream.stop()` solicita a finalização e aguarda essa mesma conclusão; chamadas repetidas compartilham o resultado. A parada deliberada não fabrica um erro do kubectl, mas uma falha já observada continua sendo uma falha.

`follow()` habilita `follow: true`; suas opções omitem `follow` e `previous`:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## Prazos e Cancelamento {#deadlines-and-cancellation}

Streams com `follow` não possuem prazo por padrão. `timeout` é em milissegundos; `0` o desativa. Streams sem `follow` usam o prazo configurado no adaptador. `maxBuffer` limita cada linha de log e o stderr capturado em vez de reter o stream inteiro. Um limite ou prazo interrompe o processo kubectl pertencente antes que `completion` rejeite.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

Passe o `AbortSignal` da operação proprietária ao incorporar esta API. Em um script CLI do Xec, `getExecutionSignal()` expõe o escopo de cancelamento cooperativo do comando; não instale manipuladores de sinais de processo concorrentes.

## Streaming Específico de Contêiner {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Forma de Adaptador de Baixo Nível {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## Múltiplos Pods {#multiple-pods}

Não há agregação integrada. Assuma a propriedade de cada stream, anexe manipuladores de conclusão e aguarde todos os encerramentos. O bloco `finally` também cobre o caso de um stream posterior falhar ao iniciar depois que um anterior já foi aberto.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## Melhores Práticas {#best-practices}

- Limite `tail` para restringir o histórico inicial entregue antes de acompanhar o stream.
- Observe `completion`; receber um identificador não prova que um stream permaneça saudável.
- Aguarde `stop()` antes de liberar os recursos pertencentes à sua operação.
- `previous: true` exige uma instância anterior real do contêiner; não há fallback.
