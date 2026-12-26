---
title: "백업 및 복구"
description: "Xec를 사용하여 백업 및 복구 전략 구현하기"
slug: "/ko/docs/recipes/maintenance/backup-restore"
locale: "ko"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# 백업 및 복구 {#backup-and-restore}

## 문제 {#problem}

데이터 무결성과 최소한의 다운타임을 보장하면서 다양한 환경에서 데이터베이스, 파일, 구성 및 애플리케이션 상태를 위한 안정적인 백업 및 복구 절차를 구현하는 것입니다.

## 해결 방법 {#solution}

Xec는 데이터베이스 도구와 애플리케이션 인수 검사를 오케스트레이션합니다. 이 레시피는 PostgreSQL 아카이브를 생성하고, 성공적으로 완료된 후 다이제스트를 기록하며, 별도의 빈 데이터베이스로 복원하기 전에 이를 검증합니다. 자동 데이터베이스 간 일관성을 보장하거나 보존 스케줄러를 제공하지는 않습니다.

## 빠른 예제 {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## 전체 백업 및 복구 레시피 {#complete-backup-and-restore-recipes}

### 구성 {#configuration}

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

### 종합 백업 스크립트 {#comprehensive-backup-script}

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

### 복구 스크립트 {#restore-script}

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

## 사용 예제 {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

먼저 PostgreSQL 서비스 이름과 애플리케이션의 `verify:restored-db` 명령어를 구성하세요. 백업 명령어는 기존 서비스 스케줄러를 통해 예약하세요. 악의적인 아카이브 교체를 탐지해야 하는 경우 독립적으로 인증된 매니페스트 또는 신뢰할 수 있는 다이제스트를 저장하세요. 같은 위치에 둔 체크섬만으로는 서명이 되지 않습니다.

## PostgreSQL 서비스 프리셋 {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)`는 컨테이너 내부에 일반 SQL 덤프를 기록합니다. `restore(path)`는 `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`를 사용하여 해당 컨테이너 경로를 구성된 기존 데이터베이스로 읽어들입니다. 이 메서드는 `.psqlrc`를 무시하고, SQL 오류를 거부하며, 상속된 자동 재시도와 `nothrow`를 비활성화합니다. `backup()`으로 생성된 일반 덤프는 함께 커밋되거나 SQL 오류 시 롤백됩니다.

복원을 위해 준비한 대상으로만 신뢰할 수 있는 덤프를 복구하세요. 이 프리셋은 애플리케이션 쓰기 작업을 중지하거나 대상 소유권을 확인하지 않습니다. 커스텀 형식 아카이브에는 위 레시피와 같이 `pg_restore`가 필요합니다. `CREATE DATABASE`나 `VACUUM`이 포함된 스크립트는 이 트랜잭션과 호환되지 않습니다. 자체 `BEGIN`/`COMMIT`을 실행하거나, 연결을 전환하거나, `ON_ERROR_STOP`을 변경하는 스크립트는 지원되지 않으며 원자성이나 오류 감지를 무력화할 수 있습니다. 비트랜잭션 복구로의 폴백은 없습니다. [psql 트랜잭션 계약](https://www.postgresql.org/docs/current/app-psql.html)을 참고하세요.

연결이나 응답이 끊겼다고 해서 데이터베이스가 롤백되었음을 증명하지는 않습니다. 커밋이 이미 완료되었을 수 있습니다. 복구를 반복하기 전에 대상을 점검하세요. 이 메서드에는 지속적인 복구 저널이나 자동 재개 기능이 없습니다.

## 모범 사례 {#best-practices}

1. 정기적으로 **복구 절차를 테스트하세요**
2. **3-2-1 백업 규칙을 사용하세요** (사본 3개, 서로 다른 미디어 2개, 오프사이트 1개)
3. 저장하기 전에 **민감한 백업을 암호화하세요**
4. **백업 성공/실패를 모니터링하세요**
5. **복구 절차를 문서화하세요**
6. **백업 순환(rotation) 정책을 구현하세요**
7. 체크섬으로 **백업 무결성을 검증하세요**

## 관련 주제 {#related-topics}

- [상태 점검](health-checks.md)
- [인증서 갱신](certificate-renewal.md)
- [로그 수집 및 집계](log-aggregation.md)
- [상태 점검](health-checks.md)
