---
title: "Copia de seguridad y restauración"
description: "Implemente estrategias de copia de seguridad y restauración con Xec"
slug: "/es/docs/recipes/maintenance/backup-restore"
locale: "es"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Copia de seguridad y restauración {#backup-and-restore}

## Problema {#problem}

Implementar procedimientos fiables de copia de seguridad y restauración para bases de datos, archivos, configuraciones y estado de aplicaciones en distintos entornos, garantizando la integridad de los datos y un tiempo de inactividad mínimo.

## Solución {#solution}

Xec orquesta las herramientas de base de datos y las comprobaciones de aceptación de la aplicación. Esta receta crea un archivo de PostgreSQL, registra su resumen criptográfico (digest) tras completarse con éxito y lo verifica antes de restaurarlo en una base de datos vacía separada. No garantiza consistencia automática entre múltiples bases de datos ni proporciona un programador de retención.

## Ejemplo rápido {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Recetas completas de copia de seguridad y restauración {#complete-backup-and-restore-recipes}

### Configuración {#configuration}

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

### Script completo de copia de seguridad {#comprehensive-backup-script}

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

### Script de restauración {#restore-script}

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

## Ejemplos de uso {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Configure primero los nombres de servicio de PostgreSQL y el comando `verify:restored-db` de la aplicación. Programe el comando de copia de seguridad mediante un programador de servicios existente. Almacene un manifiesto autenticado de forma independiente o un digest de confianza cuando importe detectar la sustitución maliciosa de archivos; una suma de verificación ubicada junto al archivo no constituye por sí sola una firma.

## Preajuste del servicio PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` escribe un volcado SQL plano dentro de su contenedor.
`restore(path)` lee esa ruta del contenedor en la base de datos existente y configurada
usando `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Ignora `.psqlrc`,
rechaza errores SQL y deshabilita los reintentos automáticos heredados y `nothrow`.
Los volcados ordinarios generados por `backup()` confirman todos los cambios juntos o los revierten ante errores SQL.

Restaure únicamente volcados de confianza en un destino que haya preparado para la restauración;
el preajuste no detiene a los escritores de la aplicación ni verifica la propiedad del destino.
Los archivos en formato personalizado requieren `pg_restore`, como en la receta anterior. Los scripts con
`CREATE DATABASE` o `VACUUM` son incompatibles con esta transacción. Los scripts que
emitan sus propios `BEGIN`/`COMMIT`, cambien de conexión o modifiquen `ON_ERROR_STOP` no son
compatibles y pueden anular su atomicidad o detección de errores. No existe alternativa de respaldo
hacia una restauración no transaccional. Consulte el [contrato de transacciones de psql](https://www.postgresql.org/docs/current/app-psql.html).

Una conexión o respuesta perdida no demuestra que la base de datos haya revertido la operación: la
confirmación puede haberse completado ya. Inspeccione el destino antes de repetir una
restauración. Este método no dispone de un diario duradero de restauración ni de reanudación automática.

## Buenas prácticas {#best-practices}

1. **Pruebe los procedimientos de restauración** con regularidad
2. **Aplique la regla de copia de seguridad 3-2-1** (3 copias, 2 medios distintos, 1 fuera de las instalaciones)
3. **Cifre las copias de seguridad sensibles** antes de almacenarlas
4. **Supervise el éxito o fallo de las copias de seguridad**
5. **Documente los procedimientos de restauración**
6. **Implemente políticas de rotación de copias de seguridad**
7. **Verifique la integridad de las copias de seguridad** mediante sumas de verificación

## Temas relacionados {#related-topics}

- [Comprobaciones de estado](health-checks.md)
- [Renovación de certificados](certificate-renewal.md)
- [Agregación de registros](log-aggregation.md)
- [Comprobaciones de estado](health-checks.md)
