---
title: "테스트 데이터 생성"
description: "개발 및 테스트를 위한 현실적인 테스트 데이터 생성"
slug: "/ko/docs/recipes/development/test-data"
locale: "ko"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# 테스트 데이터 생성 레시피 {#test-data-generation-recipe}

## 구현 참조 {#implementation-reference}

이 레시피는 Xec의 공개 실행 API와 표준 Node API를 사용합니다. 사용하는 Xec 진입점은 다음과 같습니다:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## 개요 {#overview}

이 레시피는 Xec으로 오케스트레이션되는 결정적 픽스처와 표준 Node 스트림을 사용하여 개발 및 테스트용 현실적인 테스트 데이터를 생성하는 방법을 보여줍니다. 애플리케이션에 현실적인 생성 이름이나 로케일이 필요한 경우 해당 애플리케이션에서 전용 생성기를 선언하고 테스트하세요. Xec은 Faker를 번들로 제공하지 않습니다.

## 기본 데이터 생성 {#basic-data-generation}

### 사용자 데이터 생성 {#user-data-generation}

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

### 제품 데이터 생성 {#product-data-generation}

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

## 관계형 데이터 생성 {#relational-data-generation}

### 주문 및 트랜잭션 데이터 {#order-and-transaction-data}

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

## 시계열 데이터 생성 {#time-series-data}

### 메트릭 및 분석 데이터 {#metrics-and-analytics-data}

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

## 데이터베이스 시딩 {#database-seeding}

### PostgreSQL 시딩 {#postgresql-seeding}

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

## 대용량 데이터 생성 {#bulk-data-generation}

### 대규모 데이터셋 생성 {#large-dataset-generation}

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

## 테스트 데이터 관리 {#test-data-management}

### 데이터 정리 스크립트 {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## 구성 {#configuration}

### Xec 태스크 구성 {#xec-task-configuration}

위의 예제들을 아래의 이름으로 `scripts/` 아래에 저장하세요. 시드 태스크를 실행하려면 애플리케이션에 선언된 `db:seed` 및 `db:verify-fixtures` 스크립트와 격리된 테스트 데이터베이스가 필요합니다.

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

## 성능 특성 {#performance-characteristics}

### 생성 성능 {#generation-performance}

대상 런타임에서 의도한 레코드 형태와 개수로 성능을 측정하세요. 모든 생성기에 일률적으로 적용되는 초당 레코드 수 수치는 없습니다.

### 메모리 사용량 {#memory-usage}

대용량 파일에는 스트리밍 예제를 사용하세요. 배열 기반 예제는 소규모 데이터셋을 의도적으로 메모리에 유지합니다.

### I/O 성능 {#io-performance}

스트림 완료와 데이터베이스 수락을 별도로 대기하세요. 애플리케이션의 시드 검증기는 삽입된 레코드 수와 관계를 확인합니다.

## 모범 사례 {#best-practices}

1. **결정적 생성**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **현실적인 관계**
   - 참조 무결성 유지
   - 가중 분포 사용
   - 비즈니스 규칙 준수

3. **성능 최적화**
   - 대규모 데이터셋 스트리밍
   - 데이터베이스 삽입 일괄 처리(batch)
   - 적절한 형식 사용 (스트리밍용 NDJSON)

4. **데이터 다양성**
   - 에지 케이스 포함
   - 데이터 분포 다양화
   - 경계 조건 테스트

## 관련 레시피 {#related-recipes}

- [데이터베이스 설정](./database-setup.md) - 데이터베이스 구성
- [API 모킹](./api-mocking.md) - 모의(mock) 서버
- [핫 리로드](./hot-reload.md) - 개발 워크플로
- [백업 및 복원](../maintenance/backup-restore.md) - 데이터 백업

## 참고 {#see-also}

- [파일 작업](../../scripting/basics/command-execution.md)
- [데이터 처리](../../scripting/patterns/streaming.md)
- [테스트 가이드](../../guides/automation/testing.md)
