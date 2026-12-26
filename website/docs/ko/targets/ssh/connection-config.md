---
sidebar_position: 3
title: "SSH 연결 설정"
description: "연결 풀링, 타임아웃 및 어댑터 전역 SSH 설정"
slug: "/ko/docs/targets/ssh/connection-config"
locale: "ko"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# SSH 연결 설정 {#ssh-connection-configuration}

## 개요 {#overview}

SSH 설정에는 두 가지 다른 수준이 존재합니다. 명령별 옵션(`host`, `username`, `privateKey`, `hostKeyChecking`, ...)은 [인증](./authentication.md)에서 다루며 모든 `$.ssh({...})` 호출에 전달됩니다. 이 문서에서는 다른 수준인 어댑터 전역 설정, 즉 연결 풀 크기, SFTP 동시성, sudo 기본값처럼 호출마다 설정하는 것이 아니라 프로세스가 수행하는 모든 SSH 연결에 한 번만 구성되어 적용되는 설정을 다룹니다.

## 연결 풀링 {#connection-pooling}

풀링은 기본적으로 켜져 있습니다. 동일한 `$.ssh(...)` 컨텍스트를 통해 같은 호스트로 보내는 호출은 하나의 기본 연결을 재사용합니다:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

연결은 사용자 이름, 호스트, 포트 **및** 자격 증명 지문(키/암호문구/비밀번호를 해시한 값이며 평문으로 저장되거나 로그에 남지 않음)을 기준으로 풀링됩니다. 동일한 `user@host`라도 자격 증명이 다른 두 호출은 연결을 조용히 공유하지 않고 별도의 연결을 사용합니다.

### 풀 기본값 {#pool-defaults}

| 설정 | 기본값 | 의미 |
|---|---|---|
| `enabled` | `true` | 풀링 활성화/비활성화 |
| `maxConnections` | `10` | 어댑터 인스턴스당 최대 연결 수 |
| `idleTimeout` | `300000` (5분) | 이 시간 이후 유휴 연결을 닫음 |
| `maxLifetime` | `3600000` (1시간) | 이 시간 이후 유휴 연결은 재활용 대상이 되며, 활성 임대 연결은 유지됨 |
| `keepAlive` | `true` | 일정 간격으로 keep-alive 전송 |
| `keepAliveInterval` | `30000` (30초) | 전송 간격 |
| `autoReconnect` | `true` | 체크아웃 시 끊어진 풀 연결을 다시 연결 |
| `maxReconnectAttempts` | `3` | 포기하고 새 연결을 열기 전까지의 재시도 횟수 |
| `reconnectDelay` | `1000` | 재연결 시도 사이의 기본 지연 시간(시도 횟수를 곱해 증가) |

Keep-alive는 SSH 전송 요청을 사용하며, 원격 호스트에서 셸 명령을 실행하지 않습니다.

### 어댑터 전역 설정 적용 {#applying-adapter-wide-configuration}

`.xec/config.yaml`에는 대상별 풀 설정이 없습니다. CLI의 대상 리졸버(`apps/xec/src/utils/command-base.ts`)는 설정된 대상에서 `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath`, `env`만 `$.ssh(...)`로 전달합니다. 풀, SFTP 및 sudo 설정은 프로세스 전체에 대해 시작 시 코드에서 한 번 설정합니다:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()`는 기본 `$` 인스턴스를 교체하므로 `$.ssh(...)`를 사용하기 전에 시작 시 한 번만 호출하세요. 같은 프로세스에서 여러 개의 독립적인 설정이 필요하다면 어댑터를 직접 생성하고 등록하세요:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### 풀 동작 {#pool-behavior}

1. 체크아웃된 연결은 `.isConnected()`로 검사되며, 끊어져 있고 `autoReconnect`가 켜져 있으면 어댑터가 새 연결을 열기 전에 최대 `maxReconnectAttempts`까지(시도마다 지연 시간이 증가) 재연결을 시도합니다.
2. 명령이 전달되기 전에 발생한 연결 실패는 재시도할 수 있습니다. 일단 명령이 서버에 도달했을 가능성이 있는 경우, 호출자가 재시도 전에 효과를 조정할 수 있도록 중단된 응답이 호출자에게 보고됩니다.
3. 백그라운드 정리 작업이 60초마다 실행되어 `idleTimeout`을 초과해 유휴 상태이거나 `maxLifetime`보다 오래되었거나 끊어진 연결을 닫습니다. 실행 중인 명령이 있는 연결은 사용 도중에 절대 제거되지 않습니다.
4. 새 연결이 필요할 때 풀이 `maxConnections`에 도달해 있으면 가장 오래 사용되지 않은(LRU) 유휴 연결을 제거하여 공간을 확보합니다.

### 메트릭 {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## 타임아웃 {#timeouts}

두 가지 독립적인 타임아웃이 있습니다:

- **명령 실행 타임아웃** — 단일 명령이 강제 종료되기 전까지 실행될 수 있는 시간입니다. SSH 컨텍스트에서 `.timeout(ms)`로 호출마다 설정하거나, `configure({ defaultTimeout: 30_000 })`를 통해 전역으로 설정할 수 있습니다(30초는 SSH 전용이 아니라 모든 어댑터가 공유하는 내장 기본값입니다).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **연결/핸드셰이크 타임아웃** — TCP+SSH 핸드셰이크를 수립하는 데 걸릴 수 있는 시간입니다. SSH 대상에 `readyTimeout`을 설정하거나 어댑터에서 공유 기본값으로 `defaultConnectOptions`를 사용하세요.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

타임아웃된 명령은 호출자가 더 이상 소유하지 않는 채널에 쓰기 작업이 진행 중일 수 있으므로, 연결을 재사용하도록 풀로 반환하지 않고 풀에서 제거합니다.

## SFTP 동시성 {#sftp-concurrency}

파일 전송(`uploadFile`, `downloadFile`, `uploadDirectory`)은 SFTP를 사용하며, 비활성화하거나 동시성을 조정할 수 있습니다:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

`sftp.enabled: false`를 설정하면 `uploadFile`, `downloadFile`, `uploadDirectory`는 연결을 시도하는 대신 `AdapterError`를 발생시킵니다.

## 문제 해결 {#troubleshooting}

| 증상 | 가능한 원인 | 조치 방법 |
|---|---|---|
| 연결이 멈춘 뒤 타임아웃됨 | 방화벽 또는 잘못된 포트 | `defaultConnectOptions.readyTimeout` 조정, 포트 확인 |
| `HOST KEY VERIFICATION FAILED` | 호스트가 재구축되었거나 중간에서 연결을 가로채고 있음 | 신뢰할 수 있는 채널로 새 지문을 확인한 뒤 고정된 키 교체 |
| 풀이 고갈되거나 명령이 대기열에 쌓임 | 팬아웃(fan-out)에 비해 `maxConnections`가 너무 낮음 | `connectionPool.maxConnections` 상향 조정 |
| 모든 명령마다 새 연결이 열림 | 풀링 비활성화, 서로 다른 연결 설정 또는 비정상적인 연결 | 풀 설정을 점검하고 인증 및 엔드포인트 옵션을 일정하게 유지 |

## 관련 문서 {#related-documentation}

- [SSH 개요](./overview.md) - 기본 개념 및 명령 실행
- [인증](./authentication.md) - 명령별 연결 및 인증 옵션
- [터널링](./tunneling.md) - 풀링된 연결을 통한 포트 포워딩
- [일괄 작업](./batch-operations.md) - 여러 호스트에서 동시에 실행하기
