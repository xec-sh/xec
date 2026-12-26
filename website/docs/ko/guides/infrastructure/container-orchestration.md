---
sidebar_position: 2
title: "컨테이너 오케스트레이션"
description: "Xec를 통해 Docker 서비스와 Kubernetes 워크로드를 관리합니다"
slug: "/ko/docs/guides/infrastructure/container-orchestration"
locale: "ko"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# 컨테이너 오케스트레이션 {#container-orchestration}

## 문제 {#problem}

컨테이너 배포는 아티팩트 선택, 서비스 수명 주기 및 애플리케이션 준비 상태 확인을 결합합니다. Xec는 스크립트가 이러한 작업을 명시적으로 유지하고 결과를 검증할 수 있도록 공유 명령 및 Docker 서비스 API를 제공합니다.

## 사전 요구 사항 {#prerequisites}

- Xec CLI 및 공개 패키지
- Docker 예제를 실행하기 위한 실행 중인 Docker 데몬
- Kubernetes 예제를 실행하기 위한 `kubectl` 및 권한이 부여된 kubeconfig
- 예제와 일치하는 애플리케이션 이미지, 매니페스트 및 상태 확인(health check)

## 해결 방법 {#solution}

### 1단계: Docker 컨테이너 관리 {#step-1-docker-container-management}

공개 유창한(fluent) API로 후보 컨테이너를 선언하세요. 시작하기 전에 고유한 이름과 애플리케이션 상태 확인을 지정하세요. 이 예제는 이미지가 포트 3000에서 HTTP를 제공하고 `fetch`를 지원하는 Node.js를 포함하고 있다고 가정합니다.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

후보가 준비 상태 검사를 통과하고 선언된 트래픽 전환이 성공할 때까지 활성 서비스를 유지하세요. 동일한 수명 주기 인터페이스를 통해 기존 서비스를 검사하거나 제어하려면 `$.docker().container(name)`을 사용하세요.

### 2단계: Docker Compose 워크플로 {#step-2-docker-compose-workflows}

Compose 파일은 서비스 종속성, 볼륨 및 상태 확인을 소유합니다. 빌드, 시작, 명령 실행 및 로그 전반에 걸쳐 일관된 단일 프로젝트 이름을 선택하세요.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

준비 상태 명령은 서비스 자체를 테스트합니다. `compose ps`에 이름이 나타난다고 해서 준비 상태나 배포된 애플리케이션 버전이 증명되지는 않습니다. 블루-그린(blue-green) 배포의 경우, 각 측에 고유한 Compose 프로젝트를 부여하고 후보를 검증한 다음 애플리케이션에 구성된 라우터를 통해 트래픽을 전환하세요.

### 3단계: Kubernetes 배포 {#step-3-kubernetes-deployments}

명시적 컨텍스트와 네임스페이스로 공유 명령 엔진을 통해 클러스터 작업을 실행하세요. `$.k8s()`는 파드 실행, 파일 전송, 로그 및 포트 포워딩을 제공합니다.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Readiness 및 liveness 프로브는 버전 관리되는 매니페스트에 속합니다. 또한 롤아웃은 이전 버전을 폐기하기 전에 애플리케이션의 인수 검사(acceptance checks)를 통과해야 합니다.

### 4단계: 하이브리드 오케스트레이션 {#step-4-hybrid-orchestration}

공유 프로브는 로컬 Docker 및 Kubernetes 대상에서 모두 작동할 수 있습니다. 운영자가 실패한 워크로드를 찾을 수 있도록 결과에 대상 식별 정보를 유지하세요.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

주변 빌드 그래프에는 Xec 작업을 사용하고, 애플리케이션별 활성화 및 롤백에는 배포 훅을 사용하세요. [작업](../../configuration/tasks/overview.md), [배포 작업](../../ops/deploy.md)

### 5단계: 컨테이너 레지스트리 관리 {#step-5-container-registry-management}

표준 입력을 통해 범위가 지정된 레지스트리 자격 증명을 사용하세요. 게시하기 전에 이미지를 검증하고 릴리스 레코드에 다이제스트를 보관하세요.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

활성 및 롤백 참조를 기준으로 레지스트리 보존 정책을 구성하세요. 이미지 폐기는 새 이미지 게시와 별개의 작업입니다.

## 모범 사례 {#best-practices}

- 이미지 버전을 고정하고 레지스트리 다이제스트를 기록하세요.
- 각 워크로드와 함께 리소스 제한 및 준비 상태 검사를 선언하세요.
- 외부 접근이 불필요한 경우 로컬 테스트 포트를 루프백(loopback)에 바인딩하세요.
- Kubernetes 컨텍스트와 네임스페이스를 명시적으로 유지하세요.
- 인수 검사가 완료될 때까지 이전 릴리스를 보존하세요.
- 변경 작업을 재시도하기 전에 명령 실패와 부분 결과를 검사하세요.

## 흔한 함정 {#common-pitfalls}

`unhealthy` 상태 문자열에는 `healthy`라는 텍스트가 포함되어 있습니다. 구조화된 상태 값을 정확하게 비교하거나 유창한 서비스의 `status()` 및 `waitForReady()`를 사용하세요. 애플리케이션 준비 상태를 프로세스 존재 여부와 분리하세요.

## 문제 해결 {#troubleshooting}

### 문제: 컨테이너가 시작되지 않음 {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### 문제: 파드가 Pending 상태로 멈춰 있음 {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### 문제: 이미지 풀 오류 {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

파드 이벤트와 구성된 image-pull secret 참조를 검사하세요. 자격 증명 내용은 진단 출력에서 제외하세요.

### 문제: 서비스 디스커버리 실패 {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## 관련 가이드 {#related-guides}

- [서버 관리](./server-management.md)
- [환경 간 작업](./multi-environment.md)
- [오류 처리](../advanced/error-handling.md)
