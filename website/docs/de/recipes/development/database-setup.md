---
title: "Datenbank-Einrichtung"
description: "Lokale Datenbank-Einrichtung und -Verwaltung mit Xec"
slug: "/de/docs/recipes/development/database-setup"
locale: "de"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Rezept für die Datenbank-Einrichtung {#database-setup-recipe}

## Implementierungsreferenz {#implementation-reference}

Dieses Rezept verwendet die öffentliche Execution-API von Xec sowie Standard-Node-APIs. Seine Xec-Einstiegspunkte sind:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Überblick {#overview}

Dieses Rezept zeigt, wie Sie lokale Entwicklungsdatenbanken mit der Docker-Integration von Xec einrichten und verwalten. Es deckt PostgreSQL, MySQL, MongoDB und Redis ab. Verwenden Sie ausschließlich ein isoliertes Entwicklungs-Compose-Projekt. Deklarieren Sie die referenzierten Image- und Passwortvariablen in Ihrer lokalen Umgebung, halten Sie Zugangsdaten aus Git heraus und implementieren Sie die genannten Migrations- und Verifizierungsskripte der Anwendung, bevor Sie sie aufrufen. Die vollständige Compose-Deklaration ist unten angegeben.

## PostgreSQL-Einrichtung {#postgresql-setup}

### Einfacher PostgreSQL-Container {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL mit Docker Compose {#postgresql-with-docker-compose}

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

## MySQL-Einrichtung {#mysql-setup}

### MySQL mit persistenten Daten {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## MongoDB-Einrichtung {#mongodb-setup}

### MongoDB Replica Set {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Redis-Einrichtung {#redis-setup}

### Redis mit Persistenz {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Multi-Datenbank-Stack {#multi-database-stack}

### Vollständiger Entwicklungs-Stack {#complete-development-stack}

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

## Datenbankverwaltung {#database-management}

### Sicherung und Wiederherstellung {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Integritätsüberwachung {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Konfiguration in Xec {#configuration-in-xec}

### Task-Konfiguration {#task-configuration}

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

## Performance-Eigenschaften {#performance-characteristics}

### Startzeiten {#startup-times}

Verwenden Sie die deklarierten Healthchecks und SQL-Abnahmeprüfungen; ein festes `sleep` kann keine Einsatzbereitschaft nachweisen.

### Ressourcenverbrauch {#resource-usage}

Messen Sie die gewählten Images und das tatsächliche Datenvolumen. Legen Sie Compose-Limits fest, die zur Workstation und zur Arbeitslast passen.

### Docker-Operationen {#docker-operations}

`up --wait` wird mit einem Fehler beendet, wenn der konfigurierte Health-Vertrag fehlschlägt. Es ersetzt weder Anwendungsmigrationen noch die Abnahme des Replica Sets. Behalten Sie Volumes bei regulärem Stop/Start bei und prüfen Sie die Versionskompatibilität, bevor Sie Images wechseln.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

1. **Port bereits belegt**: Überprüfen Sie den Listener und wählen Sie eine andere Loopback-Zuordnung. Beenden Sie niemals eine unbeteiligte Datenbank.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Ein bestehendes Compose-Projekt trägt denselben Namen**: Wählen Sie für jeden Befehl durchgängig einen eindeutigen Projektnamen. Prüfen Sie das vorhandene Projekt, bevor Sie es ändern.
3. **Volume-Berechtigungen**: Prüfen Sie die Container-Logs und den Eigentümer des Volumes; beheben Sie die konkrete Abweichung. Das Löschen des Volumes vernichtet die Daten und ist keine Reparatur der Berechtigungen.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Health-Timeout**: Prüfen Sie die fehlschlagende Prüfung, das Image, verfügbare Ressourcen und Datenbank-Logs. Erhöhen Sie das Zeitbudget erst, nachdem Sie die Fehlerursache verstanden haben.

## Verwandte Rezepte {#related-recipes}

- [Hot Reload](./hot-reload.md) - Entwicklung mit Dateiüberwachung
- [API-Mocking](./api-mocking.md) - Mock-API-Server
- [Testdaten](./test-data.md) - Testdaten generieren
- [Docker-Deployment](../deployment/docker-deploy.md) - Produktiv-Deployment

## Siehe auch {#see-also}

- [Docker-Adapter-Dokumentation](../../core/execution-engine/adapters/docker-adapter.md)
- [Docker-Compose-Integration](../../targets/docker/compose-integration.md)
- [Container-Lebenszyklus](../../targets/docker/container-lifecycle.md)
