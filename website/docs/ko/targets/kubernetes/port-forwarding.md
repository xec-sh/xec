---
sidebar_position: 4
title: "포트 포워딩"
description: "파드 서비스에 로컬로 접근하기 위한 Kubernetes 포트 포워딩"
slug: "/ko/docs/targets/kubernetes/port-forwarding"
locale: "ko"
canonicalId: "targets/kubernetes/port-forwarding"
canonicalSha256: "b3c91ebf4007569c"
---

# 포트 포워딩 {#port-forwarding}

포트 포워딩은 `kubectl port-forward`를 자식 프로세스로 실행하여 로컬 포트를 파드 포트에
바인딩합니다. 개별 컨테이너가 아니라 파드의 공유 네트워크 네임스페이스를 대상으로 합니다.
자세한 내용은 [다중 컨테이너 파드](./multi-container.md)를 참조하세요.

## 고정 로컬 포트 {#fixed-local-port}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'default' }).pod('web-app');

const forward = await pod.portForward(8080, 80); // already open when this resolves
console.log(`Access app at: http://localhost:${forward.localPort}`);

await $`curl http://localhost:8080/health`;

await forward.close();
```

## 동적 로컬 포트 {#dynamic-local-port}

kubectl이 OS에 로컬 포트를 요청하도록 합니다. 반환된 `localPort`는 사전에 추측한
임의의 후보 포트가 아니라 kubectl이 보고한 실제 리스너 포트입니다:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForwardDynamic(3000); // remote port 3000, local port assigned
console.log(`API available at: http://localhost:${forward.localPort}`);

await forward.close();
```

## 포워딩 상태 {#forward-state}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const forward = await pod.portForward(5432, 5432);

console.log(forward.localPort, forward.remotePort, forward.isOpen); // true

await forward.close();
console.log(forward.isOpen); // false
```

열어 둔 포워딩은 항상 닫아야 합니다. 각 포워딩은 살아 있는 `kubectl` 하위 프로세스입니다:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const dbForward = await pod.portForward(5432, 5432);
try {
  await $`pg_dump -h localhost -p ${dbForward.localPort} mydb > backup.sql`;
} finally {
  await dbForward.close();
}
```

## 마감 시간, 취소 및 소유권 {#deadlines-cancellation-and-ownership}

두 파드 메서드 모두 마지막 인자로 `{ timeout, signal, maxBuffer }`를 받습니다.
`timeout`은 준비 상태(readiness) 대기 시간을 밀리초 단위로 제한합니다(`0`은 해당
마감 시간 비활성화). `signal`은 준비 완료 후에도 계속 연결되어 있으므로 취소 시 열린
포워딩도 함께 닫힙니다. 파드 대상의 컨텍스트와 kubeconfig가 해당 작업에 적용됩니다.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
import { getExecutionSignal } from '@xec-sh/core';

const forward = await pod.portForwardDynamic(3000, {
  timeout: 10_000,
  signal: getExecutionSignal(),
  maxBuffer: 1024 * 1024,
});
try {
  await $`curl http://localhost:${forward.localPort}/health`;
} finally {
  await forward.close();
}
```

kubectl이 준비 상태를 보고하기 전에 종료되면 종료 코드가 0이더라도 프로미스가 거부됩니다.
`close()`는 네이티브 종료를 기다리며, 어댑터 해제(disposal) 역시 열려 있거나 시작 중인
포워딩이 끝날 때까지 기다립니다. 준비 완료된 포워딩도 나중에 중단될 수 있습니다. `isOpen`이
그 상태를 반영하며, 애플리케이션 수준의 연결 상태는 여전히 별도로 확인해야 합니다.

## 다중 포워딩 {#multiple-forwards}

```typescript
const k8s = $.k8s({ namespace: 'production' });

const webForward = await k8s.pod('web-server').portForward(8080, 80);
const dbForward = await k8s.pod('database').portForward(5432, 5432);

await $`curl http://localhost:${webForward.localPort}/health`;
await $`pg_isready -h localhost -p ${dbForward.localPort}`;

await Promise.all([webForward.close(), dbForward.close()]);
```

## 저수준 어댑터 형식 {#low-level-adapter-form}

파드 핸들 없이 어댑터 자체의 `portForward`를 사용하는 경우, 파드 API와 달리 자동으로
열리지 않으므로 명시적으로 `.open()`을 호출해야 합니다:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

const forward = await k8s.portForward('nginx-pod', 0, 80, {
  namespace: 'production',
  dynamicLocalPort: true,
});
await forward.open();

await forward.close();
```

## 오류 처리 {#error-handling}

```typescript
async function robustPortForward(podName: string, localPort: number, remotePort: number) {
  const pod = $.k8s({ namespace: 'default' }).pod(podName);

  try {
    return await pod.portForward(localPort, remotePort);
  } catch (error) {
    if (error instanceof Error && error.message.includes('address already in use')) {
      return await pod.portForwardDynamic(remotePort);
    }
    throw error;
  }
}
```

## 모범 사례 {#best-practices}

- 로컬 포트 충돌을 피하려면 동적 포트(`portForwardDynamic`)를 우선 사용하세요.
- `finally` 블록에서 `close()`를 await하고 소유 작업의 signal을 전달하세요. Xec CLI 스크립트는 경쟁하는 프로세스 시그널 핸들러 대신 자체 취소 스코프를 사용합니다.
- `kubectl port-forward`는 기본적으로 localhost에만 바인딩되므로 추가 설정 없이는 다른 머신에서 포워딩에 접근할 수 없습니다.
- 포워딩에 의존하기 전에 연결을 테스트하세요: `` await $`nc -z localhost ${forward.localPort}`.nothrow() ``.
