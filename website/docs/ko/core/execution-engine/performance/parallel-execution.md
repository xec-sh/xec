---
title: "병렬 실행"
description: "여러 환경에서 동시에 명령 실행하기"
slug: "/ko/docs/core/execution-engine/performance/parallel-execution"
locale: "ko"
canonicalId: "core/execution-engine/performance/parallel-execution"
canonicalSha256: "a07d151fad8238d0"
---

# 병렬 실행 {#parallel-execution}

여러 환경에서 명령을 동시에 실행하여 처리량을 극대화하고 전체 실행 시간을 단축하세요.

## 개요 {#overview}

병렬 실행(`packages/core/src/utils/parallel.ts`)은 다음을 제공합니다:

- 여러 환경에 걸친 **동시 명령 실행**
- 리소스 고갈을 방지하기 위한 **동시성 제한**
- 오류 처리를 포함한 **결과 집계**
- 장기 실행 작업을 위한 **진행 상황 추적**

## 실제 API {#the-real-api}

`parallel(commands, options)`는 동시성 제한과 함께 지연(lazy) 명령을 실행하고 순서가 유지된 `results`, `succeeded`, `failed` 및 경과 시간 `duration`을 반환합니다. `.nothrow()`가 활성화된 경우를 포함하여 시그널이 발생하거나 0이 아닌 종료 코드 결과는 `failed`에 포함됩니다. 거부된(rejected) 명령은 오류로서 `failed`에 포함됩니다.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`node --version`, $`git --version`], { maxConcurrent: 2 });
console.log(outcomes.results);
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Tool checks failed');
```

`$.parallel`은 `all`, `settled`, `race`, `map`, `filter`, `some`, `every`를 제공합니다. map 및 filter 콜백은 명령을 반환합니다. `$.batch`는 `concurrency`와 `onProgress`를 받습니다.

## 기본 병렬 실행 {#basic-parallel-execution}

### Promise.all 패턴 {#promiseall-pattern}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.all([$`node --version`, $`git --version`]);
console.log(results.map(result => result.stdout.trim()));
```

`ProcessPromise`는 네이티브 프로미스 조합기(combinator)가 허용하는 지연 thenable입니다. `Promise.all`은 입력 중 하나가 거부되면 거부되며, 다른 명령은 계속 실행될 수 있습니다.

### 복원력을 위한 Promise.allSettled {#promiseallsettled-for-resilience}

```typescript
// Continue even if some fail
const results = await Promise.allSettled([
  $`risky-command1`,
  $`risky-command2`,
  $`risky-command3`
]);

// Separate successes and failures
const successes = results
  .filter(r => r.status === 'fulfilled')
  .map(r => r.value);

const failures = results
  .filter(r => r.status === 'rejected')
  .map(r => r.reason);

console.log(`${successes.length} succeeded, ${failures.length} failed`);
```

위의 `parallel()`과 `$.parallel.settled()`는 `Promise.allSettled`의 언래핑 단계 없이 동일한 succeeded/failed 분리를 제공합니다.

## 동시성 제어 {#concurrency-control}

### 병렬 처리 제한 {#limiting-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json', 'pnpm-lock.yaml'];
const outcomes = await parallel(files.map(file => $`wc -c ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
```

`maxConcurrent`는 양의 안전한 정수 또는 `Infinity`여야 하며, 유효하지 않은 제한은 실행 전에 거부됩니다. `maxConcurrency`는 별칭입니다. 동일한 스케줄러와 제한이 `filter` 및 `some`에도 적용되며, 둘 다 반환하기 전에 시작된 작업을 기다립니다.

`timeout`은 밀리초 단위의 명령당 제한 시간(`0`은 비활성화)입니다. 이는 명령의 기존 취소 신호 및 주변 `within()` 범위와 결합됩니다. 스케줄러가 실행 전에 제한과 제한 시간을 적용할 수 있도록 `ProcessPromise` 입력을 지연 상태로 유지하세요. 다른 곳에서 명시적으로 시작된 명령은 이미 자체 실행 수명을 소유합니다.

## 맵-리듀스(Map-Reduce) 패턴 {#map-reduce-pattern}

### 병렬 맵 {#parallel-map}

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await $.parallel.map(files, file => $`wc -c ${file}`, { maxConcurrent: 2 });
console.log(outcomes);
```

### 병렬 처리를 통한 리듀스 {#reduce-with-parallelism}

```typescript
import { $, parallel } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
const outcomes = await parallel(files.map(file => $`wc -c < ${file}`), { maxConcurrent: 2 });
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'File measurement failed');
const total = outcomes.succeeded.reduce((bytes, result) => bytes + Number(result.stdout.trim()), 0);
console.log(total);
```

## 진행 상황 추적 {#progress-tracking}

```typescript
import { $ } from '@xec-sh/core';

const checks = ['node --version', 'git --version'];
const outcomes = await $.batch(checks, {
  concurrency: 2,
  onProgress: (completed, total, succeeded, failed) => {
    console.log(`${completed}/${total}, ${succeeded} succeeded, ${failed} failed`);
  },
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Checks failed');
```

## 병렬 처리의 오류 처리 {#error-handling-in-parallel}

### 부분 실패 처리 {#partial-failure-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1.example.com', 'web-2.example.com'];
const outcomes = await parallel(
  hosts.map(host => $.ssh({ host, username: 'deploy' })`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 },
);
outcomes.results.forEach((outcome, index) => console.log(hosts[index], outcome));
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Some services are unavailable');
```

### 빠른 실패 vs 안전 실패 {#fast-fail-vs-fail-safe}

유한한 동시성에서 `stopOnError: true`는 실패가 관찰된 후 새 작업 예약을 중지합니다. 이미 시작된 명령은 완료됩니다. `stopOnError: false`가 기본값이며 모든 결과를 수집합니다. 무제한 동시성은 결과를 관찰하기 전에 모든 명령을 제출하므로, 추가 작업 중지가 중요한 경우 유한한 제한을 사용하세요.

```typescript
import { $, parallel } from '@xec-sh/core';

const outcomes = await parallel([$`pnpm test:unit`, $`pnpm test:integration`], {
  maxConcurrent: 1,
  stopOnError: true,
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test sequence stopped');
```

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

리미터가 명령을 예약할 때까지 명령을 지연 상태로 유지하세요. 대상 리소스에 적합한 제한을 선택하고, 입력과 결과의 대응 관계를 유지하며, 관찰된 모든 실패를 보고하세요. 순서 지정이 필요한 작업에는 작업 종속성을 사용하세요.

### 금지 사항 ❌ {#donts-}

리미터에 전달하기 전에 모든 명령을 미리 시작하지 마세요. 실패한 프로미스는 형제 작업을 취소하지 않습니다. 일괄 처리를 다시 시도하기 전에 시작된 변경 작업의 상태를 검사하세요.

## 구현 세부 정보 {#implementation-details}

병렬 실행은 다음 위치에 구현되어 있습니다:
- `packages/core/src/utils/parallel.ts` - `parallel()`, `ParallelEngine` (`$.parallel`)
- `packages/core/src/utils/parallel-default.ts` - 기본 `$`에 바인딩된 독립 실행형 `parallel()` 내보내기
- `packages/core/src/utils/retry-adapter.ts` - 독립 실행형 `retry()` 내보내기 및 `RetryError`

## 함께 보기 {#see-also}

- [성능 최적화](/ko/docs/core/execution-engine/performance/optimization)
- [연결 재사용](/ko/docs/core/execution-engine/performance/connection-reuse)
- [오류 처리](/ko/docs/core/execution-engine/features/error-handling)
- [구성 및 조합](/ko/docs/core/execution-engine/api/composition)
