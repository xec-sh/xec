---
title: "데이터베이스 설정"
description: "Xec를 사용한 로컬 데이터베이스 설정 및 관리"
slug: "/ko/docs/recipes/development/database-setup"
locale: "ko"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# 데이터베이스 설정 레시피 {#database-setup-recipe}

## 구현 참조 {#implementation-reference}

이 레시피는 Xec의 공개 실행 API와 표준 Node API를 사용합니다. Xec 진입점은 다음과 같습니다:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 개요 {#overview}

이 레시피는 Xec의 Docker 통합을 사용하여 로컬 개발 데이터베이스를 설정하고 관리하는 방법을 보여줍니다. PostgreSQL, MySQL, MongoDB, Redis를 다룹니다. 반드시 격리된 개발용 Compose 프로젝트만 사용하세요. 참조되는 이미지 및 비밀번호 변수는 로컬 환경에 선언하고 자격 증명은 Git에 포함하지 마세요. 또한 지정된 애플리케이션 마이그레이션 및 검증 스크립트를 먼저 구현한 뒤에 호출하세요. 전체 Compose 선언은 아래에 제공됩니다.

## PostgreSQL 설정 {#postgresql-setup}

### 기본 PostgreSQL 컨테이너 {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### Docker Compose를 사용한 PostgreSQL {#postgresql-with-docker-compose}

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

## MySQL 설정 {#mysql-setup}

### 영구 데이터를 사용하는 MySQL {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## MongoDB 설정 {#mongodb-setup}

### MongoDB 레플리카 셋 {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Redis 설정 {#redis-setup}

### 영속성을 갖춘 Redis {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## 다중 데이터베이스 스택 {#multi-database-stack}

### 전체 개발 스택 {#complete-development-stack}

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

## 데이터베이스 관리 {#database-management}

### 백업 및 복원 {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### 상태 모니터링 {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Xec에서의 설정 {#configuration-in-xec}

### 태스크 설정 {#task-configuration}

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

## 성능 특성 {#performance-characteristics}

### 시작 시간 {#startup-times}

선언된 헬스체크와 SQL 수용 검사를 사용하세요. 고정된 시간 대기(sleep)로는 준비 상태를 확인할 수 없습니다.

### 리소스 사용량 {#resource-usage}

선택한 이미지와 실제 데이터 볼륨을 측정하세요. 워크스테이션과 워크로드에 적합한 Compose 리소스 제한을 설정하세요.

### Docker 작업 {#docker-operations}

`up --wait`는 설정된 헬스 계약이 실패하면 비정상 종료됩니다. 이는 애플리케이션 마이그레이션이나 레플리카 셋 수용 검사를 대체하지 않습니다. 일반적인 중지 및 시작 시에는 볼륨을 유지하고, 이미지를 변경하기 전에는 버전 호환성을 검토하세요.

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

1. **포트가 이미 사용 중임**: 리스너를 확인하고 다른 루프백 매핑을 선택하세요. 관련 없는 데이터베이스를 종료하지 마세요.
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **동일한 이름의 기존 Compose 프로젝트가 존재함**: 모든 명령에서 고유한 프로젝트 이름을 일관되게 선택하세요. 이름을 변경하기 전에 기존 프로젝트를 먼저 확인하세요.
3. **볼륨 권한 문제**: 컨테이너 로그와 볼륨 소유자를 확인하고 구체적인 불일치만 수정하세요. 볼륨을 삭제하면 데이터가 파기되므로 권한 복구 방법이 아닙니다.
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **헬스 타임아웃**: 실패한 검사, 이미지, 사용 가능한 리소스 및 데이터베이스 로그를 확인하세요. 실패 원인을 파악한 후에만 타임아웃 예산을 늘리세요.

## 관련 레시피 {#related-recipes}

- [핫 리로드](./hot-reload.md) - 파일 감시를 활용한 개발
- [API 모킹](./api-mocking.md) - 모의 API 서버
- [테스트 데이터](./test-data.md) - 테스트 데이터 생성
- [Docker 배포](../deployment/docker-deploy.md) - 프로덕션 배포

## 참고 항목 {#see-also}

- [Docker 어댑터 문서](../../core/execution-engine/adapters/docker-adapter.md)
- [Docker Compose 통합](../../targets/docker/compose-integration.md)
- [컨테이너 수명 주기](../../targets/docker/container-lifecycle.md)
