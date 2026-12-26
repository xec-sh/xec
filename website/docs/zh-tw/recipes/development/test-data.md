---
title: "測試資料產生"
description: "為開發與測試產生逼真的測試資料"
slug: "/zh-tw/docs/recipes/development/test-data"
locale: "zh-tw"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# 測試資料產生秘訣 {#test-data-generation-recipe}

## 實作參考 {#implementation-reference}

本秘訣使用 Xec 的公開執行 API 與標準 Node API。其 Xec 進入點為：

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## 概覽 {#overview}

本秘訣示範如何透過 Xec 編排確定性的測試夾具（fixture）與標準 Node 資料流，為開發與測試產生逼真的測試資料。如果應用程式需要逼真的隨機姓名或語系資料，請在該應用程式中宣告並測試專用的產生器；Xec 本身並未內建 Faker。

## 基本資料產生 {#basic-data-generation}

### 使用者資料產生 {#user-data-generation}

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

### 產品資料產生 {#product-data-generation}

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

## 關聯資料產生 {#relational-data-generation}

### 訂單與交易資料 {#order-and-transaction-data}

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

## 時間序列資料 {#time-series-data}

### 指標與分析資料 {#metrics-and-analytics-data}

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

## 資料庫種子資料匯入 {#database-seeding}

### PostgreSQL 種子資料匯入 {#postgresql-seeding}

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

## 大量資料產生 {#bulk-data-generation}

### 大型資料集產生 {#large-dataset-generation}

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

## 測試資料管理 {#test-data-management}

### 資料清理腳本 {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## 組態設定 {#configuration}

### Xec 任務組態 {#xec-task-configuration}

請將上述範例依下列檔名儲存在 `scripts/` 目錄下。種子資料匯入任務需要應用程式已宣告的 `db:seed` 與 `db:verify-fixtures` 腳本，以及一個獨立隔離的測試資料庫。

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

## 效能特性 {#performance-characteristics}

### 產生效能 {#generation-performance}

請在目標執行時期環境上實際量測預期的資料記錄結構與筆數。沒有任何通用的每秒筆數（records-per-second）數據能適用於所有產生器。

### 記憶體用量 {#memory-usage}

對於大型檔案請使用串流（streaming）範例；以陣列為基礎的範例則是刻意將小型資料集保留在記憶體中。

### I/O 效能 {#io-performance}

請分別等待資料流寫入完成與資料庫接受完成。應用程式的種子資料驗證器會檢查實際寫入的記錄筆數與關聯完整性。

## 最佳實踐 {#best-practices}

1. **確定性產生（Deterministic Generation）**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **逼真的關聯性**
   - 維持參考完整性（referential integrity）
   - 使用加權分佈（weighted distributions）
   - 遵循業務規則

3. **效能最佳化**
   - 對大型資料集採用串流處理
   - 批次寫入資料庫
   - 選用合適的格式（串流適合使用 NDJSON）

4. **資料多樣性**
   - 包含邊界案例（edge cases）
   - 變化資料分佈
   - 測試邊界條件

## 相關秘訣 {#related-recipes}

- [資料庫設定](./database-setup.md) - 資料庫組態
- [API 模擬](./api-mocking.md) - 模擬伺服器
- [熱重載](./hot-reload.md) - 開發工作流程
- [備份還原](../maintenance/backup-restore.md) - 資料備份

## 延伸閱讀 {#see-also}

- [檔案操作](../../scripting/basics/command-execution.md)
- [資料處理](../../scripting/patterns/streaming.md)
- [測試指南](../../guides/automation/testing.md)
