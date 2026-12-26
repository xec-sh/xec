---
title: "Kubernetes 대상"
description: "클러스터 실행을 위한 Kubernetes 파드 대상 구성"
slug: "/ko/docs/configuration/targets/kubernetes-targets"
locale: "ko"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Kubernetes 대상 {#kubernetes-targets}

Kubernetes 대상은 `kubectl exec`를 통해 파드 내부에서 명령을 실행합니다. `.xec/config.yaml`의 `targets.pods` 아래에 선언하고 `pods.<name>`으로 참조하세요.

## 기본 구성 {#basic-configuration}

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: api-server-7d9c5b4f8-x2n4l
      container: app
```

```bash
xec in pods.api "ps aux"
```

`kubectl`이 설치되어 있고 클러스터에 대해 인증되어 있어야 합니다.

## 레퍼런스 {#reference}

CLI가 Kubernetes 어댑터로 전달하는 필드입니다:

```yaml
targets:
  pods:
    example:
      # Pod identification
      pod: api-server-abc123        # pod name, or a label selector: "-l app=api"
      namespace: production          # default: "default"
      container: app                 # container within the pod (default: first)

      # Cluster selection
      context: prod-cluster          # kubectl context; default: current-context
      kubeconfig: ~/.kube/prod       # kubeconfig file; default: ambient

      # Exec behaviour
      tty: true                      # allocate a TTY
      stdin: true                    # keep stdin open
      execFlags: ["--request-timeout=30s"]  # extra flags passed to kubectl exec

      # Environment for every command on this target
      env:
        DEPLOY_ENV: production
```

`-l`로 시작하는 `pod` 값은 exec 호출이 실행되기 전에 레이블 셀렉터와 일치하는 첫 번째 파드로 해석됩니다:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

파드 항목 아래의 다른 키(`selector`, `timeout`, `shell`, 대상별 버퍼 제한)는 파서에서 허용되지만 연결에는 전달되지 않습니다.

## 클러스터를 명시적으로 지정하기 {#naming-a-cluster-explicitly}

`context`가 없으면 대상은 현재 `kubectl config current-context`가 가리키는 클러스터에 속하게 되어, `production`이라고 적힌 대상이 조용히 스테이징 환경에서 실행될 수 있습니다. 프로덕션 대상에는 클러스터 이름을 명시해야 합니다:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## 환경 변수 {#environment-variables}

`env`는 해당 대상에서 실행되는 모든 명령에 적용됩니다:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## 예제 {#examples}

### 데이터베이스 마이그레이션 {#database-migration}

```yaml
targets:
  pods:
    db-migrate:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
      container: app
```

```bash
xec in pods.db-migrate "npm run migrate"
```

### 특정 파드 디버깅 {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## 문제 해결 {#troubleshooting}

```bash
# Test the target
xec in pods.api "echo ok"

# Verbose output
xec --verbose in pods.api "echo ok"

# Show the resolved target configuration
xec config get targets.pods.api

# Check what kubectl itself sees
kubectl --context prod-cluster -n production get pods
```

자주 발생하는 오류:

- **파드를 찾을 수 없음** — 파드 이름이 오래되었거나(파드는 배포할 때마다 교체됨) 셀렉터와 일치하는 항목이 없습니다. 리터럴 파드 이름보다 `-l` 셀렉터를 사용하는 것이 좋습니다.
- **잘못된 클러스터** — `context`가 설정되지 않았고 `current-context`가 다른 곳을 가리키고 있습니다.
- **컨테이너를 찾을 수 없음** — 파드에 여러 컨테이너가 있는데 `container:`가 그중 어느 것과도 일치하지 않습니다. `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`으로 목록을 확인하세요.

## 다음 단계 {#next-steps}

- [SSH 대상](./ssh-targets.md) - 원격 호스트 구성
- [Docker 대상](./docker-targets.md) - 컨테이너 구성

## 참고 항목 {#see-also}

- [Kubernetes 실행](../../targets/kubernetes/overview.md) - Kubernetes 어댑터 및 파드 API
- [in 명령](../../commands/built-in/in.md) - 파드에서 명령 실행
- [forward 명령](../../commands/built-in/forward.md) - 포트 포워딩
- [logs 명령](../../commands/built-in/logs.md) - 로그 스트리밍
