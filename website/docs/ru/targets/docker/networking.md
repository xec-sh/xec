---
sidebar_position: 3
title: "Сеть в Docker"
description: "Настройка и управление сетевым взаимодействием контейнеров в Xec"
slug: "/ru/docs/targets/docker/networking"
locale: "ru"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Сеть в Docker {#docker-networking}

Публикация портов и подключение к сетям относятся к моменту запуска `docker run`, поэтому они настраиваются в конструкторе эфемерного контейнера, а не в сокращённой форме `$.docker({...})` для exec/run. Администрирование самих сетей (`create`/`connect`/`disconnect`/`inspect`) выделено в отдельный обработчик на `$.docker()`.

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

## Порты {#ports}

Публикацию портов поддерживает только конструктор эфемерного контейнера:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

Метод `.ports()` добавляет сырые строки напрямую к флагу `-p`, поэтому работает всё, что принимает `docker run -p`, включая диапазоны портов (`'8000-8010:8000-8010'`). Метод `.port(host, container, protocol?)` — типизированное сокращение для частого случая сопоставления одного порта.

Объектная сокращённая запись не имеет аналога — `$.docker({ image: 'nginx', ports: [...] })` допускает `ports` на уровне типов (`DockerEphemeralOptions`), но метод движка никогда не передаёт это свойство в `docker run`. Для всего, что выходит за рамки `image`/`volumes`/`workdir`/`user`, используйте конструктор эфемерного контейнера.

## Создание и управление сетями {#creating-and-managing-networks}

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

Низкоуровневый адаптер предоставляет те же операции создания, удаления и просмотра списка, за исключением `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

Метод `createNetwork` идемпотентен: сначала он проверяет `listNetworks()` и спокойно завершается, если сеть с таким именем уже существует, а также подавляет ошибку «already exists» от самого демона при состоянии гонки.

## Подключение существующего контейнера к другой сети {#connecting-an-existing-container-to-another-network}

Эфемерный или постоянный контейнер при запуске присоединяется только к сетям, переданным на этапе `docker run` (либо не присоединяется ни к одной сверх сети bridge по умолчанию при `docker exec` в уже работающем контейнере). Чтобы позже подключить работающий контейнер к ещё одной сети, используйте `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Просмотр сетевого состояния контейнера {#inspecting-a-containers-network-state}

Метод `.info()` любого конструктора жизненного цикла возвращает `ip` (адрес в сети по умолчанию) и `networks` (имена всех сетей, к которым подключён контейнер):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Связанные темы {#related-topics}

- [Обзор Docker](./overview.md) — основы работы с Docker
- [Жизненный цикл контейнера](./container-lifecycle.md) — управление контейнерами
- [Интеграция с Compose](./compose-integration.md) — сети для нескольких контейнеров
- [Управление томами](./volume-management.md) — постоянное хранение данных
