---
title: "テストデータの生成"
description: "開発およびテスト用のリアルなテストデータを生成する"
slug: "/ja/docs/recipes/development/test-data"
locale: "ja"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# テストデータ生成レシピ {#test-data-generation-recipe}

## 実装リファレンス {#implementation-reference}

このレシピは Xec のパブリック実行 API と標準的な Node API を使用します。対応する Xec エントリーポイントは以下のとおりです。

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## 概要 {#overview}

このレシピでは、Xec によるオーケストレーションのもとで、決定論的なフィクスチャと標準的な Node ストリームを用いて開発およびテスト用のリアルなテストデータを生成する方法を示します。アプリケーションでリアルな名前やロケールを生成する必要がある場合は、そのアプリケーション内で専用のジェネレーターを宣言してテストしてください。Xec は Faker をバンドルしていません。

## 基本的なデータ生成 {#basic-data-generation}

### ユーザーデータの生成 {#user-data-generation}

```typescript
// scripts/generate-users.ts
import { mkdir, writeFile } from 'node:fs/promises';

// Fixed values make failures reproducible; these addresses cannot receive email.
const users = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  name: `Fixture user ${index + 1}`,
  email: `user-${index + 1}@example.invalid`,
  role: index === 0 ? 'admin' : 'user',
  active: index % 10 !== 0
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/users.json', JSON.stringify(users, null, 2));
```

### 商品データの生成 {#product-data-generation}

```typescript
// scripts/generate-products.ts
import { mkdir, writeFile } from 'node:fs/promises';

const categories = ['books', 'hardware', 'clothing'] as const;
const products = Array.from({ length: 100 }, (_, index) => ({
  id: index + 1,
  sku: `FIXTURE-${String(index + 1).padStart(4, '0')}`,
  name: `Fixture product ${index + 1}`,
  category: categories[index % categories.length],
  priceCents: 100 + index * 37,
  stock: index % 20
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/products.json', JSON.stringify(products, null, 2));
```

## リレーショナルデータの生成 {#relational-data-generation}

### 注文およびトランザクションデータ {#order-and-transaction-data}

```typescript
// scripts/generate-orders.ts
import { mkdir, writeFile } from 'node:fs/promises';

// IDs refer to the deterministic 100-user and 100-product datasets above.
const orders = Array.from({ length: 250 }, (_, index) => ({
  id: index + 1,
  userId: (index % 100) + 1,
  productId: ((index * 7) % 100) + 1,
  quantity: (index % 3) + 1,
  state: index % 5 === 0 ? 'pending' : 'completed'
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/orders.json', JSON.stringify(orders, null, 2));
```

## 時系列データの生成 {#time-series-data}

### メトリクスおよび分析データ {#metrics-and-analytics-data}

```typescript
// scripts/generate-metrics.ts
import { mkdir, writeFile } from 'node:fs/promises';

const start = Date.parse('2026-01-01T00:00:00Z');
const metrics = Array.from({ length: 1440 }, (_, minute) => ({
  timestamp: new Date(start + minute * 60_000).toISOString(),
  requests: 100 + (minute % 60),
  errors: minute % 17 === 0 ? 1 : 0
}));
await mkdir('.fixtures', { recursive: true });
await writeFile('.fixtures/metrics.json', JSON.stringify(metrics, null, 2));
```

## データベースのシード処理 {#database-seeding}

### PostgreSQL のシード処理 {#postgresql-seeding}

```typescript
// scripts/seed-postgres.ts
// The application's seed command owns schema validation, parameterized writes
// and transaction boundaries. It must reject non-test database configurations.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL is required');
await $`npm run db:seed -- .fixtures`.env({ DATABASE_URL: databaseUrl });
await $`npm run db:verify-fixtures`.env({ DATABASE_URL: databaseUrl });
// No success is reported if either application command fails.
```

## 大量データの生成 {#bulk-data-generation}

### 大規模データセットの生成 {#large-dataset-generation}

```typescript
// scripts/generate-bulk.ts
import { mkdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

function* rows(count: number) {
  for (let id = 1; id <= count; id++) {
    yield JSON.stringify({ id, name: `Fixture ${id}`, active: id % 7 !== 0 }) + '\n';
  }
}
await mkdir('.fixtures', { recursive: true });
// pipeline observes backpressure and rejects file errors instead of claiming success.
await pipeline(Readable.from(rows(100_000)), createWriteStream('.fixtures/users.ndjson'));
```

## テストデータの管理 {#test-data-management}

### データクリーンアップスクリプト {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## 設定 {#configuration}

### Xec タスク設定 {#xec-task-configuration}

上記の例を以下の名前で `scripts/` 配下に保存してください。シードタスクには、アプリケーションで宣言された `db:seed` および `db:verify-fixtures` スクリプトと、分離されたテスト用データベースが必要です。

```yaml
version: '1.0'
tasks:
  data:generate:
    description: Generate deterministic fixtures
    steps:
      - name: Users
        command: xec run scripts/generate-users.ts
      - name: Products
        command: xec run scripts/generate-products.ts
      - name: Orders
        command: xec run scripts/generate-orders.ts
      - name: Metrics
        command: xec run scripts/generate-metrics.ts
  data:seed:
    command: xec run scripts/seed-postgres.ts
  data:cleanup:
    description: Remove only the fixture files generated by this recipe
    command: xec run scripts/cleanup-test-data.ts
```

## パフォーマンス特性 {#performance-characteristics}

### 生成パフォーマンス {#generation-performance}

対象のランタイム上で、意図したレコード形状と件数を用いて計測してください。すべてのジェネレーターに当てはまる汎用的な「1 秒あたりのレコード数」は存在しません。

### メモリ使用量 {#memory-usage}

大きなファイルにはストリーミングの例を使用してください。配列ベースの例は、小規模なデータセットを意図的にメモリ上に保持します。

### I/O パフォーマンス {#io-performance}

ストリームの完了とデータベースでの受け入れは個別に `await` してください。挿入されたレコード数とリレーションシップは、アプリケーションのシード検証スクリプトが確認します。

## ベストプラクティス {#best-practices}

1. **決定論的な生成**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **リアルなリレーションシップ**
   - 参照整合性を維持する
   - 重み付き分布を使用する
   - ビジネスルールに従う

3. **パフォーマンスの最適化**
   - 大規模データセットにはストリーミングを使用する
   - データベースへの挿入をバッチ処理する
   - 適切な形式を選択する（ストリーミングには NDJSON）

4. **データの多様性**
   - エッジケースを含める
   - データ分布に変化を持たせる
   - 境界条件をテストする

## 関連レシピ {#related-recipes}

- [データベースセットアップ](./database-setup.md) - データベース設定
- [API モック](./api-mocking.md) - モックサーバー
- [ホットリロード](./hot-reload.md) - 開発ワークフロー
- [バックアップとリストア](../maintenance/backup-restore.md) - データバックアップ

## 関連項目 {#see-also}

- [ファイル操作](../../scripting/basics/command-execution.md)
- [データ処理](../../scripting/patterns/streaming.md)
- [テストガイド](../../guides/automation/testing.md)
