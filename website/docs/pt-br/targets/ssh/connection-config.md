---
sidebar_position: 3
title: "Configuração de Conexão SSH"
description: "Pool de conexões, timeouts e configuração SSH em nível de adaptador"
slug: "/pt-br/docs/targets/ssh/connection-config"
locale: "pt-br"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Configuração de Conexão SSH {#ssh-connection-configuration}

## Visão Geral {#overview}

Existem dois níveis diferentes de configuração. As opções por comando (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) são abordadas em [Autenticação](./authentication.md) e vão em cada chamada `$.ssh({...})`. Esta página aborda o outro nível: configurações em nível de adaptador — dimensionamento do pool de conexões, concorrência de SFTP, padrões de sudo — que se aplicam a toda conexão SSH que o processo estabelece e são configuradas uma única vez, não por chamada.

## Pool de Conexões {#connection-pooling}

O pooling vem ativado por padrão. Chamadas ao mesmo host por meio do mesmo contexto `$.ssh(...)` reutilizam uma mesma conexão subjacente:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

As conexões são agrupadas em pool por usuário, host, porta **e** uma impressão digital das credenciais (chave/frase secreta/senha, com hash — nunca armazenadas ou registradas em texto claro). Duas chamadas com credenciais diferentes para o mesmo `user@host` obtêm conexões separadas em vez de compartilharem uma silenciosamente.

### Padrões do Pool {#pool-defaults}

| Configuração | Padrão | Significado |
|---|---|---|
| `enabled` | `true` | Ativa/desativa o pooling |
| `maxConnections` | `10` | Limite por instância do adaptador |
| `idleTimeout` | `300000` (5 min) | Conexões ociosas são fechadas após esse tempo |
| `maxLifetime` | `3600000` (1 hora) | Conexões ociosas tornam-se elegíveis para reciclagem após esse tempo; concessões ativas são mantidas |
| `keepAlive` | `true` | Envia keep-alive em intervalos regulares |
| `keepAliveInterval` | `30000` (30s) | Com que frequência enviar |
| `autoReconnect` | `true` | Reconecta uma conexão do pool encontrada inativa na retirada |
| `maxReconnectAttempts` | `3` | Antes de desistir e abrir uma nova conexão |
| `reconnectDelay` | `1000` | Atraso base entre tentativas de reconexão (multiplicado pelo número da tentativa) |

O keep-alive usa requisições de transporte SSH. Ele não executa comandos shell no host remoto.

### Aplicando Configuração em Nível de Adaptador {#applying-adapter-wide-configuration}

Não há configuração de pool por alvo em `.xec/config.yaml` — o resolvedor de alvos da CLI (`apps/xec/src/utils/command-base.ts`) apenas encaminha `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` e `env` de um alvo configurado para `$.ssh(...)`. Configurações de pool, SFTP e sudo são definidas em código, uma vez, para todo o processo:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` substitui a instância padrão `$`, portanto chame-a uma vez na inicialização antes de qualquer uso de `$.ssh(...)`. Para múltiplas configurações independentes no mesmo processo, construa e registre adaptadores diretamente:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Comportamento do Pool {#pool-behavior}

1. Uma conexão retirada do pool é testada com `.isConnected()`; se estiver inativa e `autoReconnect` estiver habilitado, o adaptador tenta reconectar (até `maxReconnectAttempts`, com o atraso crescendo a cada tentativa) antes de recorrer à abertura de uma nova conexão.
2. Uma falha de conexão antes do despacho do comando pode ser tentada novamente. Depois que um comando pode ter chegado ao servidor, uma resposta interrompida é reportada ao chamador para que ele possa reconciliar os efeitos antes de tentar novamente.
3. Uma varredura em segundo plano é executada a cada 60 segundos, fechando conexões ociosas além de `idleTimeout`, mais antigas que `maxLifetime` ou detectadas como inativas — conexões com um comando em andamento nunca são removidas no meio do uso.
4. Se o pool estiver em `maxConnections` quando uma nova conexão for necessária, a conexão ociosa usada menos recentemente é removida para abrir espaço.

### Métricas {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Timeouts {#timeouts}

Existem dois timeouts independentes:

- **Timeout de execução de comando** — quanto tempo um único comando pode rodar antes de ser encerrado. Defina por chamada com `.timeout(ms)` no contexto SSH, ou globalmente via `configure({ defaultTimeout: 30_000 })` (30s é o padrão integrado, compartilhado por todos os adaptadores, não específico de SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Timeout de conexão/handshake** — quanto tempo o estabelecimento do handshake TCP+SSH pode levar. Defina `readyTimeout` no alvo SSH ou use `defaultConnectOptions` no adaptador para um padrão compartilhado.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Um comando que sofre timeout remove sua conexão do pool (ele pode estar no meio de uma escrita em um canal que o chamador não possui mais) em vez de devolvê-la para reutilização.

## Concorrência de SFTP {#sftp-concurrency}

A transferência de arquivos (`uploadFile`, `downloadFile`, `uploadDirectory`) usa SFTP, que pode ser desabilitado ou ajustado:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Com `sftp.enabled: false`, `uploadFile`/`downloadFile`/`uploadDirectory` lançam um `AdapterError` em vez de conectar.

## Solução de Problemas {#troubleshooting}

| Sintoma | Causa provável | O que alterar |
|---|---|---|
| A conexão trava e depois dá timeout | Firewall ou porta incorreta | `defaultConnectOptions.readyTimeout`, verifique a porta |
| `HOST KEY VERIFICATION FAILED` | O host foi reconstruído ou algo está interceptando a conexão | Verifique a nova impressão digital por um canal confiável e substitua a chave fixada |
| Pool esgotado / comandos ficam na fila | `maxConnections` baixo demais para o paralelismo | Aumente `connectionPool.maxConnections` |
| Todo comando abre uma nova conexão | Pooling desativado, configurações de conexão distintas ou uma conexão com falha | Inspecione as configurações do pool e mantenha estáveis as opções de autenticação e endpoint |

## Documentação Relacionada {#related-documentation}

- [Visão Geral de SSH](./overview.md) - fundamentos e execução de comandos
- [Autenticação](./authentication.md) - opções de conexão e autenticação por comando
- [Tunelamento](./tunneling.md) - encaminhamento de portas sobre uma conexão em pool
- [Operações em Lote](./batch-operations.md) - execução em vários hosts simultaneamente
