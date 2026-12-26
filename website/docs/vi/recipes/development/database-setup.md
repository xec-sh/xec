---
title: "Thiết lập Cơ sở dữ liệu"
description: "Thiết lập và quản lý cơ sở dữ liệu cục bộ với Xec"
slug: "/vi/docs/recipes/development/database-setup"
locale: "vi"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# Công thức Thiết lập Cơ sở dữ liệu {#database-setup-recipe}

## Tham chiếu triển khai {#implementation-reference}

Công thức này sử dụng API thực thi công khai của Xec và các API chuẩn của Node. Các điểm vào Xec của nó là:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## Tổng quan {#overview}

Công thức này minh họa cách thiết lập và quản lý các cơ sở dữ liệu phát triển cục bộ bằng tích hợp Docker của Xec. Nội dung bao gồm PostgreSQL, MySQL, MongoDB và Redis. Chỉ sử dụng một dự án Compose phát triển cô lập. Khai báo các biến image/mật khẩu được tham chiếu trong môi trường cục bộ của bạn, giữ thông tin xác thực ngoài Git và triển khai sẵn các script di trú/kiểm chứng ứng dụng đã nêu tên trước khi gọi chúng. Toàn bộ khai báo Compose được cung cấp bên dưới.

## Thiết lập PostgreSQL {#postgresql-setup}

### Container PostgreSQL cơ bản {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### PostgreSQL với Docker Compose {#postgresql-with-docker-compose}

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

## Thiết lập MySQL {#mysql-setup}

### MySQL với dữ liệu bền vững {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## Thiết lập MongoDB {#mongodb-setup}

### MongoDB Replica Set {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Thiết lập Redis {#redis-setup}

### Redis với cơ chế lưu trữ bền vững {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## Ngăn xếp đa cơ sở dữ liệu {#multi-database-stack}

### Ngăn xếp phát triển hoàn chỉnh {#complete-development-stack}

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

## Quản lý cơ sở dữ liệu {#database-management}

### Sao lưu và khôi phục {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### Giám sát sức khỏe {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Cấu hình trong Xec {#configuration-in-xec}

### Cấu hình tác vụ {#task-configuration}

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

## Đặc tính hiệu năng {#performance-characteristics}

### Thời gian khởi động {#startup-times}

Hãy sử dụng các bước kiểm tra sức khỏe (healthcheck) đã khai báo và kiểm tra chấp nhận SQL; một khoảng chờ cố định (`sleep`) không thể chứng minh trạng thái sẵn sàng.

### Mức sử dụng tài nguyên {#resource-usage}

Hãy đo lường trên các image đã chọn và dung lượng dữ liệu thực tế. Thiết lập giới hạn Compose phù hợp với máy trạm và khối lượng công việc.

### Thao tác Docker {#docker-operations}

`up --wait` thoát với mã lỗi nếu hợp đồng kiểm tra sức khỏe đã cấu hình thất bại. Nó không thay thế cho các bước di trú ứng dụng hoặc kiểm chứng replica set. Giữ lại các volume khi dừng/khởi động thông thường và rà soát tính tương thích phiên bản trước khi đổi image.

## Khắc phục sự cố {#troubleshooting}

### Các vấn đề thường gặp {#common-issues}

1. **Cổng đã được sử dụng**: kiểm tra tiến trình đang lắng nghe và chọn một ánh xạ loopback khác. Không chấm dứt một cơ sở dữ liệu không liên quan.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **Đã có dự án Compose trùng tên**: chọn nhất quán một tên dự án tách biệt cho mọi lệnh. Kiểm tra dự án hiện có trước khi thay đổi nó.
3. **Quyền truy cập volume**: kiểm tra log của container và chủ sở hữu volume; sửa đúng phần không khớp cụ thể. Xóa volume sẽ phá hủy dữ liệu và không phải là cách sửa quyền.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **Quá thời gian chờ kiểm tra sức khỏe**: kiểm tra bước kiểm tra bị lỗi, image, tài nguyên khả dụng và log của cơ sở dữ liệu. Chỉ tăng ngân sách thời gian sau khi đã hiểu rõ nguyên nhân lỗi.

## Các công thức liên quan {#related-recipes}

- [Tải lại nóng (Hot Reload)](./hot-reload.md) - Phát triển với tính năng theo dõi tệp
- [Giả lập API (API Mocking)](./api-mocking.md) - Máy chủ API giả lập
- [Dữ liệu kiểm thử (Test Data)](./test-data.md) - Tạo dữ liệu kiểm thử
- [Triển khai Docker](../deployment/docker-deploy.md) - Triển khai production

## Xem thêm {#see-also}

- [Tài liệu Docker Adapter](../../core/execution-engine/adapters/docker-adapter.md)
- [Tích hợp Docker Compose](../../targets/docker/compose-integration.md)
- [Vòng đời Container](../../targets/docker/container-lifecycle.md)
