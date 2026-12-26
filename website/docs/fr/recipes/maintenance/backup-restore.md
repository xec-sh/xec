---
title: "Sauvegarde et restauration"
description: "Mettre en œuvre des stratégies de sauvegarde et de restauration avec Xec"
slug: "/fr/docs/recipes/maintenance/backup-restore"
locale: "fr"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Sauvegarde et restauration {#backup-and-restore}

## Problème {#problem}

Mettre en œuvre des procédures fiables de sauvegarde et de restauration pour les bases de données, fichiers, configurations et états applicatifs dans différents environnements, tout en garantissant l'intégrité des données et une interruption minimale.

## Solution {#solution}

Xec orchestre les outils de base de données et les vérifications d'acceptation de l'application. Cette recette crée une archive PostgreSQL, enregistre son empreinte après une exécution réussie et la vérifie avant toute restauration dans une base de données vide distincte. Elle ne prétend pas assurer une cohérence inter-bases automatique ni fournir un planificateur de rétention.

## Exemple rapide {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Recettes complètes de sauvegarde et de restauration {#complete-backup-and-restore-recipes}

### Configuration {#configuration}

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

### Script de sauvegarde complet {#comprehensive-backup-script}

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

### Script de restauration {#restore-script}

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

## Exemples d'utilisation {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Configurez d'abord les noms de services PostgreSQL et la commande `verify:restored-db` de l'application. Planifiez la commande de sauvegarde via un planificateur de services existant. Stockez un manifeste authentifié de manière indépendante ou une empreinte de confiance lorsqu'il importe de détecter un remplacement malveillant de l'archive ; une somme de contrôle colocalisée ne constitue pas une signature.

## Préréglage de service PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` écrit un export SQL en clair à l'intérieur de son conteneur.
`restore(path)` lit ce chemin du conteneur dans la base de données existante et configurée à l'aide de `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Il ignore `.psqlrc`, rejette les erreurs SQL et désactive les nouvelles tentatives automatiques héritées ainsi que `nothrow`.
Les exports ordinaires produits par `backup()` sont validés ensemble ou annulés (rollback) en cas d'erreur SQL.

Ne restaurez que des exports de confiance dans une destination que vous avez préparée pour la restauration ; le préréglage n'arrête pas les processus applicatifs qui écrivent en base ni ne vérifie la propriété de la destination.
Les archives au format personnalisé nécessitent `pg_restore`, comme dans la recette ci-dessus. Les scripts contenant `CREATE DATABASE` ou `VACUUM` sont incompatibles avec cette transaction. Les scripts qui émettent leurs propres `BEGIN`/`COMMIT`, changent de connexion ou modifient `ON_ERROR_STOP` ne sont pas pris en charge et peuvent compromettre son atomicité ou la détection d'erreurs. Il n'y a pas de repli vers une restauration non transactionnelle. Consultez le [contrat de transaction psql](https://www.postgresql.org/docs/current/app-psql.html).

Une connexion ou une réponse perdue ne prouve pas que la base de données a annulé la transaction : le `COMMIT` a peut-être déjà abouti. Inspectez la destination avant de répéter une restauration. Cette méthode ne dispose ni d'un journal de restauration durable ni d'une reprise automatique.

## Bonnes pratiques {#best-practices}

1. **Testez les procédures de restauration** régulièrement
2. **Appliquez la règle de sauvegarde 3-2-1** (3 copies, 2 supports différents, 1 hors site)
3. **Chiffrez les sauvegardes sensibles** avant le stockage
4. **Surveillez le succès et l'échec des sauvegardes**
5. **Documentez les procédures de restauration**
6. **Mettez en place des politiques de rotation des sauvegardes**
7. **Vérifiez l'intégrité des sauvegardes** à l'aide de sommes de contrôle

## Sujets connexes {#related-topics}

- [Vérifications de santé](health-checks.md)
- [Renouvellement de certificats](certificate-renewal.md)
- [Agrégation des journaux](log-aggregation.md)
- [Vérifications de santé](health-checks.md)
