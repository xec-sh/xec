---
title: "Генерация тестовых данных"
description: "Генерация реалистичных тестовых данных для разработки и тестирования"
slug: "/ru/docs/recipes/development/test-data"
locale: "ru"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Рецепт генерации тестовых данных {#test-data-generation-recipe}

## Ссылка на реализацию {#implementation-reference}

В рецепте используется публичный API выполнения Xec и стандартные API Node. Его точки входа в Xec:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Обзор {#overview}

Этот рецепт показывает, как генерировать реалистичные тестовые данные для разработки и тестирования с использованием детерминированных фикстур и стандартных потоков Node под управлением Xec. Если приложению требуются реалистичные сгенерированные имена или локали, объявите и протестируйте специализированный генератор в самом приложении; Xec не включает Faker в поставку.

## Базовая генерация данных {#basic-data-generation}

### Генерация данных пользователей {#user-data-generation}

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

### Генерация данных товаров {#product-data-generation}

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

## Генерация реляционных данных {#relational-data-generation}

### Данные заказов и транзакций {#order-and-transaction-data}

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

## Генерация данных временных рядов {#time-series-data}

### Данные метрик и аналитики {#metrics-and-analytics-data}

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

## Заполнение базы данных {#database-seeding}

### Заполнение PostgreSQL {#postgresql-seeding}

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

## Массовая генерация данных {#bulk-data-generation}

### Генерация больших наборов данных {#large-dataset-generation}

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

## Управление тестовыми данными {#test-data-management}

### Скрипт очистки данных {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Конфигурация {#configuration}

### Конфигурация задач Xec {#xec-task-configuration}

Сохраните приведённые выше примеры в каталоге `scripts/` под указанными ниже именами. Для задачи заполнения требуются объявленные в приложении скрипты `db:seed` и `db:verify-fixtures`, а также изолированная тестовая база данных.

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

## Характеристики производительности {#performance-characteristics}

### Производительность генерации {#generation-performance}

Измеряйте нужную структуру и количество записей в целевой среде выполнения. Универсальная оценка «записей в секунду» не применима к каждому генератору.

### Потребление памяти {#memory-usage}

Используйте потоковый пример для больших файлов; примеры на основе массивов намеренно удерживают свои небольшие наборы данных в памяти.

### Производительность ввода-вывода {#io-performance}

Дожидайтесь завершения потока и подтверждения записи базой данных по отдельности. Верификатор заполнения в приложении проверяет количество вставленных записей и связи между ними.

## Рекомендации {#best-practices}

1. **Детерминированная генерация**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Реалистичные связи**
   - Поддерживайте ссылочную целостность
   - Используйте взвешенные распределения
   - Соблюдайте бизнес-правила

3. **Оптимизация производительности**
   - Передавайте большие наборы данных потоком
   - Группируйте вставки в базу данных пакетами
   - Используйте подходящие форматы (NDJSON для потоковой передачи)

4. **Разнообразие данных**
   - Включайте граничные случаи
   - Варьируйте распределения данных
   - Тестируйте пограничные условия

## Связанные рецепты {#related-recipes}

- [Настройка базы данных](./database-setup.md) — конфигурация базы данных
- [Мокирование API](./api-mocking.md) — мок-серверы
- [Горячая перезагрузка](./hot-reload.md) — рабочий процесс разработки
- [Резервное копирование и восстановление](../maintenance/backup-restore.md) — резервные копии данных

## См. также {#see-also}

- [Файловые операции](../../scripting/basics/command-execution.md)
- [Обработка данных](../../scripting/patterns/streaming.md)
- [Руководство по тестированию](../../guides/automation/testing.md)
