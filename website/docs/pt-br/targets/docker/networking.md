---
sidebar_position: 3
title: "Redes no Docker"
description: "Configuração e gerenciamento de redes de contêineres com Xec"
slug: "/pt-br/docs/targets/docker/networking"
locale: "pt-br"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Redes no Docker {#docker-networking}

A publicação de portas e a participação em redes são preocupações em tempo de `docker run`, portanto ficam no construtor de contêiner efêmero, e não no atalho simples `$.docker({...})` de exec/run. A administração de redes em si (`create`/`connect`/`disconnect`/`inspect`) possui seu próprio manipulador a partir de `$.docker()`.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().network('app-network').create({ driver: 'bridge' });

await $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .network('app-network')
  .ports(['80:80'])
  .start();
```

## Portas {#ports}

Apenas o construtor efêmero publica portas:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` anexa strings brutas diretamente a `-p`, portanto qualquer coisa que a flag `docker run -p` aceite funciona, incluindo intervalos de portas (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` é um atalho tipado conveniente para o caso comum de mapeamento único.

O atalho de objeto simples não possui equivalente — `$.docker({ image: 'nginx', ports: [...] })` aceita `ports` no nível de tipos (`DockerEphemeralOptions`), mas o método do motor nunca o encaminha para `docker run`. Use o construtor efêmero para qualquer coisa além de `image`/`volumes`/`workdir`/`user`.

## Criando e Gerenciando Redes {#creating-and-managing-networks}

```typescript
const network = $.docker().network('app-network');

await network.create({
  driver: 'bridge',        // 'bridge' | 'host' | 'overlay' | 'macvlan' | 'none'
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1',
  ipRange: '172.20.1.0/24',
  attachable: true,
  internal: false,
  labels: { app: 'myapp' },
});

await network.connect('my-app', { alias: ['app', 'web'] });  // note: `alias`, singular field, array value
await network.connect('my-app', { ip: '172.20.0.5' });
await network.disconnect('my-app');
await network.disconnect('my-app', true);  // force

console.log(await network.inspect());      // raw `docker network inspect` JSON
console.log(await network.exists());
await network.remove();
```

O adaptador de nível mais baixo possui as mesmas operações de criar/remover/listar, sem `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` é idempotente — ela verifica `listNetworks()` primeiro e retorna silenciosamente se o nome já existir, além de suprimir o erro "already exists" do próprio daemon caso ocorra em uma condição de corrida.

## Conectando um Contêiner Existente a Outra Rede {#connecting-an-existing-container-to-another-network}

Um contêiner efêmero ou persistente ingressa apenas nas redes informadas no momento de `docker run` (ou nenhuma, além da bridge padrão, para `docker exec` em algo que já está em execução). Para adicionar um contêiner em execução a outra rede depois, use `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Inspecionando o Estado de Rede de um Contêiner {#inspecting-a-containers-network-state}

`.info()` em qualquer um dos construtores de ciclo de vida retorna `ip` (o endereço da rede padrão) e `networks` (nomes de todas as redes em que o contêiner está):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Tópicos Relacionados {#related-topics}

- [Visão Geral do Docker](./overview.md) - Fundamentos do Docker
- [Ciclo de Vida de Contêineres](./container-lifecycle.md) - Gerenciamento de contêineres
- [Integração com Compose](./compose-integration.md) - Redes multi-contêiner
- [Gerenciamento de Volumes](./volume-management.md) - Persistência de dados
