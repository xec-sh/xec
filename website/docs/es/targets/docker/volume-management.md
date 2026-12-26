---
sidebar_position: 4
title: "Gestión de volúmenes Docker"
description: "Gestión de volúmenes Docker y operaciones con archivos en Xec"
slug: "/es/docs/targets/docker/volume-management"
locale: "es"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Gestión de volúmenes Docker {#docker-volume-management}

La administración de volúmenes con nombre (`create`/`remove`/`inspect`) es un controlador que cuelga de `$.docker()`. Montar un volumen en un contenedor es una decisión en tiempo de `docker run` — pertenece al constructor efímero o a la configuración de un destino, no a algo que pueda adjuntar a un contenedor que ya está en ejecución. La transferencia de archivos hacia y desde un contenedor en ejecución es `docker cp`, sin relación con los volúmenes.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Volúmenes con nombre {#named-volumes}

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

El adaptador de más bajo nivel tiene las mismas operaciones, además del listado:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Montajes de enlace {#bind-mounts}

Los montajes se definen al crear un contenedor, no después — Docker en sí no tiene una operación para «adjuntar un montaje a un contenedor en ejecución», así que Xec tampoco. Para un contenedor efímero:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

O bien, mediante la abreviatura de objeto plano (solo `volumes`/`workdir`/`user` llegan a `docker run` mediante esta forma — consulte el [Resumen](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

O en la configuración del destino:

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

`volumes` no tiene efecto cuando `runMode: 'exec'` (el valor predeterminado cuando solo se establece `container`, sin `image`) — no hay ningún contenedor al que adjuntar un nuevo montaje en tiempo de `exec`.

## Copia de archivos {#copying-files}

No existe una API de archivos basada en volúmenes; la copia se realiza mediante `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

o mediante los métodos equivalentes del adaptador, que aceptan los mismos tres argumentos en el mismo orden:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Ninguna de las dos formas acepta opciones de propietario, modo o compresión — `docker cp` tampoco las tiene. Encadene un `exec` posterior si necesita cambiar el propietario después de copiar:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Transmisión hacia un contenedor {#streaming-into-a-container}

Para datos que aún no existen como un archivo en disco, canalice un flujo hacia `stdin` mediante `.with()` (no existe un método encadenado dedicado `.stdin()`, por lo que pasa por la anulación general de opciones del comando):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Limpieza {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Temas relacionados {#related-topics}

- [Resumen de Docker](./overview.md) - Conceptos básicos de Docker
- [Ciclo de vida de contenedores](./container-lifecycle.md) - Gestión de contenedores
- [Integración con Compose](./compose-integration.md) - Aplicaciones multicontenedor
- [Redes](./networking.md) - Configuración de redes
