---
sidebar_position: 3
title: "환경 간 작업"
description: "로컬, SSH, Docker 및 Kubernetes 대상 간에 타입이 지정된 단계 공유"
slug: "/ko/docs/guides/infrastructure/multi-environment"
locale: "ko"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# 환경 간 작업 {#working-across-environments}

Xec는 로컬 프로세스, SSH 호스트, Docker 컨테이너 및 Kubernetes 파드 전반에서
하나의 명령 인터페이스를 사용합니다. 명령 단계를 공유한 다음 호출 지점에서 대상을
선택하세요. 아래 예제에서는 명명된 호스트, 컨테이너 및 파드가 이미 존재하고
호출자가 접근 권한을 가지고 있다고 가정합니다.

## 단계는 엔진을 받는 함수입니다 {#a-step-is-a-function-that-takes-an-engine}

공유 단계에는 호출 가능한 명령 인터페이스만 필요합니다. 대상 컨텍스트는
SSH 전송이나 Kubernetes 로그와 같은 추가 작업을 노출합니다.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## 여러 대상에 대해 하나의 단계 실행 {#running-one-step-against-many-targets}

`parallel`은 선언된 동시성 제한으로 지연 명령(lazy command)을 시작하고 결과를
기다립니다. 읽기 전용 플릿(fleet) 프로브는 한 번의 실행으로 모든 대상을 검사할 수 있습니다.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

기본값인 `stopOnError: false`는 거부된 명령과 반환된 0이 아닌 결과를 모두 수집합니다.
`.nothrow()`는 검사를 위해 실패한 명령의 결과를 보존합니다.

### 실패한 대상 식별 {#naming-which-target-failed}

`results`는 입력 순서를 보존합니다. 실패에는 실행 결과 또는 명령이 완료되기 전에
발생한 오류가 포함될 수 있습니다.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### 첫 번째 실패 대상에서 중지 {#stopping-at-the-first-bad-target}

순차적 롤아웃을 위해 동시성 1과 함께 `stopOnError`를 사용하세요. 이미 시작된
명령은 완료될 때까지 기다립니다. 제한이 시작 시점을 제어할 수 있도록 입력 명령을
지연 상태로 유지하세요.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## 불안정한 단계 재시도 {#retrying-a-flaky-step}

`retry`는 `isRetryable`을 사용하여 명령 결과를 분류합니다. 이 예제는 선택된 curl
실패에 대해 읽기 전용 준비 상태 요청을 반복합니다. 원격 결과를 알 수 없는 SSH 연결
손실은 검사를 위해 호출자에게 전파됩니다.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

상태를 변경하는 작업의 경우, 다시 실행할지 결정하기 전에 이전 시도의 결과와
멱등성(idempotency) 계약을 확인하세요.

## 서로 의존하는 단계 {#stages-that-depend-on-each-other}

짧은 스크립트에서는 `await`가 순서를 명확하게 만듭니다. SSH의 공개 전송 메서드는
대상 구성과 연결 처리를 공유합니다.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

재사용 가능한 빌드 그래프에는 `dependsOn`, 동시성, 매트릭스 및 캐시 구성이 포함된
Xec 작업을 사용하세요. 애플리케이션 배포에는 공유 배포 작업을 사용하고 애플리케이션의
상태 확인 및 롤백 절차를 정의하세요. [작업 구성](../../configuration/tasks/overview.md),
[배포 작업](../../ops/deploy.md)

## 대상 간 구성 공유 {#sharing-configuration-between-targets}

구성된 대상을 한 번 생성하여 필요한 단계에 전달하세요.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()`은 동시 작업을 포함한 비동기 작업으로 구성의 스코프를 제한합니다.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## 이 기능이 제공하지 않는 것 {#what-this-does-not-give-you}

애플리케이션별 복구에는 여전히 선언된 절차와 상태 확인이 필요합니다. 완료된 명령은
자체 종료 상태만 증명합니다. 롤아웃을 승인된 것으로 기록하기 전에 배포된 버전과
서비스 상태를 검증하세요. 영구 컨트롤러는 자체 애플리케이션 레지스트리와 복구 정책을
소유하면서 이러한 명령, 작업 및 배포 API 위에 구축할 수 있습니다.
