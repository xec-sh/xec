---
title: "구성 문제 해결"
description: "일반적인 Xec 구성 문제에 대한 문제 해결 가이드"
slug: "/ko/docs/configuration/advanced/troubleshooting"
locale: "ko"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# 구성 문제 해결 {#configuration-troubleshooting}

이 가이드는 Xec에서 발생하는 일반적인 구성 문제를 진단하고 해결하는 데 도움을 줍니다. 각 섹션에서는 특정 문제와 그 원인, 해결 방법을 다룹니다.

## 진단 도구 {#diagnostic-tools}

### 구성 디버깅 {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### 내장 진단 기능 {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## 일반적인 문제 {#common-issues}

## YAML 구문 오류 {#yaml-syntax-errors}

### 문제: 잘못된 YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### 해결 방법 {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### 디버깅 팁 {#debugging-tips}

```bash
# Validate YAML syntax
yamllint .xec/config.yaml

# Use YAML validator
python -c "import yaml; yaml.safe_load(open('.xec/config.yaml'))"

# Common YAML issues:
# - Tabs instead of spaces
# - Inconsistent indentation
# - Missing colons
# - Unclosed quotes
```

## 변수 확인 문제 {#variable-resolution-issues}

### 문제: 정의되지 않은 변수 {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### 해결 방법 {#solutions}

#### 1. 변수 정의 {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. 기본값 제공 {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. 변수 경로 확인 {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### 문제: 순환 변수 참조 {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### 해결 방법 {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## 대상 연결 문제 {#target-connection-issues}

### 문제: SSH 연결 실패 {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### 진단 단계 {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### 일반 해결 방법 {#common-solutions}

#### 1. SSH 구성 확인 {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. 키 권한 수정 {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Known Hosts에 호스트 추가 {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### 문제: Docker 연결 실패 {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### 해결 방법 {#solutions-1}

#### 1. Docker 서비스 확인 {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Docker 소켓 구성 {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### 문제: Kubernetes 연결 실패 {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### 해결 방법 {#solutions-2}

#### 1. Kubeconfig 확인 {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. 컨텍스트 구성 {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## 작업 실행 문제 {#task-execution-issues}

### 문제: 작업을 찾을 수 없음 {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### 해결 방법 {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### 문제: 작업 매개변수 누락 {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### 해결 방법 {#solution-2}

```bash
# Provide parameter
xec run deploy --param version=1.2.3
# or, when running the task by name:
xec deploy --version 1.2.3
```

```yaml
# Or set a default in the task definition
tasks:
  deploy:
    params:
      - name: version
        default: "latest"
```

### 문제: 작업 단계 실패 {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### 디버깅 단계 {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## 프로필 문제 {#profile-issues}

### 문제: 프로필을 찾을 수 없음 {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### 해결 방법 {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### 문제: 프로필 상속 오류 {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### 해결 방법 {#solution-3}

```yaml
# Ensure base profile exists
profiles:
  base:
    vars:
      environment: base
  
  production:
    extends: base  # Now valid
    vars:
      environment: production
```

## 환경 변수 문제 {#environment-variable-issues}

### 문제: 환경 변수가 설정되지 않음 {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### 해결 방법 {#solutions-5}

#### 1. 환경 변수 설정 {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. .env 파일 사용 {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. 기본값 제공 {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## 권한 문제 {#permission-issues}

### 문제: 권한 거부됨 {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### 해결 방법 {#solutions-6}

#### 1. Sudo 사용 {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. 파일 권한 수정 {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. 다른 사용자로 실행 {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## 비밀 관리 문제 {#secret-management-issues}

### 문제: 비밀을 찾을 수 없음 {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### 해결 방법 {#solutions-7}

#### 1. 비밀 추가 {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. 비밀 공급자 구성 {#2-configure-secret-provider}

지원되는 공급자는 `local`(암호화된 파일 저장소, 기본값), `env`(환경 변수), `git`(저장소 내 암호화된 파일)입니다:

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## 성능 문제 {#performance-issues}

### 문제: 느린 구성 로딩 {#problem-slow-configuration-loading}

### 해결 방법 {#solutions-8}

#### 1. 비용이 큰 명령 치환 피하기 {#1-avoid-expensive-command-substitutions}

모든 `${cmd:...}` 참조는 구성을 로드할 때 셸 명령을 실행합니다. 이러한 명령을 빠르게 유지하거나 정적 값 또는 환경 변수로 대체하세요:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. 병목 지점을 찾기 위해 디버그 로깅 활성화 {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### 문제: 연결 풀 고갈 {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### 해결 방법 {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## 검증 오류 {#validation-errors}

### 문제: 스키마 검증 실패 {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### 해결 방법 {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### 문제: 타입 불일치 {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### 해결 방법 {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## 가져오기 및 모듈 문제 {#import-and-module-issues}

### 문제: 가져올 파일을 찾을 수 없음 {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### 해결 방법 {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## 디버깅 전략 {#debugging-strategies}

### 1. 점진적 테스트 {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. 격리 테스트 {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. 상세 출력 {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. 구성 검사 {#4-configuration-inspection}

```bash
# Show resolved configuration
xec config view

# Show specific sections
xec config targets list
xec config tasks list
xec config vars list

# Export configuration as JSON
xec config list --json > config-snapshot.json
```

## 복구 절차 {#recovery-procedures}

### 구성 백업 {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### 구성 초기화 {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## 도움 받기 {#getting-help}

### 내장 도움말 {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### 지원 리소스 {#support-resources}

1. **문서**: [Xec 문서](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### 문제 보고 {#reporting-issues}

문제를 보고할 때는 다음 정보를 포함해 주세요:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## 예방 팁 {#prevention-tips}

### 1. 버전 관리 사용 {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. 변경 사항 테스트 {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. 변경 사항 문서화 {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. 프로필 사용 {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. 구성 모니터링 {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## 다음 단계 {#next-steps}

- [검증](./validation.md) - 구성 검증
- [모범 사례](./best-practices.md) - 일반적인 문제 예방

## 참고 자료 {#see-also}

- [구성 개요](../overview.md) - 구성 기초
- [알려진 문제](https://github.com/xec-sh/xec/issues) - GitHub 이슈
