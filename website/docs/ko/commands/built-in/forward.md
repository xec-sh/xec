---
title: "forward"
description: "원격 대상의 포트를 로컬 머신으로 포워딩합니다"
slug: "/ko/docs/commands/built-in/forward"
locale: "ko"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

로컬 시스템과 원격 대상(SSH 호스트, Docker 컨테이너, Kubernetes 파드) 간에 포트를 포워딩합니다.

## 개요 {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## 설명 {#description}

`forward` 명령어는 로컬 머신과 원격 대상 사이에 포트 포워딩 터널을 설정합니다. SSH 포트 포워딩, Docker 컨테이너 포트 매핑, Kubernetes 파드 포트 포워딩을 지원합니다.

## 인수 {#arguments}

- `<target>` - 포워딩할 대상(SSH 호스트, Docker 컨테이너 또는 Kubernetes 파드)
- `<port-mapping>` - 포트 매핑 사양(아래 포트 매핑 형식 참조)

### 포트 매핑 형식 {#port-mapping-format}

포트 매핑은 다음과 같이 지정할 수 있습니다:
- `PORT` - 동일한 포트 번호 포워딩(local:PORT → remote:PORT)
- `LOCAL:REMOTE` - 로컬 포트를 다른 원격 포트로 포워딩
- `0:REMOTE` - 사용 가능한 로컬 포트 자동 선택
- `PORT1,PORT2` - 여러 포트 포워딩(쉼표로 구분)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - 여러 사용자 지정 매핑

## 옵션 {#options}

### 공통 옵션 {#common-options}

- `-o, --output <format>` - 출력 형식: `text` (기본값), `json`, `yaml`, `csv`
- `-c, --config <path>` - 설정 파일 경로

### 일반 옵션 {#general-options}

- `-p, --profile <profile>` - 사용할 설정 프로필
- `-i, --interactive` - 포트 포워딩 설정을 위한 대화형 모드
- `-b, --bind <address>` - 로컬 바인드 주소(기본값: 127.0.0.1)
- `-r, --reverse` - 역방향 포트 포워딩(원격에서 로컬로) - SSH 대상 전용
- `--background` - 백그라운드에서 포트 포워딩 실행
- `-v, --verbose` - 상세 출력 활성화
- `-q, --quiet` - 출력 억제
- `--dry-run` - 실제로 연결하지 않고 포트 포워딩 미리 보기

## 예제 {#examples}

### 기본 포트 포워딩 {#basic-port-forwarding}

일반적인 서비스 포트 포워딩:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### 사용자 지정 포트 매핑 {#custom-port-mapping}

다른 로컬 포트에 매핑:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### 자동 포트 선택 {#auto-port-selection}

Xec가 사용 가능한 로컬 포트를 선택하도록 지정:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### 다른 바인드 주소 사용 {#different-bind-addresses}

로컬 바인드 주소 제어:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### 백그라운드 모드 {#background-mode}

백그라운드에서 포트 포워딩 실행:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### 대화형 모드 {#interactive-mode}

설정을 위해 대화형 프롬프트 사용:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## 대상 유형 {#target-types}

### SSH 호스트 {#ssh-hosts}

SSH 터널을 통해 포트 포워딩:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Docker 컨테이너 {#docker-containers}

Docker 컨테이너에서 포트 포워딩:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Kubernetes 파드 {#kubernetes-pods}

Kubernetes 파드에서 포트 포워딩:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## 고급 사용법 {#advanced-usage}

### 다중 포트 포워딩 {#multiple-port-forwarding}

여러 포트를 동시에 포워딩:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### 터널 체인 {#tunnel-chains}

복잡한 포워딩 시나리오 구성:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### 서비스 검색 {#service-discovery}

서비스 검색 패턴과 함께 사용:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## 설정 {#configuration}

`.xec/config.yaml`에서 기본 포워딩 옵션 설정:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## 네트워크 보안 {#network-security}

### 바인드 주소 보안 {#bind-address-security}

- `127.0.0.1` (기본값) - 로컬 접근만 허용
- `0.0.0.0` - 네트워크에서 접근 가능(주의해서 사용)
- 특정 IP - 특정 네트워크 인터페이스에 바인드

### 방화벽 고려 사항 {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

**포트가 이미 사용 중일 때:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**권한 거부(1024 미만 포트):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**연결 거부:**
- 대상 서비스가 실행 중인지 확인하세요
- 방화벽 규칙을 점검하세요
- 대상 설정이 올바른지 확인하세요

### 디버깅 {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## 정리 {#cleanup}

포트 포워딩은 다음 경우에 자동으로 정리됩니다:
- 프로세스가 종료될 때(Ctrl+C)
- 터미널 세션이 끝날 때
- 시스템이 종료될 때

백그라운드 포워딩의 경우:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## 성능 고려 사항 {#performance-considerations}

- SSH 포워딩은 암호화 오버헤드를 추가합니다
- Docker 포워딩은 효율성을 위해 socat을 사용합니다
- Kubernetes 포워딩은 네이티브 kubectl을 사용합니다
- 가능한 경우 여러 포트가 동일한 터널을 공유합니다

## 제한 사항 {#limitations}

- 역방향 포워딩(`-r`)은 SSH 대상에서만 사용할 수 있습니다
- UDP 포워딩은 지원되지 않습니다
- 동적 포트 포워딩(SOCKS)은 사용할 수 없습니다
- 대상당 최대 65535개 포트까지 지원합니다

## 관련 명령어 {#related-commands}

- [on](on.md) - SSH 호스트에서 명령어 실행
- [in](in.md) - 컨테이너/파드에서 명령어 실행
- [copy](copy.md) - 대상으로/대상에서 파일 전송

## 종료 코드 {#exit-codes}

- `0` - 성공, 포워딩 설정 완료
- `1` - 일반 오류
- `2` - 잘못된 인수
- `3` - 대상을 찾을 수 없음
- `4` - 포트 바인딩 실패
- `5` - 네트워크 오류
