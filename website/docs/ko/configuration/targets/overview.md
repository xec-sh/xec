---
title: "대상 개요"
description: "Xec의 실행 대상을 이해합니다"
slug: "/ko/docs/configuration/targets/overview"
locale: "ko"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# 대상 개요 {#targets-overview}

대상(target)은 명령이 실행될 위치를 정의합니다. 대상은 `.xec/config.yaml`에 한 번 선언한 뒤 명령줄, 작업(task), 스크립트에서 이름으로 참조합니다.

## 대상 유형 {#target-types}

Xec는 네 가지 대상 유형을 지원합니다:

### 1. 로컬 {#1-local}

Xec가 실행되는 머신입니다. 별도 구성 없이 `local`로 항상 사용할 수 있습니다:

```bash
xec in local "make build"
```

### 2. SSH 호스트 {#2-ssh-hosts}

원격 서버로, `targets.hosts` 아래에 선언합니다:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker 컨테이너 {#3-docker-containers}

컨테이너로, `targets.containers` 아래에 선언합니다. 기존 컨테이너를 사용하거나 명령마다 새 컨테이너를 실행할 수 있습니다:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Kubernetes 파드 {#4-kubernetes-pods}

파드로, `targets.pods` 아래에 선언합니다:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## 대상 해석 {#target-resolution}

대상은 점(.) 표기법으로 참조합니다:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

패턴을 사용하면 여러 대상을 한 번에 선택할 수 있으며, 와일드카드와 중괄호 확장(brace expansion)이 모두 동작합니다:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## 기본값 {#defaults}

`targets.defaults`는 모든 대상이 상속하는 값을 설정하며, 유형별 블록은 해당 유형에만 적용됩니다. 개별 대상은 두 설정을 모두 재정의할 수 있습니다:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## 환경 변수 {#environment-variables}

모든 대상 유형은 `env`를 지원하며, 해당 대상에서 실행되는 각 명령에 적용됩니다:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## 작업에서 여러 대상 사용 {#multiple-targets-in-tasks}

작업 단계(step)는 여러 대상에 걸쳐 실행될 수 있습니다:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

[다단계 작업](../tasks/multi-step-tasks.md)을 참조하세요.

## 연결 동작 {#connection-behaviour}

SSH 연결은 자동으로 풀링(pool)되어 재사용되며, Docker와 Kubernetes 명령은 `docker` 및 `kubectl`을 통해 실행됩니다. 풀 크기, sudo, SFTP 제한은 대상별 YAML이 아니라 `@xec-sh/core`의 프로세스 전체 어댑터 구성입니다. [연결 구성](../../targets/ssh/connection-config.md)을 참조하세요.

## 모범 사례 {#best-practices}

### 의미 있는 이름 사용 {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### 자격 증명은 시크릿에 보관 {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### 프로필로 환경별 설정 분리 {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

[프로필](../profiles/overview.md)을 참조하세요.

## 문제 해결 {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## 다음 단계 {#next-steps}

- [SSH 대상](./ssh-targets.md) - 원격 서버 구성
- [Docker 대상](./docker-targets.md) - 컨테이너 구성
- [Kubernetes 대상](./kubernetes-targets.md) - 파드 구성

## 참고 항목 {#see-also}

- [in 명령](../../commands/built-in/in.md) - 대상에서 명령 실행
- [on 명령](../../commands/built-in/on.md) - SSH 호스트에서 명령 실행
