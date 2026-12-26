---
sidebar_position: 4
title: "Управление томами Docker"
description: "Управление томами Docker и файловыми операциями с помощью Xec"
slug: "/ru/docs/targets/docker/volume-management"
locale: "ru"
canonicalId: "targets/docker/volume-management"
canonicalSha256: "39d1fcc508e4057d"
---

# Управление томами Docker {#docker-volume-management}

Администрирование именованных томов (`create`/`remove`/`inspect`) доступно через интерфейс от `$.docker()`. Bind-монтирование тома в контейнер — это решение времени `docker run`: оно относится к конструктору эфемерных контейнеров или конфигурации цели, а не к тому, что можно подключить к уже запущенному контейнеру. Передача файлов в работающий контейнер и из него выполняется через `docker cp` и не связана с томами.

```typescript
import { $ } from '@xec-sh/core';

await $.docker().volume('app-data').create({ driver: 'local' });

await $.docker()
  .ephemeral('postgres:16-alpine')
  .name('db')
  .volume('app-data', '/var/lib/postgresql/data')
  .start();
```

## Именованные тома {#named-volumes}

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

Более низкоуровневый адаптер предоставляет те же операции, а также получение списка томов:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createVolume('db-data', { driver: 'local' });
const names = await docker.listVolumes();       // string[]
await docker.removeVolume('db-data', true);      // true = force
```

## Bind-монтирование {#bind-mounts}

Точки монтирования задаются при создании контейнера, а не после — в самом Docker нет операции «подключить монтирование к работающему контейнеру», поэтому её нет и в Xec. Для эфемерного контейнера:

```typescript
await $.docker()
  .ephemeral('node:22-alpine')
  .volume('./src', '/app/src', 'ro')     // host, container, mode?
  .volumes(['npm-cache:/root/.npm'])     // more mounts, appended; named volume or bind path
  .workdir('/app')
  .start();
```

Или в сокращённой объектной записи (через эту форму в `docker run` попадают только `volumes`/`workdir`/`user` — см. [Обзор](./overview.md#container-execution)):

```typescript
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./src:/app/src:ro', 'npm-cache:/root/.npm'],
  workdir: '/app',
})`npm run build`;
```

Или в конфигурации цели:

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

Опция `volumes` не действует при `runMode: 'exec'` (режим по умолчанию, когда задан только `container` без `image`) — во время `exec` нет создаваемого контейнера, к которому можно было бы подключить новое монтирование.

## Копирование файлов {#copying-files}

Файлового API поверх томов не существует; копирование выполняется через `docker cp`:

```typescript
await $`docker cp ./config.json my-app:/app/config.json`;
await $`docker cp my-app:/app/logs ./logs`;
```

или с помощью эквивалентных методов адаптера, принимающих те же три аргумента в том же порядке:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./config.json', 'my-app', '/app/config.json');
await docker.copyFromContainer('my-app', '/app/logs', './logs');
```

Ни один из вариантов не принимает опций владения, прав доступа или сжатия — у `docker cp` их тоже нет. Если после копирования нужно изменить владельца, выполните следом `exec`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.copyToContainer('./app.jar', 'java-app', '/app/app.jar');
await $.docker({ container: 'java-app', user: 'root' })`chown appuser:appuser /app/app.jar`;
```

## Потоковая запись в контейнер {#streaming-into-a-container}

Для данных, которые ещё не находятся в файле на диске, направьте поток в `stdin` через `.with()` (отдельного цепного метода `.stdin()` нет, поэтому используется общее переопределение параметров команды):

```typescript
import { createReadStream } from 'node:fs';

const stream = createReadStream('./large-file.dat');
await $.docker('processor').with({ stdin: stream })`cat > /tmp/input.dat`;
```

## Очистка {#pruning}

```typescript
// docker system prune --force --volumes (stopped containers, unused networks,
// dangling images, and now unused volumes too)
await $.docker().prune(false, true);

// also remove all unused images, not just dangling ones
await $.docker().prune(true, true);
```

## Связанные темы {#related-topics}

- [Обзор Docker](./overview.md) — основы работы с Docker
- [Жизненный цикл контейнеров](./container-lifecycle.md) — управление контейнерами
- [Интеграция с Compose](./compose-integration.md) — многоконтейнерные приложения
- [Сеть](./networking.md) — настройка сетей
