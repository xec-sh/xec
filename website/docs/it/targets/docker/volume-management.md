---
sidebar_position: 4
title: "Gestione dei volumi Docker"
description: "Gestire i volumi Docker e le operazioni sui file con Xec"
slug: "/it/docs/targets/docker/volume-management"
locale: "it"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Gestione dei volumi Docker {#docker-volume-management}

L'amministrazione dei volumi con nome (`create`/`remove`/`inspect`) è un handle esposto da `$.docker()`. Il bind-mounting di un volume in un container è una decisione al momento di `docker run` — appartiene al builder effimero o alla configurazione di un target, non a qualcosa che puoi collegare a un container già in esecuzione. Il trasferimento di file da e verso un container in esecuzione avviene tramite `docker cp`, indipendente dai volumi.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Volumi con nome {#named-volumes}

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

L'adattatore di livello inferiore offre le stesse operazioni, più l'elenco:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Bind mount {#bind-mounts}

I mount vengono impostati quando un container viene creato, non in seguito — Docker stesso non ha un'operazione per "collegare un mount a un container in esecuzione", e quindi nemmeno xec. Per un container effimero:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Oppure tramite la forma abbreviata con oggetto semplice (solo `volumes`/`workdir`/`user` raggiungono `docker run` attraverso questa forma — vedi [Panoramica](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Oppure nella configurazione del target:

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

`volumes` non ha effetto con `runMode: 'exec'` (l'impostazione predefinita quando è impostato solo `container`, senza `image`) — non esiste un container a cui collegare un nuovo mount al momento di exec.

## Copia dei file {#copying-files}

Non esiste un'API per i file basata sui volumi; la copia passa attraverso `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

oppure tramite i metodi equivalenti dell'adattatore, che accettano gli stessi tre argomenti nello stesso ordine:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Nessuna delle due forme accetta opzioni di proprietà, permessi o compressione — nemmeno `docker cp` le prevede. Concatena una successiva exec se devi cambiare la proprietà dopo la copia:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Streaming in un container {#streaming-into-a-container}

Per dati che non sono già un file su disco, invia uno stream in `stdin` tramite `.with()` (non esiste un metodo concatenabile `.stdin()` dedicato, quindi passa per la sovrascrittura generica delle opzioni di comando):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Pulizia {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Argomenti correlati {#related-topics}

- [Panoramica di Docker](./overview.md) - Basi di Docker
- [Ciclo di vita dei container](./container-lifecycle.md) - Gestione dei container
- [Integrazione con Compose](./compose-integration.md) - App multi-container
- [Rete](./networking.md) - Configurazione di rete
