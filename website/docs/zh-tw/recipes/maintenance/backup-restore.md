---
title: "備份與還原"
description: "使用 Xec 實作備份與還原策略"
slug: "/zh-tw/docs/recipes/maintenance/backup-restore"
locale: "zh-tw"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# 備份與還原 {#backup-and-restore}

## 問題 {#problem}

在不同的環境中，為資料庫、檔案、組態與應用程式狀態實作可靠的備份與還原程序，同時確保資料完整性並將停機時間降至最低。

## 解決方案 {#solution}

Xec 負責編排資料庫工具與應用程式驗收檢查。本範例會建立 PostgreSQL 封存檔、在成功完成後記錄其摘要（digest），並在還原至獨立的空資料庫前先行驗證。它不主張提供自動跨資料庫一致性，亦不提供保留期限排程器。

## 快速範例 {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## 完整備份與還原範例 {#complete-backup-and-restore-recipes}

### 組態 {#configuration}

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

### 完整備份腳本 {#comprehensive-backup-script}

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

### 還原腳本 {#restore-script}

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

## 使用範例 {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

請先組態 PostgreSQL 服務名稱與應用程式的 `verify:restored-db` 命令。透過現有的服務排程器來排程備份命令。當偵測惡意封存檔替換相當重要時，請儲存獨立驗證的資訊清單或受信任的摘要；僅靠放在一起的總和檢查碼（checksum）並不能構成簽章。

## PostgreSQL 服務預設組態 {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` 會在其容器內寫入純文字 SQL 傾印檔。`restore(path)` 則會使用 `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`，將該容器路徑讀取至已組態且已存在的資料庫中。它會忽略 `.psqlrc`、拒絕 SQL 錯誤，並停用繼承的自動重試與 `nothrow`。由 `backup()` 產生的一般傾印檔會在單一交易中全部提交，或在發生 SQL 錯誤時全部回滾。

僅將受信任的傾印檔還原至您已為還原準備妥當的目標資料庫；此預設組態不會停止應用程式寫入端，也不會驗證目標擁有權。自訂格式的封存檔需要像上方範例一樣使用 `pg_restore`。包含 `CREATE DATABASE` 或 `VACUUM` 的腳本與此交易不相容。自行發出 `BEGIN`/`COMMIT`、切換連線或變更 `ON_ERROR_STOP` 的腳本不受支援，且可能破壞其原子性或錯誤偵測。本功能不支援降級改用非交易式還原。請參閱 [psql 交易契約](https://www.postgresql.org/docs/current/app-psql.html)。

連線中斷或遺失回應並不能證明資料庫已回滾：提交可能已經完成。重複執行還原前請先檢查目標狀態。此方法不具備持久化的還原日誌（journal）或自動續傳功能。

## 最佳實務 {#best-practices}

1. 定期**測試還原程序**
2. **採用 3-2-1 備份原則**（3 份複本、2 種不同媒體、1 份異地存放）
3. 儲存前**加密敏感備份**
4. **監控備份成功與失敗狀態**
5. **記錄還原程序文件**
6. **實作備份輪替**策略
7. 使用總和檢查碼**驗證備份完整性**

## 相關主題 {#related-topics}

- [健康檢查](health-checks.md)
- [憑證更新](certificate-renewal.md)
- [日誌彙整](log-aggregation.md)
- [健康檢查](health-checks.md)
