---
title: "Yedekleme ve Geri Yükleme"
description: "Xec kullanarak yedekleme ve geri yükleme stratejileri uygulama"
slug: "/tr/docs/recipes/maintenance/backup-restore"
locale: "tr"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Yedekleme ve Geri Yükleme {#backup-and-restore}

## Sorun {#problem}

Veri bütünlüğünü koruyarak ve kesinti süresini en aza indirerek farklı ortamlardaki veritabanları, dosyalar, yapılandırmalar ve uygulama durumu için güvenilir yedekleme ve geri yükleme prosedürleri uygulamak.

## Çözüm {#solution}

Xec veritabanı araçlarını ve uygulama kabul kontrollerini orkestre eder. Bu tarif bir PostgreSQL arşivi oluşturur, başarılı tamamlanmanın ardından özetini (digest) kaydeder ve ayrı bir boş veritabanına geri yüklemeden önce doğrular. Otomatik veritabanları arası tutarlılık iddiasında bulunmaz veya bir saklama (retention) zamanlayıcısı sağlamaz.

## Hızlı Örnek {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Eksiksiz Yedekleme ve Geri Yükleme Tarifleri {#complete-backup-and-restore-recipes}

### Yapılandırma {#configuration}

```yaml
version: '1.0'
tasks:
  backup:
    description: Create and verify a PostgreSQL archive
    command: xec run scripts/backup.ts
  restore:
    description: Restore a verified archive into a separate empty test database
    params:
      - name: directory
        required: true
    command: xec run scripts/restore.ts ${params.directory}
```

### Kapsamlı Yedekleme Betiği {#comprehensive-backup-script}

```typescript
// scripts/backup.ts — pg_service.conf and credentials are provisioned separately.
import { mkdir, mkdtemp, writeFile, rename } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const source = process.env.PGSERVICE;
if (!source) throw new Error('PGSERVICE is required');
const root = path.resolve('backups');
await mkdir(root, { recursive: true, mode: 0o700 });
const directory = await mkdtemp(path.join(root, 'postgres-'));
const pending = path.join(directory, 'postgres.dump.pending');
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${pending}`.timeout(3_600_000);
await $`pg_restore --list ${pending}`.quiet();
const hash = createHash('sha256');
for await (const chunk of createReadStream(pending)) hash.update(chunk);
await rename(pending, path.join(directory, 'postgres.dump'));
const manifest = {
  protocol: 1,
  source,
  file: 'postgres.dump',
  sha256: hash.digest('hex'),
  createdAt: new Date().toISOString()
};
await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600, flag: 'wx' });
console.log(`Verified archive: ${directory}`);
// An interrupted backup has no manifest. Retention/deletion is a separate policy.
const destination = process.env.BACKUP_S3_URI;
if (destination) await $`aws s3 cp ${directory} ${destination} --recursive`;
```

### Geri Yükleme Betiği {#restore-script}

```typescript
// scripts/restore.ts — the operator provisions a separate empty destination.
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const directory = args[0];
const target = process.env.RESTORE_SERVICE;
if (!directory || !target) throw new Error('Pass a backup directory and RESTORE_SERVICE');
const manifest: unknown = JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8'));
if (!manifest || typeof manifest !== 'object' || !('protocol' in manifest) || manifest.protocol !== 1 ||
    !('file' in manifest) || manifest.file !== 'postgres.dump' ||
    !('source' in manifest) || typeof manifest.source !== 'string' ||
    !('sha256' in manifest) || typeof manifest.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.sha256)) {
  throw new Error('Invalid backup manifest');
}
if (target === manifest.source) throw new Error('Restore acceptance must use a separate destination');
const file = path.join(directory, manifest.file);
const hash = createHash('sha256');
for await (const chunk of createReadStream(file)) hash.update(chunk);
if (hash.digest('hex') !== manifest.sha256) throw new Error('Archive checksum mismatch');
// Verify before touching the destination. No DROP, --clean or blanket extraction.
await $`pg_restore --list ${file}`.quiet();
await $`pg_restore --exit-on-error --single-transaction --no-owner --dbname ${`service=${target}`} ${file}`.timeout(3_600_000);
// This application-owned script verifies rows, invariants and compatibility.
await $`npm run verify:restored-db`.env({ PGSERVICE: target });
console.log('Restore and application verification completed');
```

## Kullanım Örnekleri {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Önce PostgreSQL servis adlarını ve uygulamanın `verify:restored-db` komutunu yapılandırın. Yedekleme komutunu mevcut bir servis zamanlayıcısı aracılığıyla zamanlayın. Kötü amaçlı arşiv değişimini tespit etmek önemli olduğunda bağımsız olarak doğrulanmış bir bildirim (manifest) veya güvenilir bir özet saklayın; yalnızca aynı konumda tutulan bir sağlama toplamı (checksum) tek başına imza niteliği taşımaz.

## PostgreSQL servis ön ayarı {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` konteyneri içinde düz bir SQL dökümü yazar. `restore(path)` bu konteyner yolunu `psql -X -v ON_ERROR_STOP=1 --single-transaction -f` kullanarak yapılandırılmış mevcut veritabanına okur. `.psqlrc` dosyasını yok sayar, SQL hatalarını reddeder ve devralınan otomatik yeniden denemeler ile `nothrow` davranışını devre dışı bırakır. `backup()` tarafından üretilen sıradan dökümler birlikte işlenir (commit) veya SQL hatalarında geri alınır (roll back).

Yalnızca geri yükleme için hazırladığınız bir hedefe güvenilir dökümleri geri yükleyin; ön ayar uygulama yazıcılarını durdurmaz veya hedef sahipliğini doğrulamaz. Özel biçimli (custom-format) arşivler yukarıdaki tarifte olduğu gibi `pg_restore` gerektirir. `CREATE DATABASE` veya `VACUUM` içeren betikler bu işlemle (transaction) uyumsuzdur. Kendi `BEGIN`/`COMMIT` ifadelerini veren, bağlantıları değiştiren veya `ON_ERROR_STOP` ayarını değiştiren betikler desteklenmez ve atomikliği veya hata algılamayı bozabilir. İşlemsel olmayan bir geri yüklemeye geri dönüş (fallback) yoktur. Bkz. [psql işlem sözleşmesi](https://www.postgresql.org/docs/current/app-psql.html).

Kaybolan bir bağlantı veya yanıt, veritabanının geri alındığını kanıtlamaz: işleme (commit) zaten tamamlanmış olabilir. Bir geri yüklemeyi tekrarlamadan önce hedefi inceleyin. Bu yöntemin kalıcı bir geri yükleme günlüğü veya otomatik devam ettirme özelliği yoktur.

## En İyi Uygulamalar {#best-practices}

1. **Geri yükleme prosedürlerini düzenli olarak test edin**
2. **3-2-1 yedekleme kuralını kullanın** (3 kopya, 2 farklı ortam, 1 tesis dışı)
3. **Hassas yedekleri depolamadan önce şifreleyin**
4. **Yedekleme başarısını/başarısızlığını izleyin**
5. **Geri yükleme prosedürlerini belgeleyin**
6. **Yedek döndürme (rotation) politikaları uygulayın**
7. **Sağlama toplamlarıyla yedek bütünlüğünü doğrulayın**

## İlgili Konular {#related-topics}

- [Sağlık Kontrolleri](health-checks.md)
- [Sertifika Yenileme](certificate-renewal.md)
- [Günlük Toplama](log-aggregation.md)
- [Sağlık Kontrolleri](health-checks.md)
