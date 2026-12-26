---
title: "Налаштування баз даних"
description: "Локальне налаштування баз даних і керування ними за допомогою Xec"
slug: "/uk/docs/recipes/development/database-setup"
locale: "uk"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Рецепт налаштування баз даних {#database-setup-recipe}

## Посилання на реалізацію {#implementation-reference}

Рецепт використовує публічний API виконання Xec та стандартні API Node. Його точки входу в Xec:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Огляд {#overview}

Цей рецепт демонструє, як налаштовувати локальні бази даних для розробки та керувати ними за допомогою інтеграції Xec із Docker. Розглядаються PostgreSQL, MySQL, MongoDB і Redis. Використовуйте лише ізольований проєкт Compose для розробки. Оголосіть згадані змінні образу та паролів у локальному середовищі, не зберігайте облікові дані в Git і реалізуйте названі скрипти міграції та перевірки застосунку перед їх викликом. Повне оголошення Compose наведено нижче.

## Налаштування PostgreSQL {#postgresql-setup}

### Базовий контейнер PostgreSQL {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL із Docker Compose {#postgresql-with-docker-compose}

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

## Налаштування MySQL {#mysql-setup}

### MySQL із постійним зберіганням даних {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Налаштування MongoDB {#mongodb-setup}

### Набір реплік MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Налаштування Redis {#redis-setup}

### Redis із постійним зберіганням {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Багатокомпонентний стек баз даних {#multi-database-stack}

### Повний стек для розробки {#complete-development-stack}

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

## Керування базами даних {#database-management}

### Резервне копіювання та відновлення {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Моніторинг справності {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Конфігурація в Xec {#configuration-in-xec}

### Конфігурація завдань {#task-configuration}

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

## Характеристики продуктивності {#performance-characteristics}

### Час запуску {#startup-times}

Використовуйте оголошені перевірки справності та SQL-перевірку прийняття; фіксована затримка (`sleep`) не може підтвердити готовність.

### Використання ресурсів {#resource-usage}

Вимірюйте обрані образи та фактичний обсяг даних. Встановлюйте обмеження Compose, відповідні робочій станції та навантаженню.

### Операції Docker {#docker-operations}

`up --wait` завершується помилкою, якщо налаштований контракт перевірки справності не виконується. Це не замінює міграції застосунку чи перевірку прийняття набору реплік. Зберігайте томи під час звичайних зупинок і запусків та перевіряйте сумісність версій перед зміною образів.

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

1. **Порт уже використовується**: перевірте, який процес слухає порт, і оберіть інше зіставлення на loopback-інтерфейсі. Не завершуйте сторонню базу даних.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Уже існує проєкт Compose з такою самою назвою**: послідовно обирайте унікальну назву проєкту для кожної команди. Перед зміною огляньте наявний проєкт.
3. **Права доступу до тому**: перевірте журнали контейнера та власника тому; виправте конкретну невідповідність. Видалення тому знищує дані й не є виправленням прав доступу.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Тайм-аут перевірки справності**: дослідіть перевірку, що не пройшла, образ, доступні ресурси та журнали бази даних. Збільшуйте бюджет часу лише після з'ясування причини збою.

## Пов'язані рецепти {#related-recipes}

- [Гаряче перезавантаження](./hot-reload.md) — розробка зі стеженням за файлами
- [Імітація API](./api-mocking.md) — фіктивні API-сервери
- [Тестові дані](./test-data.md) — генерація тестових даних
- [Розгортання в Docker](../deployment/docker-deploy.md) — розгортання в продакшені

## Дивіться також {#see-also}

- [Документація адаптера Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Інтеграція з Docker Compose](../../targets/docker/compose-integration.md)
- [Життєвий цикл контейнера](../../targets/docker/container-lifecycle.md)
