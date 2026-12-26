---
title: "연결 재사용"
description: "작업 수명을 공유하지 않고 반복적인 SSH 핸드셰이크 방지"
slug: "/ko/docs/core/execution-engine/performance/connection-reuse"
locale: "ko"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# 연결 재사용 {#connection-reuse}

관련 작업에 대해 인증된 SSH 연결을 재사용합니다. 취소, 출력 및 완료 증거는 모든 명령에 대해 별도로 유지합니다.

## 개요 {#overview}

연결 재사용은 어댑터에 따라 다릅니다:

- **SSH**는 전체 인증 및 신뢰 ID를 기준으로 활성 연결을 풀링합니다.
- **Docker**와 **Kubernetes**는 각 명령마다 네이티브 CLI를 호출합니다. 데몬 연결 재사용이 있다면 해당 도구의 역할이며 Xec 풀이 담당하지 않습니다.
- **로컬** 실행은 프로세스를 시작할 뿐 재사용할 전송 연결이 없습니다.

다가오는 0.13 구현에서는 SSH 풀링을 `@xec-sh/ssh`로 옮깁니다. Core는 자체 중복 풀을 유지하는 대신 해당 단일 소유자를 사용합니다. 버전 경계, 기본값 및 실패 동작은 [연결 풀링](/ko/docs/core/execution-engine/features/connection-pooling)을 참조하세요.

## SSH 연결 풀링 {#ssh-connection-pooling}

### 자동 재사용 {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

두 컨텍스트는 동일한 엔진과 유효 연결 ID를 공유합니다. 컨텍스트를 생성해도 연결이 열리지는 않으며, 첫 번째 명령이 전송을 열고 인증합니다. 비밀번호, 키, 에이전트 또는 신뢰 정책이 다르면 서로 다른 연결을 사용합니다.

### 풀 구성 {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

용량에는 대기 중인 인증과 장기 터널 임대가 포함됩니다. 풀이 가득 찬 상태에서는 활성 작업을 축출하는 대신 새 ID를 거부합니다. 최대 수명(max-age) 및 유휴 정리는 연결이 더 이상 사용되지 않을 때 적용됩니다. 이전의 `multiplexing` 설정은 OpenSSH 제어 소켓을 구현하지 않았으며 0.13에서는 거부됩니다.

### 풀 관찰 {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections`는 명령 수가 아니라 연결 수를 셉니다. 재연결 이벤트는 시도를 알릴 뿐 성공을 의미하지 않습니다. 어느 이벤트도 원격 변경이 완료되었다는 증거가 아니므로 명령 결과를 사용하고 불명확한 결과를 조정(reconcile)해야 합니다.

## Docker 및 Kubernetes {#docker-and-kubernetes}

모든 명령은 별도의 `docker exec`/`docker run` 또는 `kubectl exec` 호출입니다. 가독성과 공통 구성을 위해 대상 컨텍스트는 유지하되, SSH 스타일의 영구 전송을 기대하거나 이들 어댑터에 존재하지 않는 풀을 구성하지 마세요.

## 모범 사례 {#best-practices}

관련 작업 전반에서 엔진을 재사용하고, 작업이 끝난 후 폐기하며, 서버의 실제 용량에 맞게 동시성을 제한하세요. 실패한 핸드셰이크는 명령 지연 시간과 별도로 관찰하세요. 예열된 연결을 콜드 로그인으로 벤치마크하지 말고, 지연 시간을 줄이기 위해 호스트 검증을 우회하지 마세요. 0.13에서는 풀에서 대여할 때마다 저장된 호스트 키를 현재 신뢰 정책에 대해 다시 확인합니다.

## 구현 {#implementation}

- `packages/ssh/src/connection-pool.ts`: 연결 및 리스너 소유권.
- `packages/core/src/adapters/ssh/index.ts`: Core 명령/스트림/결과 어댑테이션.

## 참고 자료 {#see-also}

- [연결 풀링](/ko/docs/core/execution-engine/features/connection-pooling)
- [성능 최적화](/ko/docs/core/execution-engine/performance/optimization)
- [SSH 어댑터](/ko/docs/core/execution-engine/adapters/ssh-adapter)
- [병렬 실행](/ko/docs/core/execution-engine/performance/parallel-execution)
