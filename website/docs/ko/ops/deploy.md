---
sidebar_position: 2
sidebar_label: "배포"
title: "배포 엔진"
description: "명시적 배포 훅, 타깃 동시성, 검증 및 복구"
slug: "/ko/docs/ops/deploy"
locale: "ko"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# 배포 엔진 {#deployment-engine}

`Deployer`는 타깃 식별자 목록에 대해 훅(hook)을 조율합니다. 훅은 배포 및 트래픽 전환을 수행합니다. 타깃 이름만으로는 SSH 연결이 선택되지 않으며, `ctx.exec`는 해당 `Command`가 어댑터를 명시적으로 지정하지 않는 한 로컬에서 실행됩니다.

## 기본 사용법 {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

이 예제에서 `deployctl`은 애플리케이션 자체의 배포 명령어입니다. Xec는 전송, 취소 및 실행 결과를 소유하며, 릴리스가 활성화되는 방식은 애플리케이션이 정의합니다.

## 전략 {#strategies}

| 전략 | 스케줄링 |
| --- | --- |
| `rolling` | 최대 `maxConcurrent`개의 타깃을 동시에 실행하며 기본 제한은 1입니다. |
| `canary` | 첫 번째 타깃을 먼저 실행하고 검증한 뒤 나머지 타깃으로 순차 진행합니다. |
| `all-at-once` | 모든 타깃을 동시에 시작합니다. |
| `blue-green` | 동일한 동시 훅 스케줄링을 사용하며, 프로비저닝과 트래픽 전환은 여전히 명시적 훅의 책임입니다. |

`strategy`는 필수입니다. `abortOnFirstFailure`가 설정된 경우 롤링 스케줄링은 실패 후 새 타깃의 시작을 중단하지만 이미 진행 중인 타깃이 완료될 때까지 대기합니다. 시도되지 않은 타깃은 `skipped: true`와 `success: false`로 기록됩니다.

## 헬스 체크 {#health-checks}

구성된 헬스 체크는 사용자 정의 `verify` 훅이 대체하지 않는 한 deploy 훅 이후에 실행됩니다. URL과 명령어가 모두 제공된 경우 둘 다 통과해야 합니다. `retries`는 시도 횟수를 세며, `interval`은 실패한 시도 사이의 지연 시간입니다.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command`는 신뢰할 수 있는 로컬 셸 소스입니다. 따옴표 없는 `{{target}}` 플레이스홀더는 셸 이스케이프 처리된 인자로 치환됩니다. 해당 플레이스홀더 주위에 추가 셸 따옴표를 두르지 마십시오. 더 복잡한 확인 작업에는 `verify`와 일반 `ctx.exec` 템플릿 또는 리터럴 인자 벡터를 사용하는 것이 좋습니다.

## 훅 {#hooks}

| 훅 | 시점 |
| --- | --- |
| `beforeDeploy` | 타깃 배포 이전 |
| `deploy` | 필수 배포 작업 |
| `verify` | 선택적 검증; false를 반환하면 해당 타깃 실패 처리 |
| `afterDeploy` | 검증 성공 이후 |
| `rollback` | 타깃 실패 후 명시적 복구 |
| `onError` | 복구가 완료된 후 오류 처리 |

컨텍스트에는 `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` 및 `log()`가 포함됩니다. 템플릿은 치환된 데이터를 이스케이프 처리합니다. 문자열 명령어도 신뢰할 수 있는 셸 소스로서 계속 지원됩니다. 두 형식 모두 코어 `ExecutionResult`의 프로미스를 반환하며 예기치 않은 0이 아닌 종료 시 거부(reject)됩니다.

시작된 모든 `ctx.exec` 명령어는 훅 작업이 완료되기 전에 모두 합류(join)됩니다. 예상되는 0이 아닌 결과에는 `throwOnNonZeroExit: false`가 설정된 `Command`를 사용하십시오. 배포 구성의 `env`와 `cwd`는 로컬 훅 명령어에 적용됩니다.

## 롤백 {#rollback}

타깃 실패는 원래 작업이 완료된 후에만 구성된 rollback 훅을 호출합니다. 복구 작업은 새롭게 제한된 취소 범위를 받습니다. `rolledBack: true`는 해당 훅이 성공적으로 완료되었음을 의미하며, `rollbackError`와 `handlerError`는 복구 또는 오류 핸들러의 실패를 노출합니다.

명시적인 `deployer.rollback()` 메서드는 배포 훅을 통해 마지막으로 알려진 정상 버전을 다시 배포합니다. 성공적인 배포 후에는 직전 성공 버전이 되며, 실패한 배포 후에는 마지막 성공 버전이 됩니다. 버전 이력은 메모리에 저장되므로 첫 번째 배포가 실패한 경우에는 복원할 정상 버전이 없습니다.

## 결과 {#result}

`success`는 모든 타깃의 성공 결과를 요구합니다. `targets`는 구성된 순서를 유지하며 오류, 소요 시간 및 복구 필드를 포함합니다. `summary`는 전체 타깃 수, 성공한 타깃 수, 실패 수 및 성공한 롤백 훅 수를 집계합니다.

## 취소 {#cancellation}

`deploy(version, { signal })`과 `rollback({ signal })`은 `AbortSignal`을 받습니다. 코어 명령어는 취소 및 타깃별 데드라인(`timeout`, 기본값 5분)을 상속합니다. 사용자 정의 훅은 비동기 작업에 `ctx.signal`을 전달해야 합니다. 작업은 훅 정리와 네이티브 명령어 완료를 기다리며, 이들이 아직 실행 중일 때는 성공을 반환하지 않습니다.
