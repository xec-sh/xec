---
title: "연결 풀링"
description: "유한한 SSH 연결 재사용, 동시 리스(lease) 및 복구"
slug: "/ko/docs/core/execution-engine/features/connection-pooling"
locale: "ko"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# 연결 풀링 {#connection-pooling}

SSH 인증은 비용이 큰 작업입니다. 동일한 자격 증명과 신뢰 정책을 공유하는 명령어에는 인증된 연결을 재사용하면서, 각 작업의 취소(cancellation)와 수명은 별도로 유지하세요.

> 아래의 소유권 및 엄격한 신뢰(strict-trust) 계약은 출시 예정인 0.13 구현을 설명합니다. 배포된 0.12 버전은 독립형 `@xec-sh/ssh` 패키지를 제공하지 않으며 풀에서 연결을 빌릴 때마다 `known_hosts`를 다시 확인하지 않습니다.

## 개요 {#overview}

`@xec-sh/ssh`는 연결, 유한한 허용(bounded admission), 리스(lease) 및 터널 리스너를 소유합니다. Core의 SSH 어댑터는 명령어 실행과 파일 전송을 위해 이 풀을 사용합니다. 어댑터는 셸 이스케이프(quoting), sudo 및 실행 결과를 담당하며 별도의 두 번째 풀을 유지하지 않습니다.

풀은 하나의 어댑터에 속합니다. 동일한 엔진에서 다른 대상 컨텍스트를 생성하는 것은 비용이 적게 들며 해당 풀을 재사용할 수 있습니다. 서로 다른 엔진은 연결을 공유하지 않습니다.

## SSH 연결 풀링 {#ssh-connection-pooling}

### 기본 사용법 {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

먼저 선택한 `known_hosts` 파일에서 서버의 검증된 키를 신뢰하도록 등록하세요. 대상은 인증 방식을 반드시 선언해야 하며, 컨텍스트를 생성하는 것만으로는 인증이 수행되지 않습니다.

### 풀 설정 {#pool-configuration}

연결 소유권은 각 대상이 아니라 어댑터에 설정하세요:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

위 값들은 기본값이며, 기간 단위는 밀리초입니다. `maxConnections`는 양의 정수여야 하며 대기 중인 핸드셰이크, 활성 연결 및 유휴 연결을 모두 포함합니다. 용량이 가득 차면 풀은 유휴 연결을 종료할 수 있으며, 활성 연결만 남아 있는 경우 `ENOBUFS` 오류와 함께 허용을 거부합니다. 공간을 확보하기 위해 활성 명령어를 강제 종료하거나 용량 대기를 위한 무제한 대기열을 유지하지 않습니다.

`idleTimeout: 0`은 유휴 제거를 비활성화하고, `maxLifetime: 0`은 수명 기반 교체를 비활성화합니다. 주기적 정리는 매분 실행되며 활성 리스를 절대 제거하지 않습니다. 만료된 연결은 마지막 리스가 해제될 때 닫힙니다. `enabled: false`는 작업마다 별도의 연결을 생성하고 해제 시 닫지만 용량 제한은 여전히 적용됩니다.

### 풀 메트릭 {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections`는 명령어 수가 아니라 하나 이상의 리스를 보유한 연결 수를 셉니다. `totalConnections`는 수립된 풀 항목 수를 셉니다. 대기 중인 핸드셰이크는 용량을 소비하지만 아직 수립된 항목에는 포함되지 않습니다. 스냅샷에는 `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`, `averageIdleTime`, `averageUseCount` 및 `lastCleanup`도 포함됩니다.

모든 리소스를 닫으려면 소유 엔진을 dispose하세요. 대상 컨텍스트에는 별도의 `disconnect`, `warmPool` 또는 `drainPool` 작업이 없습니다.

## 연결 수명 주기 이벤트 {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

재연결 이벤트는 다음 핸드셰이크 시도를 알리는 것이며 성공적인 연결 수령을 의미하지 않습니다. 옵저버는 예외를 던지지 않도록 유지하세요. 허용(admission) 옵저버에서 실패가 발생하면 해당 허용이 해제되고 `SSH_OBSERVER_ERROR`가 보고됩니다. 백그라운드 관찰 실패는 관련 없는 활성 작업을 중단하지 않고 dispose 시점에 보고됩니다.

### 상태 확인 {#health-checks}

프로토콜 keepalive는 끊어진 전송 계층을 감지합니다. 살아 있는 연결을 재사용하기 전에 클라이언트는 저장된 호스트 키를 현재의 `known_hosts`, 명시적 핀(pin) 또는 검증기(verifier)와 대조합니다. 폐기되거나 거부된 키는 재연결 없이 허용을 중단하고 기존 리스가 끝난 후 연결을 종료합니다. 이후에 신뢰 파일을 수정하더라도 실행 중인 원격 작업이 조용히 중단되지는 않습니다.

## 다중 호스트 풀링 {#multi-host-pooling}

식별자(identity)는 호스트, 포트, 계정, 인증 자료, 에이전트 식별자, 알고리즘 및 검증 정책 등 유효 연결 설정을 포괄합니다. 자격 증명은 내부 키에서 해시 처리되며 메트릭에 노출되지 않습니다. 비밀번호, 키 바이트 또는 신뢰 정책이 다르면 연결을 공유할 수 없습니다. 개인 키 파일은 획득할 때마다 크기 제한을 두고 읽으며, 해당 바이트가 식별자와 인증 모두에 사용되므로 파일을 교체하면 연결 식별자도 변경됩니다. 취소 시그널은 식별자가 아니라 작업에 속합니다.

하나의 대상에 대한 동시 요청은 독립적인 리스를 통해 연결을 공유합니다. 서로 관련 없는 대상들은 풀의 용량 한도 내에서 독립적으로 연결을 획득합니다.

## 성능 최적화 {#performance-optimization}

### 연결 재사용 패턴 {#connection-reuse-patterns}

연관된 일련의 작업 동안에는 엔진을 계속 활성 상태로 유지하세요. 명령어마다 엔진을 새로 생성하면 인증 비용 절감 효과가 사라집니다. 반대로 `finally` 블록을 통해 신뢰할 수 있는 정리 작업을 수행하는 소유자에게 엔진 수명을 한정하고, 작업이 끝난 후에도 전역 소켓이 살아남지 않도록 하세요.

용량은 단순한 명령어 수가 아니라 서로 다른 동시 연결 식별자 수를 기준으로 산정하세요. 하나의 SSH 연결은 여러 명령어 채널을 운반할 수 있으며, SSH 서버의 채널 제한은 여전히 적용됩니다.

## 연결 다중화 {#connection-multiplexing}

SSH 채널은 풀링된 연결 위에서 명령어와 파일 전송을 다중화합니다. 이는 OpenSSH `ControlMaster` 소켓을 사용하지 않습니다. 이전 `multiplexing` 설정은 런타임 구현이 없었으며 0.13에서 제거되어 값을 전달하면 거부됩니다. 실제 연결 재사용을 위해서는 `connectionPool`을 설정하세요.

## 오류 처리 {#error-handling}

`autoReconnect`는 명령어가 디스패치되기 전에 신뢰할 수 있는 `ECONNRESET` 또는 `EPIPE`로 실패한 핸드셰이크만 재시도합니다. `maxReconnectAttempts`는 추가 시도 횟수이므로 `3`은 최대 네 번의 핸드셰이크를 허용합니다. 중단(abort), 인증 거부 및 호스트 키 거부는 절대 재시도하지 않습니다.

풀은 이미 디스패치된 명령어를 절대 재실행하지 않습니다. 응답(acknowledgement) 유실, 실행 중인 명령어 취소 또는 제한 시간 도달은 원격 결과를 알 수 없는 상태로 남길 수 있습니다. Core는 `ExecutionOutcomeUnknownError`를 보고하며, `.nothrow()`를 사용해도 그 불확실성이 완료된 명령어 결과로 바뀌지 않습니다. 다른 시도를 고려하기 전에 원격 효과를 조정(reconcile)하세요. [SSH 안정성](/ko/docs/targets/ssh/reliability)을 참고하세요.

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

- 인증과 검증된 신뢰 정책을 명시적으로 선언하세요.
- 관련된 작업들에는 소유된 단일 엔진을 재사용하고 정리(disposal)를 `await`하세요.
- 서로 다른 동시 식별자 수와 수명이 긴 터널에 맞게 용량을 산정하세요.
- 리소스 압박과 실제 실패를 구분하기 위해 메트릭과 실제 결과를 활용하세요.

### 피해야 할 사항 ❌ {#donts-}

- 타임아웃이나 응답 유실을 원격 변경(mutation) 실패의 증거로 취급하지 마세요.
- 풀링된 연결을 재사용할 수 있게 만들려고 호스트 검증을 비활성화하지 마세요.
- 누수된 리스나 닫히지 않은 터널 핸들을 감추기 위해 용량을 늘리지 마세요.
- 소유 엔진이 정리를 완료하기 전에 프로세스를 종료하지 마세요.

## 구현 세부 사항 {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: 허용, 리스, 종료 및 터널
- `packages/ssh/src/connection-identity.ts`: 유효 인증/신뢰 식별자
- `packages/ssh/src/connection-pool-metrics.ts`: 풀 스냅샷
- `packages/core/src/adapters/ssh/index.ts`: 명령어 및 결과 어댑터

## 참고 자료 {#see-also}

- [SSH 어댑터](/ko/docs/core/execution-engine/adapters/ssh-adapter)
- [연결 재사용](/ko/docs/core/execution-engine/performance/connection-reuse)
- [SSH 터널링](/ko/docs/targets/ssh/tunneling)
- [오류 처리](/ko/docs/core/execution-engine/features/error-handling)
