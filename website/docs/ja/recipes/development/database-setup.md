---
title: "データベースのセットアップ"
description: "Xec を使用したローカルデータベースのセットアップと管理"
slug: "/ja/docs/recipes/development/database-setup"
locale: "ja"
canonicalId: "recipes/development/database-setup"
canonicalSha256: "95d40daa164153f3"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/health/index.ts
---

# データベースセットアップレシピ {#database-setup-recipe}

## 実装リファレンス {#implementation-reference}

このレシピは Xec のパブリックな Execution API と標準の Node API を使用します。Xec のエントリーポイントは次の通りです:

- `packages/core/src/core/execution-engine.ts`
- `packages/ops/src/health/index.ts`

## 概要 {#overview}

このレシピでは、Xec の Docker 統合機能を使用してローカル開発用データベースをセットアップおよび管理する方法を説明します。PostgreSQL、MySQL、MongoDB、および Redis をカバーしています。必ず隔離された開発用 Compose プロジェクトのみを使用してください。参照されているイメージおよびパスワード変数はローカル環境で宣言し、認証情報を Git に含めず、名前付きのアプリケーションマイグレーションおよび検証スクリプトを呼び出す前に実装しておいてください。完全な Compose 定義は以下に記載されています。

## PostgreSQL のセットアップ {#postgresql-setup}

### 基本的な PostgreSQL コンテナ {#basic-postgresql-container}

```typescript
// Use the reviewed Compose file below; up preserves the declared volume.
await $`docker compose -f compose.dev.yaml up -d --wait postgres`;
await $`docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c ${'SELECT 1'}`;
// Never remove an existing database container or volume merely to repeat setup.
```

### Docker Compose を使用した PostgreSQL {#postgresql-with-docker-compose}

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

## MySQL のセットアップ {#mysql-setup}

### 永続データ付き MySQL {#mysql-with-persistent-data}

```typescript
// The complete Compose file declares the image, volume and credentials.
await $`docker compose -f compose.dev.yaml up -d --wait mysql`;
// Application-owned migrations verify authentication and schema compatibility.
await $`npm run db:migrate:mysql`;
await $`npm run db:verify:mysql`;
```

## MongoDB のセットアップ {#mongodb-setup}

### MongoDB レプリカセット {#mongodb-replica-set}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait mongodb`;
// Replica-set membership, authentication/keyfile and idempotent initialization
// belong to the application bootstrap; standalone ping is not proof of a replica set.
await $`npm run db:configure-mongo`;
await $`npm run db:verify-mongo`;
```

## Redis のセットアップ {#redis-setup}

### 永続化付き Redis {#redis-with-persistence}

```typescript
await $`docker compose -f compose.dev.yaml up -d --wait redis`;
const response = await $`docker compose -f compose.dev.yaml exec -T redis redis-cli ping`.text();
if (response.trim() !== 'PONG') throw new Error('Redis did not answer PONG');
// This loopback-only development example does not define production authentication.
```

## マルチデータベーススタック {#multi-database-stack}

### 完全な開発スタック {#complete-development-stack}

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

## データベース管理 {#database-management}

### バックアップとリストア {#backup-and-restore}

```typescript
// scripts/backup.ts and scripts/restore.ts are the complete examples in the
// Backup and Restore recipe; provide connection services and acceptance first.
await $`xec run scripts/backup.ts`;
// Restore into a separately provisioned empty test database, never reset the live volume.
```

### ヘルスモニタリング {#health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('docker compose -f compose.dev.yaml exec -T postgres psql -U developer -d myapp -v ON_ERROR_STOP=1 -c "SELECT 1"', { timeout: 5000 })
  .command('docker compose -f compose.dev.yaml exec -T redis redis-cli ping', { timeout: 5000, contains: 'PONG' })
  .run();
console.log(report);
if (!report.healthy) throw new Error('Database acceptance failed');
```

## Xec での設定 {#configuration-in-xec}

### タスク設定 {#task-configuration}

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

## パフォーマンス特性 {#performance-characteristics}

### 起動時間 {#startup-times}

宣言されたヘルスチェックと SQL の受入検証を使用してください。固定時間のスリープでは準備完了を保証できません。

### リソース使用量 {#resource-usage}

選択したイメージと実際のデータ量を測定し、ワークステーションとワークロードに適した Compose 制限を設定してください。

### Docker 操作 {#docker-operations}

`up --wait` は設定されたヘルスコントラクトが失敗するとエラー終了します。これはアプリケーションのマイグレーションやレプリカセットの受入検証の代わりにはなりません。通常の停止および起動ではボリュームを保持し、イメージを変更する前にはバージョンの互換性を確認してください。

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

1. **ポートがすでに使用中（Port already in use）**: リスナーを調査し、別のループバックマッピングを選択してください。無関係なデータベースを終了させないでください。
   ```bash
   lsof -i :5432
   docker compose -f compose.dev.yaml ps
   ```
2. **既存の Compose プロジェクトに同じ名前が存在する**: すべてのコマンドで一貫して一意のプロジェクト名を選択してください。変更する前に既存のプロジェクトを確認してください。
3. **ボリュームのパーミッション**: コンテナログとボリュームの所有者を調査し、特定の不一致を修復してください。ボリュームを削除するとデータが破壊されるため、パーミッションの修復方法にはなりません。
   ```bash
   docker compose -f compose.dev.yaml logs postgres
   ```
4. **ヘルスタイムアウト**: 失敗したチェック、イメージ、利用可能なリソース、およびデータベースログを調査してください。失敗の原因を理解した上でのみ制限時間を引き上げてください。

## 関連レシピ {#related-recipes}

- [ホットリロード](./hot-reload.md) - ファイル監視を用いた開発
- [API モック](./api-mocking.md) - モック API サーバー
- [テストデータ](./test-data.md) - テストデータの生成
- [Docker デプロイ](../deployment/docker-deploy.md) - 本番環境デプロイ

## 関連項目 {#see-also}

- [Docker アダプタードキュメント](../../core/execution-engine/adapters/docker-adapter.md)
- [Docker Compose 統合](../../targets/docker/compose-integration.md)
- [コンテナライフサイクル](../../targets/docker/container-lifecycle.md)
