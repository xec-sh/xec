---
title: "Настройка баз данных"
description: "Локальное развёртывание и управление базами данных с помощью Xec"
slug: "/ru/docs/recipes/development/database-setup"
locale: "ru"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Рецепт настройки баз данных {#database-setup-recipe}

## Ссылка на реализацию {#implementation-reference}

В этом рецепте используются публичный API выполнения Xec и стандартные API Node. Его точки входа в Xec:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Обзор {#overview}

Этот рецепт показывает, как настраивать локальные базы данных для разработки и управлять ими с помощью интеграции Xec с Docker. Рассматриваются PostgreSQL, MySQL, MongoDB и Redis. Используйте только изолированный проект Compose для разработки. Объявите используемые переменные образов и паролей в локальном окружении, не храните учётные данные в Git и реализуйте упомянутые скрипты миграции и проверки приложения до их запуска. Полная декларация Compose приведена ниже.

## Настройка PostgreSQL {#postgresql-setup}

### Базовый контейнер PostgreSQL {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL с Docker Compose {#postgresql-with-docker-compose}

```yaml
services:
  postgres:
    image: ${POSTGRES_IMAGE:?set a compatible pinned PostgreSQL image}
    environment:
      POSTGRES_USER: developer
      POSTGRES_DB: myapp
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set a development password}
    ports: ['127.0.0.1:5432:5432']
    volumes: ['postgres-data:/var/lib/postgresql/data']
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U developer -d myapp']
      interval: 2s
      timeout: 2s
      retries: 30
volumes:
  postgres-data: {}
```

```typescript
// setup-postgres-compose.ts
import { $ } from '@xec-sh/core';

async function setupPostgresCompose() {
  // Start PostgreSQL with compose
  await $`docker-compose up -d postgres`;

  // Wait for health check
  console.log('Waiting for PostgreSQL to be healthy...');
  await $`docker-compose exec -T postgres pg_isready -U developer`;

  // Load seed data
  console.log('Loading seed data...');
  await $`docker-compose exec -T postgres psql -U developer -d myapp -f /docker-entrypoint-initdb.d/seed.sql`;

  console.log('✅ PostgreSQL is ready with seed data!');
}

setupPostgresCompose().catch(console.error);
```

## Настройка MySQL {#mysql-setup}

### MySQL с постоянным хранилищем данных {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Настройка MongoDB {#mongodb-setup}

### Набор реплик MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Настройка Redis {#redis-setup}

### Redis с сохранением данных на диск {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Стек из нескольких баз данных {#multi-database-stack}

### Полный стек для разработки {#complete-development-stack}

```yaml
# compose.dev.yaml — image references are chosen and pinned by the application.
services:
  postgres:
    image: ${POSTGRES_IMAGE:?set a compatible pinned image}
    environment:
      POSTGRES_USER: developer
      POSTGRES_DB: myapp
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set a development password}
    ports: ['127.0.0.1:5432:5432']
    volumes: ['postgres-data:/var/lib/postgresql/data']
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U developer -d myapp']
      interval: 2s
      timeout: 2s
      retries: 30
  mysql:
    image: ${MYSQL_IMAGE:?set a compatible pinned image}
    environment:
      MYSQL_DATABASE: myapp
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD:?set a development password}
    ports: ['127.0.0.1:3306:3306']
    volumes: ['mysql-data:/var/lib/mysql']
    healthcheck:
      test: ['CMD-SHELL', 'MYSQL_PWD="$$MYSQL_ROOT_PASSWORD" mysqladmin ping --silent']
      interval: 2s
      timeout: 2s
      retries: 60
  mongodb:
    image: ${MONGO_IMAGE:?set a compatible pinned image}
    command: ['mongod', '--replSet', 'rs0', '--bind_ip_all']
    ports: ['127.0.0.1:27017:27017']
    volumes: ['mongo-data:/data/db']
    healthcheck:
      test: ['CMD', 'mongosh', '--quiet', '--eval', 'db.adminCommand({ping:1})']
      interval: 2s
      timeout: 2s
      retries: 30
  redis:
    image: ${REDIS_IMAGE:?set a compatible pinned image}
    command: ['redis-server', '--appendonly', 'yes']
    ports: ['127.0.0.1:6379:6379']
    volumes: ['redis-data:/data']
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 2s
      timeout: 2s
      retries: 30
volumes:
  postgres-data: {}
  mysql-data: {}
  mongo-data: {}
  redis-data: {}
```

```typescript
// scripts/setup-all-databases.ts
await $`docker compose -f compose.dev.yaml up -d --wait --wait-timeout 120`;
// These application-owned scripts verify schema/replica-set requirements.
await $`npm run db:configure-mongo`;
await $`npm run db:verify`;
console.log('Container health and application database acceptance passed');
```

## Управление базами данных {#database-management}

### Резервное копирование и восстановление {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Мониторинг работоспособности {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Конфигурация в Xec {#configuration-in-xec}

### Конфигурация задач {#task-configuration}

```yaml
version: '1.0'
tasks:
  db:setup:
    description: Start configured services and await healthchecks
    command: docker compose -f compose.dev.yaml up -d --wait
  db:stop:
    description: Stop services while retaining their containers and volumes
    command: docker compose -f compose.dev.yaml stop
  db:health:
    command: xec run scripts/db-health.ts
  db:backup:
    command: xec run scripts/backup.ts
```

## Характеристики производительности {#performance-characteristics}

### Время запуска {#startup-times}

Используйте объявленные проверки работоспособности (`healthcheck`) и проверку готовности через SQL; фиксированная пауза (`sleep`) не может гарантировать готовность.

### Потребление ресурсов {#resource-usage}

Измеряйте потребление для выбранных образов и реального объёма данных. Задайте в Compose ограничения ресурсов, подходящие для рабочей станции и нагрузки.

### Операции Docker {#docker-operations}

Команда `up --wait` завершается с ошибкой, если настроенный контракт проверки работоспособности не проходит. Она не заменяет миграции приложения или приёмочную проверку набора реплик. Сохраняйте тома при обычных остановке и запуске и проверяйте совместимость версий перед сменой образов.

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

1. **Порт уже занят**: проверьте слушающий процесс и выберите другое сопоставление на loopback-адресе. Не останавливайте постороннюю базу данных.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Существующий проект Compose имеет то же имя**: последовательно указывайте уникальное имя проекта для каждой команды. Изучите существующий проект перед тем, как изменять его.
3. **Права доступа к тому**: изучите логи контейнера и владельца тома; исправьте конкретное несоответствие прав. Удаление тома уничтожает данные и не является исправлением прав доступа.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Таймаут проверки работоспособности**: изучите непроходящую проверку, образ, доступные ресурсы и логи базы данных. Увеличивайте бюджет времени только после выяснения причины сбоя.

## Связанные рецепты {#related-recipes}

- [Горячая перезагрузка](./hot-reload.md) — разработка с отслеживанием изменений файлов
- [Мокирование API](./api-mocking.md) — mock-серверы API
- [Тестовые данные](./test-data.md) — генерация тестовых данных
- [Развёртывание в Docker](../deployment/docker-deploy.md) — продакшен-развёртывание

## Смотрите также {#see-also}

- [Документация адаптера Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Интеграция с Docker Compose](../../targets/docker/compose-integration.md)
- [Жизненный цикл контейнеров](../../targets/docker/container-lifecycle.md)
