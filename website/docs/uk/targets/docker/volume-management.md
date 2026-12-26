---
sidebar_position: 4
title: "Керування томами Docker"
description: "Керування томами Docker та операціями з файлами за допомогою Xec"
slug: "/uk/docs/targets/docker/volume-management"
locale: "uk"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Керування томами Docker {#docker-volume-management}

Адміністрування іменованих томів (`create`/`remove`/`inspect`) виконується через дескриптор, отриманий із `$.docker()`. Монтування (bind-mount) тому в контейнер — це рішення етапу `docker run`: воно належить конструктору тимчасових контейнерів або конфігурації цілі, а не тому, що можна під'єднати до вже запущеного контейнера. Передавання файлів до запущеного контейнера й назад виконується через `docker cp` і не пов'язане з томами.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Іменовані томи {#named-volumes}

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

Нижчорівневий адаптер має ті самі операції, а також отримання списку томів:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Підключення каталогів і томів {#bind-mounts}

Монтування налаштовуються під час створення контейнера, а не згодом — сам Docker не має операції «підключити монтування до запущеного контейнера», тож немає її й у Xec. Для тимчасового контейнера:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Або через скорочений запис у вигляді звичайного об'єкта (через цю форму до `docker run` передаються лише `volumes`/`workdir`/`user` — див. [Огляд](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Або в конфігурації цілі:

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

Параметр `volumes` не діє для режиму `runMode: 'exec'` (який використовується за замовчуванням, коли задано лише `container` без `image`) — під час `exec` немає нового контейнера, до якого можна було б приєднати нове монтування.

## Копіювання файлів {#copying-files}

Окремого API для роботи з файлами через томи немає; копіювання відбувається через `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

або через еквівалентні методи адаптера, які приймають ті самі три аргументи в тому самому порядку:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Жодна з форм не приймає параметрів власника, прав доступу чи стиснення — у `docker cp` їх також немає. Якщо після копіювання потрібно змінити власника, додайте в ланцюжок наступний виклик `exec`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Потоковий запис у контейнер {#streaming-into-a-container}

Для даних, яких ще немає у вигляді файлу на диску, спрямуйте потік у `stdin` через `.with()` (окремого ланцюгового методу `.stdin()` немає, тому це робиться через загальне перевизначення параметрів команди):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Очищення невикористаних томів {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Пов'язані теми {#related-topics}

- [Огляд Docker](./overview.md) — основи роботи з Docker
- [Життєвий цикл контейнера](./container-lifecycle.md) — керування контейнерами
- [Інтеграція з Compose](./compose-integration.md) — багатоконтейнерні застосунки
- [Мережа](./networking.md) — налаштування мережі
