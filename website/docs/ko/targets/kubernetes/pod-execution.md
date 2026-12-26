---
sidebar_position: 2
title: "Pod 실행"
description: "Xec를 사용하여 Kubernetes Pod 내부에서 명령 실행하기"
slug: "/ko/docs/targets/kubernetes/pod-execution"
locale: "ko"
canonicalId: "targets/kubernetes/pod-execution"
canonicalSha256: "7fe9f32da19637d7"
---

# Pod 실행 {#pod-execution}

Pod 내부에서의 명령 실행은 `kubectl exec`를 통해 이루어집니다. 이 페이지에서는 해당 호출을 구성하는 옵션인 Pod 선택, TTY/stdin, 셸 vs. raw 실행, 환경 변수 및 작업 디렉터리, 타임아웃, 오류 처리를 다룹니다. `$.k8s(...)`의 기본 사항은 [Kubernetes 대상 개요](./overview.md)를, 특정 컨테이너를 대상으로 지정하는 방법은 [멀티 컨테이너 Pod](./multi-container.md)를 참조하세요.

## 직접 Pod 실행 {#direct-pod-execution}

```typescript
import { $ } from '@xec-sh/core';

const processes = await $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production',
})`ps aux`.text();

console.log(processes);
```

## Pod 인스턴스 사용 {#using-a-pod-instance}

동일한 Pod에 대해 여러 명령을 실행할 때는 핸들을 한 번 가져와 사용하세요.

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('my-app-pod');

const hostname = await pod.exec`hostname`.text();
const processes = await pod.exec`ps aux | grep node`;

console.log(`Pod: ${hostname}`);
```

## 레이블로 Pod 선택 {#pod-selection-by-label}

`-l`로 시작하는 `pod` 값은 exec 호출이 실행되기 전에 일치하는 Pod 이름으로 해석됩니다. 어댑터는 셀렉터 자체로 exec하는 것이 아니라 셀렉터가 일치하는 첫 번째 Pod를 찾아 그 안으로 exec합니다.

```typescript
await $.k8s({
  pod: '-l app=web,env=production',
  namespace: 'production',
})`systemctl status nginx`;
```

Pod 이름에는 glob이나 정규식 매칭이 지원되지 않으며, `-l` 접두사가 없는 `pod` 값은 리터럴 Pod 이름으로 사용됩니다.

## TTY 및 Stdin {#tty-and-stdin}

```typescript
// Full interactive TTY (implies stdin)
await $.k8s({ pod: 'debug-pod', tty: true })`top -b -n 1`;

// Explicitly disable stdin (no -i passed to kubectl)
await $.k8s({ pod: 'worker-pod', stdin: false })`batch-process --config /app/config.json`;
```

`stdin`이 명시적으로 `false`가 아닌 한 `kubectl exec`에는 기본적으로 `-i`가 전달됩니다. 즉, 일반 명령도 이미 stdin이 연결된 상태로 실행됩니다. `tty: true`는 `-t`를 추가하며 `stdin` 옵션과 무관하게 항상 `-i`를 암시합니다.

## 사용자 지정 kubectl 플래그 {#custom-kubectl-flags}

`execFlags`는 `kubectl exec` 호출에 원시(raw) 인수를 추가합니다.

```typescript
await $.k8s({
  pod: 'my-pod',
  execFlags: ['--request-timeout=30s'],
})`long-running-command`;
```

## 셸 vs. Raw 실행 {#shell-vs-raw-execution}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
// Through a shell — interpolated values are quoted for it
await pod.exec`ps aux | grep node | wc -l`;
await pod.exec`echo $HOME`;                 // shell expands this

const userInput = 'x; rm -rf /tmp/*';
await pod.exec`echo ${userInput}`;          // safe: shell-escaped, printed literally
await pod.raw`echo ${userInput}`;           // unsafe: spliced into the command as-is
```

두 방식 모두 Pod 내부의 셸을 통해 실행되므로(파이프, `&&`, 리디렉션이 양쪽 모두에서 작동함) 차이점은 보간된 `${}` 값을 먼저 이스케이프하는지 여부뿐입니다. `exec`가 기본값이며 신뢰할 수 없는 값에 대해 안전하고, `raw`는 이미 신뢰하는 값이나 셸 문법으로 의도된 값에만 사용하세요.

## 환경 변수 및 작업 디렉터리 {#environment-and-working-directory}

`namespace`와 `container`는 `$.k8s(...)` 또는 단축 호출 시점에 한 번 설정되며 체이닝으로 변경할 수 없습니다. 반면 `env`와 `cwd`는 체이닝으로 변경할 수 있습니다.

```typescript
const configured = $.k8s({ pod: 'my-pod' })
  .env({ DATABASE_URL: 'postgres://localhost:5432/mydb' })
  .cd('/app');

await configured`echo "DB: $DATABASE_URL" && pwd`;
```

둘 다 셸 프렐류드(`cd ... && export ... && <command>`) 형태로 Pod에 전달되므로, Xec를 실행하는 머신이 아니라 Pod 내부에서 실행됩니다.

## 타임아웃 및 재시도 {#timeouts-and-retries}

```typescript
const longRunning = $.k8s({ pod: 'batch-processor' }).timeout(300_000); // ms
await longRunning`large-batch-job --input /data/large-file.csv`;

const resilient = $.k8s({ pod: 'api-pod' }).retry({
  maxRetries: 3,
  initialDelay: 1000,
});
await resilient`curl -f http://external-api/data`;
```

## 출력 스트리밍 {#streaming-output}

`ProcessPromise`는 Kubernetes를 포함하여 장시간 실행되는 모든 명령에 대해 비동기 줄 단위 반복(async line iteration)을 지원합니다.

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-server');
const tail = pod.exec`tail -f /var/log/app.log`;

for await (const line of tail) {
  if (line.includes('ERROR')) console.error(line);
}
```

중단하려면 루프에서 빠져나온 뒤 `tail.kill()`을 호출하세요. 임의의 스트리밍 명령이 아닌 Pod 로그 자체를 보려면 `pod.streamLogs()` / `pod.follow()`를 사용하는 것이 좋습니다. 자세한 내용은 [로그 스트리밍](./log-streaming.md)을 참조하세요.

## 오류 처리 {#error-handling}

```typescript
import { ExecutionError } from '@xec-sh/core';

try {
  await $.k8s({ pod: 'worker-pod' })`failing-command`;
} catch (error) {
  if (error instanceof ExecutionError && error.code === 'KUBERNETES_ERROR') {
    console.log('kubectl failed:', error.message);
    console.log('stderr:', error.details?.stderr);
  }
}
```

오류를 throw하는 대신 결과 객체를 받으려면 `.nothrow()`를 사용하세요.

```typescript
const result = await $.k8s({ pod: 'test-pod' })`risky-operation`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed with code:', result.exitCode);
  console.log('Error:', result.stderr);
}
```

## Pod 준비 상태 확인 {#checking-pod-readiness}

`isPodReady`와 `getPodFromSelector`는 Pod 컨텍스트가 아니라 어댑터에 위치하므로 `$.getAdapter('kubernetes')`를 통해 접근해야 합니다.

```typescript
import { KubernetesAdapter } from '@xec-sh/core';

const k8s = $.getAdapter('kubernetes') as KubernetesAdapter;

if (await k8s.isPodReady('my-pod', 'default')) {
  await $.k8s({ pod: 'my-pod' })`echo ready`;
}
```
