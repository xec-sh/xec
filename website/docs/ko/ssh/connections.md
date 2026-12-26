---
title: "연결 및 실패 처리"
description: "불확실한 작업을 재실행하지 않고 SSH 연결 임대, 취소 및 원격 결과를 안전하게 소유하는 방법"
slug: "/ko/docs/ssh/connections"
locale: "ko"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# 연결 및 실패 처리 {#connections-and-failures}

연결에 성공하면 인증된 전송(transport)이 수립됩니다. 하지만 이후의 명령까지 트랜잭션으로 보장되는 것은 아닙니다. 연결 실패, 명시적 원격 실패, 그리고 응답을 수신하지 못한 경우를 명확히 구분하세요.

## 연결 소유권 {#connection-ownership}

각 `SSHClient`는 하나의 전송을 소유합니다. 동시 `connect` 호출과 활성 연결 교체는 거부됩니다. 작업이 끝나면 `dispose()`를 호출하세요. 이 메서드는 제한된 강제 정리를 동반한 정상적인 로컬 종료를 시작합니다. 다만 로컬 폐기(disposal)가 원격 프로세스가 중단되었음을 증명하지는 않습니다.

독립적인 작업들이 인증된 연결을 재사용해야 할 때는 풀(pool)을 사용하세요:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

임대(lease)에는 멱등성 있는 `release()`가 제공되므로 두 번 호출하더라도 다른 대여자의 소유권을 해제할 수 없습니다. 용량(capacity)에는 현재 수립 중인 연결도 포함됩니다. 사용 만료(retirement)는 활성 대여자가 끝날 때까지 기다리며, 유휴 정리는 진행 중인 작업을 중단시키지 않습니다. 모든 용량이 사용 중이거나 예약되어 있고 재사용 가능한 일치 연결이 없을 때 `acquire`는 `ENOBUFS`로 거부됩니다. 활성 임대를 강제로 축출하거나 무제한 전역 대기열에서 기다리지 않습니다. 명시적인 `pool.dispose()`는 풀에 남아 있는 연결과 터널을 종료하므로, 이를 호출하기 전에 활성 작업을 모두 합류(join)시키세요.

풀 식별성(identity)은 콜백 식별성, 알고리즘 및 개인 키 바이트를 포함한 인증 및 신뢰 정책 전체를 포괄합니다. 따라서 키 파일을 교체(rotate)하면 이전 내용으로 인증된 연결을 대여할 수 없습니다. 외부에서 제공된 소켓은 배타적으로 사용됩니다. 풀은 캐시된 연결을 다시 대여하기 전에 현재 호스트 신뢰 정책을 재검사합니다. 기존 활성 작업은 소급하여 취소되지 않습니다.

## 기한 및 취소 {#deadlines-and-cancellation}

| 경계 | 제어 수단 | 의미 |
| --- | --- | --- |
| 연결 및 호스트 검증 | `readyTimeout`, 연결 `signal` | 연결 수립 및 검증기 대기 시간 제한 |
| 대기 중이거나 실행 중인 명령 | `exec(..., { signal })` | 진입(admission) 또는 소유된 채널 취소 |
| 명령 요청 승인 | `channelOpenTimeoutMs` | 서버의 요청 수락 대기 시간 제한 |
| 셸, 서브시스템 또는 포워딩 요청 | `timeoutMs`, `signal` | 열기 시간 제한 및 지연된 응답의 안전한 정리 |
| SFTP 활동 | `operationTimeoutMs` | 비활성 시간 제한; 진행이 발생하면 기한이 갱신됨 |
| SFTP 진입 | `maxPendingRequests` | 미완료 요청 및 스트림 수 제한 |

승인 기한(acknowledgement deadline)은 명령 실행 시간 제한(duration timeout)이 아닙니다. 원하는 명령 실행 기한에는 `AbortSignal`을 사용하세요. 명령 디스패치 전 취소는 `ABORT_ERR`를 보고합니다. 디스패치 이후에 완료 증거를 잃은 경우에는 `SSHOutcomeUnknownError`를 보고합니다. 로컬 채널을 닫는다고 해서 원격 쓰기나 프로세스가 되돌려졌음이 보장되지는 않습니다.

## 결과를 명시적으로 처리하기 {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code`는 머신 판독이 가능합니다. `SSHOutcomeUnknownError`는 `outcome: 'unknown'`을 포함하며 원래의 원인(cause)을 보존합니다. `SSHOutputLimitError` 역시 알 수 없는 결과, 스트림 및 바이트 제한, 그리고 제한된 범위 내의 부분 stdout/stderr을 포함합니다. 부분 출력에는 비밀 정보가 포함될 수 있으므로 애플리케이션 데이터로 취급하고, 제한 없는 진단 로그에 노출하지 마세요.

풀은 연결 수립 중 발생한 `ECONNRESET` 및 `EPIPE` 실패를 재시도할 수 있습니다. 기본값은 1초 간격으로 최대 3회 추가 시도이며, `autoReconnect`, `maxReconnectAttempts` 및 `reconnectDelay`로 설정할 수 있습니다. 이미 디스패치된 명령은 절대 자동으로 재실행하지 않습니다. 인증 거부, 호스트 키 거부 및 취소는 자동으로 재시도해야 하는 일시적 권한 오류가 아닙니다.

## 리소스 제한 {#resource-limits}

기본적으로 클라이언트는 최대 8개의 동시 명령 채널과 최대 256개의 대기 요청을 허용합니다. 이러한 명령 진입 제한은 이 버전에서 고정되어 있으며, 다른 채널 유형도 서버의 세션 용량을 소비합니다. 명령 출력 보관 기본값은 스트림당 10 MiB입니다. 요청 열기 기한 기본값은 15초이며, SFTP 비활성 기한 기본값은 30초이고 서브시스템당 미완료 요청 및 스트림은 최대 256개입니다. 대용량 출력에는 보관(retention)을 비활성화한 스트리밍을 사용하고 다운스트림 백프레셔(backpressure)를 그대로 유지하세요.

풀의 기본값은 연결 10개, 유휴 수명 5분, 최대 수명 1시간입니다. 이는 원격 프로세스 기한이 아니라 진입 및 재사용 정책입니다. 수명을 0으로 설정하면 해당 만료 정책만 비활성화되며 용량 제한까지 비활성화되지는 않습니다.

## 참고 항목 {#see-also}

- [신뢰 및 암호화](./security.md)
- [채널 및 파일](./channels-and-files.md)
- [Core 오류 처리](../core/execution-engine/features/error-handling.md)
- [SSH 대상 신뢰성](../targets/ssh/reliability.md)
