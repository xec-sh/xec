---
title: "备份与恢复"
description: "使用 Xec 实现数据库与系统数据的备份和恢复策略"
slug: "/zh/docs/recipes/maintenance/backup-restore"
locale: "zh"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# 备份与恢复 {#backup-and-restore}

## 问题 {#problem}

在跨环境的场景中，需要为数据库、文件、配置和应用状态建立可靠的备份与恢复流程，同时确保数据完整性并尽量减少停机时间。

## 解决方案 {#solution}

Xec 负责编排数据库工具与应用验收检查。本方案会创建一份 PostgreSQL 归档文件，在成功完成后记录其摘要，并在恢复到一个独立的空数据库之前对其进行校验。本方案并不保证自动的跨库一致性，也不提供保留策略调度器。

## 快速示例 {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## 完整备份与恢复方案 {#complete-backup-and-restore-recipes}

### 配置 {#configuration}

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

### 完整备份脚本 {#comprehensive-backup-script}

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

### 恢复脚本 {#restore-script}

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

## 用法示例 {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

请先配置 PostgreSQL 服务名称以及应用的 `verify:restored-db` 命令。通过现有的服务调度器来定期触发备份命令。当需要防范恶意替换归档文件时，请单独保存经过独立认证的清单或受信任的摘要；仅与备份存放在一起的校验和本身并不是签名。

## PostgreSQL 服务预设 {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` 会在其容器内部写入一份纯 SQL 转储文件。`restore(path)` 使用 `psql -X -v ON_ERROR_STOP=1 --single-transaction -f` 将该容器路径下的文件恢复到已配置的现有数据库中。它会忽略 `.psqlrc`，遇到 SQL 错误即中止，并禁用继承的自动重试与 `nothrow`。由 `backup()` 生成的常规转储文件要么整体提交，要么在发生 SQL 错误时整体回滚。

仅将受信任的转储文件恢复到您已准备好的目标数据库中；该预设不会停止应用写入，也不会校验目标的所有权。自定义格式（custom-format）归档需要使用 `pg_restore`，如上方方案所示。包含 `CREATE DATABASE` 或 `VACUUM` 的脚本与单事务模式不兼容。自行发出 `BEGIN`/`COMMIT`、切换连接或修改 `ON_ERROR_STOP` 的脚本均不受支持，可能会破坏原子性或错误检测机制。此预设不会回退到非事务模式的恢复。请参阅 [psql 事务契约](https://www.postgresql.org/docs/current/app-psql.html)。

连接或响应丢失并不代表数据库一定已经回滚：提交操作可能已经完成。重复执行恢复之前请先检查目标数据库。该方法不具备耐久的恢复日志或自动断点续传功能。

## 最佳实践 {#best-practices}

1. **定期演练恢复流程**
2. **遵循 3-2-1 备份原则**（3 份副本、2 种不同介质、1 份异地存储）
3. **在存储前加密敏感备份**
4. **监控备份的成功与失败状态**
5. **编写清晰的恢复流程文档**
6. **实施备份轮换策略**
7. **使用校验和验证备份完整性**

## 相关主题 {#related-topics}

- [健康检查](health-checks.md)
- [证书续期](certificate-renewal.md)
- [日志聚合](log-aggregation.md)
- [健康检查](health-checks.md)
