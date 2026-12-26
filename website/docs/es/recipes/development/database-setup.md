---
title: "Configuración de bases de datos"
description: "Configuración y gestión local de bases de datos con Xec"
slug: "/es/docs/recipes/development/database-setup"
locale: "es"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Receta de configuración de bases de datos {#database-setup-recipe}

## Referencia de implementación {#implementation-reference}

La receta utiliza la API pública de ejecución de Xec y las API estándar de Node. Sus puntos de entrada en Xec son:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Descripción general {#overview}

Esta receta demuestra cómo configurar y gestionar bases de datos de desarrollo local utilizando la integración de Docker en Xec. Cubre PostgreSQL, MySQL, MongoDB y Redis. Utiliza únicamente un proyecto Compose de desarrollo aislado. Declara las variables de imagen/contraseña referenciadas en tu entorno local, mantén las credenciales fuera de Git e implementa los scripts nombrados de migración/verificación de la aplicación antes de invocarlos. La declaración completa de Compose se proporciona a continuación.

## Configuración de PostgreSQL {#postgresql-setup}

### Contenedor básico de PostgreSQL {#basic-postgresql-container}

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

## Configuración de MySQL {#mysql-setup}

### MySQL con datos persistentes {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Configuración de MongoDB {#mongodb-setup}

### Conjunto de réplicas de MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Configuración de Redis {#redis-setup}

### Redis con persistencia {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Pila multibase de datos {#multi-database-stack}

### Pila completa de desarrollo {#complete-development-stack}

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

## Gestión de bases de datos {#database-management}

### Respaldo y restauración {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Monitoreo de estado {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Configuración en Xec {#configuration-in-xec}

### Configuración de tareas {#task-configuration}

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

## Características de rendimiento {#performance-characteristics}

### Tiempos de arranque {#startup-times}

Utiliza las comprobaciones de estado declaradas y la aceptación SQL; una espera fija no puede demostrar disponibilidad.

### Uso de recursos {#resource-usage}

Mide las imágenes elegidas y el volumen real de datos. Establece límites de Compose adecuados para la estación de trabajo y la carga de trabajo.

### Operaciones de Docker {#docker-operations}

`up --wait` termina con error si falla el contrato de salud configurado. No sustituye a las migraciones de la aplicación ni a la aceptación del conjunto de réplicas. Conserva los volúmenes en paradas/arranques ordinarios y revisa la compatibilidad de versiones antes de cambiar de imágenes.

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

1. **El puerto ya está en uso**: inspecciona el proceso que escucha y elige un mapeo loopback diferente. No termines una base de datos no relacionada.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Un proyecto Compose existente tiene el mismo nombre**: selecciona un nombre de proyecto distinto de manera uniforme en cada comando. Inspecciona el proyecto existente antes de cambiarlo.
3. **Permisos de volumen**: inspecciona los registros del contenedor y el propietario del volumen; corrige la discrepancia específica. Eliminar el volumen destruye los datos y no es una reparación de permisos.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Tiempo de espera de salud agotado**: inspecciona la comprobación que falla, la imagen, los recursos disponibles y los registros de la base de datos. Aumenta el presupuesto solo después de comprender el fallo.

## Recetas relacionadas {#related-recipes}

- [Recarga en caliente](./hot-reload.md) - Desarrollo con vigilancia de archivos
- [Simulación de API](./api-mocking.md) - Servidores de API simulados
- [Datos de prueba](./test-data.md) - Genera datos de prueba
- [Despliegue en Docker](../deployment/docker-deploy.md) - Despliegue en producción

## Véase también {#see-also}

- [Documentación del adaptador Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Integración con Docker Compose](../../targets/docker/compose-integration.md)
- [Ciclo de vida de contenedores](../../targets/docker/container-lifecycle.md)
