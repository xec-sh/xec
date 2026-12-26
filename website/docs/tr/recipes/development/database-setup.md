---
title: "Veritabanı Kurulumu"
description: "Xec ile yerel veritabanı kurulumu ve yönetimi"
slug: "/tr/docs/recipes/development/database-setup"
locale: "tr"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Veritabanı Kurulum Tarifi {#database-setup-recipe}

## Uygulama Referansı {#implementation-reference}

Bu tarif Xec'in genel çalıştırma API'sini ve standart Node API'lerini kullanır. Xec giriş noktaları şunlardır:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Genel Bakış {#overview}

Bu tarif, Xec'in Docker entegrasyonunu kullanarak yerel geliştirme veritabanlarının nasıl kurulacağını ve yönetileceğini gösterir. PostgreSQL, MySQL, MongoDB ve Redis'i kapsar. Yalnızca yalıtılmış bir geliştirme Compose projesi kullanın. Referans verilen görüntü/parola değişkenlerini yerel ortamınızda bildirin, kimlik bilgilerini Git dışında tutun ve adlandırılmış uygulama taşıma/doğrulama betiklerini çağırmadan önce uygulayın. Tam Compose bildirimi aşağıda verilmiştir.

## PostgreSQL Kurulumu {#postgresql-setup}

### Temel PostgreSQL Konteyneri {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### Docker Compose ile PostgreSQL {#postgresql-with-docker-compose}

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

## MySQL Kurulumu {#mysql-setup}

### Kalıcı Veri ile MySQL {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## MongoDB Kurulumu {#mongodb-setup}

### MongoDB Çoğaltma Kümesi {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Redis Kurulumu {#redis-setup}

### Kalıcılık ile Redis {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Çoklu Veritabanı Yığını {#multi-database-stack}

### Tam Geliştirme Yığını {#complete-development-stack}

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

## Veritabanı Yönetimi {#database-management}

### Yedekleme ve Geri Yükleme {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Sağlık İzleme {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Xec'te Yapılandırma {#configuration-in-xec}

### Görev Yapılandırması {#task-configuration}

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

## Performans Özellikleri {#performance-characteristics}

### Başlatma Süreleri {#startup-times}

Bildirilen sağlık kontrollerini (healthchecks) ve SQL kabulünü kullanın; sabit bir bekleme (sleep) hazır olma durumunu kanıtlayamaz.

### Kaynak Kullanımı {#resource-usage}

Seçilen görüntüleri ve gerçek veri hacmini ölçün. İş istasyonu ve iş yükü için uygun Compose sınırları ayarlayın.

### Docker İşlemleri {#docker-operations}

Yapılandırılan sağlık sözleşmesi başarısız olursa `up --wait` başarısız olarak sonlanır. Uygulama taşımalarının (migrations) veya çoğaltma kümesi kabulünün yerini almaz. Sıradan durdurma/başlatma işlemlerinde birimleri (volumes) koruyun ve görüntüleri değiştirmeden önce sürüm uyumluluğunu gözden geçirin.

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

1. **Port zaten kullanımda**: dinleyiciyi inceleyin ve farklı bir geri döngü (loopback) eşlemesi seçin. İlgisiz bir veritabanını sonlandırmayın.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Mevcut bir Compose projesi aynı ada sahip**: her komut için tutarlı bir şekilde farklı bir proje adı seçin. Değiştirmeden önce mevcut projeyi inceleyin.
3. **Birim izinleri**: konteyner günlüklerini ve birim sahibini inceleyin; belirli uyuşmazlığı onarın. Birimi silmek verileri yok eder ve bir izin onarımı değildir.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Sağlık zaman aşımı**: başarısız olan kontrolü, görüntüyü, kullanılabilir kaynakları ve veritabanı günlüklerini inceleyin. Bütçeyi yalnızca hatayı anladıktan sonra artırın.

## İlgili Tarifler {#related-recipes}

- [Sıcak Yeniden Yükleme](./hot-reload.md) - Dosya izleme ile geliştirme
- [API Taklit Etme](./api-mocking.md) - Sahte (mock) API sunucuları
- [Test Verileri](./test-data.md) - Test verisi oluşturma
- [Docker Dağıtımı](../deployment/docker-deploy.md) - Üretim dağıtımı

## Ayrıca Bakın {#see-also}

- [Docker Bağdaştırıcı Belgelendirmesi](../../core/execution-engine/adapters/docker-adapter.md)
- [Docker Compose Entegrasyonu](../../targets/docker/compose-integration.md)
- [Konteyner Yaşam Döngüsü](../../targets/docker/container-lifecycle.md)
