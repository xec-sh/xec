---
title: "Генерація тестових даних"
description: "Генеруйте реалістичні тестові дані для розробки й тестування"
slug: "/uk/docs/recipes/development/test-data"
locale: "uk"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Рецепт генерації тестових даних {#test-data-generation-recipe}

## Посилання на реалізацію {#implementation-reference}

Цей рецепт використовує публічний API виконання Xec і стандартні API Node. Його точки входу Xec:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Огляд {#overview}

Цей рецепт демонструє, як генерувати реалістичні тестові дані для розробки й тестування за допомогою детермінованих фікстур і стандартних потоків Node під оркестрацією Xec. Якщо застосунку потрібні реалістично згенеровані імена чи локалі, оголосіть і протестуйте окремий генератор у самому застосунку; Xec не включає Faker.

## Базова генерація даних {#basic-data-generation}

### Генерація даних користувачів {#user-data-generation}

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

### Генерація даних товарів {#product-data-generation}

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

## Генерація реляційних даних {#relational-data-generation}

### Дані замовлень і транзакцій {#order-and-transaction-data}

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

## Генерація часових рядів {#time-series-data}

### Дані метрик і аналітики {#metrics-and-analytics-data}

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

## Наповнення бази даних {#database-seeding}

### Наповнення PostgreSQL {#postgresql-seeding}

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

## Масова генерація даних {#bulk-data-generation}

### Генерація великих наборів даних {#large-dataset-generation}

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

## Керування тестовими даними {#test-data-management}

### Скрипт очищення даних {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Конфігурація {#configuration}

### Конфігурація завдань Xec {#xec-task-configuration}

Збережіть наведені вище приклади в каталозі `scripts/` під зазначеними нижче іменами. Завдання початкового наповнення вимагає оголошених у застосунку скриптів `db:seed` і `db:verify-fixtures` та ізольованої тестової бази даних.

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

## Характеристики продуктивності {#performance-characteristics}

### Продуктивність генерації {#generation-performance}

Вимірюйте потрібну структуру та кількість записів у цільовому середовищі виконання. Жодне універсальне значення кількості записів за секунду не стосується всіх генераторів.

### Використання пам’яті {#memory-usage}

Використовуйте потоковий приклад для великих файлів; приклади на основі масивів навмисно утримують свої невеликі набори даних у пам’яті.

### Продуктивність вводу-виводу {#io-performance}

Очікуйте завершення потоку та прийняття з боку бази даних окремо. Верифікатор початкового наповнення застосунку перевіряє кількість вставлених записів і зв’язки.

## Найкращі практики {#best-practices}

1. **Детермінована генерація**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Реалістичні зв’язки**
   - Підтримуйте посилальну цілісність
   - Використовуйте зважені розподіли
   - Дотримуйтеся бізнес-правил

3. **Оптимізація продуктивності**
   - Використовуйте потокову передачу для великих наборів даних
   - Групуйте вставки в базу даних пакетами
   - Застосовуйте доречні формати (NDJSON для потокової передачі)

4. **Різноманітність даних**
   - Включайте граничні випадки
   - Урізноманітнюйте розподіли даних
   - Тестуйте граничні умови

## Пов’язані рецепти {#related-recipes}

- [Налаштування бази даних](./database-setup.md) — конфігурація бази даних
- [Імітація API](./api-mocking.md) — тестові сервери
- [Гаряче перезавантаження](./hot-reload.md) — робочий процес розробки
- [Резервне копіювання та відновлення](../maintenance/backup-restore.md) — резервне копіювання даних

## Див. також {#see-also}

- [Операції з файлами](../../scripting/basics/command-execution.md)
- [Обробка даних](../../scripting/patterns/streaming.md)
- [Посібник із тестування](../../guides/automation/testing.md)
