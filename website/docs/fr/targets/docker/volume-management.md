---
sidebar_position: 4
title: "Gestion des volumes Docker"
description: "Gérer les volumes Docker et les opérations sur les fichiers avec Xec"
slug: "/fr/docs/targets/docker/volume-management"
locale: "fr"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Gestion des volumes Docker {#docker-volume-management}

L'administration des volumes nommés (`create`/`remove`/`inspect`) est un descripteur issu de `$.docker()`. Le montage lié d'un volume dans un conteneur est une décision prise au moment de `docker run` — elle relève du constructeur éphémère ou de la configuration d'une cible, et non de quelque chose que l'on peut attacher à un conteneur déjà en cours d'exécution. Le transfert de fichiers vers et depuis un conteneur en cours d'exécution passe par `docker cp`, indépendamment des volumes.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Volumes nommés {#named-volumes}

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

L'adaptateur de plus bas niveau dispose des mêmes opérations, plus le listage :

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Montages liés (Bind Mounts) {#bind-mounts}

Les montages sont définis lors de la création d'un conteneur, pas après — Docker lui-même n'a pas d'opération « attacher un montage à un conteneur en cours d'exécution », et Xec non plus. Pour un conteneur éphémère :

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Ou, via le raccourci par objet simple (seuls `volumes`/`workdir`/`user` atteignent `docker run` sous cette forme — voir [Aperçu](./overview.md#container-execution)) :

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Ou dans la configuration de la cible :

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

`volumes` n'a aucun effet pour `runMode: 'exec'` (la valeur par défaut lorsque seul `container` est défini, sans `image`) — il n'y a aucun conteneur auquel attacher un nouveau montage au moment d'un `exec`.

## Copie de fichiers {#copying-files}

Il n'existe pas d'API de fichiers basée sur les volumes ; la copie passe par `docker cp` :

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

ou les méthodes équivalentes de l'adaptateur, qui prennent les mêmes trois arguments dans le même ordre :

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Aucune des deux formes n'accepte d'options de propriété, de mode ou de compression — `docker cp` n'en a pas non plus. Enchaînez avec un `exec` si vous devez modifier la propriété après la copie :

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Diffusion de flux dans un conteneur {#streaming-into-a-container}

Pour des données qui ne sont pas déjà un fichier sur disque, injectez un flux dans `stdin` via `.with()` (il n'y a pas de méthode chaînable `.stdin()` dédiée, cela passe donc par la surcharge générale des options de commande) :

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Élagage (Pruning) {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Sujets connexes {#related-topics}

- [Aperçu Docker](./overview.md) - Bases de Docker
- [Cycle de vie des conteneurs](./container-lifecycle.md) - Gestion des conteneurs
- [Intégration Compose](./compose-integration.md) - Applications multi-conteneurs
- [Réseau](./networking.md) - Configuration réseau
