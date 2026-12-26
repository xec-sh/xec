---
title: "Generazione di dati di test"
description: "Genera dati di test realistici per lo sviluppo e il testing"
slug: "/it/docs/recipes/development/test-data"
locale: "it"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Ricetta per la generazione di dati di test {#test-data-generation-recipe}

## Riferimento all'implementazione {#implementation-reference}

La ricetta utilizza l'API di esecuzione pubblica di Xec e le API standard di Node. I suoi punti di ingresso Xec sono:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Panoramica {#overview}

Questa ricetta mostra come generare dati di test realistici per lo sviluppo e il testing tramite fixture deterministiche e stream standard di Node, orchestrati da Xec. Se l'applicazione necessita di nomi generati realistici o localizzazioni, dichiara e testa un generatore dedicato in tale applicazione; Xec non include Faker.

## Generazione di base dei dati {#basic-data-generation}

### Generazione dei dati utente {#user-data-generation}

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

### Generazione dei dati prodotto {#product-data-generation}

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

## Generazione di dati relazionali {#relational-data-generation}

### Dati di ordini e transazioni {#order-and-transaction-data}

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

## Generazione di serie temporali {#time-series-data}

### Dati di metriche e analytics {#metrics-and-analytics-data}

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

## Seeding del database {#database-seeding}

### Seeding di PostgreSQL {#postgresql-seeding}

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

## Generazione massiva di dati {#bulk-data-generation}

### Generazione di grandi dataset {#large-dataset-generation}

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

## Gestione dei dati di test {#test-data-management}

### Script di pulizia dei dati {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Configurazione {#configuration}

### Configurazione dei task Xec {#xec-task-configuration}

Salva gli esempi precedenti sotto `scripts/` con i nomi indicati di seguito. Il task di seeding richiede gli script `db:seed` e `db:verify-fixtures` dichiarati dall'applicazione e un database di test isolato.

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

## Caratteristiche prestazionali {#performance-characteristics}

### Prestazioni di generazione {#generation-performance}

Misura la forma e il numero di record previsti sul runtime di destinazione. Nessuna stima generica di record al secondo si applica a ogni generatore.

### Utilizzo della memoria {#memory-usage}

Usa l'esempio in streaming per i file di grandi dimensioni; gli esempi basati su array mantengono intenzionalmente in memoria i loro piccoli dataset.

### Prestazioni di I/O {#io-performance}

Attendi separatamente il completamento dello stream e l'accettazione da parte del database. Il verificatore di seed dell'applicazione controlla il conteggio dei record inseriti e le relazioni.

## Best practice {#best-practices}

1. **Generazione deterministica**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Relazioni realistiche**
   - Mantieni l'integrità referenziale
   - Usa distribuzioni ponderate
   - Rispetta le regole di business

3. **Ottimizzazione delle prestazioni**
   - Trasmetti in streaming i dataset di grandi dimensioni
   - Esegui gli inserimenti nel database in batch
   - Usa formati appropriati (NDJSON per lo streaming)

4. **Varietà dei dati**
   - Includi casi limite
   - Varia le distribuzioni dei dati
   - Testa le condizioni ai margini

## Ricette correlate {#related-recipes}

- [Configurazione del database](./database-setup.md) - Configurazione del database
- [Mocking delle API](./api-mocking.md) - Server mock
- [Hot Reload](./hot-reload.md) - Flusso di lavoro di sviluppo
- [Backup e ripristino](../maintenance/backup-restore.md) - Backup dei dati

## Vedi anche {#see-also}

- [Operazioni sui file](../../scripting/basics/command-execution.md)
- [Elaborazione dei dati](../../scripting/patterns/streaming.md)
- [Guida al testing](../../guides/automation/testing.md)
