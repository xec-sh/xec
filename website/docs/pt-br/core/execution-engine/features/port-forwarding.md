---
title: "Encaminhamento de Portas"
description: "Acesse serviços remotos através de encaminhamentos SSH e Kubernetes gerenciados"
slug: "/pt-br/docs/core/execution-engine/features/port-forwarding"
locale: "pt-br"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Encaminhamento de Portas {#port-forwarding}

Um encaminhamento expõe um serviço remoto por meio de um listener local. Um
encaminhamento reverso SSH expõe um serviço local por meio de um listener no
servidor SSH. Mantenha o handle durante toda a operação e feche-o no bloco
`finally`.

## Visão Geral {#overview}

- Túneis locais SSH encaminham para um host e uma porta remotos.
- Túneis reversos SSH encaminham um listener remoto para um host e uma porta locais.
- Encaminhamentos Kubernetes expõem uma porta específica de um pod através do kubectl.

Use portas atribuídas pelo sistema operacional quando o chamador puder consumir
o endereço retornado. A aplicação que utiliza o encaminhamento continua
responsável pela autenticação e prontidão do serviço.

## Encaminhamento de Portas SSH {#ssh-port-forwarding}

### Encaminhamento de Porta Local {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

O handle retornado expõe `localPort`, `localHost`, `remoteHost`, `remotePort`,
`isOpen` e `closed`. `open()` reabre um túnel local fechado.

### Encaminhamento de Porta Reverso {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

O serviço local já deve estar em execução. O listener remoto usa loopback por
padrão. Vincule outro endereço somente quando a política de acesso da
implantação exigir essa exposição.

## Encaminhamento de Portas Kubernetes {#kubernetes-port-forwarding}

A API do pod aguarda o kubectl relatar prontidão antes de retornar o handle.
Use a porta retornada, inclusive ao selecionar uma porta dinâmica.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Para uma porta local fixa, use `pod.portForward(8080, 3000, options)`. O
encaminhamento expõe `localPort`, `remotePort`, `isOpen`, `open()` e `close()`.

## Múltiplos Encaminhamentos {#multiple-forwards}

Ao abrir um lote, retenha os handles bem-sucedidos mesmo que outra abertura
falhe. Aguarde todos os resultados de abertura antes da limpeza para que um
sucesso tardio também seja fechado.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

A mesma regra de posse se aplica a vários encaminhamentos de pod.

## Considerações de Segurança {#security-considerations}

Vincule listeners ao endereço de loopback, verifique identidades de host SSH e
fixe o contexto e o namespace do Kubernetes. O encaminhamento concede acesso por
meio da autoridade da conta SSH ou Kubernetes. Aplique também a própria
política de autenticação e autorização do serviço de destino.

## Casos de Uso {#use-cases}

### Acesso a Banco de Dados {#database-access}

Use o cliente de banco de dados através do listener retornado. Este exemplo
pressupõe que a autenticação do PostgreSQL esteja configurada para o `psql` por
meio de um arquivo de senha aprovado ou ambiente de credenciais.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Depurando um Pod Remoto {#debugging-a-remote-pod}

Exponha o inspetor do pod em uma porta local dinâmica e mantenha-o aberto até o
operador concluir. A aplicação deve ter habilitado seu inspetor previamente.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## O que Não é Suportado {#what-isnt-supported}

Essas APIs descrevem encaminhamentos individuais com destino fixo. Proxy SOCKS,
seleção de Service do Kubernetes e reconexão automática exigem contratos
adicionais. A reconexão altera o transporte e pode invalidar sessões ativas de
clientes, portanto as aplicações devem inspecionar o resultado das requisições
em andamento antes de retomar o trabalho.

## Tratamento de Erros {#error-handling}

Uma falha na configuração rejeita a chamada de abertura. Após a configuração,
falhas podem surgir por meio da requisição do cliente ou de um transporte
fechado. Mantenha a operação do serviço e a limpeza em um único escopo aguardado
com `await` e preserve seus erros nos diagnósticos da aplicação.

### Seleção Automática de Porta {#automatic-port-selection}

Omita `localPort` no SSH ou chame `pod.portForwardDynamic(remotePort)` para
deixar o sistema operacional selecionar o listener. Leia a porta efetivamente
retornada depois que a promise de abertura resolver. Uma porta fixa solicitada
pode falhar se estiver ocupada.

## Boas Práticas {#best-practices}

### O que Fazer ✅ {#dos-}

- Retenha cada handle e aguarde `close()` com `await` no bloco `finally`.
- Verifique o serviço de destino após abrir o listener.
- Use as portas retornadas na configuração do cliente.
- Limite a configuração e as requisições do cliente com prazos explícitos.
- Rastreie os handles bem-sucedidos ao abrir múltiplos encaminhamentos em paralelo.

### O que Não Fazer ❌ {#donts-}

- Um listener pronto não comprova a integridade do banco de dados ou da aplicação.
- Uma falha de transporte não comprova que uma mutação em andamento foi rejeitada.
- Uma falha na abertura em lote não fecha os handles que já obtiveram sucesso.

## Detalhes de Implementação {#implementation-details}

O contexto SSH utiliza o adaptador SSH compartilhado. O Kubernetes utiliza o
ciclo de vida comum de processo local para o kubectl e confirma a prontidão do
encaminhamento a partir da sua saída. Cada handle é dono do listener ou processo
que cria.

## Veja Também {#see-also}

- [Adaptador SSH](/pt-br/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador Kubernetes](/pt-br/docs/core/execution-engine/adapters/k8s-adapter)
- [Pool de Conexões](/pt-br/docs/core/execution-engine/features/connection-pooling)
