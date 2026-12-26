---
title: "포트 포워딩"
description: "소유권이 관리되는 SSH 및 Kubernetes 포워딩을 통해 원격 서비스에 연결합니다"
slug: "/ko/docs/core/execution-engine/features/port-forwarding"
locale: "ko"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# 포트 포워딩 {#port-forwarding}

포워딩(forward)은 로컬 리스너를 통해 하나의 원격 서비스를 노출합니다. SSH 역방향 포워딩(reverse forward)은 SSH 서버의 리스너를 통해 로컬 서비스를 노출합니다. 전체 작업 동안 핸들을 유지하고 `finally`에서 닫으십시오.

## 개요 {#overview}

- SSH 로컬 터널은 원격 호스트와 포트로 포워딩합니다.
- SSH 역방향 터널은 원격 리스너를 로컬 호스트와 포트로 포워딩합니다.
- Kubernetes 포워딩은 kubectl을 통해 특정 파드 포트를 노출합니다.

호출자가 반환된 주소를 사용할 수 있다면 OS가 할당한 포트를 사용하십시오. 포워딩을 사용하는 애플리케이션이 여전히 서비스 인증과 준비 상태(readiness)를 책임집니다.

## SSH 포트 포워딩 {#ssh-port-forwarding}

### 로컬 포트 포워딩 {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

반환된 핸들은 `localPort`, `localHost`, `remoteHost`, `remotePort`, `isOpen` 및 `closed`를 노출합니다. `open()`은 닫힌 로컬 터널을 다시 엽니다.

### 역방향 포트 포워딩 {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

로컬 서비스가 이미 실행 중이어야 합니다. 원격 리스너의 기본값은 루프백(loopback)입니다. 배포의 접근 정책이 해당 노출을 요구하는 경우에만 다른 주소를 바인딩하십시오.

## Kubernetes 포트 포워딩 {#kubernetes-port-forwarding}

파드 API는 핸들을 반환하기 전에 kubectl이 준비 상태를 보고할 때까지 기다립니다. 동적 포트를 선택할 때를 포함하여 반환된 포트를 사용하십시오.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

고정 로컬 포트를 사용하려면 `pod.portForward(8080, 3000, options)`를 사용하십시오. 이 포워딩은 `localPort`, `remotePort`, `isOpen`, `open()` 및 `close()`를 제공합니다.

## 다중 포워딩 {#multiple-forwards}

일괄로 열 때는 다른 열기가 실패하더라도 성공한 핸들을 유지하십시오. 지연된 성공도 함께 닫히도록 정리 전에 모든 열기 결과를 await하십시오.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

여러 파드 포워딩에도 동일한 소유권 규칙이 적용됩니다.

## 보안 고려 사항 {#security-considerations}

리스너를 루프백에 바인딩하고, SSH 호스트 신원을 검증하며, Kubernetes 컨텍스트와 네임스페이스를 고정하십시오. 포워딩은 SSH 또는 Kubernetes 계정의 권한을 통해 접근을 허용합니다. 대상 서비스 자체의 인증 및 권한 부여 정책도 함께 적용하십시오.

## 사용 사례 {#use-cases}

### 데이터베이스 접근 {#database-access}

반환된 리스너를 통해 데이터베이스 클라이언트를 사용하십시오. 이 예제는 승인된 암호 파일 또는 자격 증명 환경을 통해 `psql`에 대한 PostgreSQL 인증이 구성되어 있다고 가정합니다.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### 원격 파드 디버깅 {#debugging-a-remote-pod}

동적 로컬 포트에 파드의 인스펙터(inspector)를 노출하고 작업자가 마칠 때까지 열어 두십시오. 애플리케이션에 인스펙터가 미리 활성화되어 있어야 합니다.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## 지원되지 않는 기능 {#what-isnt-supported}

이 API들은 개별 고정 대상 포워딩을 설명합니다. SOCKS 프록시, Kubernetes Service 선택 및 자동 재연결에는 별도의 계약이 필요합니다. 재연결은 전송 계층을 변경하여 활성 클라이언트 세션을 무효화할 수 있으므로, 애플리케이션은 작업을 재개하기 전에 진행 중이던 요청의 결과를 확인해야 합니다.

## 오류 처리 {#error-handling}

설정 실패 시 열기 호출이 거부(reject)됩니다. 설정 이후에는 클라이언트 요청이나 닫힌 전송 계층을 통해 오류가 나타날 수 있습니다. 서비스 작업과 정리를 하나의 awaited 스코프 안에 두고 애플리케이션 진단에 오류를 보존하십시오.

### 자동 포트 선택 {#automatic-port-selection}

운영 체제가 리스너를 선택하도록 하려면 SSH `localPort`를 생략하거나 `pod.portForwardDynamic(remotePort)`를 호출하십시오. 열기 프로미스가 이행된 후 실제로 반환된 포트를 읽으십시오. 요청한 고정 포트가 이미 사용 중이면 실패할 수 있습니다.

## 모범 사례 {#best-practices}

### 권장 사항 ✅ {#dos-}

- 각 핸들을 보관하고 `finally`에서 `close()`를 await하십시오.
- 리스너를 연 후 대상 서비스를 확인하십시오.
- 클라이언트 구성에 반환된 포트를 사용하십시오.
- 설정과 클라이언트 요청에 명시적 데드라인을 지정하십시오.
- 여러 포워딩을 동시에 열 때 성공한 핸들을 추적하십시오.

### 주의 사항 ❌ {#donts-}

- 리스너가 준비되었다고 해서 데이터베이스나 애플리케이션이 정상 상태임을 입증하는 것은 아닙니다.
- 전송 실패가 진행 중이던 변경 작업(mutation)이 거부되었음을 입증하는 것은 아닙니다.
- 일괄 열기 실패 시 이미 성공한 핸들이 자동으로 닫히지는 않습니다.

## 구현 세부 정보 {#implementation-details}

SSH 컨텍스트는 공유 SSH 어댑터를 사용합니다. Kubernetes는 kubectl을 위해 공통 로컬 프로세스 수명 주기를 사용하며 출력에서 포워딩 준비 상태를 확인합니다. 각 핸들은 자신이 생성한 리스너 또는 프로세스를 소유합니다.

## 관련 문서 {#see-also}

- [SSH 어댑터](/ko/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes 어댑터](/ko/docs/core/execution-engine/adapters/k8s-adapter)
- [연결 풀링](/ko/docs/core/execution-engine/features/connection-pooling)
