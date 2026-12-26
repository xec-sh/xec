---
title: "Kubernetes 어댑터"
description: "kubectl을 통한 Kubernetes 파드 내 명령 실행"
slug: "/ko/docs/core/execution-engine/adapters/k8s-adapter"
locale: "ko"
canonicalId: "core/execution-engine/adapters/k8s-adapter"
canonicalSha256: "e2e97aeb60183e1a"
---

# Kubernetes 어댑터 {#kubernetes-adapter}

Kubernetes 어댑터는 `kubectl`을 기반으로 구축된 포트 포워딩, 로그 조회, 파일 복사 기능과 함께 기존 Kubernetes 파드 내에서 명령을 실행할 수 있게 해줍니다.

## 개요 {#overview}

Kubernetes 어댑터(`packages/core/src/adapters/kubernetes/index.ts`)는 `kubectl`을 호출하여 다음 기능을 제공합니다:

- **파드 명령 실행**(다중 컨테이너 파드의 특정 컨테이너 포함)
- 파드로의 **포트 포워딩**
- **로그 조회 및 스트리밍**
- 파드와의 **파일 복사**(`kubectl cp` 사용)
- **네임스페이스 및 컨텍스트 지정**

파드, Job, ConfigMap, Secret 또는 Namespace 같은 클러스터 리소스를 생성, 패치 또는 삭제하지는 않습니다. 여기의 모든 기능은 이미 존재하는 파드를 대상으로 하며, SSH 어댑터가 연결할 호스트를 직접 프로비저닝하지 않는 것과 마찬가지로 파드를 새로 생성하는 것은 범위 밖입니다.

## 기본 사용법 {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing pod — string shorthand or options object
const pod = $.k8s('production/my-app-7d9f8c6b5-x2vjm');
// same as: $.k8s({ pod: 'my-app-7d9f8c6b5-x2vjm', namespace: 'production' })

const files = await pod`ls -la /app`.text();
console.log(files);

// Execute in a specific container of a multi-container pod
const container = $.k8s({
  pod: 'multi-container-pod',
  container: 'app',
  namespace: 'default'
});

await container`cat /etc/config/app.yaml`;
```

`$.k8s(target)`는 다른 모든 대상이 갖는 것과 동일한 체이닝 API(`.env()`, `.cd()`, `.timeout()`, `.shell()`, `.retry()`, `.with()`, `.pwd()`, `.which()`, `.transfer` 등)를 제공하는 `K8sExecutionContext`를 반환합니다. 따라서 K8s 대상에 대해 작성한 단계는 SSH, Docker 또는 로컬 대상에서와 동일한 방식으로 실행됩니다.

## 파드 구성 {#pod-configuration}

### 기존 파드 다루기 {#working-with-existing-pods}

```typescript
// Connect to a running pod
const existing = $.k8s({
  pod: 'web-server-abc123',
  namespace: 'production'
});

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/app.log`) {
  console.log(line);
}

// A specific container
const sidecar = $.k8s({
  pod: 'app-pod',
  container: 'logging-agent',
  namespace: 'monitoring'
});
```

`KubernetesAdapterOptions`는 `context`(사용할 클러스터 컨텍스트 — 지정하지 않으면 현재 `kubectl config current-context` 값 사용) 및 `kubeconfig`(특정 kubeconfig 파일 경로)도 허용합니다:

```typescript
const staging = $.k8s({
  pod: 'app-pod',
  namespace: 'staging',
  context: 'staging-cluster'
});
```

## 네임스페이스 및 컨텍스트 {#namespace-and-context}

네임스페이스 관리 API(`createNamespace`, `deleteNamespace` 등)는 존재하지 않습니다. 대상의 `namespace`는 지정한 파드를 `kubectl`이 어느 네임스페이스에서 찾을지만 선택합니다:

```typescript
// Default namespace
const defaultNs = $.k8s({ pod: 'my-pod' });

// A specific one
const prodNs = $.k8s({ pod: 'app-pod', namespace: 'production' });
```

### 파드 간 데이터 이동 {#moving-data-between-pods}

네임스페이스 간 전용 복사 메서드는 없습니다. 로컬에서와 마찬가지로 출력을 캡처한 뒤 다음 명령에 보간하세요:

```typescript
const source = $.k8s({ pod: 'source-pod', namespace: 'dev' });
const dest = $.k8s({ pod: 'dest-pod', namespace: 'staging' });

const data = (await source`cat /data/export.json`).stdout;
await dest`cat > /data/import.json <<'XEC_EOF'
${data}
XEC_EOF`;
```

## 포트 포워딩 {#port-forwarding}

포트 포워딩은 `.pod(name)`을 통해 접근하는 **파드**의 메서드입니다. `$.k8s.portForward(...)`는 존재하지 않으며, `k8s`는 네임스페이스가 아니라 메서드이므로 포워딩은 컨텍스트에 직접 노출되지 않습니다:

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('web-service-7d9f8c6b5-x2vjm');

// Forward a fixed local port to a pod port
const forward = await pod.portForward(8080, 80);

// Access the pod locally
const response = await fetch('http://localhost:8080');

// Close forwarding
await forward.close();
```

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'data', context: 'development' }).pod('database-pod');
const forward = await pod.portForwardDynamic(5432);
try {
  await $`psql -h 127.0.0.1 -p ${forward.localPort} -U app -d app -c 'SELECT 1'`;
} finally {
  await forward.close();
}
```

`K8sPortForward`에는 `.localPort`, `.remotePort`, `.isOpen`, `.close()`가 있습니다. 같은 파드에서 여러 포트를 포워딩하려면 포워드를 여러 개 여세요 — 일괄/다중 포트 형식은 제공되지 않습니다.

## 로그 {#logs}

```typescript
const pod = $.k8s({ namespace: 'production' }).pod('app-pod');

// One-shot retrieval
const logs = await pod.logs({ tail: 100, timestamps: true });

// A specific container's logs
const nginxLogs = await pod.logs({ container: 'nginx' });

// The previous instance of a crashed/restarted container
const crashLogs = await pod.logs({ previous: true, container: 'app' });
```

### 로그 스트리밍 {#streaming-logs}

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ namespace: 'production', context: 'production' }).pod('worker-0');
const stream = await pod.follow(line => { process.stdout.write(line); }, {
  container: 'app', tail: 100, timeout: 60_000,
});
try {
  await stream.completion;
} finally {
  await stream.stop();
}
```

### 여러 파드의 로그 {#logs-across-several-pods}

레이블 기반 로그 집계 호출은 없습니다. `kubectl`로 일치하는 파드 목록을 직접 조회한 다음 각 파드의 로그를 읽으세요:

```typescript
const names = (await $`kubectl get pods -n production -l app=web-server -o jsonpath='{.items[*].metadata.name}'`.text())
  .split(/\s+/);

for (const name of names) {
  const logs = await $.k8s({ namespace: 'production' }).pod(name).logs({ tail: 50 });
  console.log(`${name}:\n${logs}`);
}
```

`KubernetesAdapter.getPodFromSelector(selector, namespace?)` 및 `.isPodReady(pod, namespace?)`도 존재하며 단일 파드 버전을 수행합니다(레이블 셀렉터에 대한 첫 번째 일치 항목 및 준비 상태 확인). 이는 `($.getAdapter('kubernetes'))`를 `KubernetesAdapter`로 캐스팅하여 접근할 수 있지만, 파드가 두 개 이상인 경우에는 `kubectl get pods`가 더 간단합니다.

## 파일 작업 {#file-operations}

```typescript
const pod = $.k8s({ namespace: 'default' }).pod('app-pod');

// Copy a file (or a directory — kubectl cp handles both) to the pod
await pod.copyTo('/local/config.yaml', '/app/config.yaml');

// Copy from the pod
await pod.copyFrom('/app/logs/error.log', '/local/logs/error.log');

// With a specific container
await pod.copyTo('/local/nginx.conf', '/etc/nginx/nginx.conf', 'nginx');
```

압축 옵션은 없습니다 — `copyTo`/`copyFrom`은 명령줄에서 동작하는 방식 그대로 `kubectl cp`를 실행합니다. 이들은 파드 네이티브 호출이며, 동일한 `kubectl cp`에 대한 통합된 교차 대상 인터페이스는 대상의 네임스페이스, 컨테이너 및 클러스터 컨텍스트를 전달하는 `$.k8s(pod).transfer.upload(local, remote)` 및 `.download(remote, local)`을 통해 제공됩니다. 단, `$.transfer.copy()`의 URL 문법에는 Kubernetes 경로가 없으며 로컬/SSH/Docker 경로만 처리합니다.

## 다중 컨테이너 파드 {#multi-container-pods}

Istio 같은 서비스 메시 프록시나 로깅 에이전트처럼 같은 파드에서 메인 컨테이너와 함께 실행되는 사이드카 컨테이너도 다른 컨테이너와 같은 방식으로 접근합니다: 이름을 명시적으로 지정하세요.

```typescript
// The main container
const app = $.k8s({ pod: 'app-pod', container: 'app', namespace: 'default' });
await app`npm run migrate`;

// A sidecar
const proxy = $.k8s({ pod: 'app-pod', container: 'istio-proxy', namespace: 'default' });
await proxy`curl -s localhost:15000/clusters`;
```

"이 파드의 컨테이너 나열" 전용 호출은 없습니다 — `kubectl get pod`에서 직접 읽으세요: `` await $`kubectl get pod app-pod -n default -o jsonpath='{.spec.containers[*].name}'` ``.

## 오류 처리 {#error-handling}

실패 시 `KubernetesError` 또는 `CommandError`가 발생하며, 둘 다 특정 오류 코드 대신 분기할 수 있는 `kind`를 가진 `ExecutionError`를 확장합니다:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const pod = $.k8s({ pod: 'app-pod', namespace: 'default' });

try {
  await pod`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Pod or container does not exist');
    } else if (error.kind === 'connection-refused' || error.kind === 'connection-lost') {
      console.error('Cluster unreachable — check kubeconfig and context');
    }
  }
}
```

## 구현 세부 정보 {#implementation-details}

Kubernetes 어댑터는 다음 파일에 구현되어 있습니다:
- `packages/core/src/adapters/kubernetes/index.ts` — 메인 어댑터, `kubectl` 호출, 포트 포워딩, 로그 스트리밍, 파일 복사
- `packages/core/src/adapters/kubernetes/kubernetes-api.ts` — 이 페이지 전반에 표시된 유창한 API 표면인 `K8sExecutionContext`/`K8sPod`
- `packages/core/src/adapters/kubernetes/kubernetes-utils.ts` — 대상 파싱 및 헬퍼

## 참고 자료 {#see-also}

- [SSH 어댑터](/ko/docs/core/execution-engine/adapters/ssh-adapter)
- [Docker 어댑터](/ko/docs/core/execution-engine/adapters/docker-adapter)
- [스트리밍](/ko/docs/core/execution-engine/features/streaming)
