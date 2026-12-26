---
title: "Docker 대상"
description: "컨테이너화된 실행을 위한 Docker 컨테이너 대상 설정"
slug: "/ko/docs/configuration/targets/docker-targets"
locale: "ko"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Docker 대상 {#docker-targets}

Docker 대상은 컨테이너 내부에서 명령어를 실행합니다. `.xec/config.yaml`의 `targets.containers` 아래에 선언하고 `containers.<name>`으로 참조하세요.

대상은 기존 컨테이너(`container:`) 또는 이미지(`image:`) 중 하나를 지정합니다. 두 방식은 서로 다르게 동작합니다.

## 기존 컨테이너 {#existing-container}

`container:`를 사용하면 모든 명령어가 실행 중인 해당 컨테이너 내부에서 `docker exec`로 실행됩니다:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

컨테이너는 이미 실행 중이어야 하며, Xec가 컨테이너를 시작하지는 않습니다.

## 임시 컨테이너 {#ephemeral-container}

`image:`를 사용하면 모든 명령어가 해당 이미지의 새 컨테이너에서 실행되며, 명령어가 종료된 후 컨테이너가 제거됩니다:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

연속된 두 명령어는 서로 다른 두 컨테이너에서 실행되므로 상태가 명령어 간에 유지되지 않습니다. 상태를 유지해야 하는 경우에는 `container:`를 사용하세요.

## 참조 {#reference}

CLI가 Docker 어댑터로 전달하는 필드입니다:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

`container`와 `image`가 모두 설정되어 있으면 `image`가 우선하며 명령어는 새 컨테이너에서 실행됩니다.

컨테이너 항목 아래의 다른 키(`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, 리소스 제한)는 파서에서 허용되지만 연결에는 전달되지 않습니다. 컨테이너 생성, 시작, 네트워킹, 포트 게시와 같은 컨테이너 수명 주기 관리는 대상 YAML이 아니라 스크립트의 [Docker fluent API](../../targets/docker/overview.md) 또는 [docker 명령어](../../commands/built-in/docker.md)의 영역입니다.

## 환경 변수 {#environment-variables}

`env`는 해당 대상에서 실행되는 모든 명령어에 적용됩니다:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## 예제 {#examples}

### 데이터베이스 컨테이너 대상 테스트 {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### 재현 가능한 빌드 환경 {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## 문제 해결 {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

자주 발생하는 오류:

- **No such container** — `container:` 이름이 실행 중인 컨테이너와 일치하지 않습니다. `docker ps`를 확인하세요.
- **Image pull failures** — `image:`를 로컬에서 사용할 수 없으며 풀(pull)할 수 없습니다. 먼저 이미지를 풀하세요.
- **Permission denied on mounted files** — 컨테이너 사용자가 마운트된 경로의 소유자가 아닙니다. 호스트 UID와 일치하도록 `user:`를 설정하세요.

## 다음 단계 {#next-steps}

- [Kubernetes 대상](./kubernetes-targets.md) - 파드 설정
- [SSH 대상](./ssh-targets.md) - 원격 호스트 설정

## 참고 자료 {#see-also}

- [Docker 실행](../../targets/docker/overview.md) - Docker 어댑터 및 fluent API
- [in 명령어](../../commands/built-in/in.md) - 컨테이너에서 명령어 실행
- [docker 명령어](../../commands/built-in/docker.md) - 컨테이너, 이미지, 네트워크 관리
