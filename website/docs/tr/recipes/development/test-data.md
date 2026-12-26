---
title: "Test Verisi Üretimi"
description: "Geliştirme ve test için gerçekçi test verileri üretin"
slug: "/tr/docs/recipes/development/test-data"
locale: "tr"
canonicalId: "recipes/development/test-data"
canonicalSha256: "9532fcca1a54006b"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/core/src/core/execution-engine.ts
---

# Test Verisi Üretimi Tarifi {#test-data-generation-recipe}

## Uygulama Referansı {#implementation-reference}

Tarif, Xec'in genel yürütme API'sini ve standart Node API'lerini kullanır. Xec giriş noktaları şunlardır:

- `apps/xec/src/commands/run.ts`
- `packages/core/src/core/execution-engine.ts`

## Genel Bakış {#overview}

Bu tarif, Xec tarafından orkestre edilen deterministik fikstürler ve standart Node akışlarıyla geliştirme ve test için gerçekçi test verilerinin nasıl üretileceğini gösterir. Uygulama gerçekçi üretilmiş adlara veya yerel ayarlara ihtiyaç duyuyorsa, o uygulamada özel bir üretici tanımlayın ve test edin; Xec, Faker paketini beraberinde getirmez.

## Temel Veri Üretimi {#basic-data-generation}

### Kullanıcı Verisi Üretimi {#user-data-generation}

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

### Ürün Verisi Üretimi {#product-data-generation}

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

## İlişkisel Veri Üretimi {#relational-data-generation}

### Sipariş ve İşlem Verileri {#order-and-transaction-data}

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

## Zaman Serisi Verileri {#time-series-data}

### Metrik ve Analitik Verileri {#metrics-and-analytics-data}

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

## Veritabanı Tohumlama {#database-seeding}

### PostgreSQL Tohumlama {#postgresql-seeding}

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

## Toplu Veri Üretimi {#bulk-data-generation}

### Büyük Veri Kümesi Üretimi {#large-dataset-generation}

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

## Test Verisi Yönetimi {#test-data-management}

### Veri Temizleme Betiği {#data-cleanup-script}

```typescript
// scripts/cleanup-test-data.ts
import { rm } from 'node:fs/promises';

// Delete only this recipe's generated files. Database/Redis cleanup belongs to
// the application fixture lifecycle, never a generic TRUNCATE or FLUSHALL here.
for (const file of ['users.json', 'products.json', 'orders.json', 'metrics.json', 'users.ndjson']) {
  await rm(`.fixtures/${file}`, { force: true });
}
```

## Yapılandırma {#configuration}

### Xec Görev Yapılandırması {#xec-task-configuration}

Yukarıdaki örnekleri aşağıdaki adlarla `scripts/` altına kaydedin. Tohumlama (seed) görevi, uygulamanın tanımlı `db:seed` ve `db:verify-fixtures` betiklerini ve yalıtılmış bir test veritabanını gerektirir.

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

## Performans Özellikleri {#performance-characteristics}

### Üretim Performansı {#generation-performance}

Hedef çalışma zamanında amaçlanan kayıt yapısını ve sayısını ölçün. Her üretici için geçerli olan genel bir saniye başına kayıt iddiası yoktur.

### Bellek Kullanımı {#memory-usage}

Büyük dosyalar için akış (streaming) örneğini kullanın; dizi tabanlı örnekler küçük veri kümelerini kasıtlı olarak bellekte tutar.

### G/Ç Performansı {#io-performance}

Akış tamamlanmasını ve veritabanı kabulünü ayrı ayrı bekleyin. Uygulamanın tohum doğrulayıcısı eklenen kayıt sayısını ve ilişkileri kontrol eder.

## En İyi Uygulamalar {#best-practices}

1. **Deterministik Üretim**
   ```typescript
   const fixedEpoch = Date.parse('2026-01-01T00:00:00Z');
   console.log(new Date(fixedEpoch).toISOString());
   ```

2. **Gerçekçi İlişkiler**
   - Başvuru bütünlüğünü koruyun
   - Ağırlıklı dağılımlar kullanın
   - İş kurallarına uyun

3. **Performans Optimizasyonu**
   - Büyük veri kümelerini akışla işleyin
   - Veritabanı eklemelerini gruplayın
   - Uygun biçimler kullanın (akış için NDJSON)

4. **Veri Çeşitliliği**
   - Uç durumları dahil edin
   - Veri dağılımlarını çeşitlendirin
   - Sınır koşullarını test edin

## İlgili Tarifler {#related-recipes}

- [Veritabanı Kurulumu](./database-setup.md) - Veritabanı yapılandırması
- [API Taklit Etme](./api-mocking.md) - Sahte (mock) sunucular
- [Anında Yeniden Yükleme](./hot-reload.md) - Geliştirme iş akışı
- [Yedekleme ve Geri Yükleme](../maintenance/backup-restore.md) - Veri yedekleme

## Ayrıca Bakınız {#see-also}

- [Dosya İşlemleri](../../scripting/basics/command-execution.md)
- [Veri İşleme](../../scripting/patterns/streaming.md)
- [Test Rehberi](../../guides/automation/testing.md)
