---
title: "Cadangan dan Pemulihan"
description: "Terapkan strategi cadangan dan pemulihan menggunakan Xec"
slug: "/id/docs/recipes/maintenance/backup-restore"
locale: "id"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Cadangan dan Pemulihan {#backup-and-restore}

## Masalah {#problem}

Menerapkan prosedur pencadangan (backup) dan pemulihan (restore) yang andal untuk basis data, file, konfigurasi, dan state aplikasi di berbagai lingkungan sambil memastikan integritas data dan waktu henti yang minimal.

## Solusi {#solution}

Xec mengoordinasikan alat basis data dan pemeriksaan penerimaan aplikasi. Resep ini membuat arsip PostgreSQL, mencatat digest-nya setelah selesai dengan sukses, dan memverifikasinya sebelum dipulihkan ke basis data kosong yang terpisah. Resep ini tidak mengklaim konsistensi lintas basis data secara otomatis maupun menyediakan penjadwal retensi.

## Contoh Cepat {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Resep Cadangan dan Pemulihan Lengkap {#complete-backup-and-restore-recipes}

### Konfigurasi {#configuration}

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

### Skrip Cadangan Komprehensif {#comprehensive-backup-script}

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

### Skrip Pemulihan {#restore-script}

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

## Contoh Penggunaan {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Konfigurasikan nama layanan PostgreSQL dan perintah `verify:restored-db` aplikasi terlebih dahulu. Jadwalkan perintah cadangan melalui penjadwal layanan yang sudah ada. Simpan manifes yang diautentikasi secara independen atau digest tepercaya jika pendeteksian penggantian arsip berbahaya merupakan hal penting; checksum yang ditempatkan berdampingan saja bukanlah tanda tangan.

## Preset layanan PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` menulis dump SQL biasa di dalam kontainernya.
`restore(path)` membaca jalur kontainer tersebut ke dalam basis data yang sudah dikonfigurasi dan ada
menggunakan `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Perintah ini mengabaikan `.psqlrc`,
menolak error SQL, serta menonaktifkan percobaan ulang otomatis yang diwarisi dan `nothrow`.
Dump biasa yang dihasilkan oleh `backup()` di-commit bersama-sama atau di-rollback saat terjadi error SQL.

Pulihkan hanya dump tepercaya ke tujuan yang telah Anda siapkan untuk pemulihan;
preset ini tidak menghentikan penulis aplikasi maupun memverifikasi kepemilikan tujuan.
Arsip format kustom memerlukan `pg_restore`, seperti pada resep di atas. Skrip dengan
`CREATE DATABASE` atau `VACUUM` tidak kompatibel dengan transaksi ini. Skrip yang
menjalankan `BEGIN`/`COMMIT` sendiri, berpindah koneksi, atau mengubah `ON_ERROR_STOP` tidak
didukung dan dapat menggagalkan atomisitas atau deteksi errornya. Tidak ada fallback
ke pemulihan nontransaksional. Lihat [kontrak transaksi psql](https://www.postgresql.org/docs/current/app-psql.html).

Koneksi atau balasan yang terputus tidak membuktikan bahwa basis data telah melakukan rollback:
commit mungkin saja sudah selesai. Periksa tujuan sebelum mengulangi
pemulihan. Metode ini tidak memiliki jurnal pemulihan yang tahan lama atau fitur lanjut otomatis (automatic resume).

## Praktik Terbaik {#best-practices}

1. **Uji prosedur pemulihan** secara berkala
2. **Gunakan aturan cadangan 3-2-1** (3 salinan, 2 media berbeda, 1 di luar lokasi)
3. **Enkripsi cadangan sensitif** sebelum disimpan
4. **Pantau keberhasilan/kegagalan cadangan**
5. **Dokumentasikan prosedur pemulihan**
6. **Terapkan kebijakan rotasi cadangan**
7. **Verifikasi integritas cadangan** dengan checksum

## Topik Terkait {#related-topics}

- [Pemeriksaan Kesehatan](health-checks.md)
- [Pembaruan Sertifikat](certificate-renewal.md)
- [Agregasi Log](log-aggregation.md)
- [Pemeriksaan Kesehatan](health-checks.md)
