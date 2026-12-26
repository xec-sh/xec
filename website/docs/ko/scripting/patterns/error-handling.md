---
title: "오류 처리 패턴"
description: "프로덕션 스크립트를 위한 오류 처리 패턴"
slug: "/ko/docs/scripting/patterns/error-handling"
locale: "ko"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# 오류 처리 패턴 {#error-handling-patterns}

견고한 오류 처리는 프로덕션 스크립트에서 매우 중요합니다. 이 가이드는 기본적인 try-catch부터 고급 복구 전략까지 Xec 스크립트를 위한 포괄적인 오류 처리 패턴을 다룹니다.

## 기본 오류 처리 {#basic-error-handling}

### Try-Catch 패턴 {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### 예외를 던지지 않는 명령 {#non-throwing-commands}

예외 발생을 막고 오류를 직접 처리하려면 `.nothrow()`를 사용하세요.

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok`는 명령이 0으로 종료되고 시그널에 의해 강제 종료되지 않았을 때만 `true`가 됩니다. `false`일 때는 `result.cause`가 간단한 원인(`exitCode: 1` 또는 `signal: SIGTERM`)을 제공합니다.

## 오류 복구 패턴 {#error-recovery-patterns}

### 지수 백오프를 사용한 재시도 {#retry-with-exponential-backoff}

매 시도마다 새 명령을 생성하세요. 효과를 안전하게 반복할 수 있는 작업만 재시도하세요.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

상태를 변경하는 작업(mutation) 이후 전송 오류가 발생하면 결과가 알 수 없는 상태(unknown outcome)로 남을 수 있습니다. 해당 변경을 다시 시도하기 전에 결과 상태를 먼저 확인하세요.

### 서킷 브레이커 패턴 {#circuit-breaker-pattern}

장기 실행 호출자는 반복적인 실패 이후 작업 수락을 중단하고 쿨다운 기간 후 복구 여부를 탐지(probe)할 수 있습니다. 해당 상태는 소유 서비스에 보관하고 영향을 받은 대상을 기록하세요. Xec는 수락된 명령에 대한 실행과 취소 기능을 제공합니다. 단기 실행 스크립트는 첫 번째 필수 사전 조건이 실패한 시점에 중단할 수 있습니다.

### 폴백 전략 {#fallback-strategy}

대체 엔드포인트는 동일한 읽기 계약을 만족해야 합니다. 두 소스 모두 성공하지 못하면 두 원인을 모두 보존하세요.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## 구조화된 오류 타입 {#structured-error-types}

### 커스텀 오류 클래스 {#custom-error-classes}

원본 원인(`cause`)을 보존하면서 도메인 컨텍스트를 추가하세요.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## 오류 컨텍스트 및 로깅 {#error-context-and-logging}

### 컨텍스트 기반 오류 래핑 {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### 구조화된 로깅 {#structured-logging}

오류를 진단 로그에 기록할 때는 공유 마스킹(sanitizer) 유틸리티를 사용하세요.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## 우아한 성능 저하 {#graceful-degradation}

### 기능 플래그 {#feature-flags}

실행을 전달(dispatch)하기 전에 선택적 사전 조건을 확인하세요. 의도적으로 건너뛴 기능은 결과에 기록하세요. 필수 사전 조건이 충족되지 않으면 작업은 실패해야 합니다.

### 부분 성공 처리 {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## 정리 및 리소스 관리 {#cleanup-and-resource-management}

### Finally 블록 {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### 오류 복구를 갖춘 리소스 풀 {#resource-pool-with-error-recovery}

SSH 어댑터는 자체 연결 풀을 소유합니다. 엔진과 안정적인 대상 옵션을 재사용한 다음, 소유 애플리케이션이 종료될 때 폐기(disposal)를 `await`하세요. 명령 결과는 실행 데이터일 뿐 리소스 해제 메서드를 가지고 있지 않습니다.

## 오류 집계 {#error-aggregation}

### 여러 오류 수집 {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## 전체 오류 처리 예제 {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
