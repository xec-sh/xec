---
title: "구성 모범 사례"
description: "Xec 구성을 위한 모범 사례 및 패턴"
slug: "/ko/docs/configuration/advanced/best-practices"
locale: "ko"
canonicalId: "configuration/advanced/best-practices"
canonicalSha256: "6cd7f81fc849a687"
---

# 구성 모범 사례 {#configuration-best-practices}

이 가이드는 유지 관리가 쉽고 안전하며 효율적인 Xec 구성을 작성하기 위한 모범 사례, 패턴 및 권장 사항을 설명합니다.

## 구성 구조화 {#configuration-organization}

### 파일 구조 {#file-structure}

구성 파일을 논리적으로 구성하세요:

:::filetree{title=".xec/"}
- `config.yaml` — 기본 구성
- `profiles/` — 환경 프로필
  - `dev.yaml`
  - `staging.yaml`
  - `production.yaml`
- `tasks/` — 재사용 가능한 작업 정의
  - `deploy.yaml`
  - `backup.yaml`
  - `monitoring.yaml`
- `targets/` — 대상 구성
  - `aws.yaml`
  - `on-premise.yaml`
- `scripts/` — 사용자 지정 스크립트
  - `health-check.js`
  - `data-migration.js`
:::
### 모듈식 구성 {#modular-configuration}

규모가 큰 구성은 모듈로 분리하세요:

```yaml
# .xec/config.yaml
version: "1.0"
name: myapp

# Import modular configurations
$import:
  - tasks/*.yaml
  - profiles/*.yaml
  - targets/*.yaml

# Keep main config focused
vars:
  appName: myapp
  version: "2.0.0"
```

### 관심사 분리 {#separation-of-concerns}

```yaml
# Separate by functionality
tasks:
  $import:
    - tasks/deployment.yaml    # Deployment tasks
    - tasks/maintenance.yaml   # Maintenance tasks
    - tasks/monitoring.yaml    # Monitoring tasks
```

## 명명 규칙 {#naming-conventions}

### 일관된 명명 {#consistent-naming}

```yaml
# Good - consistent naming pattern
tasks:
  deploy-web:
  deploy-api:
  deploy-worker:
  
  backup-database:
  backup-files:
  backup-configs:

# Bad - inconsistent naming
tasks:
  deployWeb:
  api_deploy:
  worker-dpl:
```

### 설명적인 이름 {#descriptive-names}

```yaml
# Good - self-documenting
targets:
  hosts:
    production-web-server:
    staging-database-primary:
    development-cache:

# Bad - cryptic names
targets:
  hosts:
    pws1:
    sdb-p:
    d-cache:
```

### 계층적 명명 {#hierarchical-naming}

```yaml
tasks:
  # Group related tasks with prefixes
  db:backup:
  db:restore:
  db:migrate:
  
  app:deploy:
  app:rollback:
  app:health-check:
```

## 변수 관리 {#variable-management}

### 변수 계층 구조 {#variable-hierarchy}

```yaml
# 1. Global defaults
vars:
  timeout: 30000
  retries: 3

# 2. Environment-specific
profiles:
  production:
    vars:
      timeout: 60000  # Override for production
      
# 3. Task-specific
tasks:
  long-running:
    vars:
      timeout: 3600000  # Task-specific override
```

### 변수 문서화 {#variable-documentation}

```yaml
vars:
  # API Configuration
  # ==================
  
  # Base URL for API endpoints (must include protocol)
  apiUrl: https://api.example.com
  
  # API version to use (format: vX)
  apiVersion: v2
  
  # Maximum retry attempts for failed API calls
  apiMaxRetries: 3
  
  # Timeout for API calls in milliseconds
  apiTimeout: 10000
```

### 기본값 {#default-values}

```yaml
vars:
  # Always provide defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
  logLevel: ${env.LOG_LEVEL:info}
  
  # Computed values via command substitution
  workers: ${env.WORKERS:4}
  cpu_count: ${cmd:nproc}
```

## 보안 모범 사례 {#security-best-practices}

### 비밀 관리 {#secret-management}

```yaml
# Good - use secret management
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}

# Bad - hardcoded secrets
vars:
  apiKey: "sk-1234567890abcdef"  # NEVER DO THIS
  dbPassword: "password123"       # SECURITY RISK
```

### 안전한 기본값 {#secure-defaults}

```yaml
targets:
  defaults:
    ssh:
      strictHostKeyChecking: yes
      passwordAuthentication: no
      pubkeyAuthentication: yes
    
    docker:
      privileged: false
      readonlyRootfs: true
      noNewPrivileges: true
```

### 최소 권한 원칙 {#principle-of-least-privilege}

```yaml
targets:
  hosts:
    web-server:
      username: deploy  # Not root
      sudo:
        enabled: false  # Only if needed
    
  containers:
    app:
      user: nobody    # Non-root user
      capDrop: [ALL]  # Drop all capabilities
```

### 감사 추적 {#audit-trail}

```yaml
tasks:
  sensitive-operation:
    hooks:
      before:
        - command: echo "$(date) - ${env.USER} executing sensitive operation" >> audit.log
      after:
        - command: echo "$(date) - Operation completed with exit code $?" >> audit.log
    command: sensitive-command
```

## 오류 처리 {#error-handling}

### 우아한 실패 처리 {#graceful-failures}

```yaml
tasks:
  resilient-deploy:
    steps:
      - name: Health check
        command: check-health
        onFailure:
          retry: 3
          delay: 10s
      
      - name: Deploy
        command: deploy-app
        onFailure:
          task: rollback
      
      - name: Cleanup
        command: cleanup-temp
        onFailure: continue  # Non-critical
        alwaysRun: true
```

### 검증 단계 {#validation-steps}

```yaml
tasks:
  safe-deploy:
    steps:
      - name: Validate configuration
        command: validate-config
        onFailure: abort
      
      - name: Check prerequisites
        command: check-deps
        onFailure: abort
      
      - name: Deploy
        command: deploy
```

### 오류 복구 {#error-recovery}

```yaml
tasks:
  with-recovery:
    steps:
      - name: Create backup
        command: create-backup
        register: backup_path
      
      - name: Risky operation
        command: modify-data
        onFailure:
          command: restore-backup ${backup_path}
```

## 성능 최적화 {#performance-optimization}

### 연결 풀링 {#connection-pooling}

```yaml
targets:
  hosts:
    api-server:
      connectionPool:
        min: 2
        max: 10
        idleTimeout: 300000
      keepAlive: true
      keepAliveInterval: 30000
```

### 병렬 실행 {#parallel-execution}

```yaml
tasks:
  parallel-deploy:
    parallel: true
    maxConcurrent: 5
    failFast: false  # Continue even if one fails
    targets:
      - hosts.web-1
      - hosts.web-2
      - hosts.web-3
```

### 리소스 제한 {#resource-limits}

```yaml
targets:
  containers:
    worker:
      memory: 512m
      cpus: "0.5"
      pidsLimit: 100
```

### 캐싱 {#caching}

```yaml
tasks:
  expensive-operation:
    cache:
      key: "result-${params.date}"
      ttl: 3600
      storage: redis
    command: generate-report
```

## 환경 관리 {#environment-management}

### 환경 격리 {#environment-isolation}

```yaml
profiles:
  development:
    vars:
      database: dev_db
      apiUrl: http://localhost:3000
    targets:
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
  
  production:
    vars:
      database: prod_db
      apiUrl: https://api.example.com
    targets:
      hosts:
        db:
          host: db.example.com
```

### 환경 검증 {#environment-validation}

```yaml
tasks:
  validate-environment:
    script: |
      const required = {
        development: ['DEBUG', 'LOCAL_DB'],
        production: ['API_KEY', 'DB_PASSWORD']
      };
      
      const profile = xec.profile;
      const missing = required[profile].filter(
        key => !process.env[key]
      );
      
      if (missing.length > 0) {
        throw new Error(`Missing: ${missing.join(', ')}`);
      }
```

## 문서화 {#documentation}

### 작업 문서화 {#task-documentation}

```yaml
tasks:
  complex-migration:
    description: |
      Database Migration Task
      =======================
      
      Performs a complete database migration with validation.
      
      Prerequisites:
      - Database backup completed
      - All services stopped
      - Migration scripts reviewed
      
      Duration: ~15 minutes
      Risk Level: HIGH
      
      Recovery: Run 'rollback-migration' task if failed
    steps:
      # Implementation...
```

### 인라인 주석 {#inline-comments}

```yaml
targets:
  hosts:
    legacy-server:
      host: old.example.com
      # DEPRECATED: Will be removed in v3.0
      # Migration deadline: 2024-12-31
      # Contact: ops-team@example.com
```

### README 통합 {#readme-integration}

```yaml
# .xec/README.md
tasks:
  help:
    script: |
      const readme = await fs.readFile('.xec/README.md');
      console.log(readme);
```

## 구성 테스트 {#testing-configuration}

### 구성 검증 {#configuration-validation}

```bash
# Validate before deployment
xec config validate
xec config validate --profile production
```

### 드라이 런 테스트 {#dry-run-testing}

```yaml
tasks:
  test-deploy:
    description: Test deployment without making changes
    steps:
      - command: deploy --dry-run
      - command: validate-deployment --dry-run
```

### 스모크 테스트 {#smoke-tests}

```yaml
tasks:
  smoke-test:
    steps:
      - command: curl -f http://localhost/health
      - command: check-database-connection
      - command: verify-critical-services
```

## 버전 관리 {#version-control}

### 코드형 구성 {#configuration-as-code}

```bash
# Version control your configuration
git add .xec/
git commit -m "feat: Add production deployment configuration"
git tag -a v1.0.0 -m "Initial configuration release"
```

### 변경 관리 {#change-management}

```yaml
# Track configuration changes
vars:
  configVersion: "2.1.0"
  lastModified: "2024-01-15"
  approvedBy: "platform-team"
```

### 마이그레이션 경로 {#migration-path}

```yaml
# Support multiple versions
tasks:
  migrate-config:
    script: |
      const version = vars.configVersion;
      if (version < "2.0.0") {
        await xec.run('migrate-v1-to-v2');
      }
      if (version < "3.0.0") {
        await xec.run('migrate-v2-to-v3');
      }
```

## 일반 패턴 {#common-patterns}

### 블루-그린 배포 {#blue-green-deployment}

```yaml
vars:
  activeColor: blue
  inactiveColor: green

tasks:
  blue-green-deploy:
    steps:
      - name: Deploy to inactive
        command: deploy --target ${inactiveColor}
      
      - name: Test inactive
        command: test --target ${inactiveColor}
      
      - name: Switch traffic
        command: switch-traffic --to ${inactiveColor}
      
      - name: Update active color
        script: |
          vars.activeColor = vars.inactiveColor;
          vars.inactiveColor = vars.activeColor;
```

### 카나리 배포 {#canary-deployment}

```yaml
tasks:
  canary-deploy:
    params:
      - name: percentage
        type: number
        min: 1
        max: 100
    steps:
      - command: deploy --canary
      - command: route-traffic --percentage ${params.percentage}
      - command: monitor --duration 5m
      - command: |
          if [ $? -eq 0 ]; then
            route-traffic --percentage 100
          else
            rollback
          fi
```

### 서킷 브레이커 {#circuit-breaker}

```yaml
tasks:
  with-circuit-breaker:
    vars:
      maxFailures: 3
      resetTimeout: 60000
    script: |
      const failures = cache.get('failures') || 0;
      
      if (failures >= vars.maxFailures) {
        const lastFailure = cache.get('lastFailure');
        if (Date.now() - lastFailure < vars.resetTimeout) {
          throw new Error('Circuit breaker open');
        }
        cache.set('failures', 0);
      }
      
      try {
        await execute();
        cache.set('failures', 0);
      } catch (error) {
        cache.set('failures', failures + 1);
        cache.set('lastFailure', Date.now());
        throw error;
      }
```

## 피해야 할 안티패턴 {#anti-patterns-to-avoid}

### 1. 구성 확산 {#1-configuration-sprawl}

```yaml
# Bad - everything in one file
# 1000+ line config.yaml

# Good - modular configuration
# Split into logical modules
```

### 2. 매직 밸류 {#2-magic-values}

```yaml
# Bad - unexplained values
timeout: 47382

# Good - documented and clear
timeout: 45000  # 45 seconds (API gateway timeout - 5s)
```

### 3. 강한 결합 {#3-tight-coupling}

```yaml
# Bad - hardcoded dependencies
tasks:
  deploy:
    command: ssh user@192.168.1.100 deploy

# Good - use targets
tasks:
  deploy:
    command: deploy
    target: hosts.production
```

### 4. 과도한 엔지니어링 {#4-overengineering}

```yaml
# Bad - unnecessary complexity
vars:
  value: ${fn.compute(fn.transform(fn.parse(env.VALUE)))}

# Good - simple and clear
vars:
  value: ${env.VALUE:default}
```

## 모니터링 및 관측 가능성 {#monitoring-and-observability}

### 메트릭 수집 {#metrics-collection}

```yaml
tasks:
  monitored:
    metrics:
      enabled: true
      collector: prometheus
      labels:
        service: api
        environment: ${profile}
```

### 로깅 {#logging}

```yaml
commands:
  logs:
    tail: 100
    follow: true
    timestamps: true
    prefix: true
```

### 상태 확인 {#health-checks}

```yaml
tasks:
  health-check:
    schedule: "*/5 * * * *"  # Every 5 minutes
    command: |
      curl -f http://localhost/health || alert
```

## 다음 단계 {#next-steps}

- [검증](./validation.md) - 구성 검증
- [문제 해결](./troubleshooting.md) - 일반적인 문제

## 참고 자료 {#see-also}

- [구성 개요](../overview.md) - 구성 기초
- [CLI 레퍼런스](../../commands/overview.md) - 명령 문서
