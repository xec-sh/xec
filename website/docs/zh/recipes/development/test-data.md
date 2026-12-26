---
title: "测试数据生成"
description: "为开发和测试生成逼真的测试数据"
slug: "/zh/docs/recipes/development/test-data"
locale: "zh"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# 测试数据生成配方 {#test-data-generation-recipe}

## 实现参考 {#implementation-reference}

本配方使用 Xec 的公开执行 API 和标准 Node API。涉及的 Xec 入口点为：

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## 概览 {#overview}

本配方演示如何通过 Xec 编排，结合确定性夹具（fixtures）和标准 Node 流，为开发和测试生成逼真的测试数据。如果应用需要生成符合真实场景的名称或本地化数据，请在该应用中自行声明并测试专用生成器；Xec 不内置捆绑 Faker。

## 基础数据生成 {#basic-data-generation}

### 用户数据生成 {#user-data-generation}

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

### 商品数据生成 {#product-data-generation}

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

## 关联数据生成 {#relational-data-generation}

### 订单与交易数据 {#order-and-transaction-data}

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

## 时间序列数据 {#time-series-data}

### 指标与分析数据 {#metrics-and-analytics-data}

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

## 数据库填充 {#database-seeding}

### PostgreSQL 数据填充 {#postgresql-seeding}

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

## 批量数据生成 {#bulk-data-generation}

### 大规模数据集生成 {#large-dataset-generation}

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

## 测试数据管理 {#test-data-management}

### 数据清理脚本 {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## 配置 {#configuration}

### Xec 任务配置 {#xec-task-configuration}

将上述示例以以下文件名保存至 `scripts/` 目录下。数据填充任务依赖于应用内已声明的 `db:seed` 和 `db:verify-fixtures` 脚本，以及一个隔离的测试数据库。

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

## 性能特征 {#performance-characteristics}

### 生成性能 {#generation-performance}

请在目标运行时上实测预期的记录结构与数量。没有任何通用的“每秒生成记录数”指标能适用于所有生成器。

### 内存占用 {#memory-usage}

对于大型文件，请使用流式处理示例；基于数组的示例会特意将小型数据集保留在内存中。

### I/O 性能 {#io-performance}

请分别等待流写入完成与数据库确认接受。应用的填充校验器负责检查已插入的记录数及关联关系。

## 最佳实践 {#best-practices}

1. **确定性生成**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **逼真的关联关系**
   - 维护引用完整性
   - 使用加权分布
   - 遵循业务规则

3. **性能优化**
   - 流式写入大型数据集
   - 批量执行数据库插入
   - 选择合适的格式（流式场景使用 NDJSON）

4. **数据多样性**
   - 包含边界情况
   - 覆盖多样的数据分布
   - 测试极端边界条件

## 相关配方 {#related-recipes}

- [数据库设置](./database-setup.md) - 数据库配置
- [API 模拟](./api-mocking.md) - 模拟服务器
- [热重载](./hot-reload.md) - 开发工作流
- [备份恢复](../maintenance/backup-restore.md) - 数据备份

## 另请参阅 {#see-also}

- [文件操作](../../scripting/basics/command-execution.md)
- [数据处理](../../scripting/patterns/streaming.md)
- [测试指南](../../guides/automation/testing.md)
