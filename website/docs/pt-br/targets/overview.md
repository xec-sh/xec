---
sidebar_position: 1
title: "Visão geral dos alvos"
description: "Uma API de execução unificada entre shells locais, hosts SSH, contêineres Docker e pods Kubernetes"
slug: "/pt-br/docs/targets/overview"
locale: "pt-br"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# Visão geral dos alvos {#targets-overview}

Um alvo é onde um comando é executado. O Xec vem com quatro: a máquina local, hosts SSH, contêineres Docker e pods Kubernetes. Todos os quatro ficam atrás da mesma API de template literal, portanto o código que executa um comando não muda quando muda o lugar onde ele é executado.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

Cada alvo é implementado como um adaptador em `@xec-sh/core`. Os adaptadores são carregados sob demanda — um script que nunca toca no Kubernetes nunca paga o custo do adaptador Kubernetes.

## Os quatro alvos {#the-four-targets}

### [Local](./local/overview.md) {#local}

O padrão. Os comandos são executados na máquina que executa o script por meio da API compartilhada `node:child_process` no Node, Bun e Deno — nenhuma configuração necessária. A seção aborda a [seleção de shell](./local/shell-config.md) e a [solução de problemas](./local/troubleshooting.md) da execução local.

### [SSH](./ssh/overview.md) {#ssh}

Os comandos são executados em hosts remotos por meio de conexões em pool pertencentes a `@xec-sh/ssh`. A seção aborda a [configuração de conexão](./ssh/connection-config.md), [autenticação](./ssh/authentication.md), [sudo e segurança](./ssh/sudo-security.md), [tunelamento](./ssh/tunneling.md) e [operações em lote](./ssh/batch-operations.md) entre muitos hosts.

### [Docker](./docker/overview.md) {#docker}

Os comandos são executados dentro de contêineres invocando a CLI `docker` local — seja `exec` em um contêiner em execução ou um `run` efêmero a partir de uma imagem. A seção aborda a [API de ciclo de vida de contêineres](./docker/container-lifecycle.md), [integração com Compose](./docker/compose-integration.md), [volumes](./docker/volume-management.md) e [rede](./docker/networking.md).

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

Os comandos são executados dentro de pods por meio de `kubectl exec`, com direcionamento por namespace, contêiner e contexto de kubeconfig. A seção aborda [execução em pods](./kubernetes/pod-execution.md), [pods multi-contêiner](./kubernetes/multi-container.md), [encaminhamento de portas](./kubernetes/port-forwarding.md), [streaming de logs](./kubernetes/log-streaming.md) e [operações de arquivo](./kubernetes/file-operations.md).

## O que permanece igual entre os alvos {#what-stays-the-same-across-targets}

Todo alvo retorna o mesmo `ExecutionResult` — `stdout`, `stderr`, `exitCode` e `ok` — e lança exceção da mesma forma em caso de falha, a menos que você opte por não lançar:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

Todo contexto de alvo aceita a mesma configuração encadeável antes de o comando ser executado:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

Os valores interpolados no template são escapados para o shell do alvo em todo adaptador. `$.transfer.copy` move arquivos entre alvos locais, SSH e Docker (o Kubernetes tem suas próprias [operações de arquivo](./kubernetes/file-operations.md) baseadas em `kubectl cp`). Como a interface é uniforme, uma função que recebe um motor executa sem alterações contra qualquer um dos quatro — [Trabalhando entre ambientes](../guides/infrastructure/multi-environment.md) se baseia exatamente nisso para abordar implantações multi-host, retentativas e pipelines entre alvos.

## Alvos na CLI {#targets-in-the-cli}

Os scripts escolhem um alvo no código, como acima. A CLI escolhe um a partir de `.xec/config.yaml`, onde alvos nomeados carregam os detalhes de conexão:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[Configuração de alvos](../configuration/targets/overview.md) documenta o esquema YAML completo para cada tipo de alvo.
