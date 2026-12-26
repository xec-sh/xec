---
title: "Konfiguracja baz danych"
description: "Konfiguracja i zarządzanie lokalnymi bazami danych za pomocą Xec"
slug: "/pl/docs/recipes/development/database-setup"
locale: "pl"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Przepis konfiguracji baz danych {#database-setup-recipe}

## Odwołanie do implementacji {#implementation-reference}

Ten przepis korzysta z publicznego API wykonywania Xec oraz standardowych interfejsów Node API. Jego punkty wejścia w Xec to:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Przegląd {#overview}

Ten przepis pokazuje, jak skonfigurować lokalne bazy danych do pracy deweloperskiej i zarządzać nimi z użyciem integracji Dockera w Xec. Obejmuje PostgreSQL, MySQL, MongoDB oraz Redis. Używaj wyłącznie odizolowanego deweloperskiego projektu Compose. Zadeklaruj wskazane zmienne obrazów i haseł w lokalnym środowisku, trzymaj poświadczenia poza Gitem oraz zaimplementuj wymienione skrypty migracji i weryfikacji aplikacji przed ich wywołaniem. Pełna deklaracja Compose znajduje się poniżej.

## Konfiguracja PostgreSQL {#postgresql-setup}

### Podstawowy kontener PostgreSQL {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL z Docker Compose {#postgresql-with-docker-compose}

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

## Konfiguracja MySQL {#mysql-setup}

### MySQL z trwałym przechowywaniem danych {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Konfiguracja MongoDB {#mongodb-setup}

### Zestaw replik MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Konfiguracja Redis {#redis-setup}

### Redis z trwałością danych {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Stos wielobazodanowy {#multi-database-stack}

### Kompletny stos deweloperski {#complete-development-stack}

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

## Zarządzanie bazami danych {#database-management}

### Kopia zapasowa i przywracanie {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Monitorowanie kondycji {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Konfiguracja w Xec {#configuration-in-xec}

### Konfiguracja zadań {#task-configuration}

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

## Charakterystyka wydajności {#performance-characteristics}

### Czasy uruchamiania {#startup-times}

Korzystaj z zadeklarowanych kontroli kondycji (`healthcheck`) i weryfikacji SQL; stałe opóźnienie (`sleep`) nie potwierdza gotowości.

### Wykorzystanie zasobów {#resource-usage}

Zmierz wybrane obrazy i rzeczywistą objętość danych. Ustaw limity Compose odpowiednie dla stacji roboczej i obciążenia.

### Operacje Dockera {#docker-operations}

`up --wait` kończy się niepowodzeniem, jeśli skonfigurowany kontrakt kondycji zawiedzie. Nie zastępuje to migracji aplikacji ani weryfikacji zestawu replik. Zachowuj wolumeny podczas zwykłego zatrzymywania i uruchamiania oraz sprawdzaj zgodność wersji przed zmianą obrazów.

## Rozwiązywanie problemów {#troubleshooting}

### Częste problemy {#common-issues}

1. **Port jest już zajęty**: sprawdź proces nasłuchujący i wybierz inne mapowanie na adresie pętli zwrotnej. Nie kończ działania niepowiązanej bazy danych.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Istniejący projekt Compose ma tę samą nazwę**: wybieraj spójnie unikalną nazwę projektu dla każdego polecenia. Sprawdź istniejący projekt przed jego zmianą.
3. **Uprawnienia wolumenu**: sprawdź logi kontenera i właściciela wolumenu; napraw konkretną niezgodność. Usunięcie wolumenu niszczy dane i nie jest naprawą uprawnień.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Przekroczenie limitu czasu kontroli kondycji**: sprawdź nieudaną kontrolę, obraz, dostępne zasoby oraz logi bazy danych. Zwiększ limit czasu dopiero po zrozumieniu przyczyny awarii.

## Powiązane przepisy {#related-recipes}

- [Przeładowanie na gorąco](./hot-reload.md) - Praca deweloperska z obserwowaniem zmian plików
- [Mockowanie API](./api-mocking.md) - Serwery mockujące API
- [Dane testowe](./test-data.md) - Generowanie danych testowych
- [Wdrażanie z Dockerem](../deployment/docker-deploy.md) - Wdrożenie produkcyjne

## Zobacz też {#see-also}

- [Dokumentacja adaptera Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Integracja z Docker Compose](../../targets/docker/compose-integration.md)
- [Cykl życia kontenera](../../targets/docker/container-lifecycle.md)
