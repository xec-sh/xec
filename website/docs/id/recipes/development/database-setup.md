---
title: "Penyiapan Basis Data"
description: "Penyiapan dan manajemen basis data lokal dengan Xec"
slug: "/id/docs/recipes/development/database-setup"
locale: "id"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Resep Penyiapan Basis Data {#database-setup-recipe}

## Referensi Implementasi {#implementation-reference}

Resep ini menggunakan API eksekusi publik Xec dan API Node standar. Titik masuk Xec-nya adalah:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Ringkasan {#overview}

Resep ini menunjukkan cara menyiapkan dan mengelola basis data pengembangan lokal menggunakan integrasi Docker milik Xec. Pembahasan mencakup PostgreSQL, MySQL, MongoDB, dan Redis. Gunakan hanya proyek Compose pengembangan yang terisolasi. Deklarasikan variabel image/kata sandi yang dirujuk di lingkungan lokal Anda, jauhkan kredensial dari Git, dan implementasikan skrip migrasi/verifikasi aplikasi yang disebutkan sebelum memanggilnya. Deklarasi Compose lengkap tersedia di bawah ini.

## Penyiapan PostgreSQL {#postgresql-setup}

### Kontainer PostgreSQL Dasar {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL dengan Docker Compose {#postgresql-with-docker-compose}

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

## Penyiapan MySQL {#mysql-setup}

### MySQL dengan Data Persisten {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Penyiapan MongoDB {#mongodb-setup}

### Replica Set MongoDB {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Penyiapan Redis {#redis-setup}

### Redis dengan Persistensi {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Tumpukan Multi-Basis Data {#multi-database-stack}

### Tumpukan Pengembangan Lengkap {#complete-development-stack}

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

## Manajemen Basis Data {#database-management}

### Pencadangan dan Pemulihan {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Pemantauan Kesehatan {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Konfigurasi di Xec {#configuration-in-xec}

### Konfigurasi Tugas {#task-configuration}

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

## Karakteristik Kinerja {#performance-characteristics}

### Waktu Pengaktifan {#startup-times}

Gunakan healthcheck yang dideklarasikan dan penerimaan SQL; jeda tidur (sleep) tetap tidak dapat memastikan kesiapan.

### Penggunaan Sumber Daya {#resource-usage}

Ukur image yang dipilih dan volume data aktual. Tetapkan batas Compose yang sesuai untuk workstation dan beban kerja.

### Operasi Docker {#docker-operations}

`up --wait` keluar dengan gagal jika kontrak kesehatan yang dikonfigurasi tidak terpenuhi. Hal ini tidak menggantikan migrasi aplikasi atau penerimaan replica-set. Pertahankan volume pada penghentian/pengaktifan biasa dan tinjau kompatibilitas versi sebelum mengganti image.

## Pemecahan Masalah {#troubleshooting}

### Masalah Umum {#common-issues}

1. **Port sudah digunakan**: periksa listener dan pilih pemetaan loopback yang berbeda. Jangan menghentikan basis data lain yang tidak terkait.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Proyek Compose yang sudah ada memiliki nama yang sama**: pilih nama proyek yang berbeda secara konsisten untuk setiap perintah. Periksa proyek yang ada sebelum mengubahnya.
3. **Izin volume**: periksa log kontainer dan pemilik volume; perbaiki ketidakcocokan spesifiknya. Menghapus volume akan menghancurkan data dan bukan perbaikan izin.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Timeout kesehatan**: periksa pemeriksaan yang gagal, image, sumber daya yang tersedia, dan log basis data. Naikkan anggaran waktu hanya setelah memahami kegagalannya.

## Resep Terkait {#related-recipes}

- [Hot Reload](./hot-reload.md) - Pengembangan dengan pemantauan berkas
- [Mocking API](./api-mocking.md) - Server API tiruan
- [Data Uji](./test-data.md) - Menghasilkan data uji
- [Deploy Docker](../deployment/docker-deploy.md) - Deployment produksi

## Lihat Juga {#see-also}

- [Dokumentasi Adapter Docker](../../core/execution-engine/adapters/docker-adapter.md)
- [Integrasi Docker Compose](../../targets/docker/compose-integration.md)
- [Siklus Hidup Kontainer](../../targets/docker/container-lifecycle.md)
