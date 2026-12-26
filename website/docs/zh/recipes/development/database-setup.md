---
title: "数据库搭建"
description: "使用 Xec 在本地搭建与管理数据库"
slug: "/zh/docs/recipes/development/database-setup"
locale: "zh"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# 数据库搭建实战 {#database-setup-recipe}

## 实现参考 {#implementation-reference}

本实战方案使用 Xec 的公共执行 API 与标准 Node API，涉及的 Xec 入口点包括：

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 概述 {#overview}

本实战方案演示如何使用 Xec 的 Docker 集成来搭建和管理本地开发数据库，涵盖 PostgreSQL、MySQL、MongoDB 和 Redis。请仅在隔离的开发 Compose 项目中使用。请在本地环境中声明所引用的镜像/密码变量，切勿将凭据提交至 Git，并在调用应用迁移/校验脚本前完成相应脚本的实现。完整的 Compose 声明如下所示。

## PostgreSQL 搭建 {#postgresql-setup}

### 基础 PostgreSQL 容器 {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### 使用 Docker Compose 运行 PostgreSQL {#postgresql-with-docker-compose}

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

## MySQL 搭建 {#mysql-setup}

### 带持久化数据的 MySQL {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## MongoDB 搭建 {#mongodb-setup}

### MongoDB 副本集 {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Redis 搭建 {#redis-setup}

### 带持久化的 Redis {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## 多数据库技术栈 {#multi-database-stack}

### 完整开发环境技术栈 {#complete-development-stack}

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

## 数据库管理 {#database-management}

### 备份与恢复 {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### 健康监控 {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Xec 中的配置 {#configuration-in-xec}

### 任务配置 {#task-configuration}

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

## 性能特征 {#performance-characteristics}

### 启动时间 {#startup-times}

请使用声明的健康检查（healthcheck）和 SQL 验收测试来确认就绪状态；固定时长的休眠等待无法可靠证明服务已就绪。

### 资源占用 {#resource-usage}

请根据所选镜像与实际数据量进行实测，并为工作站与工作负载设置合理的 Compose 资源限制。

### Docker 操作 {#docker-operations}

如果配置的健康检查契约失败，`up --wait` 会以非成功状态退出。但它不能替代应用层面的数据库迁移或副本集验收检查。在常规启停操作中应保留数据卷，并在更换镜像版本前审查版本兼容性。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

1. **端口已被占用**：检查监听进程并选择另一个环回地址映射端口，切勿终止无关的数据库进程。
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **已存在同名的 Compose 项目**：在所有命令中保持使用唯一且一致的项目名称；变更前先检查现有项目的状态。
3. **数据卷权限问题**：检查容器日志和数据卷所有者，修复具体的权限不匹配；删除数据卷会直接销毁数据，并非修复权限的正确方式。
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **健康检查超时**：检查失败的检查项、镜像状态、可用资源及数据库日志，仅在查明原因后再调大超时预算。

## 相关实战 {#related-recipes}

- [热重载](./hot-reload.md) - 结合文件监听的开发流程
- [API Mock](./api-mocking.md) - 模拟 API 服务器
- [测试数据](./test-data.md) - 生成测试数据
- [Docker 部署](../deployment/docker-deploy.md) - 生产环境部署

## 另请参阅 {#see-also}

- [Docker 适配器文档](../../core/execution-engine/adapters/docker-adapter.md)
- [Docker Compose 集成](../../targets/docker/compose-integration.md)
- [容器生命周期](../../targets/docker/container-lifecycle.md)
