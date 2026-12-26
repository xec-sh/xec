---
sidebar_position: 1
title: "Огляд цільового середовища Docker"
description: "Виконання команд у контейнерах, керування життєвим циклом та операції Docker"
slug: "/uk/docs/targets/docker/overview"
locale: "uk"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Огляд цільового середовища Docker {#docker-target-overview}

Цільові середовища Docker запускають команди всередині контейнерів. Xec викликає ваш локальний CLI `docker` (`packages/core/src/adapters/docker/`) — вбудованого клієнта Docker Engine API немає — і додає зверху плинний API (`$.docker()`) для життєвого циклу контейнерів, Compose, мереж, томів та образів.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Конфігурація цільового середовища {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## Виконання в контейнері {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

Цільові середовища в об'єктній формі передають оголошені опції створення до `docker run`, включно зі змінними оточення, портами, мережею, платформою, завантаженням образу, точкою входу та мітками. `workingDir` і `workdir` вибирають каталог усередині контейнера. Опції, призначені лише для створення, передані до вже наявного контейнера, відхиляються з поясненням.

## Плинний API {#the-fluent-api}

Виклик `$.docker()` без аргументів повертає плинний Docker API — повну поверхню конструктора, а не лише скорочення для exec:

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

Дивіться [Життєвий цикл контейнера](./container-lifecycle.md), щоб ознайомитися з повною поверхнею конструктора (`.ports()`, `.healthcheck()`, `.memory()`, хуки життєвого циклу та відмінності між параметрами, активними на постійному та ефемерному контейнері — вони не поділяють однакових дієвих опцій).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Повний довідник: [Інтеграція з Compose](./compose-integration.md).

## Томи та мережі {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Передавання файлів у контейнери та з них відбувається через `docker cp`, а не через API томів:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Деталі: [Керування томами](./volume-management.md), [Мережа](./networking.md).

## Керування образами {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Конфігурація адаптера {#adapter-configuration}

Типові параметри Docker-адаптера задаються один раз, глобально, через `configure()` — а не створенням `new DockerAdapter()` самостійно (такий екземпляр не буде прив'язаний до `$`):

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` є резервним значенням: виклик у ланцюжку `.env(...)` (або сире поле `env` у команді) завжди перевизначає його для того самого ключа. `autoCreate` прозоро створює та запускає тимчасовий контейнер під час першого звернення до імені контейнера, якого ще не існує, і видаляє його під час `dispose()`, якщо встановлено `autoRemove`.

Адаптер завжди викликає локальний бінарний файл `docker` — він не читає `socketPath`, `host`, `port` або `version` із цієї конфігурації, тож ці поля не мають ефекту. Щоб звернутися до віддаленого демона, налаштуйте його так само, як для будь-якого іншого виклику `docker` (`DOCKER_HOST`, `docker context use`), а не через xec.

### Події {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Доступність {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Обробка помилок {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## Найкращі практики {#best-practices}

1. **Використовуйте конкретні теги образів** замість `latest`
2. **Запускайте контейнери від імені непривілейованих користувачів** (non-root)
3. **Встановлюйте обмеження ресурсів**, щоб запобігти вичерпанню ресурсів (`memory()`/`cpus()` в ефемерному конструкторі)
4. **Використовуйте перевірки стану (health checks)** для продакшн-контейнерів (`healthcheck()` у конструкторі)
5. **Залишайте контейнери запущеними** та використовуйте exec для повторюваних команд — виконання у вже наявному контейнері повністю пропускає запуск контейнера, тоді як ефемерний контейнер витрачає час на нього при кожному виклику

## Пов'язана документація {#related-documentation}

- [Життєвий цикл контейнера](./container-lifecycle.md) — докладне керування життєвим циклом
- [Інтеграція з Compose](./compose-integration.md) — використання Docker Compose
- [Керування томами](./volume-management.md) — операції з томами
- [Мережа](./networking.md) — мережа в Docker
- [API Docker-адаптера](../../core/execution-engine/adapters/docker-adapter.md) — довідник API
