---
title: "Резервное копирование и восстановление"
description: "Реализация стратегий резервного копирования и восстановления с помощью Xec"
slug: "/ru/docs/recipes/maintenance/backup-restore"
locale: "ru"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Резервное копирование и восстановление {#backup-and-restore}

## Задача {#problem}

Внедрение надёжных процедур резервного копирования и восстановления для баз данных, файлов, конфигураций и состояния приложений в различных средах с обеспечением целостности данных и минимального времени простоя.

## Решение {#solution}

Xec оркестрирует инструменты базы данных и приёмочные проверки приложения. Этот рецепт создаёт архив PostgreSQL, записывает его дайджест после успешного завершения и проверяет его перед восстановлением в отдельную пустую базу данных. Он не заявляет об автоматической межбазовой согласованности и не предоставляет планировщик хранения копий.

## Быстрый пример {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Полные рецепты резервного копирования и восстановления {#complete-backup-and-restore-recipes}

### Конфигурация {#configuration}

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

### Комплексный скрипт резервного копирования {#comprehensive-backup-script}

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

### Скрипт восстановления {#restore-script}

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

## Примеры использования {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Сначала настройте имена сервисов PostgreSQL и команду приложения `verify:restored-db`. Запланируйте запуск команды резервного копирования через существующий планировщик сервисов. Если важно выявлять злонамеренную подмену архива, храните независимо аутентифицированный манифест или доверенный дайджест; сама по себе расположенная рядом контрольная сумма не является подписью.

## Сервисный пресет PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` записывает обычный SQL-дамп внутри своего контейнера.
`restore(path)` читает этот путь в контейнере в настроенную существующую базу данных
с помощью `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Он игнорирует `.psqlrc`,
отклоняет ошибки SQL и отключает унаследованные автоматические повторы и `nothrow`.
Обычные дампы, созданные с помощью `backup()`, фиксируются целиком или откатываются при ошибках SQL.

Восстанавливайте только доверенные дампы в целевую базу, подготовленную к восстановлению;
пресет не останавливает пишущие процессы приложения и не проверяет владельца назначения.
Архивы пользовательского формата требуют `pg_restore`, как в рецепте выше. Скрипты с
`CREATE DATABASE` или `VACUUM` несовместимы с этой транзакцией. Скрипты, которые
выполняют собственные `BEGIN`/`COMMIT`, переключают соединения или меняют `ON_ERROR_STOP`,
не поддерживаются и могут нарушить атомарность или обнаружение ошибок. Откат к
нетранзакционному восстановлению отсутствует. См. [контракт транзакций psql](https://www.postgresql.org/docs/current/app-psql.html).

Потерянное соединение или ответ не доказывают, что база данных выполнила откат:
фиксация транзакции уже могла завершиться. Проверьте целевую базу перед повторным
восстановлением. У этого метода нет долговечного журнала восстановления или автоматического возобновления.

## Лучшие практики {#best-practices}

1. **Регулярно тестируйте процедуры восстановления**
2. **Применяйте правило резервного копирования 3-2-1** (3 копии, 2 разных носителя, 1 вне площадки)
3. **Шифруйте конфиденциальные резервные копии** перед сохранением
4. **Отслеживайте успех/сбой резервного копирования**
5. **Документируйте процедуры восстановления**
6. **Внедряйте политики ротации резервных копий**
7. **Проверяйте целостность копий** с помощью контрольных сумм

## Связанные темы {#related-topics}

- [Проверки работоспособности](health-checks.md)
- [Обновление сертификатов](certificate-renewal.md)
- [Агрегация логов](log-aggregation.md)
- [Проверки работоспособности](health-checks.md)
