---
title: "Tạo dữ liệu kiểm thử"
description: "Tạo dữ liệu kiểm thử sát thực tế cho quá trình phát triển và kiểm thử"
slug: "/vi/docs/recipes/development/test-data"
locale: "vi"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Công thức tạo dữ liệu kiểm thử {#test-data-generation-recipe}

## Tài liệu tham chiếu triển khai {#implementation-reference}

Công thức này sử dụng API thực thi công khai của Xec và các API chuẩn của Node. Các điểm đầu vào Xec của nó là:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Tổng quan {#overview}

Công thức này minh họa cách tạo dữ liệu kiểm thử sát thực tế cho phát triển và kiểm thử bằng các fixture tất định và stream chuẩn của Node, được điều phối bởi Xec. Nếu ứng dụng cần tên người hoặc dữ liệu theo vùng ngôn ngữ sát thực tế, hãy khai báo và kiểm thử một bộ sinh dữ liệu chuyên biệt trong ứng dụng đó; Xec không đóng gói sẵn Faker.

## Tạo dữ liệu cơ bản {#basic-data-generation}

### Tạo dữ liệu người dùng {#user-data-generation}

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

### Tạo dữ liệu sản phẩm {#product-data-generation}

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

## Tạo dữ liệu quan hệ {#relational-data-generation}

### Dữ liệu đơn hàng và giao dịch {#order-and-transaction-data}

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

## Tạo dữ liệu chuỗi thời gian {#time-series-data}

### Dữ liệu chỉ số và phân tích {#metrics-and-analytics-data}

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

## Nạp dữ liệu mẫu cho cơ sở dữ liệu {#database-seeding}

### Nạp dữ liệu PostgreSQL {#postgresql-seeding}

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

## Tạo dữ liệu hàng loạt {#bulk-data-generation}

### Tạo tập dữ liệu lớn {#large-dataset-generation}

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

## Quản lý dữ liệu kiểm thử {#test-data-management}

### Script dọn dẹp dữ liệu {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Cấu hình {#configuration}

### Cấu hình tác vụ Xec {#xec-task-configuration}

Lưu các ví dụ trên vào thư mục `scripts/` với các tên dưới đây. Tác vụ seed yêu cầu ứng dụng phải khai báo sẵn các script `db:seed` và `db:verify-fixtures` cùng một cơ sở dữ liệu kiểm thử cô lập.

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

## Đặc tính hiệu năng {#performance-characteristics}

### Hiệu năng sinh dữ liệu {#generation-performance}

Đo đạc với cấu trúc và số lượng bản ghi dự kiến trên đúng runtime mục tiêu. Không có con số bản ghi mỗi giây chung nào áp dụng đúng cho mọi bộ sinh dữ liệu.

### Mức sử dụng bộ nhớ {#memory-usage}

Hãy dùng ví dụ dạng stream cho các tệp lớn; các ví dụ dùng mảng cố ý giữ toàn bộ tập dữ liệu nhỏ của chúng trong bộ nhớ.

### Hiệu năng I/O {#io-performance}

Chờ hoàn tất stream và bước xác nhận của cơ sở dữ liệu tách biệt nhau. Trình xác minh seed của ứng dụng sẽ kiểm tra số lượng bản ghi đã chèn và các mối quan hệ.

## Thực hành tốt nhất {#best-practices}

1. **Sinh dữ liệu tất định**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Các mối quan hệ sát thực tế**
   - Duy trì tính toàn vẹn tham chiếu
   - Sử dụng phân phối có trọng số
   - Tuân thủ các quy tắc nghiệp vụ

3. **Tối ưu hiệu năng**
   - Truyền luồng cho các tập dữ liệu lớn
   - Chèn cơ sở dữ liệu theo lô
   - Sử dụng định dạng phù hợp (NDJSON cho truyền luồng)

4. **Sự đa dạng dữ liệu**
   - Bao gồm các trường hợp biên
   - Đa dạng hóa phân phối dữ liệu
   - Kiểm thử các điều kiện giới hạn

## Công thức liên quan {#related-recipes}

- [Thiết lập cơ sở dữ liệu](./database-setup.md) - Cấu hình cơ sở dữ liệu
- [Giả lập API](./api-mocking.md) - Máy chủ giả lập
- [Tải lại nóng](./hot-reload.md) - Quy trình phát triển
- [Sao lưu và khôi phục](../maintenance/backup-restore.md) - Sao lưu dữ liệu

## Xem thêm {#see-also}

- [Thao tác tệp](../../scripting/basics/command-execution.md)
- [Xử lý dữ liệu](../../scripting/patterns/streaming.md)
- [Hướng dẫn kiểm thử](../../guides/automation/testing.md)
