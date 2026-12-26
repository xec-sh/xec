---
sidebar_position: 3
title: "멀티 컨테이너 파드"
description: "멀티 컨테이너 Kubernetes 파드에서 특정 컨테이너 지정하기"
slug: "/ko/docs/targets/kubernetes/multi-container"
locale: "ko"
canonicalId: "targets/kubernetes/multi-container"
canonicalSha256: "8446113f56cce4d9"
---

# 멀티 컨테이너 파드 {#multi-container-pods}

파드는 메인 프로세스와 함께 로깅, 프록시 또는 메트릭 수집을 위한 사이드카 등 여러 컨테이너를 실행할 수 있습니다. `kubectl exec`는 한 번의 호출에 정확히 하나의 컨테이너에서만 실행되므로 Xec의 `container` 옵션으로 어느 컨테이너를 사용할지 선택합니다.

## 컨테이너 지정하기 {#targeting-a-container}

`container`는 체이닝이 아니라 대상을 생성할 때 객체 형식 또는 단축 표기의 `:container` 접미사를 통해 설정합니다:

```typescript
import { $ } from '@xec-sh/core';

await $.k8s({ pod: 'web-app-pod', container: 'app', namespace: 'production' })`curl -s http://localhost:8080/health`;

await $.k8s({ pod: 'web-app-pod', container: 'log-collector', namespace: 'production' })`tail -n 50 /var/log/app.log`;

// Shorthand form
await $.k8s('production/web-app-pod:log-collector')`tail -n 50 /var/log/app.log`;
```

`container`를 지정하지 않으면 `kubectl exec`는 파드의 기본 컨테이너(첫 번째 컨테이너)를 사용합니다.

## 컨테이너 목록 확인 {#discovering-containers}

Xec 수준의 컨테이너 목록 조회 기능은 없으므로 어댑터를 통해 `kubectl`에 직접 질의하세요:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

async function getContainers(pod: string, namespace: string): Promise<string[]> {
  const { stdout } = await k8s.executeKubectl([
    'get', 'pod', pod,
    '-n', namespace,
    '-o', 'jsonpath={.spec.containers[*].name}',
  ], { throwOnNonZeroExit: true });
  return stdout.trim().split(' ').filter(Boolean);
}
```

## 모든 컨테이너에서 명령어 실행하기 {#running-a-command-in-every-container}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('kubernetes') as KubernetesAdapter;
const { stdout } = await adapter.executeKubectl([
  'get', 'pod', 'multi-container-pod', '-n', 'production',
  '-o', 'jsonpath={.spec.containers[*].name}',
], { throwOnNonZeroExit: true });
const containers = stdout.trim().split(/\s+/).filter(Boolean);

const results = await Promise.all(
  containers.map((container) =>
    $.k8s({ pod: 'multi-container-pod', container, namespace: 'production' })`hostname`.nothrow()
  )
);

containers.forEach((container, i) => {
  console.log(container, results[i]!.ok ? 'ok' : results[i]!.stderr);
});
```

각 컨테이너마다 별도의 `kubectl exec` 프로세스가 실행됩니다. 일괄 처리(batching)는 없으므로 명령어당 컨테이너 하나에 한 개의 하위 프로세스가 생성됩니다.

## 컨테이너 간 파드 네트워크 공유 {#containers-share-the-pods-network}

파드 내의 모든 컨테이너는 하나의 네트워크 네임스페이스를 공유하므로 동일한 IP를 가집니다. 포트 8080에서 수신 대기하는 컨테이너는 같은 파드 내의 다른 모든 컨테이너에서 `localhost:8080`으로 접근할 수 있으며, [포트 포워딩](./port-forwarding.md)은 특정 컨테이너가 아닌 파드를 대상으로 하므로 `portForward`에는 `container` 옵션이 없습니다. 컨테이너 이름을 지정하는 대신 올바른 원격 포트를 선택하여 대상 컨테이너를 지정하세요.

## 관련 문서 {#related}

- TTY, stdin, shell/raw 및 오류 처리에 대해서는 [파드 실행](./pod-execution.md)을 참조하세요. 이 모든 항목은 컨테이너별로 동일하게 적용됩니다.
- [포트 포워딩](./port-forwarding.md)
- [파일 작업](./file-operations.md)
