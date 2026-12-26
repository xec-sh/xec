---
title: "Reutilização de Conexões"
description: "Evite handshakes SSH repetidos sem compartilhar tempos de vida das operações"
slug: "/pt-br/docs/core/execution-engine/performance/connection-reuse"
locale: "pt-br"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Reutilização de Conexões {#connection-reuse}

Reutilize conexões SSH autenticadas para operações relacionadas. Mantenha o cancelamento, a saída e as evidências de conclusão separados para cada comando.

## Visão Geral {#overview}

A reutilização de conexões é específica de cada adaptador:

- **SSH** mantém um pool de conexões ativas agrupadas por sua identidade completa de autenticação e confiança.
- **Docker** e **Kubernetes** invocam sua CLI nativa para cada comando. Qualquer reutilização de conexão com o daemon pertence a essas ferramentas, não a um pool do Xec.
- A execução **Local** inicia um processo e não possui conexão de transporte para reutilizar.

A futura implementação 0.13 move o pool de SSH para `@xec-sh/ssh`. O Core utiliza esse único responsável em vez de manter seu próprio pool duplicado. Consulte [Pool de Conexões](/pt-br/docs/core/execution-engine/features/connection-pooling) para limites de versão, padrões e comportamento em caso de falha.

## Pool de Conexões SSH {#ssh-connection-pooling}

### Reutilização Automática {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Ambos os contextos compartilham o mesmo motor e a mesma identidade efetiva de conexão. Criar um contexto não abre a conexão; o primeiro comando abre e autentica um transporte. Uma senha, chave, agente ou política de confiança diferente obtém uma conexão separada.

### Configuração do Pool {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

A capacidade inclui autenticações pendentes e concessões de túneis de longa duração. Um pool ocupado recusa uma nova identidade em vez de despejar uma operação ativa. A limpeza por tempo máximo de vida (max-age) e ociosidade é aplicada quando uma conexão não está mais em uso. As antigas configurações `multiplexing` não implementavam sockets de controle do OpenSSH e são rejeitadas na versão 0.13.

### Observando o Pool {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` conta conexões, não comandos. Um evento de reconexão anuncia uma tentativa, não seu sucesso. Nenhum dos eventos comprova que uma mutação remota foi concluída; use o resultado do comando e reconcilie resultados desconhecidos.

## Docker e Kubernetes {#docker-and-kubernetes}

Cada comando é uma invocação separada de `docker exec`/`docker run` ou `kubectl exec`. Mantenha contextos de alvo para legibilidade e configuração comum; não espere um transporte persistente ao estilo SSH nem configure um pool inexistente para esses adaptadores.

## Melhores Práticas {#best-practices}

Reutilize um motor entre trabalhos relacionados, descarte-o após o término desse trabalho e limite a concorrência à capacidade real do servidor. Observe handshakes com falha separadamente da latência dos comandos. Não avalie o desempenho de uma conexão já aquecida como se fosse um login frio e não ignore a verificação de host para reduzir a latência. Na versão 0.13, cada empréstimo do pool revalida a chave de host salva em relação à política de confiança atual.

## Implementação {#implementation}

- `packages/ssh/src/connection-pool.ts`: propriedade de conexões e ouvintes (listeners).
- `packages/core/src/adapters/ssh/index.ts`: adaptação de comandos/streams/resultados no Core.

## Veja Também {#see-also}

- [Pool de Conexões](/pt-br/docs/core/execution-engine/features/connection-pooling)
- [Otimização de Desempenho](/pt-br/docs/core/execution-engine/performance/optimization)
- [Adaptador SSH](/pt-br/docs/core/execution-engine/adapters/ssh-adapter)
- [Execução Paralela](/pt-br/docs/core/execution-engine/performance/parallel-execution)
