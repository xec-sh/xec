---
title: "오류 처리"
description: "오류 유형, 종료 코드 설명 및 실패 분류"
slug: "/ko/docs/core/execution-engine/features/error-handling"
locale: "ko"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# 오류 처리 {#error-handling}

종료 코드에 따른 분기에는 완료된 명령어 결과를 사용하고, 신뢰할 수 있는 결과를 얻지 못한 실패에는 분류된 오류를 사용하세요. 작업 재시도는 별개의 판단입니다. 응답이 유실되었다고 해서 원격 효과가 실패했음이 증명되는 것은 아닙니다.

## 개요 {#overview}

오류 처리(`packages/core/src/core/error.ts`)는 다음을 제공합니다:

- 명시적인 오류 처리를 위한 **Result 패턴**
- 메시지 문구와 무관하게 프로그래밍 방식의 분기를 지원하는 **안정적인 실패 분류**(`kind`)
- 지수 백오프(exponential backoff)를 지원하는 **자동 재시도 로직**
- 어댑터 전반에 걸친 **오류 컨텍스트 보존**
- **우아한 성능 저하(Graceful degradation)** 전략
- **이벤트 기반 로깅** 및 복구

## Result 패턴 {#result-pattern}

### 기본 사용법 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Result 타입 정의 {#result-type-definition}

`@xec-sh/core`에서 `ExecutionResult`를 가져오세요. `ok`, `exitCode`, `signal` 및 `cause`는 완료 상태를 설명합니다. `stdout`, `stderr`, `stdall` 및 `buffer()`는 캡처된 출력을 노출합니다. 메타데이터에는 `command`, `duration`, `startedAt`, `finishedAt`, `adapter`, `host` 및 `container`가 포함됩니다. `throwIfFailed()`는 실패로 완료된 결과를 `CommandError`로 변환합니다.

Xec 0.13.0에서 `.nothrow()`는 완료되었으나 실패한 결과의 처리 방식만 변경합니다. 입력 해석, 인증, 프로세스 생성(spawn), 취소 및 결과를 알 수 없는(unknown-outcome) 오류는 `.text()`와 `.cache()`를 통하더라도 여전히 거부(rejection)로 남습니다. 거부되었거나 불확실한 시도는 완료된 결과로 캐시되지 않으며, `.nothrow()`가 명시된 경우 0이 아닌 종료 코드로 완료된 결과는 캐시될 수 있습니다. 어댑터는 취소 후 확인된 종료를 시그널이나 `aborted` 증거가 포함된 결과로 보고할 수 있습니다. 이는 포착된 오류에서 추론하는 것이 아니라 실제 종료 상태를 직접 확인하여 수립해야 합니다.

배포된 0.12.0에는 `.nothrow()` 아래에서 이러한 실패를 인위적인 종료 코드 1로 변환할 수 있는 결함이 있습니다. 이 인위적인 값을 원격 완료의 증거로 보거나 재시도 근거로 취급하지 마시고, 수정된 릴리스를 사용하기 전까지는 예외를 던지는 기본 경로를 사용하세요.

## 오류 클래스 {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`, `KubernetesError` 및 `MaxBufferExceededError`는 `ExecutionError`를 상속합니다. `code`는 오류 유형을 식별하고, `kind`는 실패를 분류하며, `details`는 어댑터별 컨텍스트를 담습니다.

`RetryError`는 `Error`를 상속하며 시도된 결과들을 기록합니다. `instanceof` 검사에는 공개 클래스를 사용하세요.

### 특정 오류 처리하기 {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### 실패 원인 파악하기 {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

분류 값은 `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`, `connection-refused`, `authentication`, `not-found`, `permission-denied`, `invalid-usage`, `host-key-mismatch` 및 `unknown`입니다. `recoverable`은 새로운 전송 계층으로 성공할 가능성이 있는 연결 실패를 나타냅니다. 애플리케이션은 작업을 반복해도 안전한지 여부를 별도로 판단해야 합니다.

## 재시도 로직 {#retry-logic}

### 자동 재시도 {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

모든 시도가 소진되면 `attempts`, `lastResult` 및 모든 중간 `results`를 담은 `RetryError`가 발생합니다:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

동일한 옵션을 체인 형태로 파생 엔진을 통해 실행되는 모든 명령어에 적용할 수 있어, 각 호출을 개별적으로 `retry(() => ...)`로 감싸지 않아도 될 때 유용합니다:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### 조건부 재시도 {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

이 예제는 선택된 curl 연결 실패에 대해 읽기 전용 상태 확인 프로브를 재시도합니다. `CommandError` 외의 전송 오류는 즉시 전파됩니다.

### 백오프 {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1`은 고정 지연을 적용합니다. `maxRetries`에는 초기 시도가 포함되지 않습니다. 동일한 핵심 옵션들을 `$.retry(options)`를 통해 사용할 수 있습니다.

## 오류 컨텍스트 {#error-context}

### 결과 또는 오류에서 컨텍스트 읽기 {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

`ExecutionError`가 실패에 대해 알고 있는 모든 정보는 `.details`에 있으며, 그 형태는 클래스에 따라 다릅니다. `CommandError.details`는 `exitCode`, `signal`, `stdout`, `stderr`, `duration` 및 `callSite`를 담고, `ConnectionError.details`는 `host`와 `originalError`를 담습니다.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### 사용자 지정 컨텍스트 추가하기 {#adding-custom-context}

발생한 오류에 임의의 사용자 지정 컨텍스트(예: 배포 이름, 서비스 버전)를 첨부하는 내장 방법은 없습니다. 대신 표준 `cause` 체인을 사용하세요:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## 오류 복구 {#error-recovery}

### 폴백 체인 {#fallback-chains}

대체 대상은 데이터 일관성이 대체를 허용하는 읽기 작업에만 정의하세요. 실패한 배포나 마이그레이션은 원래 대상을 점검해야 합니다. 사용할 수 없는 작업을 보고할 때는 원래 오류를 보존하세요. 애플리케이션이 이러한 결정을 내릴 수 있도록 Xec는 실패 분류를 노출합니다.

### 서킷 브레이커 패턴 {#circuit-breaker-pattern}

서킷 브레이커는 호출자 서비스 정책에 속합니다. 워크플로에 서킷 브레이커가 필요한 경우 실패 임계값, 쿨다운, 읽기 전용 복구 프로브 및 공유 상태를 명시적으로 정의하세요. Xec는 해당 정책을 위해 분류된 실패와 실행 이벤트를 노출합니다. SSH 연결 풀은 전송 재사용을 독립적으로 관리합니다.

## 타임아웃 처리 {#timeout-handling}

### 명령어 타임아웃 {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()`은 지속 시간과 선택적 시그널을 받습니다. 해당 시그널로 프로세스가 멈추지 않았을 때 강제 종료하기 위한 별도의 유예 기간(grace-period) 옵션은 없습니다.

확인된 로컬 타임아웃은 `TimeoutError`를 생성할 수 있습니다. 원격으로 디스패치된 후에는 완료 응답을 받지 못했으므로 제한 시간이 지났을 때 대신 `ExecutionOutcomeUnknownError`가 발생할 수 있습니다. 증거에 따라 `timeout`과 `outcome-unknown`을 모두 처리하세요. `timeout`만 검사하면 불확실한 원격 작업을 놓치게 됩니다. 타임아웃이나 채널 종료만으로는 원격 종료가 증명되지 않습니다.

### 연쇄 타임아웃 {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## 검증 및 단언 {#validation-and-assertions}

### 입력 검증 {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

실행 전에 작업과 인수를 검증하세요. 템플릿 보간은 인수 값을 이스케이프합니다. 명령어 문자열에서 몇 가지 금지된 부분 문자열만 검사하는 것으로는 전체 셸 프로그램이 안전한지 입증할 수 없습니다.

### 출력 단언 {#output-assertions}

`ProcessPromise`에는 내장 `.assert()`가 없으므로 결과를 직접 확인하세요:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## 오류 집계 {#error-aggregation}

### 병렬 오류 처리 {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### 오류 요약 {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## 로깅 및 디버깅 {#logging-and-debugging}

### 오류 로깅 {#error-logging}

`command:complete`는 어댑터가 반환한 결과를 보고합니다. 따라서 `.nothrow()`로 실행된 0이 아닌 종료 결과도 이 이벤트에 도달합니다. 기본 예외 발생 정책에서는 동일한 종료가 `CommandError`가 되어 전송 및 실행 오류와 함께 `command:error`에 도달합니다. 결과 및 거부 옵저버를 명령어가 사용하는 정책과 일관되게 유지하세요:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### 오류 텔레메트리 {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

실제 실패를 분류하고, 원인(`cause`)을 보존하며, 재시도와 데드라인을 제한하고, 알 수 없는 원격 결과 이후에는 상태를 확인하세요. 진단 로그에서 인증 오류, 권한 실패 및 0이 아닌 종료 코드로 완료된 실행을 구분할 수 있게 유지하세요.

### 피해야 할 사항 ❌ {#donts-}

연결이 복구 가능하다는 이유만으로 부수 효과가 있는 작업을 재시도하거나, 실패한 결과를 삼키거나, 불확실한 변경(mutation) 이후 대상을 바꾸지 마세요. 원래 오류와 함께 작업과 대상을 보고하세요.

## 구현 세부 사항 {#implementation-details}

오류 처리는 다음 파일에 구현되어 있습니다:
- `packages/core/src/types/result.ts` - `ExecutionResult` 타입 정의
- `packages/core/src/core/result.ts` - `ExecutionResult` 구현
- `packages/core/src/core/error.ts` - 오류 클래스 및 `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - `FailureKind` 분류
- `packages/core/src/utils/retry-adapter.ts` - 재시도 로직 구현

## 참고 자료 {#see-also}

- [실행 API](/ko/docs/core/execution-engine/api/execution-api)
- [연결 풀링](/ko/docs/core/execution-engine/features/connection-pooling)
- [성능 최적화](/ko/docs/core/execution-engine/performance/optimization)
- [디버깅 가이드](/ko/docs/guides/development/debugging)
