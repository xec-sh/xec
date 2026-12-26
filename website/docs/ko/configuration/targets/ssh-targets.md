---
title: "SSH 대상"
description: "원격 실행을 위한 SSH 호스트 대상 구성"
slug: "/ko/docs/configuration/targets/ssh-targets"
locale: "ko"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# SSH 대상 {#ssh-targets}

SSH 대상은 원격 호스트에서 명령을 실행합니다. `.xec/config.yaml`의 `targets.hosts` 아래에 선언하고 `hosts.<name>`으로 참조하세요.

## 기본 구성 {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## 참조 {#reference}

CLI가 SSH 연결로 전달하는 필드는 다음과 같습니다:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

호스트 항목 아래의 다른 키는 파서에서 허용되지만 연결을 변경하지는 않습니다. 연결 풀링, sudo, SFTP 동시성 및 keep-alive는 대상별 YAML이 아니라 `@xec-sh/core`의 프로세스 전체 어댑터 구성에 속합니다. 자세한 내용은 [연결 구성](../../targets/ssh/connection-config.md) 및 [Sudo 및 보안](../../targets/ssh/sudo-security.md)을 참조하세요.

## 인증 {#authentication}

### 개인 키 {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey`는 단일 경로입니다. SSH 에이전트 통합은 지원되지 않으므로 대상에는 키 또는 비밀번호 중 하나가 필요합니다.

### 비밀번호 {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## 호스트 키 확인 {#host-key-checking}

`hostKeyChecking`의 기본값은 `accept-new`입니다. 첫 번째 연결 시 호스트 키가 기록되며 이후 불일치가 발생하면 연결이 거부됩니다.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

테스트 컨테이너와 같은 일회용 호스트에만 `off`를 사용하세요.

## 환경 변수 {#environment-variables}

`env`는 대상에서 실행되는 모든 명령에 적용됩니다:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## 호스트 구성 {#organizing-hosts}

관련 호스트는 별도의 항목으로 분리되며, 명명 규칙을 통해 주소를 지정할 수 있습니다:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

작업은 여러 호스트에 걸쳐 한 단계를 실행할 수 있습니다. 자세한 내용은 [다중 단계 작업](../tasks/multi-step-tasks.md)을 참조하세요.

## 예제 {#examples}

### 프로덕션 웹 서버 {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### 개발 서버 {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## 문제 해결 {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

일반적인 실패 원인:

- **Permission denied** — 잘못된 `user`, 잘못된 키 경로 또는 키 권한 문제입니다. 키는 `chmod 600`이어야 합니다.
- **Host key verification failed** — 호스트 키가 기록된 이후 변경되었습니다. `known_hosts`에서 오래된 항목을 제거하거나 `knownHostsPath`가 올바른 파일을 가리키도록 지정하세요.
- **Connection refused** — 잘못된 `port`이거나 대상에서 sshd가 실행되고 있지 않습니다.

## 보안 모범 사례 {#security-practices}

- 비밀번호보다 키 인증을 우선 사용하세요.
- 비밀번호와 암호문구(passphrase)는 절대 YAML에 넣지 말고 [시크릿](../../commands/built-in/secrets.md)(`${secrets.name}`)에 보관하세요.
- 프로덕션 대상에는 `hostKeyChecking: strict`를 사용하세요.
- `env`에는 필요한 변수만 넣고, 시크릿은 여기에 두지 마세요.

## 다음 단계 {#next-steps}

- [Docker 대상](./docker-targets.md) - 컨테이너 구성
- [Kubernetes 대상](./kubernetes-targets.md) - 파드(Pod) 구성

## 함께 보기 {#see-also}

- [SSH 실행](../../targets/ssh/overview.md) - SSH 어댑터 자체: sudo, SFTP, 터널
- [on 명령](../../commands/built-in/on.md) - SSH 호스트에서 명령 실행
- [copy 명령](../../commands/built-in/copy.md) - SSH를 통한 파일 복사
- [forward 명령](../../commands/built-in/forward.md) - SSH 터널링
