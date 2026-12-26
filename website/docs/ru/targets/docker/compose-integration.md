---
sidebar_position: 5
title: "Интеграция с Docker Compose"
description: "Работа с Docker Compose в Xec"
slug: "/ru/docs/targets/docker/compose-integration"
locale: "ru"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Интеграция с Docker Compose {#docker-compose-integration}

## Обзор {#overview}

Xec интегрируется с Docker Compose через текучий Docker API: `$.docker().compose(file?)` возвращает дескриптор Compose, привязанный к необязательному файлу Compose (когда файл не передан, применяется собственное обнаружение `docker compose` CLI). Все операции вызывают `docker compose` в дочерней оболочке, поэтому доступно всё, что поддерживает сам CLI.

## Получение дескриптора Compose {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` применяет переменные окружения к каждой команде Compose. Дескрипторы с разными значениями могут выполняться параллельно, а окружение вызывающего процесса сохраняется.

Построитель принимает один файл Compose. Для наложений `-f file1 -f file2` опуститесь напрямую к адаптеру, который принимает массив:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Запуск и остановка сервисов {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## Выполнение команд в сервисах {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Для интерактивных сеансов или более тонкого контроля (пользователь, рабочая директория, потоковая передача) обращайтесь к нижележащему контейнеру напрямую через адаптер Docker:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Логи и статус {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

Для отслеживания логов в реальном времени перебирайте вывод команды в цикле:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Масштабирование {#scaling}

Специального метода масштабирования нет — используйте форму CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Конфигурация через цели Xec {#configuration-via-xec-targets}

Контейнеры, управляемые Compose, — это обычные контейнеры Docker, поэтому после запуска к ним можно обращаться как к целям Xec:

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## Пример CI/CD {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## Связанная документация {#related-documentation}

- [Обзор цели Docker](./overview.md) — основы выполнения в Docker
- [Жизненный цикл контейнера](./container-lifecycle.md) — управление контейнерами
- [Управление томами](./volume-management.md) — операции с томами
- [Работа с сетью](./networking.md) — сети Docker
