---
title: "Pool de Conexões"
description: "Reutilização limitada de conexões SSH, concessões concorrentes e recuperação"
slug: "/pt-br/docs/core/execution-engine/features/connection-pooling"
locale: "pt-br"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Pool de Conexões {#connection-pooling}

A autenticação SSH é custosa. Reutilize uma conexão autenticada para comandos
que compartilham as mesmas credenciais e política de confiança, mantendo
separados o cancelamento e o tempo de vida de cada operação.

> Os contratos de propriedade e confiança estrita abaixo descrevem a próxima
> implementação 0.13. A versão publicada 0.12 não fornece o pacote autônomo
> `@xec-sh/ssh` nem reverifica `known_hosts` antes de cada empréstimo do pool.

## Visão Geral {#overview}

`@xec-sh/ssh` detém a propriedade das conexões, admissão limitada, concessões
(leases) e ouvintes de túnel. O adaptador SSH do Core usa esse pool para
execução de comandos e transferências de arquivos. Ele gerencia o quoting de
shell, sudo e resultados de execução; ele não mantém um segundo pool.

Um pool pertence a um adaptador. Criar outro contexto de destino no mesmo motor
é barato e pode reutilizar esse pool. Motores diferentes não compartilham conexões.

## Pool de Conexões SSH {#ssh-connection-pooling}

### Uso Básico {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Confie primeiro na chave verificada do servidor no arquivo `known_hosts`
selecionado. Um destino precisa declarar um método de autenticação; criar um
contexto não realiza a autenticação.

### Configuração do Pool {#pool-configuration}

Configure a propriedade da conexão no adaptador, em vez de em cada destino:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Estes são os valores padrão. As durações são em milissegundos. `maxConnections`
deve ser um inteiro positivo e inclui handshakes pendentes, conexões ativas e
conexões ociosas. Na capacidade máxima, o pool pode aposentar uma conexão ociosa;
ele rejeita a admissão com `ENOBUFS` se restarem apenas conexões ativas. Ele
não encerra um comando ativo para abrir espaço nem mantém uma fila de espera
ilimitada por capacidade.

`idleTimeout: 0` desativa o despejo por ociosidade. `maxLifetime: 0` desativa a
rotação por tempo de vida. A limpeza periódica ocorre a cada minuto e nunca
despeja uma concessão ativa. Uma conexão expirada é fechada quando sua concessão
final é liberada. `enabled: false` cria uma conexão separada por operação e a
fecha na liberação; a capacidade máxima ainda se aplica.

### Métricas do Pool {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` conta conexões com uma ou mais concessões, em vez do
número de comandos. `totalConnections` conta entradas estabelecidas no pool;
handshakes pendentes consomem capacidade, mas ainda não são entradas estabelecidas.
O snapshot também contém `connectionsCreated`, `connectionsDestroyed`,
`connectionsFailed`, `averageIdleTime`, `averageUseCount` e `lastCleanup`.

Descarte o motor proprietário para fechar todos os recursos. Um contexto de
destino não possui uma operação separada de `disconnect`, `warmPool` ou `drainPool`.

## Eventos do Ciclo de Vida da Conexão {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Um evento de reconexão anuncia a próxima tentativa de handshake; ele não é um
recibo de conexão bem-sucedida. Mantenha os observadores sem lançamento de
exceções. Uma falha no observador de admissão libera essa admissão e relata
`SSH_OBSERVER_ERROR`. Falhas de observação em segundo plano são relatadas
durante o descarte sem interromper trabalho ativo não relacionado.

### Verificações de Integridade {#health-checks}

Keepalives de protocolo detectam transportes interrompidos. Antes de reutilizar
uma conexão ativa, o cliente verifica a chave de host salva contra o `known_hosts`
atual, o pin explícito ou o verificador. Uma chave revogada ou rejeitada
interrompe a admissão sem reconectar e aposenta a conexão após o término das
concessões existentes. O trabalho remoto ativo não é interrompido silenciosamente
por uma edição posterior do arquivo de confiança.

## Pool Multi-Host {#multi-host-pooling}

A identidade cobre a configuração efetiva de conexão: host, porta, conta,
material de autenticação, identidade do agente, algoritmos e política de
verificação. As credenciais sofrem hash na chave interna e não são expostas
nas métricas. Senhas, bytes de chave ou políticas de confiança diferentes não
podem compartilhar uma conexão. Um arquivo de chave privada é lido com um limite
de tamanho em cada aquisição; esses bytes exatos são usados tanto para identidade
quanto para autenticação, portanto girar o arquivo altera a identidade da
conexão. Sinais de cancelamento pertencem a uma operação, não à identidade.

A concorrência para um mesmo destino compartilha sua conexão por meio de
concessões independentes. Destinos não relacionados adquirem conexões de forma
independente até a capacidade do pool.

## Otimização de Performance {#performance-optimization}

### Padrões de Reutilização de Conexão {#connection-reuse-patterns}

Mantenha um motor ativo para uma sequência relacionada de operações. Recriar o
motor para cada comando descarta a economia do custo de autenticação. Por outro
lado, limite o escopo do motor a um proprietário com uma limpeza confiável em
`finally`; não deixe sockets globais ativos após o término do trabalho de uma tarefa.

Escolha a capacidade com base no número de identidades de conexão simultâneas
distintas, e não apenas no número de comandos. Uma conexão SSH pode carregar
vários canais de comando. Os limites de canal do servidor SSH ainda se aplicam.

## Multiplexação de Conexões {#connection-multiplexing}

Canais SSH multiplexam comandos e transferências sobre conexões em pool. Isso
não usa sockets `ControlMaster` do OpenSSH. A antiga configuração `multiplexing`
não tinha implementação em tempo de execução; a versão 0.13 a remove e rejeita
valores fornecidos. Configure `connectionPool` para reutilização real de conexões.

## Tratamento de Erros {#error-handling}

`autoReconnect` tenta novamente apenas um handshake que falhou com um `ECONNRESET`
ou `EPIPE` autoritativo antes de qualquer comando ser despachado.
`maxReconnectAttempts` é o número de tentativas adicionais; `3` permite no
máximo quatro handshakes. Abortamento, rejeição de autenticação e rejeição de
chave de host nunca são repetidos.

O pool nunca repete um comando já despachado. Perder uma confirmação, cancelar
um comando em execução ou atingir seu prazo limite pode deixar o resultado
remoto desconhecido. O Core relata `ExecutionOutcomeUnknownError`; `.nothrow()`
não transforma essa incerteza em um resultado de comando concluído. Reconcilie
os efeitos remotos antes de considerar outra tentativa. Veja
[Confiabilidade SSH](/pt-br/docs/targets/ssh/reliability).

## Boas Práticas {#best-practices}

### O que fazer ✅ {#dos-}

- Declare a autenticação e a confiança verificada explicitamente.
- Reutilize um único motor proprietário para operações relacionadas e aguarde seu descarte.
- Dimensione a capacidade para identidades concorrentes distintas e túneis de longa duração.
- Use métricas e resultados reais para distinguir pressão de recursos de falhas.

### O que evitar ❌ {#donts-}

- Não trate um timeout ou resposta perdida como prova de que uma mutação remota falhou.
- Não desative a verificação de host para tornar uma conexão em pool reutilizável.
- Não aumente a capacidade para ocultar concessões vazadas ou manipuladores de túnel não fechados.
- Não encerre o processo antes que o motor proprietário conclua a limpeza.

## Detalhes de Implementação {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: admissão, concessões, aposentadoria e túneis.
- `packages/ssh/src/connection-identity.ts`: identidade efetiva de autenticação/confiança.
- `packages/ssh/src/connection-pool-metrics.ts`: snapshots do pool.
- `packages/core/src/adapters/ssh/index.ts`: adaptação de comandos e resultados.

## Veja Também {#see-also}

- [Adaptador SSH](/pt-br/docs/core/execution-engine/adapters/ssh-adapter)
- [Reutilização de Conexões](/pt-br/docs/core/execution-engine/performance/connection-reuse)
- [Tunelamento SSH](/pt-br/docs/targets/ssh/tunneling)
- [Tratamento de Erros](/pt-br/docs/core/execution-engine/features/error-handling)
