---
sidebar_position: 4
title: "Tunelamento SSH"
description: "Encaminhamento de portas SSH local e reverso"
slug: "/pt-br/docs/targets/ssh/tunneling"
locale: "pt-br"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# Tunelamento SSH {#ssh-tunneling}

## Visão Geral {#overview}

O contexto SSH expõe dois tipos de túnel: um encaminhamento local (`ssh -L`) e um encaminhamento reverso (`ssh -R`), ambos mantidos por `@xec-sh/ssh` e expostos por meio do adaptador Core na versão 0.13. Não há encaminhamento dinâmico/SOCKS e não há encadeamento integrado de jump-host — nenhum deles existe em lugar algum do adaptador.

Os exemplos exigem um agente SSH em execução com a chave correta e uma entrada verificada em `known_hosts`; um agente ausente não constitui autenticação implícita. Ambos os métodos estabelecem sua conexão quando necessário. Ambos os tipos de encaminhamento vinculam-se diretamente ao alvo do contexto SSH, inclusive quando alvos diferentes abrem túneis simultaneamente; nenhum comando preparatório é necessário.

## Encaminhamento Local {#local-forwarding}

Encaminha uma porta local para um destino acessível a partir do host remoto:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` reflete o estado atual. O túnel já está escutando quando `tunnel()` resolve. O antigo método sem efeito `open()` foi removido na 0.13; abra um novo túnel para criar outro ouvinte.

Múltiplos túneis podem permanecer abertos ao mesmo tempo, inclusive vários por meio do mesmo host:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Ciclo de vida e recuperação {#lifetime-and-recovery}

Cada túnel local ou reverso mantém uma concessão (lease) sobre sua conexão SSH em pool até fechar. A limpeza por ociosidade e por idade máxima não pode remover essa conexão enquanto o túnel estiver aberto. `connectionPool.maxLifetime` tem padrão de uma hora; defina como `0` para desativar a rotação por idade. A rotação é aplicada quando a conexão não está mais em uso.

`await tunnel.close()` é idempotente. Ele para de aceitar clientes, cancela solicitações de encaminhamento pendentes e destrói sockets encaminhados existentes; ele não espera que um cliente semi-aberto envie seu próprio FIN. Feche explicitamente ao abandonar um túnel. A promise `closed` também resolve se o transporte SSH subjacente falhar, e `isOpen` se torna falso:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

A abertura de cada canal encaminhado tem um prazo limite de 15 segundos. A API de baixo nível `SSHClient.forwardOut` aceita um argumento opcional `{ timeoutMs, signal }`; cancelamento, tempo limite ou fechamento do transporte rejeita a solicitação e libera qualquer canal retornado após o cancelamento. Um túnel fechado não é recriado silenciosamente: seu chamador é responsável pela política de reconexão/backoff e decide quais operações podem ser repetidas com segurança.

## Encaminhamento Reverso {#reverse-forwarding}

Torna um serviço local acessível a partir do host remoto:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` tem padrão `127.0.0.1`, não `0.0.0.0` — o ouvinte remoto é apenas loopback a menos que você o vincule explicitamente de forma mais ampla. Expor um serviço local para toda uma rede remota é algo que você ativa explicitamente, não o padrão.

Túneis reversos são vinculados ao alvo de seu contexto SSH. Portas remotas idênticas em servidores diferentes permanecem recursos separados, mesmo quando abertos simultaneamente. Nenhum comando precisa ser executado antes. Um túnel reverso detém uma concessão exclusiva de conexão, portanto uma alocação global incerta não pode invalidar o transporte de outro comando. Ele expõe `closed`, assim como um encaminhamento local.

Para o encaminhamento reverso, `close()` resolve depois que o servidor confirma a remoção do ouvinte. Ele também destrói sockets locais de ponte. Uma confirmação com falha mantém `isOpen` verdadeiro e retém a concessão de conexão; tente novamente no mesmo manipulador. Um fechamento sem resposta rejeita após 15 segundos com `ETIMEDOUT`, pois o resultado não é confirmado. Uma confirmação bem-sucedida tardia ainda conclui `closed`. Perder o transporte SSH libera recursos locais e resolve `closed`; isso é evidência de que o túnel local está inutilizável, não prova de quando um servidor desconectado percebeu a perda. O Xec nunca reconecta silenciosamente um ouvinte reverso.

Os encaminhamentos remotos TCP e Unix de baixo nível (`SSHClient.forwardIn` e `forwardInStreamLocal`) usam o mesmo contrato `dispose()`/`closed`. O fechamento de encaminhamento local é confirmado pelo fechamento de seu ouvinte local; uma falha ao fechar mantém igualmente a concessão até uma nova tentativa bem-sucedida ou o fechamento do transporte.

## Documentação Relacionada {#related-documentation}

- [Visão Geral de SSH](./overview.md) - fundamentos e execução de comandos
- [Configuração de Conexão](./connection-config.md) - a conexão em pool sobre a qual os túneis operam
- [Autenticação](./authentication.md) - conectando-se ao host pelo qual um túnel passa
