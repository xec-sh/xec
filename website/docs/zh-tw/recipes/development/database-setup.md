---
title: "資料庫設定"
description: "使用 Xec 在本機設定與管理資料庫"
slug: "/zh-tw/docs/recipes/development/database-setup"
locale: "zh-tw"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# 資料庫設定配方 {#database-setup-recipe}

## 實作參考 {#implementation-reference}

本配方使用 Xec 的公開執行 API 與標準 Node API。其 Xec 進入點為：

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 概觀 {#overview}

本配方示範如何使用 Xec 的 Docker 整合來設定與管理本機開發資料庫，涵蓋 PostgreSQL、MySQL、MongoDB 與 Redis。請僅使用隔離的開發 Compose 專案。請在本機環境中宣告所參照的映像檔／密碼變數、避免將憑證提交至 Git，並在叫用前先實作具名的應用程式遷移與驗證腳本。完整的 Compose 宣告如下所示。

## PostgreSQL 設定 {#postgresql-setup}

### 基本 PostgreSQL 容器 {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### 搭配 Docker Compose 的 PostgreSQL {#postgresql-with-docker-compose}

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

## MySQL 設定 {#mysql-setup}

### 具永續性資料的 MySQL {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## MongoDB 設定 {#mongodb-setup}

### MongoDB 複本集 {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Redis 設定 {#redis-setup}

### 具永續性的 Redis {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## 多重資料庫堆疊 {#multi-database-stack}

### 完整開發堆疊 {#complete-development-stack}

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

## 資料庫管理 {#database-management}

### 備份與還原 {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### 健康狀態監控 {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Xec 中的組態設定 {#configuration-in-xec}

### 任務組態 {#task-configuration}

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

## 效能特性 {#performance-characteristics}

### 啟動時間 {#startup-times}

請使用已宣告的健康檢查與 SQL 驗收條件；單靠固定時間的睡眠等待（sleep）無法確保就緒狀態。

### 資源使用率 {#resource-usage}

請衡量所選映像檔與實際資料量的資源需求，並為工作站與工作負載設定合適的 Compose 資源限制。

### Docker 操作 {#docker-operations}

若組態的健康合約失敗，`up --wait` 會以失敗結束。它無法替代應用程式遷移或複本集驗收。在一般停止與啟動期間請保留磁碟區（volumes），並在變更映像檔版本前檢查版本相容性。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

1. **連接埠已被佔用**：請檢查監聽程序並改用不同的迴路位址（loopback）對應，切勿終止無關的資料庫。
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **現有 Compose 專案使用相同名稱**：請在每個命令中一致選用不重複的專案名稱。變更前請先檢查現有專案。
3. **磁碟區權限問題**：請檢查容器日誌與磁碟區擁有者，並針對特定不相符項目進行修復。刪除磁碟區會毀損資料，並非正確的權限修復方式。
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **健康檢查逾時**：請檢查失敗的檢查項目、映像檔、可用資源與資料庫日誌。唯有在釐清失敗原因後才調高逾時預算。

## 相關配方 {#related-recipes}

- [熱重載](./hot-reload.md) - 搭配檔案監看進行開發
- [API 模擬](./api-mocking.md) - 模擬 API 伺服器
- [測試資料](./test-data.md) - 產生測試資料
- [Docker 部署](../deployment/docker-deploy.md) - 正式環境部署

## 另請參閱 {#see-also}

- [Docker 轉接器文件](../../core/execution-engine/adapters/docker-adapter.md)
- [Docker Compose 整合](../../targets/docker/compose-integration.md)
- [容器生命週期](../../targets/docker/container-lifecycle.md)
