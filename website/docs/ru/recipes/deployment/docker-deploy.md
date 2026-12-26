---
title: "Развёртывание контейнеров Docker"
description: "Развёртывание неизменяемых образов контейнеров с явной проверкой готовности и восстановлением"
slug: "/ru/docs/recipes/deployment/docker-deploy"
locale: "ru"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Развёртывание контейнеров Docker {#docker-container-deployment}

## Задача {#problem}

Развернуть точный образ контейнера, сохранив постоянные данные и оставив пригодный для отката образ восстановления.

## Решение {#solution}

Пусть за описание сервиса отвечает Docker Compose, а за выполнение команд и приёмку — Xec. Используйте зафиксированный дайджест образа, именованный проект Compose и реальную проверку работоспособности (`healthcheck`) приложения. Работающий контейнер не означает автоматически, что сервис готов к работе.

## Краткий пример {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

В проекте предусмотрена команда `verify:container-release`, проверяющая идентичность и поведение обслуживающего приложения. [Опция ожидания в Compose](https://docs.docker.com/reference/cli/docker/compose/up/) опирается на объявленный контракт проверки работоспособности сервиса.

## Полные рецепты развёртывания в Docker {#complete-docker-deployment-recipes}

### Конфигурация {#configuration}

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

Добавьте проверенные тома, лимиты и секреты приложения в декларацию проекта. Не помещайте пароль базы данных или изменяемый тег `latest` в переиспользуемый пример.

### Многоэтапная сборка и развёртывание Docker {#multi-stage-docker-build-and-deploy}

Соберите образ один раз с помощью многоэтапного `Dockerfile` приложения, затем опубликуйте этот артефакт. Исходный коммит используется в качестве тега для поиска; перед развёртыванием разрешите и зафиксируйте дайджест образа в реестре.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

За установку зависимостей и входные параметры сборки отвечают `Dockerfile` и lock-файл. Xec не создаёт отдельный процесс сборки приложения.

### Сине-зелёное развёртывание (Blue-Green) {#blue-green-deployment}

Стратегия Blue-Green требует двух независимых слотов сервисов, проверенного переключения трафика и корректного завершения текущих соединений (draining). Храните эти определения в оркестраторе приложения. Следующие хуки `Deployer` координируют существующий протокол работы со слотами; одно лишь имя стратегии в Xec не создаёт балансировщик нагрузки.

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

Указанные скрипты пакета должны обеспечивать устойчивую идентификацию слота, проверку готовности, маршрутизацию, дренаж трафика и восстановление. Сохраняйте предыдущий слот до тех пор, пока не пройдёт приёмка приложения.

### Работа с реестром Docker {#docker-registry-management}

Выполняйте аутентификацию через механизм учётных данных CI-раннера, а затем используйте зафиксированную ссылку на репозиторий. Не выводите пароли через `echo` и не встраивайте их в команды оболочки. Вывод образов из эксплуатации относится к отдельной политике хранения; не удаляйте все образы на хосте и не стирайте предыдущий принятый дайджест в рамках развёртывания.

### Мониторинг и логирование контейнеров {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Используйте [рецепт проверки работоспособности](../maintenance/health-checks.md) для явной проверки готовности и [рецепт логирования](../maintenance/log-aggregation.md) для атрибуции источников.

## Примеры использования {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Сохраните краткий пример по этому пути и замените демонстрационный дайджест на принятый дайджест из реестра.

## Рекомендации {#best-practices}

Явно задавайте идентификатор образа, имя проекта Compose и владение томами. Перед заменой приложения проверяйте совместимость схемы данных. Сохраняйте предыдущий дайджест. Команда `up` может пересоздавать контейнеры; она сама по себе не гарантирует обновление без простоя.

## Устранение неполадок {#troubleshooting}

### Контейнер не запускается {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Проверьте точный дайджест образа, команду запуска, окружение и объявленный `healthcheck`, прежде чем менять политику перезапуска.

### Высокое потребление памяти {#high-memory-usage}

Изучите метрики целевого контейнера и заданные лимиты. Не завершайте контейнеры другого проекта ради прохождения теста.

### Сетевые проблемы {#network-issues}

Проверьте объявленные сети, публикации на loopback-интерфейс и целевой слушатель. Наличие сетевого подключения в Docker и HTTP-ответ проверки работоспособности подтверждают разные условия.

## Связанные темы {#related-topics}

- [Развёртывание Node.js](node-app-deploy.md)
- [Развёртывание в Kubernetes](k8s-deploy.md)
- [Резервное копирование и восстановление](../maintenance/backup-restore.md)
