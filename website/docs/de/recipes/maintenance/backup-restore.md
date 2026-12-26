---
title: "Sicherung und Wiederherstellung"
description: "Backup- und Restore-Strategien mit Xec umsetzen"
slug: "/de/docs/recipes/maintenance/backup-restore"
locale: "de"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Sicherung und Wiederherstellung {#backup-and-restore}

## Problem {#problem}

Zuverlässige Sicherungs- und Wiederherstellungsverfahren für Datenbanken, Dateien, Konfigurationen und den Anwendungszustand über verschiedene Umgebungen hinweg umsetzen und dabei Datenintegrität sowie minimale Ausfallzeiten gewährleisten.

## Lösung {#solution}

Xec orchestriert die Datenbank-Tools und die Abnahmeprüfungen der Anwendung. Dieses Rezept erstellt ein PostgreSQL-Archiv, zeichnet dessen Digest nach erfolgreichem Abschluss auf und verifiziert es vor der Wiederherstellung in eine separate leere Datenbank. Es beansprucht weder automatische datenbankübergreifende Konsistenz noch stellt es einen Aufbewahrungs-Scheduler bereit.

## Schnelles Beispiel {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Vollständige Sicherungs- und Wiederherstellungsrezepte {#complete-backup-and-restore-recipes}

### Konfiguration {#configuration}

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

### Umfassendes Sicherungsskript {#comprehensive-backup-script}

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

### Wiederherstellungsskript {#restore-script}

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

## Anwendungsbeispiele {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Konfigurieren Sie zuerst die Namen der PostgreSQL-Dienste und den Befehl `verify:restored-db` der Anwendung. Planen Sie den Backup-Befehl über einen vorhandenen Dienst-Scheduler. Speichern Sie ein unabhängig authentifiziertes Manifest oder einen vertrauenswürdigen Digest, wenn die Erkennung böswilliger Archiv-Ersetzungen relevant ist; eine am selben Ort gespeicherte Prüfsumme allein ist keine Signatur.

## PostgreSQL-Dienst-Preset {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` schreibt einen einfachen SQL-Dump in seinem Container. `restore(path)` liest diesen Containerpfad mittels `psql -X -v ON_ERROR_STOP=1 --single-transaction -f` in die konfigurierte, bestehende Datenbank ein. Es ignoriert `.psqlrc`, weist SQL-Fehler zurück und deaktiviert geerbte automatische Wiederholungsversuche sowie `nothrow`. Reguläre, von `backup()` erzeugte Dumps werden gemeinsam per Commit bestätigt oder bei SQL-Fehlern zurückgerollt.

Stellen Sie nur vertrauenswürdige Dumps in einem Ziel wieder her, das Sie für die Wiederherstellung vorbereitet haben; das Preset stoppt keine schreibenden Anwendungsprozesse und prüft nicht die Eigentümerschaft des Ziels. Archive im Custom-Format erfordern wie im obigen Rezept `pg_restore`. Skripte mit `CREATE DATABASE` oder `VACUUM` sind mit dieser Transaktion inkompatibel. Skripte, die eigene `BEGIN`/`COMMIT`-Anweisungen ausgeben, Verbindungen wechseln oder `ON_ERROR_STOP` ändern, werden nicht unterstützt und können die Atomarität oder Fehlererkennung aushebeln. Es gibt keinen Fallback auf eine nicht-transaktionale Wiederherstellung. Siehe den [psql-Transaktionsvertrag](https://www.postgresql.org/docs/current/app-psql.html).

Eine verlorene Verbindung oder Antwort beweist nicht, dass die Datenbank ein Rollback durchgeführt hat: Das Commit kann bereits abgeschlossen sein. Prüfen Sie das Ziel, bevor Sie eine Wiederherstellung wiederholen. Diese Methode besitzt weder ein dauerhaftes Restore-Journal noch eine automatische Fortsetzung.

## Bewährte Praktiken {#best-practices}

1. **Testen Sie Wiederherstellungsverfahren** regelmäßig
2. **Nutzen Sie die 3-2-1-Backup-Regel** (3 Kopien, 2 verschiedene Medien, 1 externer Standort)
3. **Verschlüsseln Sie sensible Backups** vor der Speicherung
4. **Überwachen Sie Erfolg und Fehlschläge von Backups**
5. **Dokumentieren Sie Wiederherstellungsverfahren**
6. **Implementieren Sie Richtlinien zur Backup-Rotation**
7. **Prüfen Sie die Backup-Integrität** mit Prüfsummen

## Verwandte Themen {#related-topics}

- [Zustandsprüfungen](health-checks.md)
- [Zertifikatserneuerung](certificate-renewal.md)
- [Log-Aggregation](log-aggregation.md)
- [Zustandsprüfungen](health-checks.md)
