---
title: "Backup e ripristino"
description: "Implementa strategie di backup e ripristino utilizzando Xec"
slug: "/it/docs/recipes/maintenance/backup-restore"
locale: "it"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Backup e ripristino {#backup-and-restore}

## Problema {#problem}

Implementare procedure affidabili di backup e ripristino per database, file, configurazioni e stato dell'applicazione in diversi ambienti, garantendo l'integrità dei dati e tempi di inattività minimi.

## Soluzione {#solution}

Xec orchestra gli strumenti del database e i controlli di accettazione dell'applicazione. Questa ricetta crea un archivio PostgreSQL, ne registra il digest dopo il completamento con successo e lo verifica prima del ripristino in un database vuoto separato. Non garantisce la coerenza automatica tra più database né fornisce uno scheduler per la retention.

## Esempio rapido {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Ricette complete di backup e ripristino {#complete-backup-and-restore-recipes}

### Configurazione {#configuration}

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

### Script completo di backup {#comprehensive-backup-script}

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

### Script di ripristino {#restore-script}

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

## Esempi d'uso {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Configura prima i nomi dei servizi PostgreSQL e il comando `verify:restored-db` dell'applicazione. Pianifica il comando di backup tramite uno scheduler di servizi esistente. Archivia un manifest autenticato in modo indipendente o un digest attendibile quando è importante rilevare la sostituzione malevola dell'archivio; un checksum collocato accanto al file da solo non costituisce una firma.

## Preset del servizio PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` scrive un dump SQL semplice all'interno del proprio container.
`restore(path)` legge quel percorso nel container verso il database configurato ed esistente
utilizzando `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Ignora `.psqlrc`,
rifiuta gli errori SQL e disabilita i retry automatici ereditati e `nothrow`.
I dump ordinari prodotti da `backup()` eseguono il commit insieme oppure il rollback in caso di errori SQL.

Ripristina solo dump attendibili in una destinazione preparata per il ripristino;
il preset non arresta i writer dell'applicazione né verifica la proprietà della destinazione.
Gli archivi in formato personalizzato richiedono `pg_restore`, come nella ricetta precedente. Gli script con
`CREATE DATABASE` o `VACUUM` sono incompatibili con questa transazione. Gli script che
emettono i propri `BEGIN`/`COMMIT`, cambiano connessione o modificano `ON_ERROR_STOP` non sono
supportati e possono compromettere l'atomicità o il rilevamento degli errori. Non esiste un fallback
a un ripristino non transazionale. Consulta il [contratto delle transazioni psql](https://www.postgresql.org/docs/current/app-psql.html).

Una connessione o una risposta persa non dimostra che il database abbia eseguito il rollback: il
commit potrebbe essere già stato completato. Ispeziona la destinazione prima di ripetere un
ripristino. Questo metodo non dispone di un journal di ripristino durevole né di ripresa automatica.

## Best practice {#best-practices}

1. **Testa regolarmente le procedure di ripristino**
2. **Usa la regola di backup 3-2-1** (3 copie, 2 supporti diversi, 1 copia offsite)
3. **Cifra i backup sensibili** prima dell'archiviazione
4. **Monitora l'esito positivo/negativo dei backup**
5. **Documenta le procedure di ripristino**
6. **Implementa politiche di rotazione dei backup**
7. **Verifica l'integrità dei backup** con i checksum

## Argomenti correlati {#related-topics}

- [Controlli di integrità](health-checks.md)
- [Rinnovo dei certificati](certificate-renewal.md)
- [Aggregazione dei log](log-aggregation.md)
- [Controlli di integrità](health-checks.md)
