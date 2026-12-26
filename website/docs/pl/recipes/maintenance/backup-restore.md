---
title: "Kopie zapasowe i przywracanie"
description: "Wdrażanie strategii tworzenia kopii zapasowych i przywracania za pomocą Xec"
slug: "/pl/docs/recipes/maintenance/backup-restore"
locale: "pl"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Kopie zapasowe i przywracanie {#backup-and-restore}

## Problem {#problem}

Wdrażanie niezawodnych procedur tworzenia kopii zapasowych i przywracania baz danych, plików, konfiguracji oraz stanu aplikacji w różnych środowiskach przy zachowaniu integralności danych i minimalnym czasie przestoju.

## Rozwiązanie {#solution}

Xec orkiestruje narzędzia bazodanowe oraz kontrole akceptacyjne aplikacji. Ten przepis tworzy archiwum PostgreSQL, zapisuje jego skrót (digest) po pomyślnym zakończeniu oraz weryfikuje go przed przywróceniem do osobnej, pustej bazy danych. Nie zapewnia automatycznej spójności między wieloma bazami danych ani nie dostarcza harmonogramu retencji.

## Szybki przykład {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Kompletne przepisy tworzenia kopii zapasowych i przywracania {#complete-backup-and-restore-recipes}

### Konfiguracja {#configuration}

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

### Kompleksowy skrypt kopii zapasowej {#comprehensive-backup-script}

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

### Skrypt przywracania {#restore-script}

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

## Przykłady użycia {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Najpierw skonfiguruj nazwy usług PostgreSQL oraz polecenie aplikacji `verify:restored-db`. Zaplanuj polecenie kopii zapasowej za pomocą istniejącego harmonogramu usług. Przechowuj niezależnie uwierzytelniony manifest lub zaufany skrót, jeśli wykrywanie złośliwej podmiany archiwum ma znaczenie; sama suma kontrolna umieszczona obok archiwum nie jest podpisem.

## Preset usługi PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` zapisuje zwykły zrzut SQL wewnątrz swojego kontenera.
`restore(path)` wczytuje tę ścieżkę kontenera do skonfigurowanej, istniejącej bazy danych
za pomocą `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Ignoruje `.psqlrc`,
odrzuca błędy SQL oraz wyłącza odziedziczone automatyczne ponowne próby i `nothrow`.
Zwykłe zrzuty utworzone przez `backup()` zatwierdzają się w całości lub wycofują przy błędach SQL.

Przywracaj wyłącznie zaufane zrzuty do miejsca docelowego przygotowanego do odtworzenia;
preset nie zatrzymuje procesów aplikacji zapisujących dane ani nie weryfikuje własności miejsca docelowego.
Archiwa w formacie niestandardowym wymagają `pg_restore`, tak jak w powyższym przepisie. Skrypty zawierające
`CREATE DATABASE` lub `VACUUM` są niezgodne z tą transakcją. Skrypty, które
wydają własne instrukcje `BEGIN`/`COMMIT`, przełączają połączenia lub zmieniają `ON_ERROR_STOP`, są
nieobsługiwane i mogą zniweczyć jego atomowość lub wykrywanie błędów. Nie ma mechanizmu awaryjnego
przełączenia na przywracanie nietransakcyjne. Zobacz [kontrakt transakcyjny psql](https://www.postgresql.org/docs/current/app-psql.html).

Utracone połączenie lub odpowiedź nie dowodzi, że baza danych wycofała transakcję:
zatwierdzenie mogło już się zakończyć. Sprawdź miejsce docelowe przed powtórzeniem
przywracania. Ta metoda nie posiada trwałego dziennika przywracania ani automatycznego wznawiania.

## Dobre praktyki {#best-practices}

1. **Regularnie testuj procedury przywracania**
2. **Stosuj regułę kopii zapasowych 3-2-1** (3 kopie, 2 różne nośniki, 1 poza siedzibą)
3. **Szyfruj wrażliwe kopie zapasowe** przed ich zapisaniem
4. **Monitoruj powodzenie/niepowodzenie kopii zapasowych**
5. **Dokumentuj procedury przywracania**
6. **Wdrażaj polityki rotacji kopii zapasowych**
7. **Weryfikuj integralność kopii zapasowych** za pomocą sum kontrolnych

## Powiązane tematy {#related-topics}

- [Kontrole kondycji](health-checks.md)
- [Odnawianie certyfikatów](certificate-renewal.md)
- [Agregacja logów](log-aggregation.md)
- [Kontrole kondycji](health-checks.md)
