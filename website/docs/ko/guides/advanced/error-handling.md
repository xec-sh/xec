---
sidebar_position: 2
title: "오류 처리"
description: "명령 실패를 분류하고 결과를 보존하며 복구를 검증합니다"
slug: "/ko/docs/guides/advanced/error-handling"
locale: "ko"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# 오류 처리 {#error-handling}

## 문제 {#problem}

명령은 시작 전에 실패하거나, 오류와 함께 종료되거나, 시간 초과되거나, 원격 상태를 변경한 후 연결이 끊길 수 있습니다. 관찰된 결과를 기록하고 어떤 작업을 안전하게 반복할 수 있는지 애플리케이션이 결정하도록 하세요.

CLI 진단은 중첩된 `Error.cause` 설명과 `AggregateError`의 병렬 실패를 보존합니다. 텍스트 출력은 verbose 모드 없이도 이를 표시하며, JSON과 YAML에는 `causes` 배열이 포함됩니다. 두 형식 모두 동일한 자격 증명 마스킹을 사용합니다. 순환 참조는 중복 제거되며, 32개 제한으로 인해 추가 항목이 생략되면 이를 명시적으로 보고합니다.

## 사전 요구 사항 {#prerequisites}

- Xec CLI 및 공개 패키지
- JavaScript Promise 및 `async`/`await`
- 배포를 위한 애플리케이션별 상태 확인(health check) 및 복구 절차

## 해결 방법 {#solution}

### 1단계: 기본 오류 처리 {#step-1-basic-error-handling}

Xec는 기본적으로 0이 아닌 종료 코드를 거부(reject)합니다. `CommandError`는 실패한 명령의 결과를 노출합니다. `ExecutionError.kind`는 전송 및 수명 주기 실패도 분류합니다.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

예상된 0이 아닌 종료의 경우 결과를 명시적으로 검사하세요. `.nothrow()`를 사용하더라도 전송 실패는 여전히 거부됩니다.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### 2단계: 오류 컨텍스트 및 보강 {#step-2-error-context-and-enrichment}

원본 오류를 `cause`로 첨부하세요. 구조화된 컨텍스트는 작업 및 대상 식별자처럼 운영자에게 필요한 필드로만 제한하세요.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

`cause`는 Xec의 오류 타입과 분류된 결과를 유지합니다. 자격 증명이 포함될 수 있으므로 전체 설정이나 환경을 직렬화하지 마세요.

### 3단계: 원격 실행 오류 처리 {#step-3-remote-execution-error-handling}

명령 자체의 타임아웃과 공유 `parallel` 헬퍼를 사용하세요. 결과는 명령이 완료되기 전에 반환된 오류를 포함하여 입력 순서를 유지합니다.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

`outcome-unknown` 실패의 경우 변경 작업을 재시도하기 전에 원격 애플리케이션의 영구 상태를 읽어야 합니다. 연결 오류만으로는 원격 작업이 실제로 적용되었는지 확인할 수 없습니다.

### 4단계: 트랜잭션 스타일 오류 복구 {#step-4-transaction-style-error-recovery}

트랜잭션을 지원하는 작업에는 데이터베이스의 트랜잭션 메커니즘을 사용하세요. 다음 PostgreSQL 마이그레이션 파일에는 트랜잭션과 호환되는 SQL이 포함되어야 합니다. `ON_ERROR_STOP`은 SQL 오류 시 명령을 실패하게 하며, `--single-transaction`은 두 파일을 하나의 트랜잭션으로 유지합니다.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

서비스 간 작업에는 명시적인 복구 절차가 필요합니다. 애플리케이션의 배포 계약에서 이전 버전, 복원 절차 및 검증 단계를 정의하세요. 시도된 작업과 복구 양쪽에서 발생한 실패를 모두 보존하세요. 이 래퍼(wrapper)는 호출자로부터 해당 절차들을 전달받습니다.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

애플리케이션이 실패한 작업의 결과를 판별할 수 있고 선언된 복구를 지원하는 경우에만 이 래퍼를 사용하세요. 영구 배포 기록과 해당 절차에 필요한 모든 백업을 유지하세요. 다중 대상 전략의 경우 공유 배포 API를 사용하세요. [배포 작업](../../ops/deploy.md)

### 5단계: 오류 집계 및 보고 {#step-5-error-aggregation-and-reporting}

엔진은 이미 구조화된 명령 이벤트를 발생시킵니다. 한 번 구독하고 로깅 백엔드에 필요한 필드만 전달하세요.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## 모범 사례 {#best-practices}

- 스크립트를 종료하기 전에 각 작업과 해당 정리 작업을 await하세요.
- 복구 방법을 결정할 때 종료 코드, 시그널 및 `FailureKind`를 사용하세요.
- 읽기 전용 또는 멱등성 명령은 제한된 정책으로 재시도하세요.
- 복구가 완료되었다고 기록하기 전에 복원된 상태를 검증하세요.
- 컨텍스트 필드에서 비밀을 제외하고 공유 마스킹 경계를 사용하세요.

## 흔한 함정 {#common-pitfalls}

변수에 담긴 명령 문자열은 `$.exec(command)`에 전달해야 합니다. 태그된 보간은 인자를 나타냅니다. 가능한 한 신뢰할 수 있는 실행 파일과 분리된 인자로 동적 명령을 구성하세요.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## 문제 해결 {#troubleshooting}

### 문제: 오류가 이미 말하는 내용을 반복해서 설명함 {#issue-restating-what-the-error-already-says}

오류 메시지에는 명령 실패 내용과 호출 위치가 포함됩니다. 판단을 내릴 때는 개별 필드를 검사하고, 진단용으로는 메시지를 출력하세요.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### 문제: 단순 팬아웃을 위해 수동으로 동시성을 구현함 {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()`은 실행을 제한하고 성공 및 실패 결과를 수집합니다.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### 문제: 컨텍스트 없는 오류 {#issue-errors-without-context}

await된 진입점에서 오류를 잡으세요. 거부된 최상위 작업은 await된 정리 작업 이후 실패 종료 상태를 남겨야 합니다.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### 문제: 오류 세부 정보 손실 {#issue-lost-error-details}

작업 수준 메시지를 추가할 때는 표준 `cause` 필드를 사용하세요.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### 문제: 타임아웃 처리 {#issue-timeout-handling}

어댑터가 종료와 확인을 소유할 수 있도록 마감 시간을 명령에 직접 연결하세요. 관련 없는 Promise의 타임아웃은 프로세스를 계속 실행 상태로 남깁니다.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### 문제: 리소스 누수 {#issue-resource-leaks}

소유한 엔진은 `finally`에서 해제(dispose)하세요. 터널처럼 대상 API에서 얻은 리소스는 생성된 스코프에서 닫으세요.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## 관련 가이드 {#related-guides}

- [디버깅](../development/debugging.md)
- [테스트](../automation/testing.md)
- [보안](./security.md)
