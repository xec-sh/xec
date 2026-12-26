---
title: "Generowanie danych testowych"
description: "Generuj realistyczne dane testowe na potrzeby programowania i testowania"
slug: "/pl/docs/recipes/development/test-data"
locale: "pl"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Przepis na generowanie danych testowych {#test-data-generation-recipe}

## Dokumentacja referencyjna implementacji {#implementation-reference}

Przepis korzysta z publicznego API wykonania Xec oraz standardowych interfejsów API Node. Jego punkty wejścia w Xec to:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Przegląd {#overview}

Ten przepis pokazuje, jak generować realistyczne dane testowe na potrzeby programowania i testowania przy użyciu deterministycznych fikstur oraz standardowych strumieni Node, orkiestrowanych przez Xec. Jeśli aplikacja potrzebuje realistycznie wygenerowanych imion lub ustawień regionalnych (locales), zadeklaruj i przetestuj dedykowany generator w tej aplikacji; Xec nie dołącza biblioteki Faker.

## Podstawowe generowanie danych {#basic-data-generation}

### Generowanie danych użytkowników {#user-data-generation}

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

### Generowanie danych produktów {#product-data-generation}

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

## Generowanie danych relacyjnych {#relational-data-generation}

### Dane zamówień i transakcji {#order-and-transaction-data}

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

## Generowanie szeregów czasowych {#time-series-data}

### Dane metryk i analiz {#metrics-and-analytics-data}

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

## Zasilanie bazy danych {#database-seeding}

### Zasilanie PostgreSQL {#postgresql-seeding}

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

## Masowe generowanie danych {#bulk-data-generation}

### Generowanie dużych zbiorów danych {#large-dataset-generation}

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

## Zarządzanie danymi testowymi {#test-data-management}

### Skrypt czyszczenia danych {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Konfiguracja {#configuration}

### Konfiguracja zadania Xec {#xec-task-configuration}

Zapisz powyższe przykłady w katalogu `scripts/` pod poniższymi nazwami. Zadanie zasilania wymaga zadeklarowanych w aplikacji skryptów `db:seed` i `db:verify-fixtures` oraz odizolowanej testowej bazy danych.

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

## Charakterystyka wydajności {#performance-characteristics}

### Wydajność generowania {#generation-performance}

Zmierz docelowy kształt i liczbę rekordów w docelowym środowisku uruchomieniowym. Żadne uniwersalne twierdzenie o liczbie rekordów na sekundę nie ma zastosowania do każdego generatora.

### Zużycie pamięci {#memory-usage}

Użyj przykładu strumieniowego w przypadku dużych plików; przykłady oparte na tablicach celowo przechowują swoje niewielkie zbiory danych w pamięci.

### Wydajność wejścia/wyjścia {#io-performance}

Oczekuj oddzielnie na zakończenie strumienia i akceptację bazy danych. Weryfikator zasilania aplikacji sprawdza liczbę wstawionych rekordów oraz ich relacje.

## Dobre praktyki {#best-practices}

1. **Deterministyczne generowanie**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Realistyczne relacje**
   - Zachowuj spójność referencyjną
   - Stosuj rozkłady ważone
   - Przestrzegaj reguł biznesowych

3. **Optymalizacja wydajności**
   - Strumieniuj duże zbiory danych
   - Grupuj wstawienia do bazy danych w partie
   - Stosuj odpowiednie formaty (NDJSON do strumieniowania)

4. **Różnorodność danych**
   - Uwzględniaj przypadki brzegowe
   - Różnicuj rozkłady danych
   - Testuj warunki graniczne

## Powiązane przepisy {#related-recipes}

- [Konfiguracja bazy danych](./database-setup.md) - konfiguracja bazy danych
- [Mockowanie API](./api-mocking.md) - serwery mockujące
- [Hot Reload](./hot-reload.md) - przepływ pracy deweloperskiej
- [Kopia zapasowa i przywracanie](../maintenance/backup-restore.md) - kopie zapasowe danych

## Zobacz także {#see-also}

- [Operacje na plikach](../../scripting/basics/command-execution.md)
- [Przetwarzanie danych](../../scripting/patterns/streaming.md)
- [Przewodnik po testowaniu](../../guides/automation/testing.md)
