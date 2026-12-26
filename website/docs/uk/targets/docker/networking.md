---
sidebar_position: 3
title: "Мережі в Docker"
description: "Налаштування та керування мережами контейнерів за допомогою Xec"
slug: "/uk/docs/targets/docker/networking"
locale: "uk"
canonicalId: "targets/docker/networking"
canonicalSha256: "0c2f10a6df9cbf8d"
---

# Мережі в Docker {#docker-networking}

Публікація портів і належність до мережі — це параметри часу виконання `docker run`, тому вони живуть у будівнику ефемерного контейнера, а не у звичайному скороченому виклику `$.docker({...})` для exec/run. Саме ж адміністрування мереж (`create`/`connect`/`disconnect`/`inspect`) є окремим інтерфейсом на `$.docker()`.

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

## Порти {#ports}

Лише будівник ефемерних контейнерів публікує порти:

```typescript
const web = $.docker().ephemeral('nginx:alpine').name('web');

web.ports(['80:80']);                        // host:container, raw -p syntax
web.ports(['127.0.0.1:8080:8080']);          // bind to one interface
web.ports(['9229:9229/udp']);                // protocol suffix
web.port(3000, 3000);                        // single mapping, same effect as ports(['3000:3000'])
web.port(5000, 5000, 'udp');
```

`.ports()` додає сирі рядки безпосередньо до `-p`, тому працює все, що приймає прапорець `docker run -p`, включно з діапазонами портів (`'8000-8010:8000-8010'`). `.port(host, container, protocol?)` — це типізована зручна обгортка для поширеного випадку одного зіставлення.

Скорочена об'єктна форма не має еквівалента — `$.docker({ image: 'nginx', ports: [...] })` приймає `ports` на рівні типів (`DockerEphemeralOptions`), але метод рушія ніколи не передає його до `docker run`. Використовуйте будівник ефемерних контейнерів для всього, що виходить за межі `image`/`volumes`/`workdir`/`user`.

## Створення та керування мережами {#creating-and-managing-networks}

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

Нижчорівневий адаптер має ті самі операції створення/видалення/отримання списку, за винятком `labels`:

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createNetwork('backend', { driver: 'bridge', internal: true });
const names = await docker.listNetworks();
await docker.removeNetwork('backend');
```

`createNetwork` є ідемпотентним — він спочатку перевіряє `listNetworks()` і тихо повертає керування, якщо назва вже існує, а також поглинає власну помилку демона «already exists», якщо вона виникає через стан гонитви.

## Підключення наявного контейнера до іншої мережі {#connecting-an-existing-container-to-another-network}

Ефемерний або постійний контейнер приєднується лише до мереж(і), вказаних під час `docker run` (або жодної, окрім типової мережі bridge, для `docker exec` на вже запущеному контейнері). Щоб згодом додати запущений контейнер до іншої мережі, використовуйте `network.connect()`:

```typescript
await $.docker().network('app-network').create();
await $.docker().network('app-network').connect('db', { alias: ['database'] });
await $.docker().network('app-network').connect('app');

// Containers sharing a network resolve each other by name or alias
await $.docker('app')`ping -c 1 database`;
```

## Інспектування мережевого стану контейнера {#inspecting-a-containers-network-state}

`.info()` на будь-якому з будівників життєвого циклу повертає `ip` (адресу типової мережі) та `networks` (назви кожної мережі, до якої підключено контейнер):

```typescript
const info = await $.docker().container('app').info();
console.log(info?.ip, info?.networks);
```

## Пов'язані теми {#related-topics}

- [Огляд Docker](./overview.md) — основи Docker
- [Життєвий цикл контейнера](./container-lifecycle.md) — керування контейнерами
- [Інтеграція з Compose](./compose-integration.md) — багатоконтейнерні мережі
- [Керування томами](./volume-management.md) — збереження даних
