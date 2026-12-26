---
sidebar_position: 4
title: "Zarządzanie wolumenami Docker"
description: "Zarządzanie wolumenami Docker i operacjami na plikach za pomocą Xec"
slug: "/pl/docs/targets/docker/volume-management"
locale: "pl"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Zarządzanie wolumenami Docker {#docker-volume-management}

Administracja nazwanymi wolumenami (`create`/`remove`/`inspect`) to uchwyt udostępniany przez `$.docker()`. Montowanie typu bind (bind mount) wolumenu do kontenera to decyzja podejmowana w czasie `docker run` — należy do konstruktora kontenerów efemerycznych albo konfiguracji celu, a nie do operacji, którą można podpiąć do już działającego kontenera. Transfer plików do i z działającego kontenera to `docker cp`, niezależny od wolumenów.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Nazwane wolumeny {#named-volumes}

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

Adapter niższego poziomu udostępnia te same operacje oraz dodatkowo listowanie:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Montowania typu bind {#bind-mounts}

Montowania ustawia się podczas tworzenia kontenera, a nie później — sam Docker nie ma operacji „podłącz montowanie do działającego kontenera”, więc nie ma jej też Xec. Dla kontenera efemerycznego:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Lub za pomocą skróconego zapisu ze zwykłym obiektem (w tej formie do `docker run` trafiają wyłącznie `volumes`/`workdir`/`user` — zobacz [Przegląd](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Lub w konfiguracji celu:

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

Opcja `volumes` nie ma żadnego efektu dla `runMode: 'exec'` (tryb domyślny, gdy ustawiono tylko `container`, bez `image`) — w momencie wykonania `exec` nie ma nowego kontenera, do którego można by podłączyć świeże montowanie.

## Kopiowanie plików {#copying-files}

Nie ma API plikowego opartego na wolumenach; kopiowanie odbywa się przez `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

albo równoważne metody adaptera, które przyjmują te same trzy argumenty w tej samej kolejności:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Żadna z tych form nie przyjmuje opcji własności, trybu uprawnień ani kompresji — `docker cp` również ich nie posiada. Jeśli po skopiowaniu musisz zmienić właściciela, połącz wywołanie z kolejnym poleceniem `exec`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Strumieniowanie do kontenera {#streaming-into-a-container}

Dla danych, które nie istnieją jeszcze jako plik na dysku, przekieruj strumień na `stdin` przez `.with()` (nie ma dedykowanej metody łańcuchowej `.stdin()`, więc odbywa się to przez ogólne nadpisanie opcji polecenia):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Czyszczenie {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Powiązane tematy {#related-topics}

- [Przegląd Dockera](./overview.md) — podstawy Dockera
- [Cykl życia kontenera](./container-lifecycle.md) — zarządzanie kontenerami
- [Integracja z Compose](./compose-integration.md) — aplikacje wielokontenerowe
- [Sieć](./networking.md) — konfiguracja sieciowa
