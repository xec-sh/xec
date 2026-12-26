---
sidebar_position: 4
title: "Gerenciamento de volumes Docker"
description: "Gerenciando volumes Docker e operações de arquivo com o Xec"
slug: "/pt-br/docs/targets/docker/volume-management"
locale: "pt-br"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Gerenciamento de volumes Docker {#docker-volume-management}

A administração de volumes nomeados (`create`/`remove`/`inspect`) é um manipulador a partir de `$.docker()`. Montar um volume por bind-mount em um contêiner é uma decisão no momento de `docker run` — pertence ao construtor efêmero ou à configuração de um alvo, não a algo que você possa anexar a um contêiner já em execução. A transferência de arquivos de e para um contêiner em execução é feita com `docker cp`, sem relação com volumes.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Volumes nomeados {#named-volumes}

```typescript
const vol = $.docker().volume('app-data');

await vol.create({
  driver: 'local',
  labels: { app: 'myapp', env: 'production' },
  driverOpts: { type: 'nfs', o: 'addr=10.0.0.1,rw', device: ':/data' },
});

console.log(await vol.exists());
console.log(await vol.inspect());   // raw `docker volume inspect` JSON
await vol.remove();                 // add `true` to force-remove even if in use
```

O adaptador de nível mais baixo possui as mesmas operações, além da listagem:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Bind mounts {#bind-mounts}

As montagens são definidas quando um contêiner é criado, não depois — o próprio Docker não tem uma operação de "anexar uma montagem a um contêiner em execução", portanto o xec também não tem. Para um contêiner efêmero:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Ou, por meio da abreviação com objeto simples (apenas `volumes`/`workdir`/`user` chegam ao `docker run` por essa forma — consulte [Visão geral](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Ou na configuração do alvo:

```yaml
targets:
  containers:
    app:
      container: my-app
      image: node:22-alpine
      runMode: run
      volumes:
        - app-data:/data
        - ./config:/app/config:ro
```

`volumes` não tem efeito para `runMode: 'exec'` (o padrão quando apenas `container` está definido, sem `image`) — não há contêiner ao qual anexar uma nova montagem no momento do exec.

## Copiando arquivos {#copying-files}

Não há uma API de arquivos baseada em volumes; a cópia passa por `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

ou pelos métodos equivalentes do adaptador, que recebem os mesmos três argumentos na mesma ordem:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Nenhuma das duas formas aceita opções de propriedade, modo ou compactação — `docker cp` também não as possui. Encadeie um exec em seguida se precisar alterar a propriedade após copiar:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Enviando dados em stream para um contêiner {#streaming-into-a-container}

Para dados que ainda não estão em um arquivo no disco, redirecione um stream para `stdin` via `.with()` (não há um método encadeado `.stdin()` dedicado, portanto passa pela sobrescrita geral de opções de comando):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Limpeza (pruning) {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Tópicos relacionados {#related-topics}

- [Visão geral do Docker](./overview.md) - Fundamentos do Docker
- [Ciclo de vida de contêineres](./container-lifecycle.md) - Gerenciamento de contêineres
- [Integração com Compose](./compose-integration.md) - Aplicações multi-contêiner
- [Rede](./networking.md) - Configuração de rede
