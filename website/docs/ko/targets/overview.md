---
sidebar_position: 1
title: "대상 개요"
description: "로컬 셸, SSH 호스트, Docker 컨테이너 및 Kubernetes 파드를 아우르는 하나의 실행 API"
slug: "/ko/docs/targets/overview"
locale: "ko"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# 대상 개요 {#targets-overview}

대상(target)은 명령이 실행되는 곳입니다. Xec은 로컬 머신, SSH 호스트, Docker 컨테이너, Kubernetes 파드의 네 가지를 기본 제공합니다. 네 가지 모두 동일한 템플릿 리터럴 API 뒤에 자리 잡고 있으므로, 명령이 실행되는 위치가 바뀌더라도 명령을 실행하는 코드는 바뀌지 않습니다.

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

각 대상은 `@xec-sh/core`의 어댑터로 구현됩니다. 어댑터는 지연 로드(lazily loaded)되므로 Kubernetes를 전혀 사용하지 않는 스크립트는 Kubernetes 어댑터 비용을 지불하지 않습니다.

## 네 가지 대상 {#the-four-targets}

### [로컬](./local/overview.md) {#local}

기본값입니다. Node, Bun 및 Deno에서 공유 `node:child_process` API를 통해 스크립트를 실행 중인 머신에서 명령을 실행하며, 별도 구성이 필요하지 않습니다. 이 섹션에서는 로컬 실행의 [셸 선택](./local/shell-config.md)과 [문제 해결](./local/troubleshooting.md)을 다룹니다.

### [SSH](./ssh/overview.md) {#ssh}

`@xec-sh/ssh`가 소유한 풀링된 연결을 통해 원격 호스트에서 명령을 실행합니다. 이 섹션에서는 [연결 구성](./ssh/connection-config.md), [인증](./ssh/authentication.md), [sudo 및 보안](./ssh/sudo-security.md), [터널링](./ssh/tunneling.md), 그리고 여러 호스트에 걸친 [배치 작업](./ssh/batch-operations.md)을 다룹니다.

### [Docker](./docker/overview.md) {#docker}

로컬 `docker` CLI를 호출하여 컨테이너 내부에서 명령을 실행합니다 — 실행 중인 컨테이너에 `exec`하거나 이미지로부터 일회성 `run`을 수행합니다. 이 섹션에서는 [컨테이너 생명주기 API](./docker/container-lifecycle.md), [Compose 통합](./docker/compose-integration.md), [볼륨](./docker/volume-management.md) 및 [네트워킹](./docker/networking.md)을 다룹니다.

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

네임스페이스, 컨테이너 및 kubeconfig 컨텍스트를 지정하여 `kubectl exec`를 통해 파드 내부에서 명령을 실행합니다. 이 섹션에서는 [파드 실행](./kubernetes/pod-execution.md), [멀티 컨테이너 파드](./kubernetes/multi-container.md), [포트 포워딩](./kubernetes/port-forwarding.md), [로그 스트리밍](./kubernetes/log-streaming.md) 및 [파일 작업](./kubernetes/file-operations.md)을 다룹니다.

## 대상 간에 동일하게 유지되는 항목 {#what-stays-the-same-across-targets}

모든 대상은 동일한 `ExecutionResult`(`stdout`, `stderr`, `exitCode`, `ok`)를 반환하며, 옵트아웃하지 않는 한 실패 시 동일한 방식으로 예외를 던집니다:

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

모든 대상 컨텍스트는 명령이 실행되기 전에 동일한 체인 가능 구성을 허용합니다:

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

템플릿에 보간된 값은 모든 어댑터에서 대상의 셸에 맞게 이스케이프됩니다. `$.transfer.copy`는 로컬, SSH 및 Docker 대상 간에 파일을 이동합니다(Kubernetes에는 `kubectl cp`를 기반으로 구축된 자체 [파일 작업](./kubernetes/file-operations.md)이 있습니다). 인터페이스가 균일하므로 엔진을 인자로 받는 함수는 네 가지 대상 중 어느 것에 대해서도 수정 없이 실행됩니다 — [여러 환경에서 작업하기](../guides/infrastructure/multi-environment.md)에서는 바로 이 특성을 바탕으로 멀티 호스트 롤아웃, 재시도 및 크로스 대상 파이프라인을 다룹니다.

## CLI에서의 대상 {#targets-in-the-cli}

스크립트는 위와 같이 코드에서 대상을 선택합니다. CLI는 연결 세부 정보가 담긴 `.xec/config.yaml`에서 대상을 선택합니다:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

[대상 구성](../configuration/targets/overview.md) 문서에서 모든 대상 유형의 전체 YAML 스키마를 확인할 수 있습니다.
