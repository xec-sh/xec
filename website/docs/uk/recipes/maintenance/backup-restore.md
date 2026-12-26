---
title: "Резервне копіювання та відновлення"
description: "Реалізація стратегій резервного копіювання та відновлення за допомогою Xec"
slug: "/uk/docs/recipes/maintenance/backup-restore"
locale: "uk"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Резервне копіювання та відновлення {#backup-and-restore}

## Проблема {#problem}

Реалізація надійних процедур резервного копіювання та відновлення баз даних, файлів, конфігурацій і стану застосунків у різних середовищах із забезпеченням цілісності даних і мінімального простою.

## Рішення {#solution}

Xec оркеструє утиліти бази даних і приймальні перевірки застосунку. Цей рецепт створює архів PostgreSQL, записує його дайджест після успішного завершення та перевіряє його перед відновленням в окрему порожню базу даних. Він не гарантує автоматичної узгодженості між різними базами даних і не надає планувальника зберігання копій.

## Швидкий приклад {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Повні рецепти резервного копіювання та відновлення {#complete-backup-and-restore-recipes}

### Конфігурація {#configuration}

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

### Комплексний скрипт резервного копіювання {#comprehensive-backup-script}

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

### Скрипт відновлення {#restore-script}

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

## Приклади використання {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Спочатку налаштуйте імена сервісів PostgreSQL і команду застосунку `verify:restored-db`. Заплануйте запуск команди резервного копіювання через наявний планувальник сервісу. Зберігайте незалежно автентифікований маніфест або довірений дайджест, коли важливо виявляти зловмисну підміну архіву; сама лише контрольна сума поруч з архівом не є підписом.

## Пресет сервісу PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` записує звичайний SQL-дамп усередині свого контейнера.
`restore(path)` читає цей шлях у контейнері до налаштованої наявної бази даних
за допомогою `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Він ігнорує `.psqlrc`,
відхиляє помилки SQL та вимикає успадковані автоматичні повторні спроби й `nothrow`.
Звичайні дампи, створені за допомогою `backup()`, фіксуються цілком або відкочуються при помилках SQL.

Відновлюйте лише довірені дампи до місця призначення, підготовленого до відновлення;
пресет не зупиняє записувачів застосунку та не перевіряє власника місця призначення.
Архіви спеціального формату потребують `pg_restore`, як у рецепті вище. Скрипти з
`CREATE DATABASE` або `VACUUM` несумісні з цією транзакцією. Скрипти, які
виконують власні `BEGIN`/`COMMIT`, перемикають з'єднання або змінюють `ON_ERROR_STOP`, не
підтримуються й можуть порушити атомарність або виявлення помилок. Відкат до
нетранзакційного відновлення відсутній. Див. [контракт транзакцій psql](https://www.postgresql.org/docs/current/app-psql.html).

Втрачене з'єднання або відповідь не доводять, що база даних виконала відкат:
фіксація транзакції вже могла завершитися. Перевірте стан бази призначення перед повторним
відновленням. Цей метод не має довготривалого журналу відновлення чи автоматичного продовження.

## Найкращі практики {#best-practices}

1. **Регулярно тестуйте процедури відновлення**
2. **Дотримуйтеся правила резервного копіювання 3-2-1** (3 копії, 2 різні носії, 1 поза майданчиком)
3. **Шифруйте чутливі резервні копії** перед зберіганням
4. **Відстежуйте успіхи та збої резервного копіювання**
5. **Документуйте процедури відновлення**
6. **Впровадьте політики ротації резервних копій**
7. **Перевіряйте цілісність резервних копій** за контрольними сумами

## Пов'язані теми {#related-topics}

- [Перевірки працездатності](health-checks.md)
- [Оновлення сертифікатів](certificate-renewal.md)
- [Агрегація журналів](log-aggregation.md)
- [Перевірки працездатності](health-checks.md)
