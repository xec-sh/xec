---
title: "on"
description: "SSH 호스트에서 명령어를 실행합니다"
slug: "/ko/docs/commands/built-in/on"
locale: "ko"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

SSH 호스트에서 명령어를 실행합니다.

## 개요 {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## 설명 {#description}

`on` 명령어는 원격 SSH 호스트에서 명령어, 스크립트 또는 작업을 실행합니다. 병렬 작업, 패턴 매칭 및 직접 SSH 연결을 지원하는 통합 SSH 실행 환경을 제공합니다.

## 인수 {#arguments}

- `<hosts>` - SSH 호스트 지정(패턴 지원)
- `[command...]` - 실행할 명령어(REPL/대화형 모드에서는 선택 사항)

### 호스트 지정 {#host-specification}

호스트는 다음과 같이 지정할 수 있습니다:
- `hosts.name` - 설정된 SSH 호스트
- `hosts.*` - 설정된 모든 SSH 호스트
- `hosts.web-*` - 패턴 매칭
- `{hosts.web1,hosts.web2}` - 여러 특정 호스트
- `user@hostname` - 직접 SSH 연결
- `hostname` - 직접 연결(현재 사용자 사용)

## 옵션 {#options}

### 공통 옵션 {#common-options}

- `-o, --output <format>` - 출력 형식: `text`(기본값), `json`, `yaml`, `csv`
- `-c, --config <path>` - 설정 파일 경로

### 일반 옵션 {#general-options}

- `-p, --profile <profile>` - 사용할 설정 프로필
- `-i, --interactive` - 호스트 및 옵션을 선택하는 대화형 모드
- `--task <task>` - 호스트에서 설정된 작업 실행
- `--repl` - `$target`을 사용할 수 있는 REPL 세션 시작
- `-t, --timeout <duration>` - 명령어 타임아웃(예: `30s`, `5m`)
- `-e, --env <key=value>` - 환경 변수(여러 번 사용 가능)
- `-d, --cwd <path>` - 원격 호스트의 작업 디렉터리
- `-u, --user <user>` - 명령어를 실행할 사용자(설정 재정의)
- `--parallel` - 여러 호스트에서 병렬 실행
- `--max-concurrent <n>` - 최대 동시 실행 수(기본값: `10`)
- `--fail-fast` - 병렬 모드에서 첫 번째 실패 시 중지
- `--max-failures <n>` - `n`번의 실패 또는 전체 호스트 비율(`20%`) 도달 후 중지
- `-v, --verbose` - 자세한 출력 활성화
- `-q, --quiet` - 출력 억제
- `--dry-run` - 실제로 실행하지 않고 실행 내용 미리 보기

## 예제 {#examples}

### 기본 명령어 실행 {#basic-command-execution}

SSH 호스트에서 간단한 명령어를 실행합니다:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### 병렬 실행 {#parallel-execution}

여러 호스트에서 동시에 명령어를 실행합니다:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

동일한 출력은 하나로 그룹화되므로, 일일이 찾아낼 필요 없이 다른 결과를 낸 머신만 바로 확인할 수 있습니다:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

두 제한 옵션 모두 새로운 호스트의 *시작*을 중단합니다. 이미 실행 중인 호스트는 완료될 때까지 계속 진행되므로 결과가 버려지지 않고 보고되며, 시작되지 않은 호스트도 이름으로 표시됩니다.

### 스크립트 실행 {#script-execution}

SSH 컨텍스트로 스크립트를 실행합니다:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### 작업 실행 {#task-execution}

호스트에서 설정된 작업을 실행합니다:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### REPL 모드 {#repl-mode}

SSH 컨텍스트로 REPL을 시작합니다:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### 대화형 모드 {#interactive-mode}

대화형 프롬프트를 사용하여 설정을 지정합니다:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### 환경 변수 {#environment-variables}

원격 실행을 위한 환경 변수를 설정합니다:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### 작업 디렉터리 {#working-directory}

원격 작업 디렉터리를 설정합니다:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### 타임아웃 제어 {#timeout-control}

실행 타임아웃을 설정합니다:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### 사용자 재정의 {#user-override}

다른 사용자로 실행합니다:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## 고급 사용법 {#advanced-usage}

### 패턴 매칭 {#pattern-matching}

패턴을 사용하여 여러 호스트를 선택합니다:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### 직접 SSH 연결 {#direct-ssh-connections}

설정에 없는 호스트에 연결합니다:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### 병렬 실행 제어 {#parallel-execution-control}

병렬 실행을 세밀하게 조정합니다:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### 명령어 체이닝 {#command-chaining}

여러 명령어를 연속으로 실행합니다:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### 스크립트 컨텍스트 {#script-context}

스크립트는 SSH 컨텍스트에 접근할 수 있습니다:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## 설정 {#configuration}

`.xec/config.yaml`에서 SSH 호스트를 설정합니다:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## SSH 기능 {#ssh-features}

### 연결 옵션 {#connection-options}

이 명령어는 SSH 설정을 따릅니다:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### 인증 {#authentication}

다양한 인증 방식을 지원합니다:
- SSH 키(권장)
- SSH 에이전트
- 비밀번호 인증
- SSH 설정 `ProxyJump`

### 연결 풀링 {#connection-pooling}

효율성을 위해 연결이 풀링됩니다:
- 기존 연결 재사용
- 병렬 명령어 간 연결 공유
- 종료 시 자동 정리

## 오류 처리 {#error-handling}

이 명령어는 SSH 오류를 안정적으로 처리합니다:

- 연결 거부됨
- 인증 실패
- 호스트에 연결할 수 없음
- 명령어를 찾을 수 없음
- 권한 거부됨
- 타임아웃 초과

자세한 오류 정보를 보려면 `-v, --verbose`를 사용하세요.

## 성능 고려 사항 {#performance-considerations}

- 연결 풀링으로 오버헤드 감소
- 다중 호스트에 대한 병렬 실행 지원
- 대용량 출력을 위한 스트리밍
- 일괄 작업에 효율적

## 보안 참고 사항 {#security-notes}

- 비밀번호보다 SSH 키 사용 권장
- 환경 변수에서 비밀번호 읽기
- 민감한 데이터는 로깅하지 않음
- SSH `known_hosts` 준수

## 문제 해결 {#troubleshooting}

### 연결 문제 {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### 인증 문제 {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### 타임아웃 문제 {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## 관련 명령어 {#related-commands}

- [in](in.md) - 컨테이너/파드에서 실행
- [run](run.md) - 스크립트 및 작업 실행
- [forward](forward.md) - SSH 포트 포워딩

## 출력 {#output}

stdout은 실행 결과를 전달하고, stderr는 결과를 생성하는 과정에서 발생한 모든 내용을 전달합니다. 진행 상황, 경고, 호스트별 실패 및 최종 집계는 모두 진단 정보이므로 `xec on web-1 "cat /etc/hosts" > hosts`를 실행하면 파일에는 결과 내용만 기록됩니다.

단일 호스트인 경우 stdout이 공백 제거나 접두사 없이 바이트 단위로 그대로 전달됩니다. 여러 호스트인 경우 위와 같이 출력이 그룹화되며, 그룹화된 보고서 자체가 결과이므로 stdout으로 출력됩니다.

명령어 자체의 stderr는 항상 stderr로 전달됩니다. `--verbose`가 필요하지 않습니다.

`-o json`을 사용하면 이 모든 출력을 하나의 문서로 대체합니다:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

비어 있는 필드를 포함한 모든 필드가 항상 포함됩니다.

## 종료 코드 {#exit-codes}

- `0` - 모든 호스트에서 성공한 경우
- 정확히 하나의 호스트만 실행되어 0이 아닌 종료 코드로 종료된 경우 해당 명령어 자체의 종료 코드(따라서 `xec on web-1 "test -f /etc/nginx.conf"`를 `if` 문에서 바로 사용할 수 있음)
- `1` - 그 외 모든 경우: 연결할 수 없는 호스트, 일치하는 항목이 없는 패턴, 단일 코드로 보고할 수 없는 여러 호스트의 실패
