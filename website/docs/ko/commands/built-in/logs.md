---
title: "logs"
description: "모든 대상에서 로그 조회 및 스트리밍"
slug: "/ko/docs/commands/built-in/logs"
locale: "ko"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

고급 필터링 및 분석 기능을 통해 로컬, SSH 호스트, Docker 컨테이너, Kubernetes 파드 등 다양한 대상의 로그를 조회하고 스트리밍합니다.

## 개요 {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## 설명 {#description}

`logs` 명령은 Xec 환경의 모든 대상 유형에 대해 통합된 로그 조회 및 스트리밍 기능을 제공합니다. 실시간 로그 스트리밍, 패턴 필터링, 시간 기반 쿼리 및 로그 분석 태스크를 지원합니다. 대상을 지정하지 않으면 대화형 모드가 실행되어 대상을 선택하고 보기 옵션을 구성할 수 있도록 안내합니다.

## 인자 {#arguments}

- `[target]` - 대상 지정자 (대화형 모드에서는 선택 사항)
- `[path]` - 로그 파일 경로 (SSH/로컬 대상에는 필수, 컨테이너/파드에는 선택 사항)

### 대상 형식 {#target-format}

- `local` - 로컬 파일 시스템
- `hosts.name` - SSH 호스트
- `containers.name` - Docker 컨테이너
- `pods.name` - Kubernetes 파드
- `containers.*` - 모든 컨테이너 (와일드카드 지원)
- `hosts.web-*` - 패턴 매칭

## 옵션 {#options}

### 공통 옵션 {#common-options}

- `-o, --output <format>` - 출력 형식: `text` (기본값), `json`, `yaml`, `csv`
- `-c, --config <path>` - 구성 파일 경로

### 일반 옵션 {#general-options}

- `-p, --profile <profile>` - 사용할 구성 프로필
- `-v, --verbose` - 디버그 정보를 포함한 상세 출력 활성화
- `-q, --quiet` - 진행 상황 및 메타데이터 출력 억제
- `--dry-run` - 실제로 실행하지 않고 로그 작업 미리 보기

### 로그 보기 옵션 {#log-viewing-options}

- `-f, --follow` - 로그 출력 팔로우 (새 로그를 실시간으로 스트리밍)
- `-n, --tail <lines>` - 끝에서부터 표시할 줄 수 (기본값: 50)
- `--since <time>` - 지정된 시점 이후의 로그 표시 (예: 10m, 1h, 2d)
- `--until <time>` - 지정된 시점 이전까지의 로그 표시
- `-t, --timestamps` - 로그 줄에 타임스탬프 표시
- `--previous` - 이전 컨테이너 로그 표시 (Kubernetes 전용)

### 컨테이너/파드 전용 옵션 {#containerpod-specific-options}

- `--container <name>` - 컨테이너 이름 (다중 컨테이너 파드용)

### 필터링 옵션 {#filtering-options}

- `-g, --grep <pattern>` - 정규식 패턴으로 로그 필터링
- `-v, --invert` - grep 일치 반전 (일치하는 줄 제외)
- `-A, --after <lines>` - grep 일치 항목 이후 N줄 표시
- `-B, --before <lines>` - grep 일치 항목 이전 N줄 표시
- `-C, --context <lines>` - grep 일치 항목 전후 N줄 표시

### 출력 형식 옵션 {#output-format-options}

- `--no-color` - 로그 수준에 대한 색상 출력 비활성화
- `--json` - 메타데이터를 포함한 JSON으로 로그 출력
- `--prefix` - 각 줄 앞에 대상 이름 접두사 추가
- `--timestamps` - 로그 줄에 타임스탬프 추가

### 다중 대상 옵션 {#multi-target-options}

- `--parallel` - 여러 대상의 로그를 병렬로 보기
- `--aggregate` - 여러 소스의 로그 집계 (시간순 정렬)

### 태스크 통합 {#task-integration}

- `--task <task>` - 로그에 대해 로그 분석 태스크 실행

## 예제 {#examples}

### 기본 로그 보기 {#basic-log-viewing}

다양한 대상 유형에서 최근 로그를 조회합니다:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### 실시간 로그 스트리밍 {#real-time-log-streaming}

`--follow` 플래그로 실시간 로그를 스트리밍합니다:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### 시간 기반 필터링 {#time-based-filtering}

시간 범위별로 로그를 필터링합니다:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### 패턴 필터링 및 검색 {#pattern-filtering-and-search}

로그 분석을 위해 grep 스타일 필터링을 사용합니다:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### 다중 대상 로그 보기 {#multi-target-log-viewing}

여러 대상의 로그를 동시에 봅니다:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

유한한 병렬 및 집계 읽기는 허용된 모든 소스가 완료될 때까지 기다립니다. 하나의 소스가 실패하면 성공한 소스의 출력은 보존하면서 명령 전체가 실패합니다. `--parallel --follow`로 여러 소스를 팔로우할 때 한 소스가 실패하면 나머지 스트림이 취소되고 조인됩니다.

`--aggregate`는 유한한 결과를 정렬합니다. 이를 `--follow`와 함께 사용하면 연결하기 전에 거부됩니다. 실시간 다중 소스 출력에는 `--parallel --follow --prefix`를 사용하세요. `--dry-run`은 로그 스트림을 열지 않고 선택된 작업을 표시합니다.

### 컨테이너 및 파드 전용 기능 {#container-and-pod-specific-features}

컨테이너 및 파드 전용 기능을 활용합니다:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### 출력 형식 지정 {#output-formatting}

출력 형식과 모양을 제어합니다:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### 로그 분석 태스크 {#log-analysis-tasks}

로그 데이터에 대해 분석 태스크를 실행합니다:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### 대화형 모드 {#interactive-mode}

안내에 따라 로그를 보려면 대화형 모드를 사용하세요:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### 고급 사용 사례 {#advanced-use-cases}

복잡한 로그 작업 및 워크플로입니다:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## 대상 구성 {#target-configuration}

대상은 `.xec/config.yaml`에서 확인됩니다:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## 시간 지정 형식 {#time-specifications}

시간 값은 여러 형식을 지원합니다:

### 상대 시간 {#relative-time}
- `5s`, `30s` - 초
- `10m`, `45m` - 분  
- `2h`, `12h` - 시간
- `1d`, `7d` - 일

### 절대 시간 {#absolute-time}
- `2024-01-01T10:00:00Z` - ISO 8601 형식
- `2024-01-01 10:00:00` - 표준 형식
- `Jan 1 10:00` - Syslog 형식

### 자연어 형식 {#human-friendly}
- `1h ago`, `30m ago` - 상대적 설명
- `yesterday`, `today` - 날짜 참조

## 로그 패턴 필터링 {#log-pattern-filtering}

`--grep` 옵션은 전체 정규식 패턴을 지원합니다:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## 출력 형식 {#output-formats}

stdout이 터미널이 아닌 경우(파이프, CI, `NO_COLOR`), 색상, 스피너, 배너 없이 로그 줄만 출력되며 grep 일치 항목도 ANSI 코드로 감싸지지 않습니다. `--no-color`는 터미널에서도 동일하게 동작하도록 강제합니다. 팔로우 모드는 줄이 도착하는 대로 파이프로 스트리밍합니다.

### 표준 출력 {#standard-output}
선택적 색상 지정이 포함된 기본 사람 친화적 형식입니다:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### JSON 출력 {#json-output}
프로그래밍 방식 처리를 위한 구조화된 출력입니다:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### 접두사 출력 {#prefixed-output}
대상 식별자가 포함된 다중 대상 출력입니다:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## 로그 분석 태스크 {#log-analysis-tasks-1}

구성 파일에서 사용자 정의 분석 태스크를 만듭니다:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## 성능 고려 사항 {#performance-considerations}

### 스트리밍 성능 {#streaming-performance}
- 초기 로그 양을 제한하려면 `--tail`을 사용하세요
- 출력을 줄이려면 `--grep` 필터를 적용하세요
- 시간 범위 쿼리에는 `--since`를 고려하세요

### 다중 대상 작업 {#multi-target-operations}
- `--parallel`은 여러 대상에 대한 성능을 향상시킵니다
- 네트워크 지연 시간은 SSH 대상 성능에 영향을 미칩니다

### 대용량 로그 파일 {#large-log-files}
- 스트리밍(`-f`)이 대용량 일괄 읽기보다 효율적입니다
- 시간 기반 필터링(`--since`, `--until`)은 처리량을 줄여줍니다
- grep 필터링은 가능한 경우 소스 측에서 수행됩니다

## 오류 처리 {#error-handling}

일반적인 오류 시나리오와 해결 방법입니다:

### 대상을 찾을 수 없음 {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### 로그 파일을 찾을 수 없음 {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### 권한 거부됨 {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### 컨테이너가 실행 중이지 않음 {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## 보안 고려 사항 {#security-considerations}

### SSH 인증 {#ssh-authentication}
- 가능하면 SSH 키 인증을 사용하세요
- 자동화에서는 비밀번호 인증을 피하세요
- 적절한 SSH 호스트 키 검증을 구성하세요

### 로그 내용 {#log-content}
- 로그의 민감한 데이터는 있는 그대로 표시됩니다
- 필요한 경우 `--grep`을 사용하여 민감한 정보를 필터링하세요
- 로그 순환(rotation) 및 보존 정책을 고려하세요

### 파일 접근 {#file-access}
- SSH 사용자는 로그 파일에 대한 읽기 권한이 필요합니다
- 컨테이너 로그는 Docker 데몬을 통해 접근할 수 있습니다
- Kubernetes 로그는 적절한 RBAC 권한이 필요합니다

## 관련 명령 {#related-commands}

- [on](on.md) - SSH 호스트에서 명령 실행
- [in](in.md) - 컨테이너/파드에서 명령 실행  
- [copy](copy.md) - 대상 간 파일 복사
- [forward](forward.md) - 포트 포워딩

## 구성 {#configuration}

`.xec/config.yaml`에서 명령 기본값을 설정합니다:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## 종료 코드 {#exit-codes}

- `0` - 성공
- `1` - 일반 오류 (대상을 찾을 수 없음, 파일 접근 불가)
- `2` - 잘못된 인자 또는 옵션
- `3` - 구성 오류
- `4` - 네트워크/연결 오류
- `5` - 로그 처리 오류

## 팁 및 모범 사례 {#tips-and-best-practices}

### 효율적인 로그 모니터링 {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### 로그 분석 워크플로 {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### 자동화 통합 {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
