---
title: "Configuration de base de données"
description: "Configuration et gestion locales des bases de données avec Xec"
slug: "/fr/docs/recipes/development/database-setup"
locale: "fr"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Recette de configuration de base de données {#database-setup-recipe}

## Référence d'implémentation {#implementation-reference}

Cette recette utilise l'API d'exécution publique de Xec ainsi que les API standard de Node. Ses points d'entrée Xec sont :

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Vue d'ensemble {#overview}

Cette recette montre comment configurer et gérer des bases de données de développement locales à l'aide de l'intégration Docker de Xec. Elle couvre PostgreSQL, MySQL, MongoDB et Redis. Utilisez uniquement un projet Compose de développement isolé. Déclarez les variables d'image et de mot de passe référencées dans votre environnement local, gardez les identifiants hors de Git et implémentez les scripts de migration et de vérification d'application nommés avant de les invoquer. La déclaration Compose complète est fournie ci-dessous.

## Configuration de PostgreSQL {#postgresql-setup}

### Conteneur PostgreSQL de base {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL avec Docker Compose {#postgresql-with-docker-compose}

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

## Configuration de MySQL {#mysql-setup}

### MySQL avec données persistantes {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Configuration de MongoDB {#mongodb-setup}

### Replica Set MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Configuration de Redis {#redis-setup}

### Redis avec persistance {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Pile multi-bases de données {#multi-database-stack}

### Pile de développement complète {#complete-development-stack}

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

## Gestion des bases de données {#database-management}

### Sauvegarde et restauration {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Surveillance de l'état de santé {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Configuration dans Xec {#configuration-in-xec}

### Configuration des tâches {#task-configuration}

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

## Caractéristiques de performance {#performance-characteristics}

### Temps de démarrage {#startup-times}

Utilisez les contrôles d'intégrité déclarés et la validation SQL ; une temporisation fixe ne permet pas d'établir que le service est prêt.

### Utilisation des ressources {#resource-usage}

Mesurez les images choisies et le volume réel de données. Définissez des limites Compose adaptées au poste de travail et à la charge de travail.

### Opérations Docker {#docker-operations}

`up --wait` se termine en échec si le contrat de santé configuré échoue. Il ne remplace pas les migrations applicatives ni la validation du replica set. Conservez les volumes lors d'un arrêt/redémarrage ordinaire et vérifiez la compatibilité des versions avant de changer d'image.

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

1. **Port déjà utilisé** : inspectez le processus à l'écoute et choisissez un autre mappage loopback. Ne terminez pas une base de données non liée.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Un projet Compose existant porte le même nom** : choisissez un nom de projet distinct de manière cohérente pour chaque commande. Inspectez le projet existant avant de le modifier.
3. **Permissions des volumes** : inspectez les journaux du conteneur et le propriétaire du volume ; corrigez la discordance spécifique. Supprimer le volume détruit les données et ne constitue pas une réparation des permissions.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Expiration du contrôle de santé** : inspectez la vérification en échec, l'image, les ressources disponibles et les journaux de la base de données. N'augmentez le délai qu'après avoir compris la cause de l'échec.

## Recettes associées {#related-recipes}

- [Rechargement à chaud](./hot-reload.md) - Développement avec surveillance de fichiers
- [Simulation d'API](./api-mocking.md) - Serveurs d'API simulés
- [Données de test](./test-data.md) - Générer des données de test
- [Déploiement Docker](../deployment/docker-deploy.md) - Déploiement en production

## Voir aussi {#see-also}

- [Documentation de l'adaptateur Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Intégration Docker Compose](../../targets/docker/compose-integration.md)
- [Cycle de vie des conteneurs](../../targets/docker/container-lifecycle.md)
