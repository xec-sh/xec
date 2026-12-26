---
sidebar_position: 1
title: "Обзор Docker-целей"
description: "Выполнение команд в контейнерах, управление жизненным циклом и операции Docker"
slug: "/ru/docs/targets/docker/overview"
locale: "ru"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Обзор Docker-целей {#docker-target-overview}

Цели Docker выполняют команды внутри контейнеров. Xec вызывает локальный CLI `docker` (`packages/core/src/adapters/docker/`) — встроенного клиента Docker Engine API нет — и добавляет поверх него текучий (fluent) API (`$.docker()`) для управления жизненным циклом контейнеров, Compose, сетями, томами и образами.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Конфигурация цели {#target-configuration}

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

## Выполнение в контейнере {#container-execution}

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

Цели в объектной форме передают объявленные параметры создания в `docker run`, включая переменные окружения, порты, сеть, платформу, загрузку образа, точку входа и метки. Поля `workingDir` и `workdir` выбирают каталог внутри контейнера. Параметры, допустимые только при создании, при передаче для существующего контейнера отклоняются с пояснением.

## Текучий API {#the-fluent-api}

Вызов `$.docker()` без аргументов возвращает текучий Docker API — полный интерфейс конструктора, а не просто сокращения для `exec`:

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

Полный интерфейс конструктора (`.ports()`, `.healthcheck()`, `.memory()`, хуки жизненного цикла и то, что доступно на постоянном и эфемерном контейнерах — они не разделяют один и тот же набор действующих опций) описан в разделе [Жизненный цикл контейнера](./container-lifecycle.md).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Полный справочник: [Интеграция с Compose](./compose-integration.md).

## Тома и сети {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

Передача файлов в контейнеры и из них выполняется через `docker cp`, а не через API томов:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Подробности: [Управление томами](./volume-management.md), [Сети](./networking.md).

## Управление образами {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Конфигурация адаптера {#adapter-configuration}

Настройки по умолчанию для Docker-адаптера задаются один раз глобально через `configure()`, а не путём создания `new DockerAdapter()` вручную (такой экземпляр не будет подключён к `$`):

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

`defaultExecOptions.Env` служит резервным значением: вызов `.env(...)` в цепочке (или необработанное поле `env` на команде) всегда переопределяет его для того же ключа. `autoCreate` прозрачно создаёт и запускает временный контейнер при первом обращении к имени контейнера, которого ещё нет, и удаляет его при вызове `dispose()`, если включён `autoRemove`.

Адаптер всегда вызывает локальный бинарный файл `docker` — он не читает `socketPath`, `host`, `port` или `version` из этой конфигурации, поэтому эти поля не имеют эффекта. Для подключения к удалённому демону настраивайте его так же, как для любого другого запуска `docker` (`DOCKER_HOST`, `docker context use`), а не через xec.

### События {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Доступность {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Обработка ошибок {#error-handling}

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

## Лучшие практики {#best-practices}

1. **Используйте конкретные теги образов** вместо `latest`
2. **Запускайте контейнеры от имени непривилегированных пользователей** (non-root)
3. **Задавайте ограничения ресурсов**, чтобы предотвратить их исчерпание (`memory()`/`cpus()` на конструкторе эфемерного контейнера)
4. **Используйте проверки работоспособности (health checks)** для production-контейнеров (`healthcheck()` на конструкторе)
5. **Держите контейнеры запущенными** и используйте `exec` для повторяющихся команд — выполнение в существующем контейнере полностью пропускает запуск контейнера, тогда как эфемерный контейнер тратит время на старт при каждом вызове

## Связанная документация {#related-documentation}

- [Жизненный цикл контейнера](./container-lifecycle.md) — подробное управление жизненным циклом
- [Интеграция с Compose](./compose-integration.md) — использование Docker Compose
- [Управление томами](./volume-management.md) — операции с томами
- [Сети](./networking.md) — сети Docker
- [API Docker-адаптера](../../core/execution-engine/adapters/docker-adapter.md) — справочник по API
