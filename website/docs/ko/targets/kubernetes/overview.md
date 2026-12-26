---
sidebar_position: 1
title: "Kubernetes 대상 개요"
description: "파드/네임스페이스/컨테이너 지정 및 다중 클러스터 컨텍스트를 지원하는 kubectl exec 기반 Kubernetes 파드 내부 명령 실행"
slug: "/ko/docs/targets/kubernetes/overview"
locale: "ko"
canonicalId: "targets/kubernetes/overview"
canonicalSha256: "7c3f7ed6c488b883"
---

# Kubernetes 대상 개요 {#kubernetes-target-overview}

## 개요 {#overview}

Kubernetes 대상은 `kubectl exec`를 호출하여 파드 내부에서 명령을 실행합니다. Xec은 Kubernetes API와 직접 통신하지 않으며, 터미널에서 사용하는 것과 동일한 방식으로 `kubectl` 바이너리를 구동합니다. 어댑터는 `packages/core/src/adapters/kubernetes/`에 있습니다.

## 사전 요구 사항 {#prerequisites}

```bash
kubectl version --client
kubectl cluster-info
kubectl config current-context
```

어댑터는 일반적인 설치 위치(Homebrew, Docker Desktop, 표준 Linux 경로)에서 `kubectl`을 찾고, 없으면 `PATH`의 `kubectl`로 폴백합니다. 다른 위치에 설치되어 있다면 `kubectlPath`를 명시적으로 설정하세요.

## 기본 실행 {#basic-execution}

```typescript
import { $ } from '@xec-sh/core';

// Shorthand: [namespace/]pod[:container]
await $.k8s('api-pod')`ls -la /app`;
await $.k8s('prod/api-7d9f')`hostname`;
await $.k8s('prod/api-7d9f:sidecar')`ps aux`;

// Object form — the only form that accepts every option
await $.k8s({ pod: 'api-pod', namespace: 'production', container: 'app' })`npm test`;
```

`$.k8s(target)`는 단축 문자열 또는 옵션 객체 중 정확히 하나의 인수만 받으며, 두 가지를 결합할 수 없습니다. 이후에 체이닝할 수 있는 `.container(...)` 메서드는 없으므로 초기 호출이나 단축 문자열의 `:container` 접미사에서 설정하세요.

## 체이닝 {#chaining}

`$.k8s(...)`는 무언가를 실행하기 전에 세분화할 수 있는 컨텍스트를 반환합니다:

```typescript
const app = $.k8s({ pod: 'api-pod' })
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000)                              // milliseconds; duration strings such as '30s' also work
  .retry({ maxRetries: 3, initialDelay: 1000 });

await app`npm test`;
```

각 호출은 현재 컨텍스트를 변경하지 않고 새 컨텍스트를 반환하므로 다른 어댑터와 동일하게 조합됩니다. `.env(...)`는 이미 설정된 값과 병합되며, 나머지는 기존 값을 대체합니다.

## 파드 API {#the-pod-api}

`.pod(name)`은 컨텍스트에 이미 설정된 네임스페이스 내 단일 파드에 바인딩된 핸들을 반환하며, 단순 exec 이상의 기능을 제공합니다:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');

await pod.exec`hostname`;                // through a shell, interpolated values quoted
await pod.raw`echo "no escaping here"`;  // values interpolated literally

await pod.logs({ tail: 100 });
await pod.portForward(8080, 80);
await pod.copyTo('./config.json', '/app/config.json');
```

`pod.exec`와 `pod.raw`는 모두 일반 Xec 명령과 동일한 `ProcessPromise`를 반환하므로 `.nothrow()`, `.timeout()`, `for await` 줄 반복, `.pipe()`가 모두 작동합니다. 컨테이너 선택은 [파드 실행](./pod-execution.md) 및 [다중 컨테이너 파드](./multi-container.md)를, 각 기능의 상세 내용은 [로그 스트리밍](./log-streaming.md), [포트 포워딩](./port-forwarding.md) 및 [파일 작업](./file-operations.md)을 참조하세요.

## 클러스터 및 컨텍스트 {#cluster-and-context}

모든 호출은 자체 클러스터를 지정할 수 있습니다:

```typescript
await $.k8s({ pod: 'api', context: 'production-cluster', kubeconfig: '/etc/kubernetes/production.yaml' })`whoami`;
```

`context`가 없으면 대상은 실행 중인 머신에서 현재 `kubectl config current-context`가 가리키는 클러스터를 대상으로 실행됩니다. 운영자의 로컬 `kubectl` 상태와 무관하게 특정 클러스터에 실행되어야 하는 작업이라면 명시적으로 설정하세요.

매번 반복하는 대신 모든 `$.k8s(...)` 호출에 기본값을 설정하려면 미리 한 번 어댑터를 구성하세요:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    kubernetes: {
      context: 'production-cluster',
      kubeconfig: '/etc/kubernetes/production.yaml',
      namespace: 'production',
      kubectlPath: '/usr/local/bin/kubectl',
      kubectlTimeout: 30000,
    },
  },
});
```

개별 `$.k8s(...)` 호출에 전달된 대상별 값은 이러한 기본값을 재정의합니다.

## 저수준 어댑터 접근 {#low-level-adapter-access}

파드 API가 다루지 않는 작업(파드 준비 상태 확인, 레이블 셀렉터 해석, 임의의 `kubectl` 실행)의 경우 어댑터에 직접 접근하세요:

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

await k8s.isPodReady('api-pod', 'production');
const pod = await k8s.getPodFromSelector('app=web', 'production');
const { stdout } = await k8s.executeKubectl(['get', 'pods', '-o', 'name'], {
  context: 'production-cluster', throwOnNonZeroExit: true,
  timeout: 10_000, maxBuffer: 1024 * 1024,
});
```

`new KubernetesAdapter(config)`는 위 `configure()`와 동일한 구성 형태를 받아 엔진 외부에 독립형 인스턴스를 생성합니다. `$`에 의해 관리되지 않으므로 사용이 끝나면 자체 `.dispose()`를 호출해야 합니다.

## 오류 처리 {#error-handling}

`executeKubectl`은 기본적으로 일반적인 0이 아닌 종료에 대해 `{ stdout, stderr, exitCode }`를 반환합니다. 이를 거부(reject)하려면 `throwOnNonZeroExit: true`를 전달하세요. 스폰 실패, 출력 제한 초과, 타임아웃 또는 취소는 여전히 거부되며, 빈 성공 결과로 변환되지 않습니다. 타임아웃 및 취소는 소유한 프로세스 정리가 완료될 때까지 대기합니다.

거부된 `kubectl` 종료는 `code: 'KUBERNETES_ERROR'`를 가진 `ExecutionError`를 사용하며, stdout/stderr는 오류 객체 직접 속성이 아니라 `.details`에 위치합니다:

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s('worker-pod')`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    console.error(error.code, error.details?.stderr);
  }
}

// Or without throwing
const result = await $.k8s('worker-pod')`risky-operation`.nothrow();
if (!result.ok) {
  console.error(result.exitCode, result.stderr);
}
```

## 관련 항목 {#related}

- [파드 실행](./pod-execution.md)
- [다중 컨테이너 파드](./multi-container.md)
- [포트 포워딩](./port-forwarding.md)
- [로그 스트리밍](./log-streaming.md)
- [파일 작업](./file-operations.md)
- [`.xec/config.yaml`의 Kubernetes 대상](../../configuration/targets/kubernetes-targets.md)
- [`xec in` — CLI 파드 실행](../../commands/built-in/in.md)
