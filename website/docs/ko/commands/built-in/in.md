---
title: "in"
description: "Docker 컨테이너 또는 Kubernetes Pod에서 명령을 실행합니다"
slug: "/ko/docs/commands/built-in/in"
locale: "ko"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Docker 컨테이너 또는 Kubernetes Pod 내부에서 명령을 실행합니다.

## 개요 {#synopsis}

```bash
xec in [options] <target> [command...]
```

## 설명 {#description}

`in` 명령어는 Docker 컨테이너와 Kubernetes Pod 내부에서 명령, 스크립트 또는 태스크를 실행합니다. 서로 다른 컨테이너 런타임 전반에 걸쳐 컨테이너 실행을 위한 통합 인터페이스를 제공합니다.

## 인수 {#arguments}

- `<target>` - 대상 컨테이너 또는 Pod(패턴 지원)
- `[command...]` - 실행할 명령(선택 사항, 기본값은 대화형 셸)

### 대상 패턴 {#target-patterns}

- `containers.name` - 특정 Docker 컨테이너
- `pods.name` - 특정 Kubernetes Pod
- `containers.*` - 모든 Docker 컨테이너
- `pods.*` - 모든 Kubernetes Pod
- `{containers.web,containers.api}` - 여러 특정 대상

## 옵션 {#options}

### 공통 옵션 {#common-options}

- `-o, --output <format>` - 출력 형식: `text`(기본값), `json`, `yaml`, `csv`
- `-c, --config <path>` - 구성 파일 경로

### 일반 옵션 {#general-options}

- `-p, --profile <profile>` - 사용할 구성 프로필
- `-i, --interactive` - 대화형 모드(컨테이너에 연결)
- `--task <task>` - 대상에서 구성된 태스크 실행
- `--repl` - `$target`을 사용할 수 있는 REPL 세션 시작
- `-t, --timeout <duration>` - 명령 타임아웃(예: 30s, 5m)
- `-e, --env <key=value>` - 환경 변수(여러 번 사용 가능)
- `-d, --cwd <path>` - 컨테이너 내 작업 디렉터리
- `-u, --user <user>` - 명령을 실행할 사용자
- `--parallel` - 여러 대상에서 병렬로 실행
- `--max-concurrent <n>` - 최대 동시 실행 수(기본값: 10)
- `--fail-fast` - 병렬 모드에서 첫 번째 실패 시 중지
- `--max-failures <n>` - `n`번 실패 후 또는 전체 플릿(fleet)의 일정 비율(`20%`) 실패 후 중지
- `-v, --verbose` - 상세 출력 활성화
- `-q, --quiet` - 출력 억제
- `--dry-run` - 실행하지 않고 실행 내용 미리 보기

## 예제 {#examples}

### 기본 명령 실행 {#basic-command-execution}

컨테이너에서 간단한 명령 실행:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### 대화형 셸 {#interactive-shell}

대화형 셸 세션 시작:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### 스크립트 실행 {#script-execution}

컨테이너 컨텍스트로 스크립트 실행:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### 태스크 실행 {#task-execution}

컨테이너에서 구성된 태스크 실행:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### REPL 모드 {#repl-mode}

컨테이너 컨텍스트로 REPL 시작:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### 다중 대상 실행 {#multiple-target-execution}

여러 대상에서 실행:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### 환경 변수 {#environment-variables}

실행을 위한 환경 변수 설정:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### 시크릿 스토어의 값 {#values-from-the-secret-store}

`secret://name`은 이 머신의 스토어에서 값을 읽어 원격 프로세스의 환경 변수를 통해 전달합니다.

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

이 값은 명령줄의 일부가 되지 않으며(셸 히스토리에도, 호출 내용을 출력하는 로그에도, 양쪽 머신의 `ps`에도 남지 않음), 전달되기 전에 마스커(masker)에 등록되므로 명령이 해당 값을 출력하더라도 출력, 이벤트 및 오류 메시지에서 가려집니다(redacted).

아무것도 보유하지 않은 키를 참조하면 배포 도중에 실패하는 대신 아무 곳에서도 실행되기 전에 해당 키 이름을 명시하며 실패합니다.

### 작업 디렉터리 {#working-directory}

명령의 작업 디렉터리 설정:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### 타임아웃 제어 {#timeout-control}

실행 타임아웃 설정:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### 사용자 컨텍스트 {#user-context}

특정 사용자로 명령 실행:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## 대상 유형 {#target-types}

### Docker 컨테이너 {#docker-containers}

Docker 컨테이너에서 실행:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Kubernetes Pod {#kubernetes-pods}

Kubernetes Pod에서 실행:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## 고급 사용법 {#advanced-usage}

### 병렬 실행 {#parallel-execution}

여러 대상에서 동시에 명령 실행:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### 명령 체이닝 {#command-chaining}

여러 명령 연결 실행:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### 스크립트 컨텍스트 {#script-context}

스크립트는 컨테이너 컨텍스트에 접근할 수 있습니다.

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### 대화형 테스트 {#interactive-testing}

디버깅에 대화형 모드 사용:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## 구성 {#configuration}

`.xec/config.yaml`에서 기본값을 구성합니다.

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Docker 전용 기능 {#docker-specific-features}

### Docker Exec 옵션 {#docker-exec-options}

이 명령어는 다음 옵션과 함께 `docker exec`에 매핑됩니다.

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### 컨테이너 상태 {#container-states}

- 컨테이너가 실행 중(running)이어야 합니다
- 컨테이너 이름 또는 ID를 사용합니다
- 이름에 대한 패턴 매칭을 지원합니다

## Kubernetes 전용 기능 {#kubernetes-specific-features}

### Kubectl Exec 옵션 {#kubectl-exec-options}

이 명령어는 다음 옵션과 함께 `kubectl exec`에 매핑됩니다.

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Pod 선택 {#pod-selection}

- Pod가 Running 상태여야 합니다
- 구성에서 네임스페이스를 가져옵니다
- 멀티 컨테이너 Pod의 경우 컨테이너 선택이 가능합니다

## 오류 처리 {#error-handling}

이 명령어는 일반적인 오류를 처리합니다.

- 컨테이너/Pod를 찾을 수 없음
- 컨테이너가 실행 중이지 않음
- 컨테이너 내에서 명령을 찾을 수 없음
- 권한 거부됨
- 타임아웃 초과됨

자세한 오류 정보를 보려면 `-v, --verbose`를 사용합니다.

## 성능 고려 사항 {#performance-considerations}

- 명령이 컨테이너에서 직접 실행됩니다(SSH 오버헤드 없음)
- 다중 대상을 위한 병렬 실행
- 대용량 출력을 위한 스트림 처리
- 배치 작업에 효율적입니다

## 보안 참고 사항 {#security-notes}

- 컨테이너 사용자 권한을 준수합니다
- 환경 변수는 로깅되지 않습니다
- 민감한 명령에는 `--quiet`를 사용해야 합니다
- 보안 입력을 위한 대화형 모드

## 문제 해결 {#troubleshooting}

### 컨테이너를 찾을 수 없음 {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod가 준비되지 않음 {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### 권한 거부됨 {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## 관련 명령어 {#related-commands}

- [on](on.md) - SSH 호스트에서 명령 실행
- [run](run.md) - 스크립트 및 태스크 실행
- [logs](logs.md) - 컨테이너/Pod 로그 보기

## 출력 {#output}

stdout은 응답을 전달하고, stderr은 이를 생성하는 과정에 대한 모든 정보를 전달합니다. 단일 대상의 경우 stdout이 바이트 단위로 그대로 전달되므로, `xec in app "cat /etc/hosts" > hosts`는 해당 파일 내용만 기록하고 다른 것은 포함하지 않습니다. 여러 대상의 경우 동일한 출력이 그룹화되어 서로 다른 출력을 내는 대상이 명확히 드러납니다. 명령 자체의 stderr은 `--verbose` 없이도 항상 stderr로 전달됩니다.

`-o json`은 이 모든 것을 하나의 문서로 대체합니다. 이는 [on](on.md)이 생성하는 것과 동일한 형식이므로, 한쪽 출력을 읽는 스크립트로 다른 쪽도 읽을 수 있습니다.

## 종료 코드 {#exit-codes}

- `0` - 모든 대상이 성공함
- 정확히 하나의 대상만 실행되어 0이 아닌 종료 코드로 종료된 경우 해당 명령의 자체 종료 코드 — 따라서 `xec in app "test -f /etc/passwd"`를 `if` 문에서 사용할 수 있습니다
- `1` - 그 외 모든 경우: 연결할 수 없는 대상, 아무것도 일치하지 않은 패턴, 단일 코드로 보고할 수 없는 여러 대상의 실패
