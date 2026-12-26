---
title: "Sao lưu và khôi phục"
description: "Triển khai chiến lược sao lưu và khôi phục bằng Xec"
slug: "/vi/docs/recipes/maintenance/backup-restore"
locale: "vi"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Sao lưu và khôi phục {#backup-and-restore}

## Vấn đề {#problem}

Triển khai các quy trình sao lưu và khôi phục đáng tin cậy cho cơ sở dữ liệu, tệp tin, cấu hình và trạng thái ứng dụng trên nhiều môi trường khác nhau trong khi vẫn đảm bảo tính toàn vẹn dữ liệu và thời gian gián đoạn tối thiểu.

## Giải pháp {#solution}

Xec điều phối các công cụ cơ sở dữ liệu và các bước kiểm tra nghiệm thu của ứng dụng. Công thức này tạo ra một bản lưu trữ PostgreSQL, ghi lại digest của nó sau khi hoàn thành thành công và xác minh nó trước khi khôi phục vào một cơ sở dữ liệu trống riêng biệt. Nó không cam kết tính nhất quán tự động xuyên cơ sở dữ liệu hay cung cấp trình lập lịch lưu giữ.

## Ví dụ nhanh {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Công thức sao lưu và khôi phục hoàn chỉnh {#complete-backup-and-restore-recipes}

### Cấu hình {#configuration}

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

### Script sao lưu toàn diện {#comprehensive-backup-script}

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

### Script khôi phục {#restore-script}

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

## Ví dụ sử dụng {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Hãy cấu hình tên dịch vụ PostgreSQL và lệnh `verify:restored-db` của ứng dụng trước. Lập lịch lệnh sao lưu thông qua một trình lập lịch dịch vụ có sẵn. Lưu trữ một manifest được xác thực độc lập hoặc digest đáng tin cậy khi việc phát hiện hành vi thay thế tệp lưu trữ độc hại là quan trọng; chỉ một checksum đặt cùng chỗ không phải là chữ ký xác thực.

## Preset dịch vụ PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` ghi một bản dump SQL thuần bên trong container của nó.
`restore(path)` đọc đường dẫn container đó vào cơ sở dữ liệu đã cấu hình và đang tồn tại
bằng lệnh `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Lệnh này bỏ qua `.psqlrc`,
từ chối các lỗi SQL và vô hiệu hóa cơ chế tự động thử lại kế thừa cũng như `nothrow`.
Các bản dump thông thường được tạo bởi `backup()` sẽ commit cùng nhau hoặc rollback khi gặp lỗi SQL.

Chỉ khôi phục các bản dump đáng tin cậy vào đích mà bạn đã chuẩn bị sẵn cho việc khôi phục;
preset này không dừng các tiến trình ghi của ứng dụng hay xác minh quyền sở hữu của đích.
Các bản lưu trữ định dạng tùy chỉnh (custom-format) yêu cầu `pg_restore`, như trong công thức ở trên. Các script có
`CREATE DATABASE` hoặc `VACUUM` không tương thích với giao dịch này. Các script tự
phát lệnh `BEGIN`/`COMMIT`, chuyển đổi kết nối hoặc thay đổi `ON_ERROR_STOP` không được
hỗ trợ và có thể phá vỡ tính nguyên tử hoặc khả năng phát hiện lỗi. Không có cơ chế dự phòng
nào để chuyển về khôi phục phi giao dịch. Xem [hợp đồng giao dịch của psql](https://www.postgresql.org/docs/current/app-psql.html).

Việc mất kết nối hoặc mất phản hồi không chứng minh rằng cơ sở dữ liệu đã rollback:
lệnh commit có thể đã hoàn tất. Hãy kiểm tra đích trước khi lặp lại thao tác
khôi phục. Phương thức này không có nhật ký khôi phục bền vững hay cơ chế tự động tiếp tục (resume).

## Thực hành tốt nhất {#best-practices}

1. **Kiểm thử quy trình khôi phục** định kỳ
2. **Áp dụng quy tắc sao lưu 3-2-1** (3 bản sao, 2 loại phương tiện lưu trữ khác nhau, 1 bản ngoài site)
3. **Mã hóa các bản sao lưu nhạy cảm** trước khi lưu trữ
4. **Giám sát thành công/thất bại của sao lưu**
5. **Tài liệu hóa quy trình khôi phục**
6. **Triển khai chính sách xoay vòng bản sao lưu**
7. **Xác minh tính toàn vẹn bản sao lưu** bằng checksum

## Chủ đề liên quan {#related-topics}

- [Kiểm tra trạng thái](health-checks.md)
- [Gia hạn chứng chỉ](certificate-renewal.md)
- [Tổng hợp nhật ký](log-aggregation.md)
- [Kiểm tra trạng thái](health-checks.md)
