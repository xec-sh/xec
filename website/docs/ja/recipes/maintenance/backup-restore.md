---
title: "バックアップとリストア"
description: "Xec を用いたバックアップおよびリストア戦略の実装"
slug: "/ja/docs/recipes/maintenance/backup-restore"
locale: "ja"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# バックアップとリストア {#backup-and-restore}

## 課題 {#problem}

データの整合性を確保しダウンタイムを最小限に抑えながら、異なる環境間でデータベース、ファイル、設定、およびアプリケーション状態の信頼性の高いバックアップ・リストア手順を実装すること。

## 解決策 {#solution}

Xec はデータベースツールとアプリケーションの受け入れチェックをオーケストレーションします。このレシピでは、PostgreSQL アーカイブを作成し、正常完了後にそのダイジェストを記録し、別の空のデータベースへリストアする前に検証を行います。複数のデータベース間での自動的な整合性保証や、保持スケジューラーの提供を主張するものではありません。

## クイック例 {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## 完全なバックアップとリストアのレシピ {#complete-backup-and-restore-recipes}

### 設定 {#configuration}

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

### 包括的なバックアップスクリプト {#comprehensive-backup-script}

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

### リストアスクリプト {#restore-script}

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

## 使用例 {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

まず、PostgreSQL のサービス名とアプリケーションの `verify:restored-db` コマンドを設定してください。バックアップコマンドは既存のサービススケジューラーを通じてスケジュール実行してください。アーカイブの悪意ある差し替えの検知が重要な場合は、独立して認証されたマニフェストまたは信頼できるダイジェストを保管してください。同じ場所に配置されたチェックサムだけでは署名にはなりません。

## PostgreSQL サービスプリセット {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` はコンテナ内にプレーンな SQL ダンプを書き出します。`restore(path)` は `psql -X -v ON_ERROR_STOP=1 --single-transaction -f` を使用して、設定済みの既存データベースへそのコンテナパスを読み込みます。`.psqlrc` は無視され、SQL エラーは拒否され、継承された自動リトライおよび `nothrow` は無効化されます。`backup()` で生成された通常のダンプは、まとめてコミットされるか、SQL エラー時にロールバックされます。

リストアは、リストア用に準備した宛先に対して、信頼できるダンプのみを実行してください。このプリセットはアプリケーションの書き込みを停止したり、宛先の所有権を検証したりしません。カスタム形式のアーカイブには、上記レシピのように `pg_restore` が必要です。`CREATE DATABASE` や `VACUUM` を含むスクリプトはこのトランザクションと非互換です。独自の `BEGIN`/`COMMIT` を発行したり、接続を切り替えたり、`ON_ERROR_STOP` を変更したりするスクリプトはサポートされておらず、原子性やエラー検知が損なわれる可能性があります。非トランザクションのリストアへのフォールバックはありません。[psql のトランザクション契約](https://www.postgresql.org/docs/current/app-psql.html)を参照してください。

接続や応答が失われた場合でも、データベースがロールバックされたとは限りません。コミットがすでに完了している可能性があります。リストアを繰り返す前に宛先を検査してください。このメソッドには永続的なリストアジャーナルや自動再開機能はありません。

## ベストプラクティス {#best-practices}

1. **リストア手順を定期的にテストする**
2. **3-2-1 バックアップルールを使用する** (3 つのコピー、2 種類の異なるメディア、1 つはオフサイト)
3. **保存前に機密バックアップを暗号化する**
4. **バックアップの成功・失敗を監視する**
5. **リストア手順を文書化する**
6. **バックアップローテーションポリシーを実装する**
7. **チェックサムでバックアップの整合性を検証する**

## 関連トピック {#related-topics}

- [ヘルスチェック](health-checks.md)
- [証明書の更新](certificate-renewal.md)
- [ログ集約](log-aggregation.md)
- [ヘルスチェック](health-checks.md)
