---
title: "Configurazione del database"
description: "Configurazione e gestione di database locali con Xec"
slug: "/it/docs/recipes/development/database-setup"
locale: "it"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Ricetta per la configurazione del database {#database-setup-recipe}

## Riferimento all'implementazione {#implementation-reference}

La ricetta utilizza l'API pubblica di esecuzione di Xec e le API standard di Node. I suoi punti di ingresso in Xec sono:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Panoramica {#overview}

Questa ricetta mostra come configurare e gestire database locali di sviluppo usando l'integrazione Docker di Xec. Copre PostgreSQL, MySQL, MongoDB e Redis. Utilizza esclusivamente un progetto Compose di sviluppo isolato. Dichiara le variabili di immagine/password richiamate nel tuo ambiente locale, tieni le credenziali fuori da Git e implementa gli script di migrazione/verifica applicativa indicati prima di invocarli. La dichiarazione Compose completa è fornita di seguito.

## Configurazione di PostgreSQL {#postgresql-setup}

### Container PostgreSQL di base {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL con Docker Compose {#postgresql-with-docker-compose}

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

## Configurazione di MySQL {#mysql-setup}

### MySQL con dati persistenti {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Configurazione di MongoDB {#mongodb-setup}

### Replica set MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Configurazione di Redis {#redis-setup}

### Redis con persistenza {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Stack multi-database {#multi-database-stack}

### Stack di sviluppo completo {#complete-development-stack}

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

## Gestione del database {#database-management}

### Backup e ripristino {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Monitoraggio dello stato {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Configurazione in Xec {#configuration-in-xec}

### Configurazione dei task {#task-configuration}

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

## Caratteristiche prestazionali {#performance-characteristics}

### Tempi di avvio {#startup-times}

Usa gli healthcheck dichiarati e la verifica di accettazione SQL; un'attesa fissa (sleep) non può garantire la disponibilità del servizio.

### Utilizzo delle risorse {#resource-usage}

Misura le immagini scelte e il volume di dati effettivo. Imposta limiti Compose adeguati alla workstation e al carico di lavoro.

### Operazioni Docker {#docker-operations}

`up --wait` termina con esito negativo se il contratto di salute configurato fallisce. Non sostituisce le migrazioni dell'applicazione né la verifica del replica set. Mantieni i volumi durante i normali stop/start e verifica la compatibilità delle versioni prima di cambiare immagine.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

1. **Porta già in uso**: ispeziona il processo in ascolto e scegli un'altra mappatura su loopback. Non terminare un database non correlato.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Un progetto Compose esistente ha lo stesso nome**: scegli in modo coerente un nome di progetto distinto per ogni comando. Ispeziona il progetto esistente prima di modificarlo.
3. **Permessi dei volumi**: ispeziona i log del container e il proprietario del volume; correggi la discrepanza specifica. Eliminare il volume distrugge i dati e non è una correzione dei permessi.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Timeout dell'health check**: ispeziona il controllo fallito, l'immagine, le risorse disponibili e i log del database. Aumenta il budget di tempo solo dopo aver compreso il guasto.

## Ricette correlate {#related-recipes}

- [Hot Reload](./hot-reload.md) - Sviluppo con monitoraggio dei file
- [API Mocking](./api-mocking.md) - Server API di mock
- [Dati di test](./test-data.md) - Generazione di dati di test
- [Deploy Docker](../deployment/docker-deploy.md) - Distribuzione in produzione

## Vedi anche {#see-also}

- [Documentazione di Docker Adapter](../../core/execution-engine/adapters/docker-adapter.md)
- [Integrazione con Docker Compose](../../targets/docker/compose-integration.md)
- [Ciclo di vita dei container](../../targets/docker/container-lifecycle.md)
