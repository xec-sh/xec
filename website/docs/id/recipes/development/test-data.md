---
title: "Pembuatan Data Pengujian"
description: "Buat data pengujian yang realistis untuk pengembangan dan pengujian"
slug: "/id/docs/recipes/development/test-data"
locale: "id"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Resep Pembuatan Data Pengujian {#test-data-generation-recipe}

## Referensi Implementasi {#implementation-reference}

Resep ini menggunakan API eksekusi publik Xec dan API standar Node. Titik masuk Xec-nya adalah:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Ikhtisar {#overview}

Resep ini menunjukkan cara membuat data pengujian yang realistis untuk pengembangan dan pengujian menggunakan fixture deterministik dan stream standar Node yang diorkestrasi oleh Xec. Jika aplikasi membutuhkan nama atau lokal hasil generasi yang realistis, deklarasikan dan uji generator khusus di dalam aplikasi tersebut; Xec tidak menyertakan Faker.

## Pembuatan Data Dasar {#basic-data-generation}

### Pembuatan Data Pengguna {#user-data-generation}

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

### Pembuatan Data Produk {#product-data-generation}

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

## Pembuatan Data Relasional {#relational-data-generation}

### Data Pesanan dan Transaksi {#order-and-transaction-data}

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

## Pembuatan Data Deret Waktu {#time-series-data}

### Data Metrik dan Analitik {#metrics-and-analytics-data}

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

## Seeding Basis Data {#database-seeding}

### Seeding PostgreSQL {#postgresql-seeding}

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

## Pembuatan Data Massal {#bulk-data-generation}

### Pembuatan Dataset Besar {#large-dataset-generation}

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

## Pengelolaan Data Pengujian {#test-data-management}

### Skrip Pembersihan Data {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Konfigurasi {#configuration}

### Konfigurasi Tugas Xec {#xec-task-configuration}

Simpan contoh-contoh di atas di bawah `scripts/` dengan nama-nama di bawah ini. Tugas seed memerlukan skrip `db:seed` dan `db:verify-fixtures` yang dideklarasikan aplikasi serta basis data pengujian yang terisolasi.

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

## Karakteristik Performa {#performance-characteristics}

### Performa Pembuatan Data {#generation-performance}

Ukur bentuk dan jumlah rekaman yang diinginkan pada runtime target. Tidak ada klaim rekaman per detik umum yang berlaku untuk semua generator.

### Penggunaan Memori {#memory-usage}

Gunakan contoh streaming untuk file berukuran besar; contoh berbasis array sengaja menyimpan dataset kecilnya di dalam memori.

### Performa I/O {#io-performance}

Tunggu penyelesaian stream dan penerimaan basis data secara terpisah. Verifikator seed aplikasi akan memeriksa jumlah rekaman yang dimasukkan serta relasinya.

## Praktik Terbaik {#best-practices}

1. **Pembuatan Data Deterministik**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Relasi yang Realistis**
   - Pertahankan integritas referensial
   - Gunakan distribusi berbobot
   - Ikuti aturan bisnis

3. **Optimalisasi Performa**
   - Streaming dataset berukuran besar
   - Lakukan penyisipan basis data secara batch
   - Gunakan format yang tepat (NDJSON untuk streaming)

4. **Keragaman Data**
   - Sertakan kasus tepi (edge case)
   - Variasikan distribusi data
   - Uji kondisi batas

## Resep Terkait {#related-recipes}

- [Penyiapan Basis Data](./database-setup.md) - Konfigurasi basis data
- [Mocking API](./api-mocking.md) - Server mock
- [Hot Reload](./hot-reload.md) - Alur kerja pengembangan
- [Cadangkan dan Pulihkan](../maintenance/backup-restore.md) - Pencadangan data

## Lihat Juga {#see-also}

- [Operasi File](../../scripting/basics/command-execution.md)
- [Pemrosesan Data](../../scripting/patterns/streaming.md)
- [Panduan Pengujian](../../guides/automation/testing.md)
