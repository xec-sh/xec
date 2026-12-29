---
sidebar_position: 7
sidebar_label: "재시도"
title: "재시도 정책"
description: "불안정한 작업을 위한 백오프 기반 재시도 정책"
slug: "/ko/docs/ops/retry"
locale: "ko"
canonicalId: "ops/retry"
canonicalSha256: "a4be23336a687c5e"
---

# 재시도 정책 {#retry-policies}

지수 백오프, 지터(jitter) 및 커스텀 조건자를 사용하여 실패한 작업을 재시도합니다.

## 빠른 재시도 {#quick-retry}

```typescript
import { retry } from '@xec-sh/ops';

const data = await retry(() => fetch('https://api.example.com/data'), {
  maxAttempts: 3,
  initialDelay: 200,
});
```

## 플루언트 빌더 {#fluent-builder}

```typescript
import { RetryPolicy } from '@xec-sh/ops';

const controller = new AbortController();
const policy = RetryPolicy.create()
  .maxAttempts(5)
  .backoff('exponential', { initial: 100, max: 30_000, multiplier: 2 })
  .jitter(0.25)
  .retryOn(err => err.message.includes('ECONNRESET'))
  .onRetry((attempt, err, delay) => {
    console.log(`Retry ${attempt} in ${delay}ms: ${err.message}`);
  })
  .signal(controller.signal)
  .build();

const result = await policy.execute(() => $`node --version`);
```

## 백오프 전략 {#backoff-strategies}

| 전략 | 동작 | 예시 (initial=200ms) |
|----------|----------|------------------------|
| `fixed` | 매번 동일한 지연 시간 적용 | 200, 200, 200, 200 |
| `linear` | 지연 시간이 선형으로 증가 | 200, 400, 600, 800 |
| `exponential` | 지연 시간이 두 배씩 증가 (기본값) | 200, 400, 800, 1600 |

## 설정 {#configuration}

현재 소스에서 `retry`는 작업을 호출하기 전에 정책을 검증합니다. `maxAttempts`에는 양의 안전한 정수를, 지연 시간과 배수에는 0 이상의 유한한 수를 지정하세요. `jitter`는 0 이상 1 이하로 설정하세요. 지터를 포함한 최종 지연 시간은 `maxDelay`를 넘지 않으며, `maxDelay`의 상한은 2,147,483,647밀리초입니다. 안전하게 반복할 수 있는 작업만 재시도하세요. 타임아웃이 발생했다는 사실만으로는 원격 작업이 실제로 반영되었는지 판단할 수 없습니다.

```typescript
import { BackoffStrategy } from '@xec-sh/ops';

interface RetryConfig {
  maxAttempts: number;      // Default: 3
  backoff: BackoffStrategy; // Default: 'exponential'
  initialDelay: number;     // Default: 200ms
  maxDelay: number;         // Default: 30_000ms
  multiplier: number;       // Default: 2
  jitter: number;           // Default: 0.1 (±10%)
  retryOn?: (error: Error) => boolean;
  onRetry?: (attempt: number, error: Error, delay: number) => void;
  abortSignal?: AbortSignal;
}
```

## 지수 백오프 생성기 {#exponential-backoff-generator}

수동 재시도 루프용:

```typescript
import { expBackoff } from '@xec-sh/core';

for (const delay of expBackoff(60_000, 50)) {
  try {
    await $`pg_isready -h localhost -p 5432`;
    break;
  } catch {
    await sleep(delay);
  }
}
```
