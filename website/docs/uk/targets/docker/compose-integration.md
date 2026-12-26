---
sidebar_position: 5
title: "Інтеграція з Docker Compose"
description: "Робота з Docker Compose у Xec"
slug: "/uk/docs/targets/docker/compose-integration"
locale: "uk"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Інтеграція з Docker Compose {#docker-compose-integration}

## Огляд {#overview}

Xec інтегрується з Docker Compose через плинний Docker API: `$.docker().compose(file?)` повертає дескриптор Compose, прив'язаний до необов'язкового файлу compose (коли файл не вказано, діє власний пошук CLI `docker compose`). Усі операції викликають зовнішній процес `docker compose`, тому доступно все, що підтримує сам CLI.

## Отримання дескриптора Compose {#getting-a-compose-handle}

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

`withEnv` застосовує змінні середовища до кожної команди Compose. Дескриптори з різними значеннями можуть виконуватися одночасно, а середовище процесу, що викликає команду, зберігається.

Конструктор приймає один файл compose. Для накладання `-f file1 -f file2` зверніться напряму до адаптера, який приймає масив:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Запуск і зупинка сервісів {#starting-and-stopping-services}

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

## Виконання команд у сервісах {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Для інтерактивних сесій або більшого контролю (користувач, робочий каталог, потокове передавання) звертайтеся до базового контейнера напряму через Docker-адаптер:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Журнали та статус {#logs-and-status}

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

Для стеження за журналами в реальному часі ітеруйтесь по виведенню команди:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Масштабування {#scaling}

Окремого методу масштабування немає — використовуйте форму CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Налаштування через цілі Xec {#configuration-via-xec-targets}

Контейнери під керуванням Compose є звичайними Docker-контейнерами, тому після запуску до них можна звертатися як до цілей Xec:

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

## Приклад CI/CD {#cicd-example}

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

## Пов'язана документація {#related-documentation}

- [Огляд цілі Docker](./overview.md) — основи виконання в Docker
- [Життєвий цикл контейнера](./container-lifecycle.md) — керування контейнерами
- [Керування томами](./volume-management.md) — операції з томами
- [Робота з мережею](./networking.md) — мережі Docker
