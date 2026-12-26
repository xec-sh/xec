---
sidebar_position: 5
title: "로그 스트리밍"
description: "제한된 버퍼링과 명시적 완료를 통해 Kubernetes 로그 조회 또는 실시간 추적"
slug: "/ko/docs/targets/kubernetes/log-streaming"
locale: "ko"
canonicalId: "targets/kubernetes/log-streaming"
canonicalSha256: "fea44fe0cdf39fbd"
---

# 로그 스트리밍 {#log-streaming}

파드 핸들은 `$.k8s(...)`에서 선택된 네임스페이스, 컨텍스트 및 kubeconfig를 사용하여 `kubectl logs`를 실행합니다. 일회성 조회는 텍스트를 반환하며, 스트리밍은 관찰 가능한 완료 상태와 대기 가능한 종료(shutdown)를 갖춘 핸들을 노출합니다.

## 정적 조회 {#static-retrieval}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const logs = await pod.logs({ tail: 100, timestamps: true });
console.log(logs);

// Requires an actual previous container instance.
const previous = await pod.logs({ previous: true, tail: 200 });
```

`pod.logs()`는 실시간 추적(follow)을 하지 않습니다. `kubectl`이 0이 아닌 종료 코드로 끝나면 `code: 'KUBERNETES_ERROR'`를 가진 `ExecutionError`로 거부됩니다.

## 실시간 스트리밍 {#real-time-streaming}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.streamLogs(
  line => process.stdout.write(line),
  { follow: true, tail: 10, maxBuffer: 1024 * 1024 }
);

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

콜백은 원래의 개행 문자를 포함하여 완전한 줄을 수신합니다. 빈 줄, 공백 및 네이티브 청크 간에 분할된 UTF-8 문자는 그대로 보존됩니다. 개행으로 끝나지 않은 마지막 줄은 개행을 추가하지 않고 한 번만 전달됩니다. 트리밍이나 서식 지정은 호출자의 선택입니다.

`stream.completion`은 자식 프로세스와 해당 출력이 모두 완료된 후 확정(settle)됩니다. 실패한 종료, 콜백 오류, 취소, 데드라인 초과 또는 버퍼 제한 초과 시 거부됩니다. `await stream.stop()`은 종료를 요청하고 동일한 `completion`을 기다리며, 반복 호출은 같은 결과를 공유합니다. 의도적인 중지는 `kubectl` 오류를 임의로 만들어내지 않지만, 이미 관찰된 실패는 실패로 유지됩니다.

`follow()`는 `follow: true`를 활성화하며, 옵션에서 `follow`와 `previous`를 제외합니다:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const stream = await pod.follow(line => process.stdout.write(line), {
  tail: 20, timestamps: true,
});

// When the owning operation is finished:
await stream.stop();
```

## 데드라인 및 취소 {#deadlines-and-cancellation}

실시간 추적(follow) 스트림에는 기본적으로 데드라인이 없습니다. `timeout`은 밀리초 단위이며, `0`은 비활성화합니다. 비추적(non-follow) 스트림은 어댑터에 구성된 데드라인을 사용합니다. `maxBuffer`는 전체 스트림을 보관하는 대신 각 로그 줄과 캡처된 stderr의 크기를 제한합니다. 제한 또는 데드라인에 도달하면 `completion`이 거부되기 전에 소유한 `kubectl` 프로세스를 중지합니다.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const cancellation = new AbortController();
const stream = await pod.follow(line => process.stdout.write(line), {
  signal: cancellation.signal,
  timeout: 60_000,
  maxBuffer: 1024 * 1024,
});

try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

이 API를 임베드할 때는 소유 작업의 `AbortSignal`을 전달하세요. Xec CLI 스크립트에서는 `getExecutionSignal()`이 명령의 협력적 취소 범위를 노출하므로, 경쟁하는 프로세스 시그널 핸들러를 별도로 설치하지 마세요.

## 컨테이너별 스트리밍 {#container-specific-streaming}

```typescript
const multiPod = $.k8s({ namespace: 'production' }).pod('multi-container-pod');
const stream = await multiPod.follow(line => process.stdout.write(line), {
  container: 'nginx', tail: 50,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## 저수준 어댑터 형식 {#low-level-adapter-form}

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;
const stream = await k8s.streamLogs('web-server-pod', line => process.stdout.write(line), {
  namespace: 'production', context: 'production-cluster',
  follow: true, timestamps: true,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

## 다중 파드 {#multiple-pods}

내장된 집계 기능은 없습니다. 각 스트림을 직접 소유하고, 완료 핸들러를 연결한 뒤, 모든 종료를 기다리세요. `finally` 블록은 앞선 스트림이 열린 후 나중 스트림이 시작에 실패하는 경우도 처리합니다.

```typescript
import type { K8sLogStream } from '@xec-sh/core';

async function streamAll(pods: string[], namespace: string, signal: AbortSignal) {
  const streams: K8sLogStream[] = [];
  try {
    for (const name of pods) {
      streams.push(await $.k8s({ namespace }).pod(name).follow(
        line => process.stdout.write(`[${name}] ${line}`), { signal, tail: 50 },
      ));
    }
    await Promise.all(streams.map(stream => stream.completion));
  } finally {
    await Promise.allSettled(streams.map(stream => stream.stop()));
  }
}
```

## 모범 사례 {#best-practices}

- 실시간 추적을 시작하기 전에 전달되는 초기 기록을 제한하려면 `tail`에 상한을 두세요.
- `completion`을 관찰하세요. 핸들을 받았다고 해서 스트림이 계속 정상 상태로 유지된다는 보장은 없습니다.
- 작업이 소유한 리소스를 해제하기 전에 `await stop()`을 호출하세요.
- `previous: true`는 실제 이전 컨테이너 인스턴스가 있어야 하며, 폴백은 없습니다.
