---
title: "Розгортання Docker-контейнерів"
description: "Розгортання незмінних образів контейнерів із явною перевіркою готовності та відновленням"
slug: "/uk/docs/recipes/deployment/docker-deploy"
locale: "uk"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Розгортання Docker-контейнерів {#docker-container-deployment}

## Проблема {#problem}

Розгорнути точний образ контейнера, зберігши постійні дані та залишивши придатний для відновлення попередній образ.

## Рішення {#solution}

Нехай Docker Compose відповідає за опис сервісів, а Xec — за виконання команд і приймальну перевірку. Використовуйте зафіксований дайджест образу, іменований проєкт Compose та реальну перевірку працездатності (`healthcheck`) застосунку. Запущений контейнер не стає працездатним автоматично.

## Швидкий приклад {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Проєкт надає скрипт `verify:container-release`, який перевіряє ідентичність і поведінку запущеного застосунку. [Прапор очікування в Compose](https://docs.docker.com/reference/cli/docker/compose/up/) використовує оголошений для сервісу контракт працездатності.

## Повні рецепти розгортання в Docker {#complete-docker-deployment-recipes}

### Конфігурація {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Додайте перевірені томи, обмеження ресурсів і секрети застосунку до декларації проєкту. Не розміщуйте пароль бази даних або змінний тег `latest` у багаторазовому прикладі.

### Багатоетапне збирання та розгортання Docker {#multi-stage-docker-build-and-deploy}

Зберіть образ один раз за допомогою багатоетапного `Dockerfile` застосунку, а потім опублікуйте цей артефакт. Коміт вихідного коду використовується як тег для пошуку; перед розгортанням визначте й зафіксуйте дайджест із реєстру.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

`Dockerfile` та файл блокування залежностей відповідають за встановлення залежностей і вхідні дані збирання. Xec не створює другий процес збирання застосунку.

### Розгортання Blue-Green {#blue-green-deployment}

Підхід Blue-Green вимагає двох незалежних слотів сервісу, перевіреного перемикання трафіку та коректного завершення активних з'єднань (draining). Зберігайте ці описи в оркестраторі застосунку. Наведені нижче хуки `Deployer` координують наявний протокол слотів; сама назва стратегії в Xec не створює балансувальник навантаження.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Зазначені скрипти пакета мають реалізовувати стійку ідентичність слота, перевірку готовності, маршрутизацію, виведення з обслуговування та відновлення. Зберігайте попередній слот до успішного завершення приймальної перевірки застосунку.

### Керування реєстром Docker {#docker-registry-management}

Автентифікуйтеся за допомогою механізму облікових даних CI-раннера, а потім використовуйте зафіксоване посилання на репозиторій. Не виводьте паролі через `echo` і не вбудовуйте їх у команду оболонки. Виведення образів з експлуатації належить до окремої політики зберігання; не очищуйте всі образи на хості й не видаляйте попередній прийнятий дайджест під час розгортання.

### Моніторинг і журналювання контейнерів {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Скористайтеся [рецептом перевірки працездатності](../maintenance/health-checks.md) для явної перевірки готовності та [рецептом журналювання](../maintenance/log-aggregation.md) для атрибуції джерел.

## Приклади використання {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Збережіть швидкий приклад за цим шляхом і замініть ілюстративний дайджест на прийнятий дайджест із реєстру.

## Найкращі практики {#best-practices}

Явно задавайте ідентичність образу, назву проєкту Compose і права власності на томи. Перевіряйте сумісність схеми перед заміною застосунку. Зберігайте попередній дайджест. Команда `up` може перестворювати контейнери; сама по собі вона не гарантує відсутності простою.

## Усунення несправностей {#troubleshooting}

### Контейнер не запускається {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Перевірте точний дайджест образу, команду запуску, змінні середовища та оголошений `healthcheck` перед зміною політики перезапуску.

### Високе споживання пам'яті {#high-memory-usage}

Перевірте метрики цільового контейнера та налаштовані обмеження. Не зупиняйте контейнери іншого проєкту, щоб тест пройшов.

### Проблеми з мережею {#network-issues}

Перевірте оголошені мережі, публікацію портів на локальний інтерфейс і цільовий слухач. Наявність мережевого підключення в Docker і HTTP-відповідь про працездатність підтверджують різні умови.

## Пов'язані теми {#related-topics}

- [Розгортання Node.js](node-app-deploy.md)
- [Розгортання Kubernetes](k8s-deploy.md)
- [Резервне копіювання та відновлення](../maintenance/backup-restore.md)
