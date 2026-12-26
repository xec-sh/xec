---
sidebar_position: 4
title: "Docker-Volume-Verwaltung"
description: "Docker-Volumes und Dateioperationen mit Xec verwalten"
slug: "/de/docs/targets/docker/volume-management"
locale: "de"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Docker-Volume-Verwaltung {#docker-volume-management}

Die Verwaltung benannter Volumes (`create`/`remove`/`inspect`) erfolgt über ein Handle von `$.docker()`. Das Bind-Mounten eines Volumes in einen Container ist eine Entscheidung zur `docker run`-Zeit – es gehört zum ephemeren Builder oder zur Konfiguration eines Ziels, nicht zu etwas, das sich an einen bereits laufenden Container anhängen lässt. Die Dateiübertragung zu und von einem laufenden Container erfolgt über `docker cp` und hat nichts mit Volumes zu tun.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Benannte Volumes {#named-volumes}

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

Der tieferliegende Adapter bietet dieselben Operationen sowie zusätzlich das Auflisten:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Bind-Mounts {#bind-mounts}

Mounts werden beim Erstellen eines Containers festgelegt, nicht nachträglich – Docker selbst kennt keine Operation „Mount an einen laufenden Container anhängen“, und Xec daher auch nicht. Für einen ephemeren Container:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Oder über die Kurzschreibweise als einfaches Objekt (über diese Form erreichen nur `volumes`/`workdir`/`user` den `docker run`-Aufruf – siehe [Übersicht](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Oder in der Zielkonfiguration:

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

`volumes` hat bei `runMode: 'exec'` keine Wirkung (der Standardeinstellung, wenn nur `container` ohne `image` gesetzt ist) – zur `exec`-Zeit gibt es keinen Container, an den ein neuer Mount angehängt werden könnte.

## Dateien kopieren {#copying-files}

Es gibt keine volume-basierte Datei-API; das Kopieren läuft über `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

oder die entsprechenden Adaptermethoden, die dieselben drei Argumente in derselben Reihenfolge entgegennehmen:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Keine der beiden Formen akzeptiert Optionen für Eigentümerschaft, Dateimodus oder Komprimierung – `docker cp` kennt diese ebenfalls nicht. Hängen Sie ein anschließendes `exec` an, wenn Sie nach dem Kopieren die Eigentümerschaft ändern müssen:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## In einen Container streamen {#streaming-into-a-container}

Für Daten, die noch nicht als Datei auf der Festplatte liegen, leiten Sie einen Stream über `.with()` an `stdin` weiter (es gibt keine eigene Kettenmethode `.stdin()`, daher läuft es über das allgemeine Überschreiben der Befehlsoptionen):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Bereinigen (Pruning) {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Verwandte Themen {#related-topics}

- [Docker-Übersicht](./overview.md) – Docker-Grundlagen
- [Container-Lebenszyklus](./container-lifecycle.md) – Container-Verwaltung
- [Compose-Integration](./compose-integration.md) – Multi-Container-Anwendungen
- [Netzwerk](./networking.md) – Netzwerkkonfiguration
